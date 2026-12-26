/**
 * Flujo · Transacciones de `/m` v2 — de dónde sale cada dato. Solo composición:
 *
 *  - los movimientos del mes: los de la vista de siempre (`loadBaseView`), con sus nombres de sobre;
 *  - qué le hace cada uno a la liquidez: `describeMoneyFlow`, el mismo que usa la lista anterior;
 *  - los sobres que se pueden asignar: `selectableSobresByFrasco`, el orden único de toda la app;
 *  - lo que espera revisión (lo que llegó por correo): `listMyPendingProposals`, más los pagos de
 *    Apple Wallet a los que les falta el monto: `listMisPagosSinMonto`;
 *  - lo que el correo registró sin pasar por ahí, para deshacerlo: `listRegistradosSolos`;
 *  - los bancos cuyo correo se quedó callado: `listBancosCallados`.
 */
import "server-only";

import { convertCurrency } from "@/lib/fx";
import { formatMoney } from "@/lib/format";
import { userToday } from "@/lib/time/user-time";
import { selectableSobresByFrasco } from "@/modules/financial-base/engine/classify";
import { describeMoneyFlow } from "@/modules/financial-base/engine/money-flow";
import { origenDelGasto } from "@/modules/financial-base/engine/origen-del-gasto";
import { loadBaseView } from "@/modules/financial-base/services/base-view";
import {
  listMisPagosSinMonto,
  listMyPendingProposals,
} from "@/modules/financial-base/services/ingest-proposals-view";
import {
  listBancosCallados,
  type BancoCallado,
} from "@/modules/financial-base/services/correo-callado-service";
import {
  listRegistradosSolos,
  type RegistradoSolo,
} from "@/modules/financial-base/services/registro-solo-service";

import { mesPedido, selectorDeMes, type SelectorDeMes } from "./flujo-resumen-v2";
import { flujoTransaccionesV2, type FlujoTransaccionesV2 } from "./flujo-transacciones-v2";

type Vista = NonNullable<Awaited<ReturnType<typeof loadBaseView>>>;

/** Un sobre que se le puede asignar a un movimiento, con su frasco para agruparlos en la hoja. */
export type SobreAsignable = {
  id: string;
  nombre: string;
  frasco: string | null;
  /** A qué movimientos se ofrece. */
  para: "gasto" | "ingreso" | "ambos";
};

export type FlujoTransaccionesDatos = {
  vm: FlujoTransaccionesV2;
  selector: SelectorDeMes;
  moneda: string;
  sobres: SobreAsignable[];
  /** Movimientos que llegaron solos y esperan que alguien los confirme o les ponga el monto. */
  porRevisar: number;
  /** Compras que entraron solas desde el correo del banco en los últimos días. */
  solos: RegistradoSolo[];
  /** Bancos cuyo correo puede no estar llegando. */
  callados: BancoCallado[];
  /** La pantalla anterior, en el mismo mes: dividir, cuentas, reglas, importar. */
  hrefAdministrar: string;
  /** Las cuentas, para mover un movimiento de una a otra en su hoja. */
  cuentas: { id: string; nombre: string }[];
};

export async function getFlujoTransaccionesV2(
  pedido: string | undefined,
  ruta: string,
  /** La vista del mes en curso, que la página ya cargó (es la que materializa el mes). */
  vistaActual: Vista,
): Promise<FlujoTransaccionesDatos> {
  const hoyISO = await userToday();
  const enCurso = hoyISO.slice(0, 7);
  const mes = mesPedido(pedido, enCurso);
  const esEnCurso = mes === enCurso;

  const [vista, propuestas, sinMonto, solos, callados] = await Promise.all([
    esEnCurso ? vistaActual : loadBaseView(mes).then((v) => v ?? vistaActual),
    // Si la lectura falla, la pantalla no se rompe: solo no avisa de lo que espera revisión.
    listMyPendingProposals().catch(() => []),
    listMisPagosSinMonto(),
    listRegistradosSolos(),
    listBancosCallados(),
  ]);
  const moneda = vista.currency;

  // El ícono de un sobre es el suyo o, si no tiene, el de su frasco.
  const categorias = new Map(vista.categories.map((c) => [c.id, c]));
  const iconoDe = (id: string | null): string | null => {
    const c = id ? categorias.get(id) : undefined;
    return c?.icon ?? (c?.parentId ? (categorias.get(c.parentId)?.icon ?? null) : null);
  };
  const cuentas = new Map(vista.accounts.map((a) => [a.id, a.kind]));

  return {
    moneda,
    selector: selectorDeMes(mes, enCurso, ruta),
    porRevisar: propuestas.length + sinMonto.length,
    solos,
    callados,
    hrefAdministrar: `${ruta}?administrar=1${esEnCurso ? "" : `&period=${mes}`}`,
    cuentas: vista.accounts.map((a) => ({ id: a.id, nombre: a.name })),
    sobres: selectableSobresByFrasco(vista.categories).map((s) => ({
      id: s.id,
      nombre: s.sobre,
      frasco: s.frasco,
      para: s.categoryType === "income" ? "ingreso" : s.categoryType === "both" ? "ambos" : "gasto",
    })),
    vm: flujoTransaccionesV2(
      {
        enCurso: esEnCurso,
        hoyISO,
        diasDelMes: Number(vista.period.to.slice(8, 10)),
        movimientos: vista.transactions.map((t) => ({
          id: t.id,
          fecha: t.occurredOn,
          tipo: t.kind,
          efecto: describeMoneyFlow(t).effect,
          comercio: t.merchantOrSource,
          nota: t.description,
          sobreId: t.categoryId,
          sobre: t.categoryId ? (vista.categoryNames[t.categoryId] ?? null) : null,
          icono: iconoDe(t.categoryId),
          cuenta: t.accountId ? (cuentas.get(t.accountId) ?? null) : null,
          monto: t.amount,
          moneda: t.currency || moneda,
          enMonedaPrincipal: convertCurrency(t.amount, t.currency || moneda, moneda, vista.rates),
          vinculo: t.linkedKind ?? "none",
          cuentaId: t.accountId,
          origen: t.origin,
          llego: origenDelGasto(t.origin, t.bankCode),
        })),
      },
      (n, deQue) => formatMoney(n, deQue, 0),
    ),
  };
}
