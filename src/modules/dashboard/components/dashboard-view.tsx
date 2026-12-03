import Link from "next/link";
import type { ReactNode } from "react";
import { DonutChart, PremiumLineChart, type DonutDatum } from "@/components/charts/lazy";
import {
  ChartFrame,
  LeyendaDona,
  LeyendaSeries,
  describirDona,
  describirGrafico,
  filasLeyenda,
  tablaDeDatos,
  tablaDona,
} from "@/components/charts/core";
import type { SerieDef } from "@/components/charts/core";
import { KpiHero } from "@/components/kpi/kpi-hero";
import { HelpTip } from "@/components/shared/help-tip";
import { Icon } from "@/components/ui/icon";
import { AgentMark } from "@/components/ui/agent-mark";
import { formatMoney, formatCompact, formatPercent } from "@/lib/format";
import { EXPENSE_NATURES, NATURE_COLOR } from "@/modules/financial-base/constants";
import type {
  BaseSummary,
  ExpenseNature,
  HealthScore,
  LibreParaGastar,
} from "@/modules/financial-base";
import type { DashboardKpis } from "@/modules/dashboard/engine/kpis";
import type { PanelVM, NorteVM } from "@/modules/dashboard/engine/pillars";
import {
  contextoDeHoy,
  titularDeHoy,
  type TarjetaContextoHoy,
  type TitularHoyVM,
} from "@/modules/dashboard/engine/home-v2";

const NATURE_LABEL = Object.fromEntries(EXPENSE_NATURES.map((n) => [n.value, n.label]));

/**
 * Hoy · Panel (Home v2). Seis franjas con jerarquía, en este orden:
 *
 *   1 · Titular    — libre para gastar este mes + el ritmo del mes
 *   2 · Contexto   — patrimonio neto · flujo del mes · compromisos
 *   3 · Acción     — la próxima mejor decisión, una sola
 *   4 · Señales    — lo que cambió y pide atención (la campana)
 *   5 · Viaje      — libertad financiera y salud
 *   6 · Registro   — las puertas para anotar lo que pasó
 *
 * Lo que salió de acá vive a un clic: los cuatro pilares son las pantallas de su núcleo y las
 * perspectivas genéricas se retiraron. El criterio: el panel muestra lo que cambia cada día y lo
 * que exige una decisión.
 */
export function DashboardView({
  name,
  summary,
  currency,
  health,
  panel,
  kpis,
  libre,
  senales,
  demo = false,
  showGreeting = true,
}: {
  name: string;
  summary: BaseSummary;
  currency: string;
  health: HealthScore;
  panel: PanelVM;
  kpis: DashboardKpis;
  /** `null` = no se pudo calcular: el titular lo dice en vez de inventar un número. */
  libre: LibreParaGastar | null;
  /** La franja de señales la arma la página (es de servidor y lleva su server action). */
  senales?: ReactNode;
  demo?: boolean;
  /** El saludo "Hola {name}" puede renderizarse fuera (a nivel de página) para reordenar. */
  showGreeting?: boolean;
}) {
  const ind = summary.indicators;
  const donutData: DonutDatum[] = (Object.entries(ind.expenseByNature) as [ExpenseNature, number][])
    .filter(([, v]) => v > 0)
    .map(([nature, value]) => ({
      name: NATURE_LABEL[nature] ?? nature,
      value,
      color: NATURE_COLOR[nature] ?? "var(--muted-2)",
    }));
  const fmt = (n: number) => formatMoney(n, currency);
  const titular = titularDeHoy(libre, kpis, fmt);
  const contexto = contextoDeHoy(libre, kpis, fmt);

  return (
    // `data-hoy-panel` no pinta nada: es el ancla de `tests/a11y/home-v2.spec.ts`, que afirma la
    // jerarquía de ESTA pantalla sin enredarse con la barra superior ni el menú.
    <div className="grid" data-hoy-panel>
      {showGreeting ? (
        <div>
          <h2 className="greet">
            Hola, <span className="it">{name}</span>
          </h2>
          <p className="greet-sub">Esto es lo más importante de tus finanzas hoy.</p>
        </div>
      ) : null}

      {demo ? (
        <div className="auth-msg warn" style={{ margin: 0 }}>
          Modo demostración con datos de ejemplo. Conecta Supabase y captura tu base para ver tus
          cifras reales.
        </div>
      ) : null}

      {/* 1 · Titular */}
      <TitularHoy titular={titular} currency={currency} />

      {/* 2 · Contexto */}
      <section className="hoy-contexto" aria-label="Contexto del mes">
        {contexto.map((t) => (
          <TarjetaContexto key={t.clave} tarjeta={t} />
        ))}
      </section>

      {/* 3 · Acción */}
      <AccionHoy norte={panel.norte} />

      {/* 4 · Señales */}
      {senales}

      {/* 5 · Viaje */}
      <ViajeHoy norte={panel.norte} />

      {/* Salud + composición: todavía acá, y a propósito. Su destino es Hoy · Progreso (salud) y
          Flujo · Gastos (composición), que llegan con sus propias entregas; sacarlas antes sería
          quitarle a alguien una lectura que hoy usa sin darle dónde encontrarla. */}
      <section className="dash-split">
        <HealthCard health={health} etiqueta={summary.indicadoresDe.etiqueta} />
        <CompositionCard
          donutData={donutData}
          expenseMonthly={ind.expenseMonthly}
          currency={currency}
        />
      </section>

      {/* 6 · Registro */}
      <RegistroHoy />
    </div>
  );
}

