/**
 * Patrimonio · Indicadores de `/m` v2 — de dónde sale cada dato. Solo composición:
 *
 *  - el dólar de venta con su serie de cinco años, el de compra, la tasa básica pasiva, la
 *    inflación interanual y la tasa de política monetaria: los indicadores del BCCR que la app
 *    ya guarda (los ingiere el cron; acá no se consulta ninguna fuente externa);
 *  - las deudas atadas a la tasa básica: las del resumen de deudas, con su saldo vivo.
 *
 * Cada lectura es independiente: si una falla, esa parte de la pantalla dice que no hay dato y el
 * resto sigue.
 */
import "server-only";

import { getHistory, getLatest } from "@/lib/economic-indicators";
import { formatDecimal, formatMoney } from "@/lib/format";
import { userToday } from "@/lib/time/user-time";
// Rutas directas y NO el barrel de control: re-exporta componentes con gráficos.
import { getDebtsOverview } from "@/modules/control/services/debts-service";
import { getIndexRates } from "@/modules/control/services/index-rates";

import { getIndicatorsViewModel } from "@/modules/wealth/services/indicators-service";

import { patrimonioIndicadoresV2, type PatrimonioIndicadoresV2 } from "./patrimonio-indicadores-v2";
import { todosLosIndicadoresDe, type GrupoDeIndicadoresV2 } from "./todos-los-indicadores-v2";

/** `todos`: cada indicador del catálogo con su historia (ola 1 del doc 24). */
export type PatrimonioIndicadoresDatos = {
  vm: PatrimonioIndicadoresV2;
  todos: GrupoDeIndicadoresV2[];
};

const ultimo = (codigo: string) =>
  getLatest(codigo)
    .then((d) => d?.value ?? null)
    .catch(() => null);

export async function getPatrimonioIndicadoresV2(): Promise<PatrimonioIndicadoresDatos> {
  const [venta, compra, tasaBasica, inflacion, politicaMonetaria, deudas, hoyISO, catalogo] =
    await Promise.all([
      getHistory("USDCRC_VENTA", "5Y").catch(() => []),
      ultimo("USDCRC_COMPRA"),
      ultimo("TBP"),
      ultimo("IPC"),
      ultimo("TPM"),
      getIndexRates()
        .then((tasas) => getDebtsOverview(tasas))
        .catch(() => null),
      userToday(),
      getIndicatorsViewModel().catch(() => null),
    ]);
  const moneda = deudas?.currency ?? "CRC";

  return {
    vm: patrimonioIndicadoresV2(
      {
        hoyISO,
        venta: venta.map((p) => ({ fecha: p.date, valor: p.value })),
        compra,
        tasaBasica,
        inflacion,
        politicaMonetaria,
        deudasATasaBasica: (deudas?.debts ?? [])
          .filter((d) => d.rateIndex === "tbp" && d.rateType !== "fija")
          .map((d) => ({ nombre: d.name, saldo: d.balance })),
      },
      (n) => formatMoney(n, moneda, 0),
      (n) => formatDecimal(n, 2),
    ),
    todos: catalogo ? todosLosIndicadoresDe(catalogo) : [],
  };
}
