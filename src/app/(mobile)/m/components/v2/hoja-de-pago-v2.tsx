"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { currencySymbol } from "@/lib/format";
// Ruta directa y no el barrel: componente de cliente, y el barrel re-exporta servicios.
import {
  completarMontoAction,
  confirmIngestProposalAction,
  discardIngestProposalAction,
  mergeIngestProposalAction,
  sonDosPagosAction,
  unirAvisoConPagoAction,
  type MontoResult,
} from "@/modules/financial-base/api/v2-actions";
import { importeExacto } from "@/modules/financial-base/engine/por-revisar";

import {
  borradorDe,
  cargaDelPago,
  cuandoFue,
  sobresParaTocar,
  type BorradorDelPago,
  type DudaDelPago,
  type PagoPorRevisar,
  type SobreDelPago,
} from "../../lib/pagos-por-revisar-v2";
import { FechaV2 } from "../sistema/fecha-v2";
import { MontoV2 } from "../sistema/monto-v2";
import { CifraQueRuedaV2 } from "./cifra-que-rueda-v2";

const SIN_CONEXION = {
  guardar: "No pudimos guardarlo. Revisá la conexión y probá de nuevo: sigue acá.",
  unir: "No pudimos unirlos. Revisá la conexión y probá de nuevo: sigue acá.",
  quitar: "No pudimos quitarlo. Revisá la conexión y probá de nuevo: sigue acá.",
  contestar: "No pudimos guardar tu respuesta. Revisá la conexión y probá de nuevo.",
};
const EN_CURSO = {
  guardar: "Guardando…",
  unir: "Uniendo…",
  quitar: "Quitando…",
  contestar: "Guardando…",
};
const MONEDAS = ["CRC", "USD"];

type Haciendo = "guardar" | "unir" | "quitar" | "contestar" | null;

/**
 * Lo que lleva la hoja de un pago: cuánto, dónde, cuándo y cómo llegó; los sobres para tocar; y
 * «Guardar gasto». Un toque en el sobre y otro en guardar. Si hay una duda (podría ser el mismo que
 * otro que ya está), se contesta primero: los sobres y el botón recién aparecen después.
 *
 * Guarda con las acciones de siempre. Si algo falla, la hoja queda abierta con todo lo elegido.
 */