const SERIES_RITMO: SerieDef[] = [
  { clave: "Real", etiqueta: "Real", color: "var(--chart-1)", marca: "linea" },
  { clave: "Ideal", etiqueta: "Ideal", color: "var(--muted-2)", marca: "linea", guion: true },
];

const CLASE_TONO = { pos: "up", neg: "down", aviso: "warn", neutro: "flat" } as const;

function TitularHoy({ titular, currency }: { titular: TitularHoyVM | null; currency: string }) {
  const fmt = (n: number) => formatMoney(n, currency);

  if (!titular) {
    return (
      <section className="card card-pad hoy-titular">
        <KpiHero
          etiqueta="Libre para gastar este mes"
          valor={0}
          moneda={currency}
          error="No se pudo calcular ahora. Tus datos están bien: volvé a cargar en un momento."
        />
      </section>
    );
  }

  const hayRitmo = titular.ritmo.length >= 2;

  return (
    <section className={`card card-pad hoy-titular${hayRitmo ? " con-ritmo" : ""}`}>
      <div className="hoy-titular-cifra">
        <KpiHero etiqueta={titular.etiqueta} valor={titular.valor} moneda={titular.moneda} />
        <p className="hoy-veredicto">
          <span className={`delta ${CLASE_TONO[titular.tono]}`}>{titular.frase}</span>
        </p>
        {titular.nota ? <p className="hoy-nota">{titular.nota}</p> : null}
        <div className="hoy-titular-pie">
          {titular.formula ? (
            <HelpTip
              label="Cómo se calcula"
              text={
                <>
                  Ingreso esperado del mes ({fmt(titular.formula.ingreso)}) menos lo gastado a hoy (
                  {fmt(titular.formula.gasto)}) menos lo comprometido que falta pagar (
                  {fmt(titular.formula.compromisos)}). Es un límite, no una meta: lo que no gastes
                  queda para tus planes.
                </>
              }
            />
          ) : null}
          <Link
            href={titular.modo === "flujo" ? "/mi-base-financiera" : "/gastos"}
            className="hoy-enlace"
          >
            {titular.modo === "flujo" ? "Repartir el presupuesto →" : "Ver mis gastos →"}
          </Link>
        </div>
      </div>

      {hayRitmo ? (
        <div className="hoy-titular-ritmo">
          <ChartFrame
            titulo="Ritmo del mes"
            subtitulo={`gasto acumulado · día ${titular.hoy}`}
            alto={200}
            estado="datos"
            descripcion={describirGrafico({
              titulo: "Gasto acumulado real del mes frente al ritmo ideal",
              serie: titular.ritmo
                .filter((p) => p.Real !== undefined)
                .map((p) => ({ x: p.x, y: p.Real ?? null })),
              formato: fmt,
            })}
            tabla={tablaDeDatos(titular.ritmo, SERIES_RITMO, fmt, "Día")}
            leyenda={<LeyendaSeries series={SERIES_RITMO} />}
          >
            <PremiumLineChart
              data={titular.ritmo}
              xKey="x"
              currency={currency}
              series={SERIES_RITMO.map((s) => ({
                key: s.clave,
                label: s.etiqueta,
                color: s.color,
                dashed: s.guion,
              }))}
            />
          </ChartFrame>
        </div>
      ) : null}
    </section>
  );
}

