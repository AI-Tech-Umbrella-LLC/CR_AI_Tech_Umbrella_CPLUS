/**
 * Leer una póliza de una foto (`lib/ai/poliza-escaneada`): lo que el modelo devuelve se valida
 * campo por campo; lo dudoso queda vacío, nunca inventado. Y la pantalla usa el borrador sin que
 * viaje en la dirección.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  POLICY_PROMPT,
  POLIZA_VACIA,
  TIPOS_DE_POLIZA,
  leerPoliza,
  seLeyoAlgo,
} from "@/lib/ai/poliza-escaneada";
import { datosDeProteccionDe } from "@/modules/wealth/services/proteccion-perfil-service";

describe("leerPoliza", () => {
  it("lee una póliza completa, aunque el modelo la envuelva en texto", () => {
    const p = leerPoliza(
      'Acá está:\n```json\n{"policyType":"Vehiculo","provider":" INS ","coverage":12000000,"premium":38500.5,"premiumFrequency":"Mensual","currency":"crc","renewalDate":"2027-03-15"}\n```',
    );
    expect(p).toEqual({
      policyType: "vehiculo",
      provider: "INS",
      coverage: 12_000_000,
      premium: 38_500.5,
      premiumFrequency: "mensual",
      currency: "CRC",
      renewalDate: "2027-03-15",
    });
    expect(seLeyoAlgo(p)).toBe(true);
  });

  it("lo dudoso queda vacío: tipos y períodos fuera de lista, montos no positivos, fechas imposibles", () => {
    expect(
      leerPoliza(
        '{"policyType":"mascotas","provider":"","coverage":-5,"premium":"38500","premiumFrequency":"quincenal","currency":"BTC","renewalDate":"2027-02-30"}',
      ),
    ).toEqual(POLIZA_VACIA);
    expect(leerPoliza('{"renewalDate":"15/03/2027"}').renewalDate).toBeNull();
  });

  it("sin JSON, o con JSON roto, no hay nada que leer", () => {
    expect(leerPoliza("No pude leer la imagen.")).toEqual(POLIZA_VACIA);
    expect(leerPoliza('{"policyType": "vida",')).toEqual(POLIZA_VACIA);
    expect(seLeyoAlgo(POLIZA_VACIA)).toBe(false);
    // Solo una fecha o una moneda no alcanza para abrir el formulario.
    expect(seLeyoAlgo({ ...POLIZA_VACIA, currency: "USD", renewalDate: "2027-01-01" })).toBe(false);
  });

  it("el nombre de la aseguradora se recorta al largo que admite el formulario", () => {
    expect(leerPoliza(`{"provider":"${"A".repeat(200)}"}`).provider).toHaveLength(80);
  });

  it("el pedido al modelo nombra todos los tipos del formulario y prohíbe inventar", () => {
    for (const t of TIPOS_DE_POLIZA) expect(POLICY_PROMPT).toContain(t);
    expect(POLICY_PROMPT).toMatch(/No inventes nada/);
  });
});

describe("el borrador no viaja en la dirección", () => {
  it("se entrega en memoria y el alta se abre con la dirección de siempre", () => {
    const agregar = readFileSync("src/app/(mobile)/m/components/v2/agregar-poliza-v2.tsx", "utf8");
    expect(agregar).toMatch(/dejarPolizaPendiente\(cuerpo\.poliza\)/);
    expect(agregar).toMatch(/router\.push\(hrefAgregar\)/);
    const manager = readFileSync(
      "src/app/(mobile)/m/(app)/proteccion/proteccion-manager.tsx",
      "utf8",
    );
    expect(manager).toMatch(/verPolizaPendiente\(\)/);
    expect(manager).toMatch(/olvidarPolizaPendiente\(\)/);
  });
});

describe("datosDeProteccionDe", () => {
  it("lee el sí o el no de cada pregunta; cualquier otra cosa es que no lo dijo", () => {
    expect(
      datosDeProteccionDe({ cotizaSeguroSocial: true, tieneVehiculo: false, otro: 1 }),
    ).toEqual({
      cotizaSeguroSocial: true,
      tieneVehiculo: false,
    });
    expect(datosDeProteccionDe({ cotizaSeguroSocial: "sí" })).toEqual({
      cotizaSeguroSocial: null,
      tieneVehiculo: null,
    });
    expect(datosDeProteccionDe(null)).toEqual({ cotizaSeguroSocial: null, tieneVehiculo: null });
  });
});
