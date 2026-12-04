"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition, type PointerEvent } from "react";

import { formatMoney } from "@/lib/format";
// Ruta directa y no el barrel del módulo: éste es un componente de cliente, y el barrel
// re-exporta servicios ("server-only").
import {
  assignCategoryAction,
  removeTransactionAction,
} from "@/modules/financial-base/api/v2-actions";

import type { SobreAsignable } from "../../lib/flujo-transacciones-datos";
import {
  confirmacionDeBorrado,
  diasALaVista,
  sinCoincidencias,
  type DiaDeMovimientos,
  type FilaDeMovimiento,
  type FiltroDeMovimientos,
  type FlujoTransaccionesV2,
} from "../../lib/flujo-transacciones-v2";
import { GlifoV2 } from "./glifo-v2";
import { HojaV2, useAvisoV2 } from "./hoja-v2";

/** Lo que se corre un renglón para dejar ver «Sobre» y «Borrar»: 72 px cada uno, como el mockup. */
const CORRIDA = 144;

/**
 * El buscador, las píldoras y los movimientos por día de Flujo · Transacciones, con el marcado del
 * mockup. De cliente porque busca y filtra sin volver al servidor y porque los renglones se
 * deslizan; qué se ve y qué dice cada cosa lo decide `flujo-transacciones-v2.ts`.
 */