function TarjetaContexto({ tarjeta: t }: { tarjeta: TarjetaContextoHoy }) {
  return (
    <Link href={t.href} className="card card-pad hoy-ctx">
      <span className="label">{t.etiqueta}</span>
      <span className={`hoy-ctx-valor tono-${t.tono}`}>{t.valor}</span>
      <span className="hoy-ctx-detalle">{t.detalle}</span>
    </Link>
  );
}

function AccionHoy({ norte }: { norte: NorteVM }) {
  return (
    <section className="card card-pad hoy-accion">
      <span className="nba-spark">
        <AgentMark />
      </span>
      <div className="hoy-accion-texto">
        <div className="hoy-accion-titulo">Tu próxima mejor decisión</div>
        <p className="hoy-accion-cuerpo">{norte.nextBestAction}</p>
      </div>
      {/* El panel dice cuál es; el orden completo, el porqué y qué hacer con ella viven en
          Mis acciones. */}
      <Link href="/mis-acciones" className="btn btn-primary hoy-accion-ir">
        Ver mis acciones
      </Link>
    </section>
  );
}

function ViajeHoy({ norte }: { norte: NorteVM }) {
  return (
    <section className="card card-pad">
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
        <div className="card-title">Tu camino a la libertad financiera</div>
        <HelpTip text="Qué parte de tus gastos ya cubre tu ingreso pasivo. Al llegar a 100 %, tus inversiones pagan tu vida." />
      </div>
      {/* `null` = la fuente no cargó. Pintar «0 %» ahí sería afirmar que no hay ingreso pasivo
          cuando lo que pasó es que no se pudo leer. */}
      <div className="num-xl" style={{ fontSize: 28, marginTop: 8 }}>
        {norte.freedomPct === null ? "—" : formatPercent(norte.freedomPct)}
      </div>
      <div className="freedom-bar">
        <div
          className="freedom-fill"
          style={{ width: `${Math.min((norte.freedomPct ?? 0) * 100, 100)}%` }}
        />
      </div>
      <p className="muted" style={{ fontSize: 12.5, marginTop: 10, lineHeight: 1.5 }}>
        {norte.freedomText}
      </p>
      <Link href="/mis-acciones?tab=progreso" className="hoy-enlace">
        Ver mi progreso →
      </Link>
    </section>
  );
}

function RegistroHoy() {
  return (
    <nav className="hoy-registro" aria-label="Registrar">
      <Link href="/gastos" className="btn btn-secondary">
        <Icon name="plus" width={2.2} />
        Registrar un gasto
      </Link>
      <Link href="/ingresos" className="btn btn-secondary">
        <Icon name="plus" width={2.2} />
        Registrar un ingreso
      </Link>
      <Link href="/transacciones" className="btn btn-secondary">
        Revisar movimientos
      </Link>
    </nav>
  );
}

