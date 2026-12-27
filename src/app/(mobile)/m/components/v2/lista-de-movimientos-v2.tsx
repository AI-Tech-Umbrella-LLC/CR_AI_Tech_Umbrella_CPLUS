"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition, type PointerEvent } from "react";

import { formatMoney } from "@/lib/format";
import { vibrar } from "@/lib/capacitor/haptica";
// Ruta directa y no el barrel del módulo: éste es un componente de cliente, y el barrel
// re-exporta servicios ("server-only").
import {
  assignCategoryAction,
  duplicateTransactionAction,
  editTransactionAction,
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
import {
  cargaDeLaEdicion,
  huboCambios,
  type CambiosDeMovimiento,
} from "../../lib/edicion-de-movimiento";
import { GlifoV2 } from "./glifo-v2";
import { HojaV2, useAvisoV2 } from "./hoja-v2";

/** Lo que se corre un renglón para dejar ver «Sobre» y «Borrar»: 72 px cada uno, como el mockup. */
const CORRIDA = 144;

/**
 * Si soltar en `corrido` dejaría el renglón abierto: un tercio del recorrido para abrir, dos tercios
 * para cerrar uno abierto (no hace falta arrastrar hasta el final). Es el umbral que vibra al cruzarse.
 */
export function quedariaAbierto(desde: number, corrido: number): boolean {
  return desde === 0 ? corrido < -CORRIDA / 3 : corrido < (-CORRIDA * 2) / 3;
}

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
  cuentas = [],
}: {
  dias: DiaDeMovimientos[];
  filtros: FlujoTransaccionesV2["filtros"];
  vacio: FlujoTransaccionesV2["vacio"];
  moneda: string;
  sobres: SobreAsignable[];
  /** Las cuentas, para corregir de dónde salió un movimiento en su hoja. */
  cuentas?: { id: string; nombre: string }[];
}) {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [filtro, setFiltro] = useState<FiltroDeMovimientos>("todo");
  const [abierta, setAbierta] = useState<string | null>(null);
  const [paraSobre, setParaSobre] = useState<FilaDeMovimiento | null>(null);
  const [paraBorrar, setParaBorrar] = useState<FilaDeMovimiento | null>(null);
  const [paraEditar, setParaEditar] = useState<FilaDeMovimiento | null>(null);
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
                    alPedirEditar={() => setParaEditar(f)}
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
        abierta={paraEditar !== null}
        titulo="Movimiento"
        alCerrar={() => setParaEditar(null)}
      >
        {paraEditar?.edicion ? (
          <EdicionDelMovimiento
            key={paraEditar.id}
            fila={paraEditar}
            cuentas={cuentas}
            pendiente={pendiente}
            alGuardar={(cambios) => {
              const r = cargaDeLaEdicion(paraEditar.edicion!, cambios);
              if (!r.ok) {
                avisar(r.error, "mal");
                return;
              }
              guardar(
                () => editTransactionAction(paraEditar.id, r.carga),
                "Movimiento actualizado",
                () => setParaEditar(null),
              );
            }}
            alDuplicar={() =>
              guardar(
                () => duplicateTransactionAction(paraEditar.id),
                "Movimiento duplicado",
                () => setParaEditar(null),
              )
            }
            alPedirSobre={() => {
              const fila = paraEditar;
              setParaEditar(null);
              setParaSobre(fila);
            }}
            alPedirBorrar={() => {
              const fila = paraEditar;
              setParaEditar(null);
              setParaBorrar(fila);
            }}
          />
        ) : null}
      </HojaV2>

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
 * el mockup. Tocarlo abre la hoja del movimiento —corregir, cambiar de sobre, duplicar o borrar—,
 * así todo lo del deslizado también se alcanza con teclado o con un lector de pantalla. Si le
 * falta el sobre, el toque lo asigna, como dice su renglón.
 */
/** Exportado para la vitrina de movimiento (`/m/dev/movimiento`); la lista es su único uso real. */
export function RenglonQueSeDesliza({
  fila,
  abierta,
  alAbrir,
  alPedirSobre,
  alPedirBorrar,
  alPedirEditar,
}: {
  fila: FilaDeMovimiento;
  abierta: boolean;
  alAbrir: (abrir: boolean) => void;
  alPedirSobre: () => void;
  alPedirBorrar: () => void;
  alPedirEditar: () => void;
}) {
  const gesto = useRef<{
    x: number;
    y: number;
    desde: number;
    arrastra: boolean;
    /** De qué lado del umbral está el dedo: cruzarlo vibra una vez (doc 21). */
    abriria: boolean;
  } | null>(null);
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
      abriria: abierta,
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
    const nuevo = Math.max(-CORRIDA, Math.min(0, g.desde + dx));
    const abriria = quedariaAbierto(g.desde, nuevo);
    if (abriria !== g.abriria) {
      g.abriria = abriria;
      vibrar("seleccion");
    }
    setCorrido(nuevo);
  };
  const alSoltar = () => {
    const g = gesto.current;
    gesto.current = null;
    if (!g?.arrastra) return;
    huboArrastre.current = true;
    const fin = corrido ?? g.desde;
    setCorrido(null);
    // Se abre o se cierra con un tercio del recorrido: no hace falta arrastrar hasta el final.
    alAbrir(quedariaAbierto(g.desde, fin));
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
        aria-haspopup="dialog"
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
          // Corrido, el toque lo vuelve a su lugar. Si no, abre lo suyo: sin sobre, la hoja de
          // sobres (lo dice su renglón); con sobre, la hoja del movimiento para corregirlo.
          if (abierta) alAbrir(false);
          else if (fila.sinSobre) alPedirSobre();
          else alPedirEditar();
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

/**
 * La hoja de un movimiento: lo que se puede corregir sin ir a la pantalla anterior. Monto, fecha,
 * comercio, nota y cuenta; el tipo no cambia (como en la web). Debajo, cambiarlo de sobre,
 * duplicarlo o borrarlo, que también están en el deslizado.
 */
function EdicionDelMovimiento({
  fila,
  cuentas,
  pendiente,
  alGuardar,
  alDuplicar,
  alPedirSobre,
  alPedirBorrar,
}: {
  fila: FilaDeMovimiento;
  cuentas: { id: string; nombre: string }[];
  pendiente: boolean;
  alGuardar: (cambios: CambiosDeMovimiento) => void;
  alDuplicar: () => void;
  alPedirSobre: () => void;
  alPedirBorrar: () => void;
}) {
  const e = fila.edicion!;
  const [cambios, setCambios] = useState<CambiosDeMovimiento>({
    monto: String(e.monto).replace(".", ","),
    fecha: e.fecha,
    comercio: e.comercio,
    nota: e.nota,
    cuentaId: e.cuentaId,
  });
  const poner = (campo: keyof CambiosDeMovimiento, valor: string | null) =>
    setCambios((c) => ({ ...c, [campo]: valor }));
  const cambiado = huboCambios(e, cambios);

  return (
    <form
      className="mk-col"
      style={{ gap: 12 }}
      data-edicion-movimiento
      onSubmit={(ev) => {
        ev.preventDefault();
        if (cambiado) alGuardar(cambios);
      }}
    >
      <span className="mk-note">
        {e.tipo === "ingreso" ? "Ingreso" : "Gasto"} · {fila.detalle}
      </span>
      {e.llego ? <span className="mk-note">Cómo llegó: {e.llego}</span> : null}
      <label className="mk-fld">
        Monto ({e.moneda})
        <input
          inputMode="decimal"
          autoComplete="off"
          value={cambios.monto}
          onChange={(ev) => poner("monto", ev.target.value)}
          required
        />
      </label>
      <label className="mk-fld">
        Fecha
        <input
          type="date"
          value={cambios.fecha}
          onChange={(ev) => poner("fecha", ev.target.value)}
          required
        />
      </label>
      <label className="mk-fld">
        {e.tipo === "ingreso" ? "De dónde vino" : "Comercio"}
        <input
          maxLength={160}
          autoComplete="off"
          value={cambios.comercio}
          onChange={(ev) => poner("comercio", ev.target.value)}
        />
      </label>
      <label className="mk-fld">
        Nota
        <input
          maxLength={280}
          autoComplete="off"
          value={cambios.nota}
          onChange={(ev) => poner("nota", ev.target.value)}
        />
      </label>
      {cuentas.length > 1 ? (
        <div className="mk-col" data-cuentas style={{ gap: 6 }}>
          <span className="mk-ey">Cuenta</span>
          <div className="mk-r" style={{ flexWrap: "wrap" }}>
            {cuentas.map((c) => (
              <button
                type="button"
                key={c.id}
                className={c.id === cambios.cuentaId ? "mk-pl mk-on" : "mk-pl"}
                aria-pressed={c.id === cambios.cuentaId}
                onClick={() => poner("cuentaId", c.id)}
              >
                {c.nombre}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <button type="submit" className="mk-btn" disabled={pendiente || !cambiado}>
        Guardar cambios
      </button>
      <div className="mk-r" style={{ flexWrap: "wrap" }}>
        <button type="button" className="mk-pl" disabled={pendiente} onClick={alPedirSobre}>
          Cambiar de sobre
        </button>
        <button type="button" className="mk-pl" disabled={pendiente} onClick={alDuplicar}>
          Duplicar
        </button>
        <button
          type="button"
          className="mk-pl mkv-peligro"
          disabled={pendiente}
          onClick={alPedirBorrar}
        >
          Borrar
        </button>
      </div>
    </form>
  );
}
