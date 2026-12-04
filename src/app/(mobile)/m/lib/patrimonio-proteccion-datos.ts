/**
 * Patrimonio · Protección de `/m` v2 — de dónde sale cada dato. Solo composición:
 *
 *  - las pólizas, la suma asegurada por tipo y la prima anual: el resumen de protección de
 *    siempre (`getWealthSummary`), con los importes ya en la moneda de la persona;
 *  - los meses que se aguanta sin ingresos: el mismo número de Planes · Fondos, para que las dos
 *    pantallas digan lo mismo. Si esa lectura falla, la ficha invita a mirarlo allá.
 */
import "server-only";

import { formatCompact, formatDecimal, formatMoney, formatMonthTinyYear } from "@/lib/format";
import { userToday } from "@/lib/time/user-time";
// Ruta directa y NO el barrel de wealth: re-exporta componentes con gráficos.
import { getWealthSummary } from "@/modules/wealth/services/wealth-service";

import { patrimonioProteccionV2, type PatrimonioProteccionV2 } from "./patrimonio-proteccion-v2";
import { getPlanesFondosV2 } from "./planes-fondos-datos";

export type PatrimonioProteccionDatos = { vm: PatrimonioProteccionV2 };

export async function getPatrimonioProteccionV2(): Promise<PatrimonioProteccionDatos> {
  const [resumen, fondos, hoyISO] = await Promise.all([
    getWealthSummary(),
    getPlanesFondosV2().catch(() => null),
    userToday(),
  ]);
  const moneda = resumen.currency;
  const p = resumen.protection;

  return {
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
      },
      (n) => formatMoney(n, moneda, 0),
      (n) => formatCompact(n, moneda),
      (iso) => formatMonthTinyYear(iso),
      (n) => formatDecimal(n, 1),
    ),
  };
}
