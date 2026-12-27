"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { HelpTip } from "@/components/shared/help-tip";
import { formatDayMonthTiny, formatMoney } from "@/lib/format";
import {
  PreguntaDeApplePay,
  unidoConApplePay,
} from "@/modules/financial-base/components/v2/pregunta-apple-pay";
import {
  AYUDA_POR_REVISAR,
  importeExacto,
  losQueSiguen,
  ofreceLote,
  registrarSeleccion,
} from "@/modules/financial-base/engine/por-revisar";
import { origenDeLoPendiente } from "@/modules/financial-base/engine/origen-del-gasto";
import type { DuplicateHint } from "@/modules/financial-base/services/reconcile-service";
import {
  completarMontoAction,
  confirmIngestProposalAction,
  discardIngestProposalAction,
  mergeIngestProposalAction,
  unirAvisoConPagoAction,
  confirmIngestProposalsBatchAction,
  discardIngestProposalsBatchAction,
  assignCategoryAction,
  linkTransactionAction,
  markReviewedAction,
  type MontoResult,
} from "@/modules/financial-base/api/v2-actions";
import {
  categoryMatchesKind,
  type SelectableCategory,
} from "@/modules/financial-base/engine/classify";
import type {
  UnlinkedCandidate,
  EntityAlert,
} from "@/modules/financial-base/engine/reconciliation";
import type {
  PagoSinMontoView,
  PendingProposalView,
} from "@/modules/financial-base/services/ingest-proposals-view";
import { MContentCard, MSectionHeader, MChip, MEmptyState } from "../../components/content-kit";
import type { LinkableEntities } from "@/modules/financial-base/services/linkable-entities-service";
import type { Transaction } from "@/modules/financial-base/types";

import {
  BottomSheet,
  ConfirmDialog,
  useToast,
  TextField,
  MoneyField,
  DateField,
  SheetSelect,
  Toggle,
  CUR_OPTS,
} from "../../components/form-kit";
import { FaltaMonto } from "./falta-monto";
import type { ProposalOverrides } from "@/modules/financial-base/api/v2-actions";

/**
 * Bandeja "Por ordenar" de /m/transacciones — paridad con la web:
 *  · Falta el monto: pagos de Apple Wallet sin importe (escribirlo / no fue una compra).
 *  · Por revisar: lo que llegó por Apple Pay o por el correo del banco (elegir sobre y confirmar).
 *  · Por clasificar: movimientos sin sobre (asignar categoría).
 *  · Conciliar: movimientos sin vínculo (vincular a deuda/meta/inversión/póliza/alquiler)
 *    + alertas plan-vs-real por entidad.
 * "Marcar revisada" aparece en las filas cuyo movimiento está en pending_review.
 *
 * Consume EXACTAMENTE las Server Actions de la web (v2-actions); cero backend nuevo. Tras cada
 * acción hace router.refresh() (la página es force-dynamic) y muestra toast en español.
 */

const KIND_LABEL: Record<string, string> = {
  debt: "Deuda",
  goal: "Meta",
  holding: "Inversión",
  policy: "Póliza",
  rental: "Alquiler",
};

const ALERT_LABEL: Record<string, string> = {
  sin_movimiento: "Sin movimiento",
  parcial: "Parcial",
  excedido: "Excedido",
  cumplido: "Cumplido",
};

const SM_BTN: React.CSSProperties = { padding: "7px 11px", fontSize: 12.5 };

/**
 * Fila APILADA, no en línea. Medido a 375px con los comercios reales más largos, la fila
 * de una sola línea le dejaba al nombre 51px de los 176-182 que necesita: se leía el 28%
 * ("OPENAI *CHATGPT SU…", "PEQUENO MUND…"). Los dos botones se comían 173px y el importe
 * otros 60. Y esta es la acción MÁS frecuente de la app: aprobar algo sin poder leer qué
 * es no es un problema estético.
 *
 * Al apilar, el comercio ocupa el ancho completo (~303px a 375, ~248 a 320) y entra entero.
 * Las acciones siguen siendo botones visibles de ≥44px —no se esconden tras un gesto—,
 * solo que en su propia línea.
 */
