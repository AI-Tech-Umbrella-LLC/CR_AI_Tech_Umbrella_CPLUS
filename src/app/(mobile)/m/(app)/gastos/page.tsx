import { MobileHeader } from "../../components/mobile-header";
import { MEmptyState } from "../../components/content-kit";
import { loadBaseView } from "@/modules/financial-base/services/base-view";
import { getExpenseJarsAsOf } from "@/modules/financial-base/services/expense-jars-service";
import { userCurrentPeriod, userToday } from "@/lib/time/user-time";
import type { Jar } from "@/modules/financial-base/engine/expense-jars";
import { mShellV2Enabled } from "@/lib/flags";
import { formatMoney } from "@/lib/format";
import { HomeAddLauncher } from "../../components/home-add-launcher";
import { FlujoGastosV2 } from "../../components/v2/flujo-gastos-v2";
import { getFlujoGastosV2 } from "../../lib/flujo-gastos-datos";
import { GastosManager } from "./gastos-manager";
import { RitmoPanel } from "@/components/shared/ritmo-panel";
import { getSenalesRitmo, getSobresOciosos } from "@/lib/rhythm/rhythm-service";

/** Total gastado/presupuestado de un frasco (para el % del header; el manager repite este cálculo del lado cliente). */
function jarTotals(jar: Jar): { spent: number; budget: number } {
  if (jar.kind === "normal") {
    return jar.envelopes.reduce(
      (acc, e) => ({ spent: acc.spent + e.spent, budget: acc.budget + e.budget }),
      { spent: 0, budget: 0 },
    );
  }
  // "Por reasignar": cada total va a SU columna. `total` es presupuesto sin
  // frasco y `realTotal` es gasto real sin frasco — cruzarlos reintroduciría
  // el descuadre que este frasco existe para eliminar.
  if (jar.kind === "orphan") return { spent: jar.realTotal, budget: jar.total };
  if (jar.totals) return { spent: jar.totals.spent, budget: jar.totals.budget };
  return jar.items.reduce(
    (acc, it) => ({ spent: acc.spent + (it.spent ?? 0), budget: acc.budget + (it.budget ?? 0) }),
    { spent: 0, budget: 0 },
  );
}

/**
 * /m/gastos — paridad con la web /gastos (sistema V2). Frascos (grupos) con sobres
 * (categorías hoja): presupuesto (budget_items) vs gasto real (transactions). Reutiliza
 * EXACTAMENTE la orquestación de la web (loadBaseView + getExpenseJarsAsOf) y las mismas
 * Server Actions V2 (vía GastosManager: addTransactionAction + addCategoryAction/
 * addBudgetItemAction + setEnvelopeBudgetAction). Lo capturado aquí aparece en la web
 * (mismas transactions/expense_categories). es-MX "tú", tema claro.
 */
export const dynamic = "force-dynamic"; // datos por sesión

const RUTA = "/m/gastos";

export default async function MobileGastos({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string; administrar?: string }>;
}) {
  // La carga de siempre va primero también con el shell v2: es la que materializa el mes.
  const view = await loadBaseView();
  const { mes, administrar } = await searchParams;

  // Shell v2 (decisión 20): Flujo · Gastos ES el mockup `Flujo-Gastos.dc.html`. La pantalla
  // anterior queda detrás de «Administrar sobres»: ahí se crean, se les cambia el presupuesto y
  // se registra en ellos. Tocar un sobre abre su detalle (`/m/gastos/sobre/<id>`).
  if (view && mShellV2Enabled() && !administrar) {
    const { vm, selector, moneda } = await getFlujoGastosV2(mes, RUTA, view);
    // Literal, y no `capsulasEnabled()`: apagada, el compilador descarta el import (ver next.config).
    const capsula =
      process.env.NEXT_PUBLIC_CAPSULAS === "1"
        ? await import("../../components/v2/capsula-entrada-v2").then((m) =>
            m.capsulaDe({
              lugar: "gastos",
              // La vista cargada es siempre la del mes en curso.
              enCurso: !mes || mes === view.period.from.slice(0, 7),
              gastado: vm.gastado,
              moneda,
            }),
          )
        : undefined;
    return (
      <div className="m-scroll">
        <FlujoGastosV2
          vm={vm}
          selector={selector}
          fmt={(n) => formatMoney(n, moneda, 0)}
          hrefSobres={`${RUTA}?administrar=1`}
          rutaDeSobre={`${RUTA}/sobre`}
          capsula={capsula}
        />
        <HomeAddLauncher />
      </div>
    );
  }

  if (!view) {
    return (
      <div className="m-scroll">
        <div className="m-pad">
          <MobileHeader
            variant="inner"
            eyebrow="Base"
            title="Gastos"
            backHref="/m"
            backLabel="Volver a Inicio"
          />
          <MEmptyState
            icon="template"
            title="Empieza por tu base"
            description="Cuando captures tus ingresos y tu presupuesto, aquí verás en qué se va el mes y cuánto te queda en cada frasco."
            actionLabel="Capturar mi base financiera"
            actionHref="/m/mi-base-financiera"
          />
        </div>
      </div>
    );
  }

  const period = await userCurrentPeriod();
  const asOf = await userToday();
  const currency = view.currency;
  const jars = await getExpenseJarsAsOf({ tree: view.tree, period, asOf, currency });

  // Avisos de ritmo (paridad con la web). `period` acá SIEMPRE es el mes en curso
  // (userCurrentPeriod), así que no hace falta el guardia de mes que sí lleva /gastos, donde
  // el selector de fecha permite mirar meses pasados. Best-effort.
  const [ritmo, ociosos] = await Promise.all([
    getSenalesRitmo(period).catch(() => ({ senales: [], dia: 0 })),
    getSobresOciosos(period).catch(() => ({ ociosos: [] })),
  ]);

  const totals = jars.reduce(
    (acc, j) => {
      const t = jarTotals(j);
      return { spent: acc.spent + t.spent, budget: acc.budget + t.budget };
    },
    { spent: 0, budget: 0 },
  );
  const headerPct = totals.budget > 0 ? Math.round((totals.spent / totals.budget) * 100) : null;

  // Metadatos por categoría (sistema vs. usuario, favorito, icono/color/nombre) para
  // decidir qué es editable/borrable/personalizable, como la web.
  const categoryMeta: Record<
    string,
    {
      isSystem: boolean;
      isFavorite: boolean;
      isEssential: boolean;
      icon: string | null;
      color: string | null;
      name: string;
    }
  > = {};
  for (const c of view.categories) {
    categoryMeta[c.id] = {
      isSystem: c.isSystem,
      isFavorite: c.isFavorite,
      isEssential: c.isEssential,
      icon: c.icon,
      color: c.color,
      name: c.name,
    };
  }

  return (
    <div className="m-scroll">
      <div className="m-pad">
        <MobileHeader
          variant="inner"
          eyebrow="Base"
          title="Gastos"
          backHref="/m"
          backLabel="Volver a Inicio"
          badge={
            headerPct != null ? <span className="badge neutral">{headerPct}%</span> : undefined
          }
        />
        <RitmoPanel
          senales={ritmo.senales}
          ociosos={ociosos.ociosos}
          dia={ritmo.dia}
          superficie="movil"
        />
        <GastosManager
          jars={jars}
          currency={currency}
          accounts={view.accounts}
          period={period}
          categoryMeta={categoryMeta}
          categories={view.categories}
          canPersonalize={view.canPersonalize}
          personalization={view.personalization}
        />
      </div>
    </div>
  );
}
