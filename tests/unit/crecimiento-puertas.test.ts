/**
 * D5 — las puertas de entrada a Crecimiento respetan el plan.
 *
 * #1106 cerró las acciones y las rutas en el servidor. Este archivo cuida las PUERTAS: los
 * lugares fuera de los paneles bloqueados desde donde una cuenta Essential podría llegar a
 * Crecimiento (el chat, el formulario de metas, el «+» del móvil, los asistentes de configuración).
 *
 * La guardia de importaciones es la que evita la regresión: una acción cerrada de wealth que se
 * importa desde un archivo nuevo falla acá, y quien la importe tiene que decir por qué esa
 * pantalla ya está detrás del plan.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, it, expect } from "vitest";

import {
  RESPUESTA_SIN_CRECIMIENTO,
  accionDeCrecimiento,
  herramientaDeCrecimiento,
  intentDeCrecimiento,
} from "@/lib/ai/crecimiento-chat";
import { deriveSetupProgress, defensaSteps, setupOverall } from "@/modules/setup/engine/progress";
import type { SetupSnapshot } from "@/modules/setup/types";

const ROOT = process.cwd();
const leer = (...p: string[]) => readFileSync(join(ROOT, ...p), "utf8");

// ── El chat ──────────────────────────────────────────────────────────────────

describe("el asesor sin Crecimiento", () => {
  it.each([
    "resumen_inversiones",
    "informe_inversion",
    "dca_mensual",
    "plan_independencia",
    "numero_seguridad",
    "numero_independencia",
    "numero_libertad",
  ])("la intención «%s» es de Crecimiento", (intent) => {
    expect(intentDeCrecimiento(intent)).toBe(true);
  });

  it("consulta_detalle solo es de Crecimiento para inversiones y dividendos", () => {
    expect(intentDeCrecimiento("consulta_detalle", { dominio: "inversiones" })).toBe(true);
    expect(intentDeCrecimiento("consulta_detalle", { dominio: "dividendos" })).toBe(true);
    expect(intentDeCrecimiento("consulta_detalle", { dominio: "gastos" })).toBe(false);
    expect(intentDeCrecimiento("consulta_detalle", { dominio: "deudas" })).toBe(false);
  });

  it("consulta_historial solo es de Crecimiento para patrimonio y portafolio", () => {
    expect(intentDeCrecimiento("consulta_historial", { metrica: "patrimonio" })).toBe(true);
    expect(intentDeCrecimiento("consulta_historial", { metrica: "portafolio" })).toBe(true);
    expect(intentDeCrecimiento("consulta_historial", { metrica: "gastos" })).toBe(false);
  });

  it("lo de todos los planes no se toca: gastos, presupuesto, metas, deudas", () => {
    for (const intent of ["consulta_transacciones", "resumen_gastos", "estado_metas", "deudas"]) {
      expect(intentDeCrecimiento(intent)).toBe(false);
    }
  });

  it("las herramientas de libertad y las consultas de inversiones quedan cerradas", () => {
    expect(herramientaDeCrecimiento("proyectar_libertad_financiera")).toBe(true);
    expect(herramientaDeCrecimiento("anios_para_libertad")).toBe(true);
    expect(herramientaDeCrecimiento("consultar_detalle", { dominio: "inversiones" })).toBe(true);
    expect(herramientaDeCrecimiento("consultar_historial", { metrica: "patrimonio" })).toBe(true);
    expect(herramientaDeCrecimiento("consultar_detalle", { dominio: "gastos" })).toBe(false);
  });

  it("solo el aporte mensual y la alerta de precio son acciones de Crecimiento", () => {
    expect(accionDeCrecimiento("set_dca")).toBe(true);
    expect(accionDeCrecimiento("create_price_alert")).toBe(true);
    expect(accionDeCrecimiento("create_transaction")).toBe(false);
    expect(accionDeCrecimiento("create_goal")).toBe(false);
  });

  it("la respuesta nombra el plan y lo que sí incluye, sin precio", () => {
    expect(RESPUESTA_SIN_CRECIMIENTO).toContain("plan Pro");
    expect(RESPUESTA_SIN_CRECIMIENTO).toContain("fondos de emergencia y de paz");
    expect(RESPUESTA_SIN_CRECIMIENTO).not.toMatch(/\$|₡|precio/);
  });

  it("la ruta del chat decide en el servidor, no solo en el prompt", () => {
    const ruta = leer("src/app/api/assistant/chat/route.ts");
    expect(ruta).toContain("tieneCrecimiento");
    expect(ruta).toContain("intentDeCrecimiento");
    expect(ruta).toContain("accionDeCrecimiento");
    expect(ruta).toContain("scopeSinCrecimiento");
    const orq = leer("src/lib/ai/orchestrator.ts");
    expect(orq).toContain("herramientaDeCrecimiento");
  });

  it("confirmar una tarjeta vieja de alerta o de aporte también se rechaza", () => {
    const acciones = leer("src/modules/assistant/api/actions.ts");
    for (const nombre of ["confirmPriceAlertAction", "confirmSetDcaAction"]) {
      const cuerpo = acciones.slice(acciones.indexOf(`export async function ${nombre}`));
      const hasta = cuerpo.indexOf("\nexport ", 10);
      expect(cuerpo.slice(0, hasta)).toContain("tieneCrecimiento()");
    }
  });
});

// ── La configuración ─────────────────────────────────────────────────────────

const VACIO: SetupSnapshot = {
  currency: "CRC",
  rates: { USD: 1, CRC: 500 },
  period: { year: 2026, month: 8 },
  incomes: [],
  incomeMonthly: 0,
  jars: [],
  sobres: [],
  budgetedMonthly: 0,
  debts: [],
  goals: [],
  emergency: null,
  peace: null,
  essentialMonthly: 0,
  policies: [],
  holdings: [],
  desiredLifestyle: null,
};

describe("la configuración sin Crecimiento", () => {
  it("no muestra el asistente de Crecimiento", () => {
    const ids = deriveSetupProgress(VACIO, false).map((p) => p.id);
    expect(ids).toEqual(["presupuesto", "control", "defensa"]);
  });

  it("con Crecimiento siguen los cuatro, como siempre", () => {
    expect(deriveSetupProgress(VACIO)).toHaveLength(4);
    expect(deriveSetupProgress(VACIO, true)).toHaveLength(4);
  });

  it("Defensa no pide seguros y no los nombra en su propósito", () => {
    expect(defensaSteps(VACIO, false).map((s) => s.id)).toEqual(["emergencia", "paz"]);
    const defensa = deriveSetupProgress(VACIO, false).find((p) => p.id === "defensa")!;
    expect(defensa.total).toBe(2);
    expect(defensa.purpose).not.toContain("seguro");
  });

  it("el total del hub cuenta solo lo que el plan incluye", () => {
    expect(setupOverall(deriveSetupProgress(VACIO, false)).total).toBe(3);
  });

  it("abrir el asistente de Crecimiento a mano muestra el bloqueo", () => {
    const web = leer("src/app/(dashboard)/configurar/[wizard]/page.tsx");
    expect(web).toContain('<PanelBloqueado panel="inversiones" />');
    const movil = leer("src/app/(mobile)/m/(app)/configurar/[wizard]/page.tsx");
    expect(movil).toContain('<MPanelBloqueado panel="inversiones" />');
    // Y Defensa llega sin el paso de seguros en las dos.
    expect(web).toContain("conSeguros={conCrecimiento}");
    expect(movil).toContain("conSeguros={conCrecimiento}");
  });
});

// ── Guardia de importaciones ─────────────────────────────────────────────────

/** Las acciones de wealth que siguen abiertas para todos los planes. */
const ABIERTAS = new Set(["setPeaceMonthsAction"]);