export function ListaDeMovimientosV2({
  dias,
  filtros,
  vacio,
  moneda,
  sobres,
}: {
  dias: DiaDeMovimientos[];
  filtros: FlujoTransaccionesV2["filtros"];
  vacio: FlujoTransaccionesV2["vacio"];
  moneda: string;
  sobres: SobreAsignable[];
}) {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [filtro, setFiltro] = useState<FiltroDeMovimientos>("todo");
  const [abierta, setAbierta] = useState<string | null>(null);
  const [paraSobre, setParaSobre] = useState<FilaDeMovimiento | null>(null);
  const [paraBorrar, setParaBorrar] = useState<FilaDeMovimiento | null>(null);
  const [pendiente, iniciar] = useTransition();
  const [aviso, avisar] = useAvisoV2();

  // Si la píldora elegida desaparece (se asignó el último «sin sobre»), vuelve a «Todo».
  const filtroVigente = filtros.some((f) => f.id === filtro) ? filtro : "todo";
  const criterio = useMemo(() => ({ filtro: filtroVigente, texto }), [filtroVigente, texto]);
  const visibles = useMemo(
    () => diasALaVista(dias, criterio, (n) => formatMoney(n, moneda, 0)),
    [dias, criterio, moneda],
  );

  const guardar = (
    fn: () => Promise<{ ok: boolean; message?: string }>,
    exito: string,
    alTerminar: () => void,
  ) =>
    iniciar(async () => {
      const res = await fn();
      avisar(
        res.ok ? exito : (res.message ?? "No se pudo guardar. Probá de nuevo."),
        res.ok ? "bien" : "mal",
      );
      if (res.ok) {
        alTerminar();
        setAbierta(null);
        router.refresh();
      }
    });

  // Los sobres que le caben al movimiento elegido, agrupados por frasco en el orden de la app.
  const grupos = useMemo(() => {
    if (!paraSobre) return [];
    const salida: { frasco: string | null; sobres: SobreAsignable[] }[] = [];
    for (const s of sobres) {
      if (s.para !== "ambos" && s.para !== paraSobre.tipo) continue;
      const ultimo = salida[salida.length - 1];
      if (ultimo && ultimo.frasco === s.frasco) ultimo.sobres.push(s);
      else salida.push({ frasco: s.frasco, sobres: [s] });
    }
    return salida;
  }, [paraSobre, sobres]);

  return (
    <>
      <div
        className="mk-r"
        data-buscador
        data-flujo-transacciones-v2
        style={{
          height: 48,
          borderRadius: 16,
          background: "var(--surface)",
          boxShadow: "var(--e1)",
          padding: "0 14px",
          flex: "none",
        }}
      >
        <svg className="mk-ic mk-tm" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <input
          type="search"
          enterKeyHint="search"
          aria-label="Buscar movimientos"
          placeholder="Buscar comercio, sobre o monto"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          style={{
            flex: 1,
            minWidth: 0,
            height: 44,
            border: 0,
            background: "none",
            font: "500 15px var(--font-manrope), Manrope, sans-serif",
            color: "var(--text)",
          }}
        />
      </div>

      <div className="mk-r" data-filtros style={{ flex: "none" }}>
        {filtros.map((f) => (
          <button
            type="button"
            key={f.id}
            className={f.id === filtroVigente ? "mk-pl mk-on" : "mk-pl"}
            aria-pressed={f.id === filtroVigente}
            onClick={() => setFiltro(f.id)}
          >
            {f.etiqueta}
          </button>
        ))}
      </div>

      {vacio ? (
        <div className="mk-card" data-sin-movimientos>
          <b>{vacio.titulo}</b>
          <span className="mk-note">{vacio.nota}</span>
        </div>
      ) : visibles.length === 0 ? (
        <div className="mk-card" data-sin-movimientos role="status">
          <span className="mk-note">{sinCoincidencias(criterio)}</span>
        </div>
      ) : null}

      {visibles.map((dia) => (
        <div key={dia.fecha} data-dia={dia.fecha} style={{ display: "contents" }}>
          <div className="mk-r mk-sp" style={{ marginTop: 4 }}>
            <h2 className="mk-ey" style={{ margin: 0 }}>
              {dia.rotulo}
            </h2>
            <span className="mk-mono">{dia.neto}</span>
          </div>
          <div className="mk-card" style={{ padding: "0 16px", overflow: "hidden" }}>
            <div className="mk-rows">
              {dia.filas.map((f) =>
                f.gestionable ? (
                  <RenglonQueSeDesliza
                    key={f.id}
                    fila={f}
                    abierta={abierta === f.id}
                    alAbrir={(abrir) => setAbierta(abrir ? f.id : null)}
                    alPedirSobre={() => setParaSobre(f)}
                    alPedirBorrar={() => setParaBorrar(f)}
                  />
                ) : (
                  <div className="mk-row" key={f.id} data-movimiento={f.id}>
                    <Contenido fila={f} />
                  </div>
                ),
              )}
            </div>
          </div>
        </div>
      ))}

      <HojaV2
        abierta={paraSobre !== null}
        titulo={paraSobre?.sinSobre ? "Asignar sobre" : "Cambiar de sobre"}
        alCerrar={() => setParaSobre(null)}
      >
        {paraSobre ? (
          <>
            <span className="mk-note">
              {paraSobre.titulo} · {paraSobre.monto}
            </span>
            {grupos.length === 0 ? (
              <span className="mk-note">No hay sobres para este tipo de movimiento.</span>
            ) : null}
            {grupos.map((g) => (
              <div className="mk-col" key={g.frasco ?? "sin-frasco"} data-frasco>
                {grupos.length > 1 && g.frasco ? <span className="mk-ey">{g.frasco}</span> : null}
                <div className="mk-r" style={{ flexWrap: "wrap" }}>
                  {g.sobres.map((s) => (
                    <button
                      type="button"
                      key={s.id}
                      className={s.id === paraSobre.sobreId ? "mk-pl mk-on" : "mk-pl"}
                      aria-pressed={s.id === paraSobre.sobreId}
                      disabled={pendiente || s.id === paraSobre.sobreId}
                      onClick={() =>
                        guardar(
                          () =>
                            assignCategoryAction({
                              transactionId: paraSobre.id,
                              categoryId: s.id,
                              type: paraSobre.tipo === "ingreso" ? "income" : "expense",
                            }),
                          `Quedó en ${s.nombre}`,
                          () => setParaSobre(null),
                        )
                      }
                    >
                      {s.nombre}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </>
        ) : null}
      </HojaV2>

      <HojaV2
        abierta={paraBorrar !== null}
        titulo="Borrar movimiento"
        alCerrar={() => setParaBorrar(null)}
      >
        {paraBorrar ? (
          <>
            <span className="mk-note">{confirmacionDeBorrado(paraBorrar)}</span>
            <button
              type="button"
              className="mk-btn mkv-borrar"
              disabled={pendiente}
              onClick={() =>
                guardar(
                  () => removeTransactionAction(paraBorrar.id),
                  "Movimiento borrado",
                  () => setParaBorrar(null),
                )
              }
            >
              Borrar
            </button>
            <button
              type="button"
              className="mk-btn mk-sec"
              disabled={pendiente}
              onClick={() => setParaBorrar(null)}
            >
              Cancelar
            </button>
          </>
        ) : null}
      </HojaV2>

      {aviso}
    </>
  );
}

/** Lo que lleva un renglón, con las clases del mockup: la burbuja, el texto y el importe. */
function Contenido({ fila }: { fila: FilaDeMovimiento }) {
  return (
    <>
      <span className={fila.sinSobre ? "mk-bub mk-warn" : fila.entra ? "mk-bub mk-pos" : "mk-bub"}>
        <GlifoV2 glifo={fila.glifo} />
      </span>
      <span className="mk-t">
        <b>{fila.titulo}</b>
        <span>{fila.detalle}</span>
      </span>
      <span className={fila.entra ? "mk-a mk-tp" : "mk-a"}>{fila.monto}</span>
    </>
  );
}

/**
 * Un renglón que se puede gestionar: deslizado a la izquierda deja ver «Sobre» y «Borrar», como en
 * el mockup. Tocarlo hace lo mismo que deslizarlo —así también se llega con teclado o con un
 * lector de pantalla—, salvo que le falte el sobre: ahí el toque lo asigna, como dice su renglón.
 */
function RenglonQueSeDesliza({
  fila,
  abierta,
  alAbrir,
  alPedirSobre,
  alPedirBorrar,
}: {
  fila: FilaDeMovimiento;
  abierta: boolean;
  alAbrir: (abrir: boolean) => void;
  alPedirSobre: () => void;
  alPedirBorrar: () => void;
}) {
  const gesto = useRef<{ x: number; y: number; desde: number; arrastra: boolean } | null>(null);
  const huboArrastre = useRef(false);
  const [corrido, setCorrido] = useState<number | null>(null);

  const alBajar = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    huboArrastre.current = false;
    gesto.current = {
      x: e.clientX,
      y: e.clientY,
      desde: abierta ? -CORRIDA : 0,
      arrastra: false,
    };
  };
  const alMover = (e: PointerEvent<HTMLButtonElement>) => {
    const g = gesto.current;
    if (!g) return;
    const dx = e.clientX - g.x;
    if (!g.arrastra) {
      // Un gesto es de costado cuando avanza más a lo ancho que a lo alto; si no, es la página.
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - g.y)) return;
      g.arrastra = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    setCorrido(Math.max(-CORRIDA, Math.min(0, g.desde + dx)));
  };
  const alSoltar = () => {
    const g = gesto.current;
    gesto.current = null;
    if (!g?.arrastra) return;
    huboArrastre.current = true;
    const fin = corrido ?? g.desde;
    setCorrido(null);
    // Se abre o se cierra con un tercio del recorrido: no hace falta arrastrar hasta el final.
    alAbrir(g.desde === 0 ? fin < -CORRIDA / 3 : fin < (-CORRIDA * 2) / 3);
  };

  const clases = [
    "mkv-desliza",
    abierta ? "mkv-abierta" : "",
    corrido !== null ? "mkv-arrastra" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={clases} data-movimiento={fila.id}>
      <button
        type="button"
        className="mk-row"
        aria-expanded={fila.sinSobre ? undefined : abierta}
        aria-haspopup={fila.sinSobre ? "dialog" : undefined}
        style={corrido !== null ? { transform: `translateX(${corrido}px)` } : undefined}
        onPointerDown={alBajar}
        onPointerMove={alMover}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
        onClick={(e) => {
          // El toque que cierra un arrastre no cuenta como toque. Con teclado (`detail` 0) no hay
          // arrastre posible: ese siempre cuenta.
          const fueArrastre = huboArrastre.current && e.detail !== 0;
          huboArrastre.current = false;
          if (fueArrastre) return;
          if (fila.sinSobre) alPedirSobre();
          else alAbrir(!abierta);
        }}
      >
        <Contenido fila={fila} />
      </button>
      <div className="mk-r mkv-acciones" inert={!abierta && corrido === null}>
        <button type="button" className="mkv-sobre" onClick={alPedirSobre}>
          Sobre
        </button>
        <button type="button" className="mkv-borrar" onClick={alPedirBorrar}>
          Borrar
        </button>
      </div>
    </div>
  );
}