const ROW: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 6,
  padding: "11px 0",
  borderTop: "1px solid var(--border)",
};
/** Nombre del comercio: ancho completo. La elipsis queda de red para casos absurdos. */
const TTL: React.CSSProperties = {
  fontWeight: 600,
  fontSize: 13.5,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};
/** Línea 2: fecha/tarjeta a la izquierda, importe a la derecha. */
const META: React.CSSProperties = {
  display: "flex",
  alignItems: "baseline",
  justifyContent: "space-between",
  gap: 10,
};
const AMT: React.CSSProperties = {
  fontSize: 13.5,
  fontWeight: 700,
  whiteSpace: "nowrap",
  flex: "none",
};
/** Línea 3: acciones. */
const ACTIONS: React.CSSProperties = { display: "flex", gap: 6, marginTop: 2 };

/** La casilla con el tamaño que se ve bien, dentro de un área que se toca cómoda (44 px). */
const CASILLA: React.CSSProperties = {
  width: 22,
  height: 22,
  flex: "none",
  margin: 0,
  accentColor: "var(--accent)",
};
const AREA_DE_CASILLA: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 10,
  minHeight: 44,
  minWidth: 44,
  fontSize: 13,
};

const FALTA_EL_SOBRE = "Elegí el sobre antes de confirmar.";

/** Etiqueta legible de un movimiento (comercio/descripción, con fallback). */
function txnLabel(t: Transaction): string {
  return t.merchantOrSource || t.description || "Movimiento";
}

/** dd mmm (es-MX) a partir de yyyy-mm-dd. */
function shortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return formatDayMonthTiny(d);
}

/** Pago de Apple Wallet con sobre elegido: se ofrece crear la regla del comercio. */
function ofreceRecordar(p: PendingProposalView, categoryId: string): boolean {
  return p.sourceKind === "apple_wallet" && Boolean(categoryId) && Boolean(p.merchant);
}

/** «Sí, es el mismo»: con un gasto que ya está, o con el pago de Apple Pay por el que se preguntó. */
function unir(id: string, con: DuplicateHint) {
  return con.duda
    ? unirAvisoConPagoAction(id, con.duda.pagoId, con.duda.estado)
    : mergeIngestProposalAction(id, con.transactionId);
}