/**
 * Quién puede usar una acción cerrada de Crecimiento, y por qué esa pantalla ya respeta el plan.
 * Agregar una entrada acá es decir dónde está el bloqueo.
 */
const PERMITIDOS: Record<string, string> = {
  "src/app/(mobile)/m/(app)/inversiones/holding-detail.tsx": "dentro de /m/inversiones (bloqueado)",
  "src/app/(mobile)/m/(app)/inversiones/inversiones-forms.tsx": "dentro de /m/inversiones",
  "src/app/(mobile)/m/(app)/inversiones/inversiones-manager.tsx": "dentro de /m/inversiones",
  "src/app/(mobile)/m/(app)/libertad/define-lifestyle-sheet.tsx":
    "dentro de /m/libertad (bloqueado)",
  "src/app/(mobile)/m/(app)/metas/goal-form.tsx": "seguro con aviso y sin enviar (D5)",
  "src/app/(mobile)/m/(app)/proteccion/policy-form.tsx": "dentro de /m/proteccion (bloqueado)",
  "src/app/(mobile)/m/(app)/proteccion/proteccion-manager.tsx": "dentro de /m/proteccion",
  "src/app/(mobile)/m/components/home-add-launcher.tsx": "opciones ocultas sin el plan (D5)",
  "src/app/(mobile)/m/components/v2/ficha-con-polizas-v2.tsx": "solo la monta /m/proteccion",
  "src/app/(mobile)/m/components/v2/posicion-tocable-v2.tsx": "solo la monta /m/inversiones",
  "src/app/(mobile)/m/components/v2/estilo-de-vida-v2.tsx": "solo la monta /m/libertad (bloqueado)",
  "src/app/(mobile)/m/components/v2/pregunta-de-proteccion-v2.tsx": "solo la monta /m/proteccion",
  "src/app/(mobile)/m/lib/aporte-a-posicion.ts": "solo la nombra: arma la carga de la hoja",
  "src/app/(mobile)/m/lib/prima-de-poliza.ts": "solo la nombra: arma la carga de la hoja",
  "src/modules/assistant/api/actions.ts": "confirmSetDcaAction rechaza sin el plan (D5)",
  "src/modules/control/api/actions.ts": "addDefenseSeguroAction exige Crecimiento (D5)",
  "src/modules/control/components/control-actions.tsx": "seguro con aviso y sin enviar (D5)",
  "src/modules/setup/components/wizards/crecimiento-wizard.tsx":
    "la página muestra el bloqueo (D5)",
  "src/modules/setup/components/wizards/defensa-wizard.tsx": "sin paso de seguros (D5)",
  "src/modules/wealth/components/add-holding-wizard.tsx": "módulo wealth: paneles bloqueados",
  "src/modules/wealth/components/alert-manager.tsx": "módulo wealth",
  "src/modules/wealth/components/define-lifestyle-button.tsx": "módulo wealth",
  "src/modules/wealth/components/delete-button.tsx": "módulo wealth",
  "src/modules/wealth/components/fund-monitor.tsx": "módulo wealth",
  "src/modules/wealth/components/holding-detail-modal.tsx": "módulo wealth",
  "src/modules/wealth/components/portfolio-view.tsx": "módulo wealth",
  "src/modules/wealth/components/wealth-actions.tsx": "módulo wealth",
  "src/modules/wealth/engine/premium-payload.ts": "módulo wealth",
  "src/modules/wealth/index.ts": "barril del módulo",
};

function archivos(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...archivos(p));
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

function exportadas(path: string): string[] {
  return [...leer(path).matchAll(/export async function (\w+)/g)].map((m) => m[1]!);
}

describe("guardia de importaciones de Crecimiento", () => {
  const cerradas = [
    ...exportadas("src/modules/wealth/api/actions.ts"),
    ...exportadas("src/modules/wealth/api/monitor-actions.ts"),
  ].filter((n) => !ABIERTAS.has(n));

  it("hay acciones cerradas que vigilar", () => {
    expect(cerradas.length).toBeGreaterThan(30);
  });

  it("solo las usan pantallas que ya respetan el plan", () => {
    const fuera: string[] = [];
    for (const f of archivos("src")) {
      const rel = relative(ROOT, join(ROOT, f)).split("\\").join("/");
      if (rel.startsWith("src/modules/wealth/api/")) continue;
      const texto = leer(rel);
      const usadas = cerradas.filter((n) => new RegExp(`\\b${n}\\b`).test(texto));
      if (usadas.length > 0 && !(rel in PERMITIDOS)) fuera.push(`${rel}: ${usadas.join(", ")}`);
    }
    expect(fuera).toEqual([]);
  });
});
