"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type ReactNode } from "react";

import { formatMovimiento } from "../../lib/importe-de-movimiento";
// Ruta directa y no el barrel del módulo: éste es un componente de cliente, y el barrel
// re-exporta servicios ("server-only").
import {
  assignCategoryAction,
  duplicateTransactionAction,
  editTransactionAction,
  removeTransactionAction,
} from "@/modules/financial-base/api/v2-actions";

import type { SobreAsignable } from "../../lib/flujo-transacciones-datos";
import type { PagosDeLaPantalla } from "../../lib/pagos-por-revisar-datos";
import {
  confirmacionDeBorrado,
  diasALaVista,
  direccionConBusqueda,
  filtroDeLaDireccion,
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
import { HojaV2, useAvisoV2 } from "./hoja-v2";
import { PagosV2 } from "./pagos-v2";
import { ContenidoDelMovimiento, RenglonQueSeDesliza } from "./renglon-que-se-desliza-v2";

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
  porRevisar,
  hoyISO,
  trasLosPagos,
}: {
  dias: DiaDeMovimientos[];
  filtros: FlujoTransaccionesV2["filtros"];
  vacio: FlujoTransaccionesV2["vacio"];
  moneda: string;
  sobres: SobreAsignable[];
  /** Las cuentas, para corregir de dónde salió un movimiento en su hoja. */
  cuentas?: { id: string; nombre: string }[];
  /** Los pagos que llegaron solos y esperan el sobre o el monto: van de primeros. */
  porRevisar: PagosDeLaPantalla;
  /** El día de hoy del usuario, `YYYY-MM-DD`. */
  hoyISO: string;
  /** Lo que va entre los pagos por guardar y los movimientos del mes. */
  trasLosPagos?: ReactNode;
}) {
  const router = useRouter();
  // La búsqueda que trae la paleta «Buscar o ir a…» (`?q=`, doc 22): la lista abre con ella.
  // Al volver con el atrás también trae `?filtro=`: la lista queda como se dejó (PR 3).
  const parametros = useSearchParams();
  const [texto, setTexto] = useState(parametros?.get("q") ?? "");
  const [filtro, setFiltro] = useState<FiltroDeMovimientos>(() =>
    filtroDeLaDireccion(parametros?.get("filtro")),
  );
  const [abierta, setAbierta] = useState<string | null>(null);
  const [paraSobre, setParaSobre] = useState<FilaDeMovimiento | null>(null);
  const [paraBorrar, setParaBorrar] = useState<FilaDeMovimiento | null>(null);
  const [paraEditar, setParaEditar] = useState<FilaDeMovimiento | null>(null);
  const [pendiente, iniciar] = useTransition();
  const [aviso, avisar] = useAvisoV2();

  // Si la píldora elegida desaparece (se asignó el último «sin sobre»), vuelve a «Todo».
  const filtroVigente = filtros.some((f) => f.id === filtro) ? filtro : "todo";
  const criterio = useMemo(() => ({ filtro: filtroVigente, texto }), [filtroVigente, texto]);
  // Lo que se busca y se filtra queda en la dirección, sin sumar entradas al historial.
  useEffect(() => {
    const destino = direccionConBusqueda(window.location.search, { texto, filtro: filtroVigente });
    if (destino !== window.location.search) {
      window.history.replaceState(window.history.state, "", window.location.pathname + destino);
    }
  }, [texto, filtroVigente]);
  const visibles = useMemo(
    () => diasALaVista(dias, criterio, (n) => formatMovimiento(n, moneda)),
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

      <PagosV2 {...porRevisar} lugar="transacciones" hoyISO={hoyISO} criterio={criterio} />
      {trasLosPagos}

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
                    <ContenidoDelMovimiento fila={f} />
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
