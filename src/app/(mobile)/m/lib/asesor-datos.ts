/**
 * Asesor de `/m` v2 — de dónde sale el saludo. Solo composición: la frase del ritmo y el «libre
 * para gastar» son los de Hoy (`getLibreParaGastar` + `lecturaDelRitmo`); el nombre, el de la
 * cuenta. Si algo no se puede leer, el saludo no lo dice.
 */
import "server-only";

import { miPermisoIA } from "@/lib/ai/permiso/servicio";
import type { EstadoPermisoIA } from "@/lib/ai/permiso/version";
import { formatMoney } from "@/lib/format";
import { userToday } from "@/lib/time/user-time";
import { lecturaDelRitmo } from "@/modules/financial-base/engine/ritmo-lectura";
// Ruta directa y NO el barrel de financial-base: re-exporta componentes de cliente.
import { getLibreParaGastar } from "@/modules/financial-base/services/free-to-spend-service";

import { asesorV2, type AsesorV2 } from "./asesor-v2";
import { nombreDePilaDeLaCuenta } from "./inicial-v2";

export type AsesorDatos = { vm: AsesorV2; permisoIA: EstadoPermisoIA };

export async function getAsesorV2(): Promise<AsesorDatos> {
  const [libre, nombre, hoyISO, permiso] = await Promise.all([
    getLibreParaGastar().catch(() => null),
    nombreDePilaDeLaCuenta(),
    userToday(),
    miPermisoIA(),
  ]);
  const fmt = (n: number) => formatMoney(n, libre?.moneda ?? "CRC", 0);

  return {
    permisoIA: permiso.estado,
    vm: asesorV2(
      {
        hoyISO,
        nombre,
        ritmo:
          libre && libre.veredicto !== "sin_presupuesto"
            ? { frase: lecturaDelRitmo(libre, fmt).frase, libre: libre.monto }
            : null,
      },
      fmt,
    ),
  };
}