export function RevisionInbox({
  sinMonto,
  proposals,
  uncategorized,
  categories,
  candidates,
  linkables,
  alerts,
}: {
  sinMonto: PagoSinMontoView[];
  proposals: PendingProposalView[];
  uncategorized: Transaction[];
  categories: SelectableCategory[];
  candidates: UnlinkedCandidate[];
  linkables: LinkableEntities;
  alerts: EntityAlert[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  // Ocultado optimista: la fila desaparece al resolverse, sin esperar al refresh.
  const [done, setDone] = useState<Set<string>>(new Set());
  const [ignorarDup, setIgnorarDup] = useState<Set<string>>(() => new Set());
  const [discard, setDiscard] = useState<PendingProposalView | null>(null);
  const [classify, setClassify] = useState<Transaction | null>(null);
  // Edición antes de confirmar: la promesa es «un toque, y si hay que corregir,
  // ahí mismo». El borrador vive en la hoja; confirmar sin abrirla sigue siendo
  // un solo toque.
  const [edit, setEdit] = useState<PendingProposalView | null>(null);
  const [draft, setDraft] = useState<{
    amount: number | undefined;
    currency: string;
    occurredOn: string;
    merchant: string;
    note: string;
    categoryId: string;
    /** «Recordar este comercio» (pagos de Apple Wallet). */
    recordar: boolean;
  } | null>(null);

  function abrirEdicion(p: PendingProposalView) {
    setEdit(p);
    setDraft({
      amount: p.amount,
      currency: p.currency,
      occurredOn: p.occurredOn,
      merchant: p.merchant ?? "",
      note: "",
      categoryId: sobres[p.id] ?? "",
      recordar: true,
    });
  }

  /** Solo lo que cambió viaja como override. */
  function overridesDe(p: PendingProposalView): ProposalOverrides {
    if (!draft) return {};
    const ov: ProposalOverrides = {};
    if (draft.amount !== undefined && draft.amount > 0 && draft.amount !== p.amount) {
      ov.amount = draft.amount;
    }
    if (draft.currency && draft.currency !== p.currency) ov.currency = draft.currency;
    if (draft.occurredOn && draft.occurredOn !== p.occurredOn) ov.occurredOn = draft.occurredOn;
    if (draft.merchant.trim() && draft.merchant.trim() !== (p.merchant ?? "")) {
      ov.merchant = draft.merchant.trim();
    }
    if (draft.note.trim()) ov.note = draft.note.trim();
    if (draft.categoryId) ov.categoryId = draft.categoryId;
    if (ofreceRecordar(p, draft.categoryId) && draft.recordar) ov.recordarComercio = true;
    return ov;
  }
  /** Pago sin monto que se está guardando: solo su botón dice «Guardando…». */
  const [guardandoId, setGuardandoId] = useState<string | null>(null);
  function guardarMonto(id: string, monto: number, moneda: string) {
    setGuardandoId(id);
    run(
      () => completarMontoAction(id, monto, moneda).finally(() => setGuardandoId(null)),
      "Listo, gasto guardado",
      id,
      "No pudimos guardar el monto. Probá de nuevo.",
    );
  }
  const [link, setLink] = useState<UnlinkedCandidate | null>(null);

  // Lote: filtro por fecha + selección múltiple (cargar un mes de historial de un toque).
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [sel, setSel] = useState<Set<string>>(() => new Set());
  /** El sobre elegido en cada fila, a la vista antes de confirmar. */
  const [sobres, setSobres] = useState<Record<string, string>>({});
  const todasProposals = proposals.filter((p) => !done.has(p.id));
  // Con pocos pagos no hay fechas ni casillas, así que tampoco filtran ni quedan marcados.
  const conLote = ofreceLote(todasProposals.length);
  const visibleProposals = todasProposals.filter(
    (p) => !conLote || ((!desde || p.occurredOn >= desde) && (!hasta || p.occurredOn <= hasta)),
  );
  const seleccionadas = conLote ? visibleProposals.filter((p) => sel.has(p.id)) : [];
  const seleccionables = visibleProposals.filter(
    (p) => !p.possibleDuplicate || ignorarDup.has(p.id),
  );
  const todosMarcados = seleccionables.length > 0 && seleccionables.every((p) => sel.has(p.id));
  function lote(
    fn: (ids: string[]) => Promise<{ hechas: number; fallidas: number; hechos: string[] }>,
    verbo: string,
  ) {
    const ids = seleccionadas.map((p) => p.id);
    if (ids.length === 0) return;
    startTransition(async () => {
      try {
        const r = await fn(ids);
        if (r.hechas > 0) {
          // Solo se ocultan los que quedaron: uno que falló sigue en la lista.
          setDone((prev) => new Set([...prev, ...r.hechos]));
          setSel(new Set());
          toast.show(`${r.hechas} ${verbo}${losQueSiguen(r.fallidas)}`, "success");
          router.refresh();
        } else {
          toast.show("No pudimos completar los pagos marcados. Probá de nuevo.", "error");
        }
      } catch {
        toast.show("No pudimos completar los pagos marcados. Revisá la conexión.", "error");
      }
    });
  }
  /** El sobre de la fila. Recordar el comercio se ofrece, a la vista, en «Editar». */
  function conSuSobre(p: PendingProposalView): ProposalOverrides | undefined {
    const categoryId = sobres[p.id];
    return categoryId ? { categoryId } : undefined;
  }
  function confirmarFila(p: PendingProposalView) {
    const datos = conSuSobre(p);
    // Sin sobre no se registra a ciegas: el selector está arriba de los botones.
    if (!datos) {
      toast.show(FALTA_EL_SOBRE, "info");
      return;
    }
    run(() => confirmIngestProposalAction(p.id, datos), "Movimiento confirmado", p.id);
  }
  const visibleSinMonto = sinMonto.filter((p) => !done.has(p.id));
  const visibleUncat = uncategorized.filter((t) => !done.has(t.id));
  const visibleCandidates = candidates.filter((c) => !done.has(c.transaction.id)).slice(0, 6);
  // Solo las accionables (lo cumplido no requiere atención).
  const visibleAlerts = alerts.filter((a) => a.status !== "cumplido");

  const totalPendiente =
    visibleSinMonto.length + todasProposals.length + visibleUncat.length + visibleCandidates.length;

  /** Ejecuta una acción, oculta la fila si sale bien y refresca. Toast en español. */
  function run(
    fn: () => Promise<MontoResult>,
    okMsg: string,
    hideId?: string,
    errorMsg = "No pudimos completar la acción.",
  ) {
    startTransition(async () => {
      try {
        const res = await fn();
        if (res.ok) {
          if (hideId) setDone((prev) => new Set(prev).add(hideId));
          toast.show(okMsg, "success");
          router.refresh();
        } else {
          toast.show(res.message ?? errorMsg, res.guardado ? "info" : "error");
          // Un pago sin monto pudo completarlo el banco, o quedar en «Por revisar».
          if (hideId && sinMonto.some((p) => p.id === hideId)) router.refresh();
        }
      } catch {
        toast.show(errorMsg, "error");
      }
    });
  }

  // Nada pendiente y sin alertas → estado vacío celebratorio (no una nota seca).
  if (totalPendiente === 0 && visibleAlerts.length === 0) {
    return (
      <div style={{ marginBottom: 16 }}>
        <MSectionHeader title="Por ordenar" />
        <MEmptyState
          icon="goal"
          title="Todo conciliado"
          description="No te queda nada por revisar, clasificar ni vincular. Cuando llegue algo, aparecerá aquí."
        />
      </div>
    );
  }

  return (
    <div style={{ marginBottom: 16 }}>
      <MSectionHeader
        title="Por ordenar"
        action={totalPendiente > 0 ? <MChip tone="warning">{totalPendiente}</MChip> : undefined}
      />

      {/* ── Falta el monto: pagos de Apple Wallet sin importe ───────────── */}
      {visibleSinMonto.length > 0 && (
        <FaltaMonto
          pagos={visibleSinMonto}
          pending={pending}
          guardandoId={guardandoId}
          onGuardar={guardarMonto}
          onDescartar={(id) =>
            run(
              () => discardIngestProposalAction(id),
              "Aviso quitado",
              id,
              "No pudimos quitar el aviso. Probá de nuevo.",
            )
          }
        />
      )}

      {/* ── Por revisar: propuestas de ingesta ─────────────────────────── */}
      {todasProposals.length > 0 && (
        <Block title="Por revisar" n={todasProposals.length} ayuda={AYUDA_POR_REVISAR}>
          {/* Lote: fechas + todos + registrar/descartar la selección. */}
          {conLote ? (
            <div style={{ display: "grid", gap: 8, margin: "8px 0 4px" }}>
              <div className="m-fechas">
                <label>
                  <DateField name="desde" label="Del" value={desde} onChange={setDesde} />
                </label>
                <label>
                  <DateField name="hasta" label="Al" value={hasta} onChange={setHasta} />
                </label>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <label style={AREA_DE_CASILLA}>
                  <input
                    type="checkbox"
                    style={CASILLA}
                    checked={todosMarcados}
                    disabled={pending || seleccionables.length === 0}
                    onChange={(e) =>
                      setSel(
                        e.target.checked ? new Set(seleccionables.map((p) => p.id)) : new Set(),
                      )
                    }
                  />
                  Todos ({visibleProposals.length})
                </label>
                {seleccionadas.length > 0 ? (
                  <>
                    <button
                      type="button"
                      className="m-btn m-btn-primary"
                      style={SM_BTN}
                      disabled={pending}
                      onClick={() =>
                        lote(
                          (ids) =>
                            registrarSeleccion(
                              ids,
                              (id) => {
                                const p = seleccionadas.find((x) => x.id === id);
                                return p && conSuSobre(p);
                              },
                              confirmIngestProposalAction,
                              confirmIngestProposalsBatchAction,
                            ),
                          "registrados",
                        )
                      }
                    >
                      Registrar {seleccionadas.length}
                    </button>
                    <button
                      type="button"
                      className="m-btn m-btn-secondary"
                      style={SM_BTN}
                      disabled={pending}
                      onClick={() =>
                        lote(async (ids) => {
                          const r = await discardIngestProposalsBatchAction(ids);
                          return { ...r, hechos: r.fallidas === 0 ? ids : [] };
                        }, "descartados")
                      }
                    >
                      Descartar {seleccionadas.length}
                    </button>
                  </>
                ) : null}
              </div>
              {visibleProposals.length === 0 ? (
                <div className="muted" style={{ fontSize: 12 }}>
                  Nada entre esas fechas. Borrá el filtro para ver el resto.
                </div>
              ) : null}
            </div>
          ) : null}
          {visibleProposals.map((p) => (
            <div key={p.id} style={ROW}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {conLote ? (
                  <label style={AREA_DE_CASILLA}>
                    <input
                      type="checkbox"
                      style={CASILLA}
                      aria-label={`Seleccionar ${p.merchant ?? "movimiento"}`}
                      checked={sel.has(p.id)}
                      disabled={pending}
                      onChange={(e) =>
                        setSel((prev) => {
                          const next = new Set(prev);
                          if (e.target.checked) next.add(p.id);
                          else next.delete(p.id);
                          return next;
                        })
                      }
                    />
                  </label>
                ) : null}
                <div style={{ ...TTL, flex: 1 }}>{p.merchant || "Movimiento"}</div>
              </div>
              <div style={META}>
                <span
                  className="muted"
                  style={{
                    fontSize: 11.5,
                    minWidth: 0,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {shortDate(p.occurredOn)}
                  {p.cardLabel ? ` · ${p.cardLabel}` : ""}
                </span>
                <span className={`mono ${p.kind === "ingreso" ? "pos" : "neg"}`} style={AMT}>
                  {importeExacto(p.amount, p.currency)}
                </span>
              </div>
              <div className="muted" style={{ fontSize: 11.5 }}>
                {origenDeLoPendiente(p.sourceKind, p.bankCode)}
              </div>
              {p.possibleDuplicate && !ignorarDup.has(p.id) ? (
                <div
                  role="note"
                  style={{
                    fontSize: 12,
                    lineHeight: 1.45,
                    padding: "8px 10px",
                    borderRadius: 10,
                    background: "var(--warn-soft, rgba(190,140,40,.12))",
                    margin: "6px 0",
                  }}
                >
                  {p.possibleDuplicate.duda ? (
                    <PreguntaDeApplePay pago={p.possibleDuplicate} />
                  ) : (
                    <>
                      Parece el mismo que{" "}
                      <strong>
                        {p.possibleDuplicate.description} ·{" "}
                        {importeExacto(p.possibleDuplicate.amount, p.possibleDuplicate.currency)} ·{" "}
                        {shortDate(p.possibleDuplicate.occurredOn)}
                      </strong>{" "}
                      que ya registraste.
                    </>
                  )}
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <button
                      type="button"
                      className="m-btn m-btn-primary"
                      style={SM_BTN}
                      disabled={pending}
                      onClick={() =>
                        run(
                          () => unir(p.id, p.possibleDuplicate!),
                          p.possibleDuplicate?.duda
                            ? unidoConApplePay(p.possibleDuplicate)
                            : "Unido: un solo movimiento",
                          // Si después descartan ese pago, el aviso vuelve: que se pueda ver.
                          p.possibleDuplicate?.duda ? undefined : p.id,
                        )
                      }
                    >
                      Sí, es el mismo
                    </button>
                    <button
                      type="button"
                      className="m-btn m-btn-secondary"
                      style={SM_BTN}
                      disabled={pending}
                      onClick={() => setIgnorarDup((prev) => new Set(prev).add(p.id))}
                    >
                      {p.possibleDuplicate.duda ? "No, son dos" : "No, es otro"}
                    </button>
                  </div>
                </div>
              ) : null}
              <div className="m-fila-sobre">
                <SheetSelect
                  name={`sobre-${p.id}`}
                  label="Sobre"
                  value={sobres[p.id]}
                  onChange={(v) => setSobres((prev) => ({ ...prev, [p.id]: v }))}
                  options={categories
                    .filter((c) => categoryMatchesKind(c.categoryType, p.kind))
                    .map((c) => ({ value: c.id, label: c.name }))}
                  placeholder="Elegí el sobre"
                  sheetTitle="Sobre"
                />
              </div>
              <div style={ACTIONS}>
                <button
                  type="button"
                  className="m-btn m-btn-primary"
                  style={SM_BTN}
                  disabled={pending}
                  onClick={() => confirmarFila(p)}
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  className="m-btn m-btn-secondary"
                  style={SM_BTN}
                  disabled={pending}
                  onClick={() => abrirEdicion(p)}
                >
                  Editar
                </button>
                <button
                  type="button"
                  className="m-btn m-btn-secondary"
                  style={SM_BTN}
                  disabled={pending}
                  onClick={() => setDiscard(p)}
                >
                  Descartar
                </button>
              </div>
            </div>
          ))}
        </Block>
      )}

      {/* ── Por clasificar: movimientos sin sobre ──────────────────────── */}
      {visibleUncat.length > 0 && (
        <Block
          title="Por clasificar"
          n={visibleUncat.length}
          hint="Movimientos sin sobre. Asígnales una categoría."
        >
          {visibleUncat.map((t) => (
            <div key={t.id} style={ROW}>
              <div style={TTL}>{txnLabel(t)}</div>
              <div style={META}>
                <span className="muted" style={{ fontSize: 11.5 }}>
                  {shortDate(t.occurredOn)}
                </span>
                <span className={`mono ${t.kind === "ingreso" ? "pos" : "neg"}`} style={AMT}>
                  {formatMoney(t.amount, t.currency)}
                </span>
              </div>
              <div style={ACTIONS}>
                <button
                  type="button"
                  className="m-btn m-btn-primary"
                  style={SM_BTN}
                  disabled={pending}
                  onClick={() => setClassify(t)}
                >
                  Clasificar
                </button>
                {t.status === "pending_review" && (
                  <button
                    type="button"
                    className="m-btn m-btn-secondary"
                    style={SM_BTN}
                    disabled={pending}
                    onClick={() => run(() => markReviewedAction(t.id), "Marcada revisada")}
                  >
                    Revisada
                  </button>
                )}
              </div>
            </div>
          ))}
        </Block>
      )}

      {/* ── Conciliar: sin vincular + alertas plan-vs-real ─────────────── */}
      {(visibleCandidates.length > 0 || visibleAlerts.length > 0) && (
        <Block
          title="Conciliar"
          n={visibleCandidates.length}
          hint="Movimientos que parecen de una deuda, meta o inversión."
        >
          {visibleCandidates.map((c) => (
            <div key={c.transaction.id} style={ROW}>
              <div style={TTL}>{txnLabel(c.transaction)}</div>
              <div style={META}>
                <span
                  className="muted"
                  style={{
                    fontSize: 11.5,
                    minWidth: 0,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {shortDate(c.transaction.occurredOn)} · sugerido:{" "}
                  {KIND_LABEL[c.suggestedKind] ?? c.suggestedKind}
                </span>
                <span
                  className={`mono ${c.transaction.kind === "ingreso" ? "pos" : "neg"}`}
                  style={AMT}
                >
                  {formatMoney(c.transaction.amount, c.transaction.currency)}
                </span>
              </div>
              <div style={ACTIONS}>
                <button
                  type="button"
                  className="m-btn m-btn-primary"
                  style={SM_BTN}
                  disabled={pending}
                  onClick={() => setLink(c)}
                >
                  Vincular
                </button>
                {c.transaction.status === "pending_review" && (
                  <button
                    type="button"
                    className="m-btn m-btn-secondary"
                    style={SM_BTN}
                    disabled={pending}
                    onClick={() =>
                      run(() => markReviewedAction(c.transaction.id), "Marcada revisada")
                    }
                  >
                    Revisada
                  </button>
                )}
              </div>
            </div>
          ))}

          {visibleAlerts.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <div className="muted" style={{ fontSize: 11.5, marginBottom: 2 }}>
                Plan vs. real de tus entidades
              </div>
              {visibleAlerts.map((a) => (
                <div key={`${a.sourceKind}:${a.sourceId}`} style={ROW}>
                  <div style={TTL}>{a.name}</div>
                  <div style={META}>
                    <span
                      className="muted"
                      style={{
                        fontSize: 11.5,
                        minWidth: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      Plan {formatMoney(a.planned, a.currency)} · real{" "}
                      {formatMoney(a.real, a.currency)}
                    </span>
                    <span
                      className={`m-chip ${a.status === "excedido" ? "neg" : ""}`}
                      style={{ fontSize: 11, whiteSpace: "nowrap", flex: "none" }}
                    >
                      {ALERT_LABEL[a.status] ?? a.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Block>
      )}

      {/* Descartar propuesta (confirmación) */}
      <ConfirmDialog
        open={discard !== null}
        title="¿Descartar este pago?"
        message={
          discard
            ? `Se descartará "${discard.merchant || "el movimiento"}" por ${importeExacto(discard.amount, discard.currency)}. No se creará ninguna transacción.`
            : undefined
        }
        confirmLabel="Descartar"
        cancelLabel="Cancelar"
        pending={pending}
        onCancel={() => setDiscard(null)}
        onConfirm={() => {
          const p = discard;
          setDiscard(null);
          if (p) run(() => discardIngestProposalAction(p.id), "Pago descartado", p.id);
        }}
      />

      {/* Corregir antes de confirmar: monto, moneda, fecha, comercio, nota y sobre. */}
      <BottomSheet
        open={edit !== null}
        title="Revisar antes de confirmar"
        onClose={() => {
          setEdit(null);
          setDraft(null);
        }}
      >
        {edit && draft && (
          <div style={{ display: "grid", gap: 10 }}>
            <div className="muted" style={{ fontSize: 13 }}>
              Como llegó: {edit.merchant || "Movimiento"} ·{" "}
              {importeExacto(edit.amount, edit.currency)} · {shortDate(edit.occurredOn)}
              {edit.cardLabel ? ` · ${edit.cardLabel}` : ""}
            </div>
            <MoneyField
              name="amount"
              label="Monto"
              value={draft.amount}
              onChange={(v) => setDraft({ ...draft, amount: v })}
              currency={draft.currency}
            />
            <SheetSelect
              name="currency"
              label="Moneda"
              value={draft.currency}
              onChange={(v) => setDraft({ ...draft, currency: v })}
              options={CUR_OPTS}
              sheetTitle="Moneda"
            />
            <DateField
              name="occurredOn"
              label="Fecha"
              value={draft.occurredOn}
              onChange={(v) => setDraft({ ...draft, occurredOn: v })}
            />
            <TextField
              name="merchant"
              label="Comercio"
              value={draft.merchant}
              onChange={(v) => setDraft({ ...draft, merchant: v })}
              maxLength={160}
            />
            <TextField
              name="note"
              label="Nota"
              value={draft.note}
              onChange={(v) => setDraft({ ...draft, note: v })}
              placeholder="Opcional"
              maxLength={280}
            />
            <SheetSelect
              name="categoryId"
              label="Sobre"
              value={draft.categoryId || undefined}
              onChange={(v) => setDraft({ ...draft, categoryId: v })}
              options={categories
                .filter((c) => categoryMatchesKind(c.categoryType, edit.kind))
                .map((c) => ({ value: c.id, label: c.name }))}
              placeholder="Elegí el sobre"
              sheetTitle="Sobre"
            />
            {ofreceRecordar(edit, draft.categoryId) ? (
              <Toggle
                name="recordar"
                label="Recordar este comercio"
                hint="La próxima vez ya sabemos a qué sobre va."
                value={draft.recordar}
                onChange={(v) => setDraft({ ...draft, recordar: v })}
              />
            ) : null}
            <button
              type="button"
              className="m-btn m-btn-primary m-btn-block"
              disabled={pending}
              onClick={() => {
                const p = edit;
                if (!draft.categoryId) {
                  toast.show(FALTA_EL_SOBRE, "info");
                  return;
                }
                const ov = overridesDe(p);
                setEdit(null);
                setDraft(null);
                run(
                  () => confirmIngestProposalAction(p.id, Object.keys(ov).length ? ov : undefined),
                  "Movimiento confirmado",
                  p.id,
                );
              }}
            >
              Confirmar con estos datos
            </button>
          </div>
        )}
      </BottomSheet>

      {/* Asignar sobre (categoría) */}
      <BottomSheet open={classify !== null} title="Asignar sobre" onClose={() => setClassify(null)}>
        {classify && (
          <div style={{ display: "grid", gap: 10 }}>
            <div className="muted" style={{ fontSize: 13 }}>
              {txnLabel(classify)} · {formatMoney(classify.amount, classify.currency)}
            </div>
            {categories
              .filter((c) =>
                categoryMatchesKind(
                  c.categoryType,
                  classify.kind === "ingreso" ? "ingreso" : "gasto",
                ),
              )
              .map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="m-btn m-btn-block m-btn-secondary"
                  style={{ justifyContent: "flex-start" }}
                  disabled={pending}
                  onClick={() => {
                    const t = classify;
                    setClassify(null);
                    run(
                      () => assignCategoryAction({ transactionId: t.id, categoryId: c.id }),
                      "Sobre asignado",
                      t.id,
                    );
                  }}
                >
                  {c.name}
                </button>
              ))}
          </div>
        )}
      </BottomSheet>

      {/* Vincular a entidad */}
      <BottomSheet open={link !== null} title="Vincular movimiento" onClose={() => setLink(null)}>
        {link && (
          <div style={{ display: "grid", gap: 10 }}>
            <div className="muted" style={{ fontSize: 13 }}>
              {txnLabel(link.transaction)} ·{" "}
              {formatMoney(link.transaction.amount, link.transaction.currency)} · sugerido:{" "}
              {KIND_LABEL[link.suggestedKind] ?? link.suggestedKind}
            </div>
            {linkables[link.suggestedKind].length === 0 ? (
              <div className="muted" style={{ fontSize: 13 }}>
                Todavía no tienes {(KIND_LABEL[link.suggestedKind] ?? "entidades").toLowerCase()}s
                para vincular.
              </div>
            ) : (
              linkables[link.suggestedKind].map((e) => (
                <button
                  key={e.id}
                  type="button"
                  className="m-btn m-btn-block m-btn-secondary"
                  style={{ justifyContent: "flex-start" }}
                  disabled={pending}
                  onClick={() => {
                    const c = link;
                    setLink(null);
                    run(
                      () =>
                        linkTransactionAction({
                          transactionId: c.transaction.id,
                          linkedKind: c.suggestedKind,
                          linkedId: e.id,
                        }),
                      "Movimiento vinculado",
                      c.transaction.id,
                    );
                  }}
                >
                  {e.name}
                </button>
              ))
            )}
          </div>
        )}
      </BottomSheet>
    </div>
  );
}

function Block({
  title,
  n,
  hint,
  ayuda,
  children,
}: {
  title: string;
  n: number;
  hint?: string;
  /** El detalle, detrás del «?». */
  ayuda?: string;
  children: React.ReactNode;
}) {
  return (
    <MContentCard style={{ marginBottom: 12 }}>
      <div className="between">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontWeight: 700, fontSize: 14 }}>{title}</span>
          {ayuda ? <HelpTip text={ayuda} label={`Qué es «${title}»`} /> : null}
        </div>
        {n > 0 ? <MChip tone="warning">{n}</MChip> : null}
      </div>
      {hint ? (
        <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
          {hint}
        </div>
      ) : null}
      {children}
    </MContentCard>
  );
}