function HealthCard({ health, etiqueta }: { health: HealthScore; etiqueta?: string | null }) {
  return (
    <div className="card card-pad">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div className="label">Salud financiera</div>
        {/* "En vivo" sería una mentira cuando el score es del mes cerrado: el
            chip dice de qué mes habla el número que está debajo. */}
        {etiqueta ? (
          <span className="chip" title={etiqueta} style={{ textTransform: "none" }}>
            {etiqueta}
          </span>
        ) : (
          <span className="chip live">En vivo</span>
        )}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 22, marginTop: 14 }}>
        <div className="ring-wrap">
          <svg width="120" height="120" viewBox="0 0 42 42">
            <circle
              cx="21"
              cy="21"
              r="15.915"
              fill="none"
              stroke="var(--surface-2)"
              strokeWidth="4"
            />
            <circle
              cx="21"
              cy="21"
              r="15.915"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="4"
              strokeLinecap="butt"
              pathLength={100}
              strokeDasharray={`${health.score} 100`}
              strokeDashoffset="25"
              transform="rotate(-90 21 21)"
            />
          </svg>
          <div className="ring-center">
            <div>
              {/* 28 y no 40: el panel tiene UNA cifra grande, la del titular (42 px; 34 en pantallas
                  estrechas). Con 40 acá, a 390 px el puntaje de salud era más grande que el
                  titular. Lo custodia `tests/a11y/home-v2.spec.ts`. */}
              <div className="num-xl" style={{ fontSize: 28 }}>
                {health.score}
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: "var(--pos)",
                  fontWeight: 600,
                  letterSpacing: "0.02em",
                }}
              >
                {health.grade}
              </div>
            </div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 11, flex: 1 }}>
          {health.bars.map((b) => (
            <div
              key={b.label}
              style={{
                display: "grid",
                gridTemplateColumns: "92px 1fr 42px",
                gap: 10,
                alignItems: "center",
              }}
            >
              <span style={{ fontSize: 12, color: "var(--ink-2)" }}>{b.label}</span>
              <div className="bar-track">
                <div
                  className="bar-fill"
                  style={{ width: `${b.ratio * 100}%`, background: b.color }}
                />
              </div>
              <span className="muted tnum" style={{ fontSize: 11.5, textAlign: "right" }}>
                {b.display}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** El tamaño del anillo, el mismo que usa `DonutChart` por defecto. */
const ANILLO = 132;

function CompositionCard({
  donutData,
  expenseMonthly,
  currency,
}: {
  donutData: DonutDatum[];
  /** El PRESUPUESTO mensual (`budget_items`), no el gasto real. El nombre viene del engine. */
  expenseMonthly: number;
  currency: string;
}) {
  const TITULO = "Presupuesto del mes por bloque";
  /* Taxonomía FIJA: los bloques de gasto son nueve y cada uno significa algo. Se muestran todos,
     en el orden canónico de `EXPENSE_NATURES`. Plegarlos en «Otras N» —como se hacía— tapaba justo
     lo que esta tarjeta viene a responder: en qué se va el dinero por bloque. Y que un bloque
     desaparezca porque este mes gastó poco hace imposible comparar dos meses. */
  const leyenda = filasLeyenda(donutData, { modo: "taxonomia" });
  const dinero = (v: number) => formatMoney(v, currency);

  return (
    <div className="card card-pad">
      {/* «Presupuesto», no «gastos». Esta tarjeta suma `budget_items` —lo PLANIFICADO del mes— y lo
          presentaba bajo un título de gasto: en la cuenta de demo eso son ₡1.726.097 presentados
          como si fueran los ₡1.167.030 que se llevan gastados. Hay un caso que fija el hecho
          (`tests/a11y/panel-composicion.spec.ts`) antes de que nadie vuelva a cambiar el rótulo
          por suposición. */}
      <ChartFrame
        titulo={TITULO}
        /* `alto` es el del ANILLO y no el del `ChartSkeleton`. El esqueleto (240) hace de hueco
           para el bloque entero —anillo y leyenda al lado—, mientras que `alto` mide solo el
           lienzo; igualarlos metería ~50 px de aire muerto bajo un anillo de 132, porque en modo
           taxonomía el alto de la tarjeta lo manda la leyenda de nueve filas, no el anillo. */
        alto={ANILLO}
        /* El lienzo mide el anillo y nada más. Sin esto el piso de `ALTO_MINIMO` (160) le metía
           28 px de aire muerto debajo, y el hueco anillo→leyenda salía de 50 px a 390 en vez de
           los 18 del `gap` de la fila. Una dona no tiene ejes ni tooltip anclado, que es para lo
           que ese piso existe. */
        ajustadoAlContenido
        estado={leyenda.filas.length === 0 ? "vacio" : "datos"}
        mensajeVacio="Agregá tu presupuesto en Mi Base Financiera."
        /* El total se dice en el nombre de la figura. Vivía solo en el centro del anillo, que es un
           `<div>` encima del SVG: un lector lo leía suelto, sin saber de qué gráfico era. */
        descripcion={describirDona({ titulo: TITULO, filas: leyenda.filas, formato: dinero })}
        tabla={tablaDona(leyenda, dinero, "Bloque")}
        disposicionLeyenda="lateral"
        leyenda={<LeyendaDona filas={leyenda.filas} ocultas={leyenda.ocultas} moneda={currency} />}
        acciones={
          <Link className="ghost-link" href="/mi-base-financiera">
            Detalle <Icon name="chev" width={2.2} />
          </Link>
        }
      >
        <DonutChart
          data={leyenda.filas.map((f) => ({ name: f.name, value: f.value, color: f.color }))}
          size={ANILLO}
          centerLabel={formatCompact(expenseMonthly, currency)}
          /* Naturaleza además del período: «al mes» decía cuándo pero no qué. El período lo pone
             el título, que está justo encima. */
          centerSub="presupuesto"
        />
      </ChartFrame>
    </div>
  );
}