export function HojaDePagoV2({
  pago,
  sobres,
  hoyISO,
  contestadas,
  esperaMonto,
  alOcupar,
  alFallar,
  alContestar,
  alResolver,
  alSeguirCon,
}: {
  pago: PagoPorRevisar;
  sobres: SobreDelPago[];
  hoyISO: string;
  /** Las dudas que ya se contestaron con un «No», en este pago o en el otro. */
  contestadas: ReadonlySet<string>;
  /** Se acaba de unir a su aviso del banco, que trae el monto: todavía no llegó a la pantalla. */
  esperaMonto: boolean;
  /** Hay algo guardándose (o terminó). */
  alOcupar: (ocupada: boolean) => void;
  /** Algo falló: si la hoja ya se cerró, hay que decirlo afuera. */
  alFallar: (id: string, texto: string) => void;
  alContestar: (clave: string) => void;
  /** Quedó guardado, unido o quitado. */
  alResolver: (id: string, texto: string) => void;
  /** El aviso del banco se unió a este pago de Apple Pay, que todavía espera el sobre. */
  alSeguirCon: (avisoId: string, pagoId: string, texto: string) => void;
}) {
  const router = useRouter();
  const uid = useId();
  // Una sola acción a la vez. La llave es un `ref`: dos toques seguidos llegan antes de que React
  // vuelva a pintar el botón, y con un estado los dos pasarían.
  const ocupado = useRef(false);
  const [b, setB] = useState<BorradorDelPago>(() => borradorDe(pago));
  const cambiar = (parte: Partial<BorradorDelPago>) => {
    setError(null);
    setB((v) => ({ ...v, ...parte }));
  };
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [quitando, setQuitando] = useState(false);
  const [todos, setTodos] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** El monto quedó guardado pero el gasto no: se espera a que la pantalla traiga el pago al día. */
  const [montoGuardado, setMontoGuardado] = useState(esperaMonto);
  const actualizando = montoGuardado && pago.monto === null;

  // El monto pudo llegar mientras la hoja estaba abierta (lo trajo el banco, o se guardó recién).
  const [montoVisto, setMontoVisto] = useState(pago.monto);
  if (pago.monto !== montoVisto) {
    setMontoVisto(pago.monto);
    setB((v) => ({ ...v, monto: pago.monto ?? undefined, moneda: pago.moneda }));
  }

  const [haciendo, setHaciendo] = useState<Haciendo>(null);
  const fallo = (texto: string) => {
    setError(texto);
    alFallar(pago.id, texto);
  };
  const correr = async (
    que: Exclude<Haciendo, null>,
    accion: () => Promise<MontoResult>,
    alQuedar: () => void,
  ) => {
    if (ocupado.current) return;
    ocupado.current = true;
    alOcupar(true);
    setHaciendo(que);
    setError(null);
    try {
      const res = await accion();
      if (res.ok) {
        alQuedar();
        return;
      }
      if (res.guardado) {
        // La respuesta ya trae el pago con su monto y, si se parece a otro, con la pregunta.
        setMontoGuardado(true);
        fallo("Guardamos el monto, pero todavía no es un gasto. Revisá lo que falta y guardalo.");
        return;
      }
      fallo(res.message ?? SIN_CONEXION[que]);
      // Pudo cambiar en otro lado (el banco lo completó, otro teléfono lo guardó).
      router.refresh();
    } catch {
      // Sin conexión no se refresca: se perdería la pantalla.
      fallo(SIN_CONEXION[que]);
    } finally {
      ocupado.current = false;
      alOcupar(false);
      setHaciendo(null);
    }
  };

  const dudas = pago.dudas.filter((d) => !contestadas.has(d.clave));
  const duda = dudas[0];
  const esGasto = pago.tipo === "gasto";
  const { grupos, hayMas } = useMemo(
    () => sobresParaTocar(sobres, pago, todos),
    [sobres, pago, todos],
  );
  const sobre = sobres.find((s) => s.id === b.sobreId);

  // Lo que tenía el foco pudo irse (se contestó la duda, se volvió de «quitar»): vuelve a la hoja.
  const cuerpo = useRef<HTMLDivElement>(null);
  const tituloDeSobres = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (document.activeElement === document.body) cuerpo.current?.focus({ preventScroll: true });
  }, [duda?.clave, quitando]);

  const guardar = () => {
    const carga = cargaDelPago(pago, b, dudas.length);
    if (carga.que === "falta") {
      setError(carga.mensaje);
      return;
    }
    void correr(
      "guardar",
      () =>
        carga.que === "completar"
          ? completarMontoAction(pago.id, carga.monto, carga.moneda, carga.correcciones)
          : confirmIngestProposalAction(pago.id, carga.correcciones),
      () => {
        if (esGasto) window.dispatchEvent(new Event("ca:gasto-anotado"));
        alResolver(pago.id, sobre ? `Listo, quedó en ${sobre.nombre}` : "Listo, quedó guardado");
      },
    );
  };

  const esElMismo = ({ con }: DudaDelPago) => {
    if (con.tipo === "movimiento") {
      void correr(
        "unir",
        () => mergeIngestProposalAction(pago.id, con.movimientoId),
        () => alResolver(pago.id, "Listo, quedó un solo movimiento"),
      );
      return;
    }
    void correr(
      "unir",
      () => unirAvisoConPagoAction(con.avisoId, con.pagoId, con.estado),
      () => {
        if (con.estado === "registrado") alResolver(con.avisoId, "Listo, quedó un solo gasto");
        else {
          if (con.pagoId === pago.id) setMontoGuardado(true);
          alSeguirCon(con.avisoId, con.pagoId, "Listo, quedó un solo pago. Falta el sobre.");
        }
      },
    );
  };

  // Siempre montado: un lector de pantalla solo anuncia lo que cambia en una región que ya estaba.
  const enVoz = (
    <span className="mkv-oculto" role="status">
      {haciendo ? EN_CURSO[haciendo] : actualizando ? "Actualizando el monto…" : ""}
    </span>
  );

  /** «No»: por un pago de Apple Pay se recuerda en el servidor, y la pregunta se va cuando quedó
   *  guardado. Con un movimiento ya registrado vale por esta visita, igual que en la bandeja. */
  const noEsElMismo = ({ clave, con }: DudaDelPago) => {
    if (con.tipo === "movimiento") {
      setError(null);
      alContestar(clave);
      return;
    }
    void correr(
      "contestar",
      () => sonDosPagosAction(con.avisoId, con.pagoId, con.estado),
      () => alContestar(clave),
    );
  };

  if (quitando) {
    return (
      <div className="mk-col mkv-cuerpo" ref={cuerpo} tabIndex={-1} data-quitar>
        {enVoz}
        <p className="mk-sub">
          Vamos a quitar {pago.titulo}
          {pago.importe ? ` por ${pago.importe}` : ""} de la lista. No se registra{" "}
          {esGasto ? "ningún gasto" : "ningún ingreso"}.
        </p>
        <Problema texto={error} />
        <button
          type="button"
          className="mk-btn mkv-borrar"
          aria-busy={haciendo === "quitar"}
          onClick={() =>
            void correr(
              "quitar",
              () => discardIngestProposalAction(pago.id),
              () => alResolver(pago.id, "Quitado de la lista"),
            )
          }
        >
          {haciendo === "quitar" ? "Quitando…" : "Quitar de la lista"}
        </button>
        <button
          type="button"
          className="mk-btn mk-sec"
          onClick={() => {
            setError(null);
            setQuitando(false);
          }}
        >
          Volver
        </button>
      </div>
    );
  }

  const pideMonto = pago.monto === null || corrigiendo;
  const cuando = b.fecha === pago.fecha ? pago.cuando : cuandoFue(b.fecha, hoyISO);

  return (
    <div className="mk-col mkv-cuerpo" ref={cuerpo} tabIndex={-1} data-hoja-de-pago={pago.id}>
      {enVoz}
      <div className="mk-hero">
        {pago.monto !== null && b.monto !== undefined && !corrigiendo ? (
          <CifraQueRuedaV2 texto={importeExacto(b.monto, b.moneda)} />
        ) : null}
        <b className="mk-h2 mkv-partido">{b.comercio.trim() || pago.titulo}</b>
        <span className="mk-sub">{cuando}</span>
        <span className="mk-sub">
          Cómo llegó: {pago.llego}
          {pago.tarjeta ? `, ${pago.tarjeta}` : ""}
        </span>
        {pago.montoDudoso ? (
          <span className="mk-sub mkv-ojo">Revisá que el monto esté bien antes de guardarlo.</span>
        ) : null}
      </div>

      {duda ? (
        <div className="mk-col mkv-campos" role="group" aria-labelledby={`${uid}-duda`} data-duda>
          <h3 className="mk-h2" id={`${uid}-duda`}>
            ¿Es el mismo pago?
          </h3>
          <p className="mk-sub mkv-partido">{duda.pregunta}</p>
          <button
            type="button"
            className="mk-btn mkv-btn-44"
            aria-busy={haciendo === "unir"}
            onClick={() => esElMismo(duda)}
          >
            {haciendo === "unir" ? "Uniendo…" : "Sí, es el mismo"}
          </button>
          <button
            type="button"
            className="mk-btn mk-sec mkv-btn-44"
            aria-busy={haciendo === "contestar"}
            onClick={() => noEsElMismo(duda)}
          >
            {haciendo === "contestar" ? "Guardando…" : duda.no}
          </button>
        </div>
      ) : (
        <>
          <div className="mk-r mkv-enlaces">
            <button
              type="button"
              className="mk-lk mkv-enlace"
              aria-expanded={corrigiendo}
              disabled={haciendo !== null}
              onClick={() => setCorrigiendo((v) => !v)}
            >
              {corrigiendo ? "Listo" : "Corregir"}
            </button>
            <button
              type="button"
              className="mk-lk mkv-enlace"
              disabled={haciendo !== null}
              onClick={() => {
                setError(null);
                setQuitando(true);
              }}
            >
              {esGasto ? "No es un gasto mío" : "No es un ingreso mío"}
            </button>
          </div>

          {actualizando ? <span className="mk-note">Actualizando el monto…</span> : null}
          {pideMonto && !actualizando ? (
            <div className="mk-col mkv-campos" data-campos>
              <MontoV2
                key={`${pago.monto}`}
                etiqueta={esGasto ? "¿Cuánto pagaste?" : "¿Cuánto recibiste?"}
                moneda={b.moneda}
                valorInicial={b.monto === undefined ? "" : String(b.monto).replace(".", ",")}
                reglas={{ decimales: 2 }}
                alCambiar={(monto) => cambiar({ monto })}
              />
              <div className="mk-r" role="group" aria-label="Moneda">
                {[...new Set([pago.moneda, ...MONEDAS])].map((m) => (
                  <button
                    type="button"
                    key={m}
                    className={m === b.moneda ? "mk-pl mk-on" : "mk-pl"}
                    aria-pressed={m === b.moneda}
                    onClick={() => cambiar({ moneda: m })}
                  >
                    {m === "CRC" ? "₡ Colones" : m === "USD" ? "$ Dólares" : currencySymbol(m)}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {corrigiendo ? (
            <div className="mk-col mkv-campos">
              <label className="mk-fld">
                {esGasto ? "Comercio" : "De dónde vino"}
                <input
                  maxLength={160}
                  autoComplete="off"
                  value={b.comercio}
                  onChange={(e) => cambiar({ comercio: e.target.value })}
                />
              </label>
              <FechaV2 etiqueta="Fecha" valor={b.fecha} alCambiar={(fecha) => cambiar({ fecha })} />
              <label className="mk-fld">
                Nota
                <input
                  maxLength={280}
                  autoComplete="off"
                  value={b.nota}
                  onChange={(e) => cambiar({ nota: e.target.value })}
                />
              </label>
            </div>
          ) : null}

          <div className="mk-col mkv-sobres" role="group" aria-labelledby={`${uid}-sobre`}>
            <h3 className="mk-h2 mkv-foco" id={`${uid}-sobre`} ref={tituloDeSobres} tabIndex={-1}>
              ¿En qué sobre va?
            </h3>
            {grupos.length === 0 ? (
              <span className="mk-note">
                No pudimos cargar tus sobres. Cerrá esta ventana y volvé a entrar.
              </span>
            ) : null}
            {grupos.map((g) => (
              <div
                className="mk-col"
                key={g.titulo ?? "otros"}
                role="group"
                aria-label={g.titulo ?? "Otros"}
                data-frasco
              >
                {g.titulo ? <span className="mk-lb">{g.titulo}</span> : null}
                <div className="mk-r mkv-envuelve">
                  {g.sobres.map((s) => (
                    <button
                      type="button"
                      key={s.id}
                      className={s.id === b.sobreId ? "mk-pl mk-on" : "mk-pl"}
                      aria-pressed={s.id === b.sobreId}
                      onClick={() => cambiar({ sobreId: s.id })}
                    >
                      {s.nombre}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {hayMas ? (
              <button
                type="button"
                className="mk-lk mkv-enlace mkv-al-inicio"
                onClick={() => {
                  setTodos(true);
                  // El botón se va al tocarlo: el foco sigue en la lista que se acaba de abrir.
                  tituloDeSobres.current?.focus({ preventScroll: true });
                }}
              >
                Ver todos los sobres
              </button>
            ) : null}
          </div>

          <div className="mkv-pie-hoja">
            {pago.recordable ? (
              <div className="mk-r mk-sp">
                <span className="mk-sub" id={`${uid}-recordar`}>
                  Recordar este comercio
                </span>
                <button
                  type="button"
                  role="switch"
                  className={b.recordar ? "mk-sw" : "mk-sw mk-off"}
                  aria-checked={b.recordar}
                  aria-labelledby={`${uid}-recordar`}
                  onClick={() => cambiar({ recordar: !b.recordar })}
                />
              </div>
            ) : null}
            <Problema texto={error} />
            <button
              type="button"
              className="mk-btn"
              aria-busy={haciendo === "guardar"}
              // Si el monto nuevo no llegó (se cortó la conexión), el botón lo vuelve a pedir.
              onClick={actualizando ? () => router.refresh() : guardar}
            >
              {haciendo === "guardar"
                ? "Guardando…"
                : actualizando
                  ? "Actualizar"
                  : esGasto
                    ? "Guardar gasto"
                    : "Guardar ingreso"}
            </button>
          </div>
        </>
      )}
      {duda ? <Problema texto={error} /> : null}
    </div>
  );
}

/** Lo que falta o lo que falló, dicho donde se tocó. Siempre montado: así se anuncia al aparecer. */
function Problema({ texto }: { texto: string | null }) {
  return (
    <p className="mk-sub mkv-problema" role="alert">
      {texto}
    </p>
  );
}
