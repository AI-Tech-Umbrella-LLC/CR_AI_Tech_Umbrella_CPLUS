/**
 * Patrimonio · Protección de `/m` v2 — de dónde sale cada dato. Solo composición:
 *
 *  - las pólizas, la suma asegurada por tipo y la prima anual: el resumen de protección de
 *    siempre (`getWealthSummary`), con los importes ya en la moneda de la persona;
 *  - los meses que se aguanta sin ingresos: el mismo número de Planes · Fondos, para que las dos
 *    pantallas digan lo mismo. Si esa lectura falla, la ficha invita a mirarlo allá;
 *  - si cotiza al seguro social y si tiene vehículo: lo que la persona contestó en esta pantalla
 *    (`personal_profiles.extra`). Si no contestó lo del vehículo pero tiene un crédito de vehículo,
 *    lo tiene.
 */
import "server-only";

import { formatCompact, formatDecimal, formatMoney, formatMonthTinyYear } from "@/lib/format";
import { userToday } from "@/lib/time/user-time";
// Rutas directas y NO los barrels: re-exportan componentes con gráficos.
import { listDebts } from "@/modules/control/services/control-service";
import { leerDatosDeProteccion } from "@/modules/wealth/services/proteccion-perfil-service";
import { getWealthSummary } from "@/modules/wealth/services/wealth-service";

import { nombreDePoliza } from "./etiqueta-de-poliza";
import {
  patrimonioProteccionV2,
  riesgoDelTipo,
  type PatrimonioProteccionV2,
  type RiesgoId,
} from "./patrimonio-proteccion-v2";
import type { PolizaPagable } from "./prima-de-poliza";
import { getPlanesFondosV2 } from "./planes-fondos-datos";

export type PatrimonioProteccionDatos = {
  vm: PatrimonioProteccionV2;
  hoyISO?: string;
  /** Las pólizas de cada riesgo, en su moneda, para anotar el pago de una prima desde su ficha. */
  pagables?: Partial<Record<RiesgoId, PolizaPagable[]>>;
};

export async function getPatrimonioProteccionV2(): Promise<PatrimonioProteccionDatos> {
  const [resumen, fondos, hoyISO, dijo, deudas] = await Promise.all([
    getWealthSummary(),
    getPlanesFondosV2().catch(() => null),
    userToday(),
    leerDatosDeProteccion().catch(() => ({ cotizaSeguroSocial: null, tieneVehiculo: null })),
    listDebts().catch(() => []),
  ]);
  const conCreditoDeVehiculo = deudas.some((d) => d.debtType === "vehiculo");
  const moneda = resumen.currency;
  const p = resumen.protection;

  const pagables: Partial<Record<RiesgoId, PolizaPagable[]>> = {};
  for (const pol of resumen.policies) {
    const riesgo = riesgoDelTipo(pol.policyType);
    if (!riesgo) continue;
    (pagables[riesgo] ??= []).push({
      id: pol.id,
      nombre: nombreDePoliza(pol.policyType, pol.provider),
      moneda: pol.currency,
      prima: pol.premium ?? 0,
    });
  }

  return {
    hoyISO,
    pagables,
    vm: patrimonioProteccionV2(
      {
        hoyISO,
        polizas: resumen.policies.map((pol) => ({
          tipo: pol.policyType,
          aseguradora: pol.provider ?? null,
          renovacion: pol.renewalDate ?? null,
        })),
        sumas: p.coverageByType.map((c) => ({ tipo: c.type, suma: c.coverage })),
        primaAnual: p.annualPremium,
        mesesCubiertos: fondos?.vm.cubreMeses ?? null,
        cotizaSeguroSocial: dijo.cotizaSeguroSocial,
        tieneVehiculo: dijo.tieneVehiculo ?? (conCreditoDeVehiculo ? true : null),
      },
      (n) => formatMoney(n, moneda, 0),
      (n) => formatCompact(n, moneda),
      (iso) => formatMonthTinyYear(iso),
      (n) => formatDecimal(n, 1),
    ),
  };
}
