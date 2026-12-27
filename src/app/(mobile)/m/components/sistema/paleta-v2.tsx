"use client";

import "../../sistema-v2.css";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { filtrar } from "@/lib/command-palette/filter";
import type { ItemPaleta } from "@/lib/command-palette/items";
import {
  RUTA_REGISTRAR,
  construirItemsV2,
  itemBuscarMovimientos,
} from "@/lib/command-palette/items-v2";

import { EVENTO_REGISTRAR } from "../../lib/eventos-v2";
import { HojaV2 } from "../v2/hoja-v2";

/**
 * Pide la hoja de registrar. Si en la pantalla hay un «+» que la abra, la abre él; si no (Cuenta,
 * por ejemplo), se va a Transacciones, que lo tiene, y la abre ahí (`?registrar=1`).
 */
export function pedirRegistrar(irA: (ruta: string) => void): void {
  const evento = new Event(EVENTO_REGISTRAR, { cancelable: true });
  const atendido = !window.dispatchEvent(evento);
  if (!atendido) irA("/m/transacciones?registrar=1");
}

/**
 * La paleta «Buscar o ir a…» del shell v2 (doc 22, PR 1): ir a cualquier pantalla o vista por su
 * nombre, abrir lo de «Administrar», registrar un movimiento o buscar en los movimientos.
 *
 * Es un combobox: el foco se queda en el campo y la opción activa se anuncia con
 * `aria-activedescendant` (el mismo patrón probado de la paleta web, `command-palette.tsx`). La
 * hoja (`HojaV2`) pone el diálogo, Escape, el velo y devuelve el foco a donde estaba.
 */
export function PaletaV2({
  abierta,
  alCerrar,
  conCrecimiento = true,
}: {
  abierta: boolean;
  alCerrar: () => void;
  /** Si el plan incluye Crecimiento. Sin él, sus pantallas llevan candado y siguen a la vista. */
  conCrecimiento?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [consulta, setConsulta] = useState("");
  const [activo, setActivo] = useState(0);
  const listaId = useId();
  const campo = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLUListElement>(null);

  const items = useMemo(() => construirItemsV2(conCrecimiento), [conCrecimiento]);
  const resultados = useMemo(() => {
    const encontrados = filtrar(items, consulta);
    const buscar = itemBuscarMovimientos(consulta);
    return buscar ? [...encontrados, buscar] : encontrados;
  }, [items, consulta]);

  // Cerrada, se vacía: la próxima vez abre como nueva (Escape no pasa por `elegir`).
  useEffect(() => {
    if (!abierta) setConsulta("");
  }, [abierta]);

  // Al cambiar la consulta, la opción activa vuelve a la primera.
  useEffect(() => setActivo(0), [consulta]);

  // La hoja se enfoca a sí misma al abrir; el campo toma el foco justo después.
  // La primera vez la hoja todavía no está en el documento (su capa se monta después): se
  // reintenta unos cuadros hasta que el campo exista.
  useEffect(() => {
    if (!abierta) return;
    let id = 0;
    let intentos = 0;
    const enfocar = () => {
      const el = campo.current;
      if (el && el.isConnected) el.focus({ preventScroll: true });
      if (document.activeElement !== el && intentos++ < 20) id = requestAnimationFrame(enfocar);
    };
    id = requestAnimationFrame(enfocar);
    return () => cancelAnimationFrame(id);
  }, [abierta]);

  // Al navegar, la paleta se cierra y la próxima vez abre vacía. Se compara con la ruta anterior:
  // la paleta se monta recién al abrirla, y cerrar al montar la cerraba apenas abría.
  const rutaPrevia = useRef(pathname);
  useEffect(() => {
    if (rutaPrevia.current === pathname) return;
    rutaPrevia.current = pathname;
    alCerrar();
    setConsulta("");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se reacciona a la ruta, no a `alCerrar`.
  }, [pathname]);

  useEffect(() => {
    if (!abierta) return;
    lista.current?.querySelector(`[data-indice="${activo}"]`)?.scrollIntoView({ block: "nearest" });
  }, [activo, abierta]);

  const elegir = (item: ItemPaleta) => {
    alCerrar();
    setConsulta("");
    if (item.ruta === RUTA_REGISTRAR) {
      // Después de cerrar: la hoja de registrar no se abre encima de la paleta.
      requestAnimationFrame(() => pedirRegistrar((r) => router.push(r)));
      return;
    }
    router.push(item.ruta);
  };

  const alTeclear = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (resultados.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActivo((i) => (i + 1) % resultados.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActivo((i) => (i - 1 + resultados.length) % resultados.length);
    } else if (e.key === "Home") {
      e.preventDefault();
      setActivo(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActivo(resultados.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = resultados[activo];
      if (item) elegir(item);
    }
  };

  const hayResultados = resultados.length > 0;
  let grupoPrevio: string | null = null;

  return (
    <HojaV2 abierta={abierta} titulo="Buscar o ir a…" alCerrar={alCerrar}>
      <div className="mks-paleta" data-paleta-v2>
        <div className="mks-paleta-campo">
          <svg className="mk-ic mk-tm" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input
            ref={campo}
            type="text"
            role="combobox"
            enterKeyHint="go"
            autoComplete="off"
            aria-expanded={hayResultados}
            aria-controls={hayResultados ? listaId : undefined}
            aria-autocomplete="list"
            aria-activedescendant={
              resultados[activo] ? `paleta-op-${resultados[activo].id}` : undefined
            }
            aria-label="Buscar o ir a…"
            placeholder="Pantallas, acciones o un movimiento"
            value={consulta}
            onChange={(e) => setConsulta(e.target.value)}
            onKeyDown={alTeclear}
          />
        </div>
        {!hayResultados ? (
          <p className="mk-note" role="status">
            Sin resultados para «{consulta}».
          </p>
        ) : (
          <ul
            className="mks-paleta-lista"
            id={listaId}
            role="listbox"
            aria-label="Resultados"
            ref={lista}
          >
            {resultados.map((item, i) => {
              const nuevoGrupo = item.grupo !== grupoPrevio;
              grupoPrevio = item.grupo;
              return (
                <li key={item.id} role="presentation">
                  {nuevoGrupo ? (
                    <div className="mk-ey mks-paleta-grupo" role="presentation">
                      {item.grupo}
                    </div>
                  ) : null}
                  <div
                    id={`paleta-op-${item.id}`}
                    role="option"
                    aria-selected={i === activo}
                    data-indice={i}
                    className="mks-paleta-op"
                    onMouseMove={() => setActivo(i)}
                    onClick={() => elegir(item)}
                  >
                    <span>{item.etiqueta}</span>
                    {item.bloqueada ? (
                      <span className="mk-note mks-paleta-candado">
                        <svg className="mk-ic mk-s" viewBox="0 0 24 24" aria-hidden="true">
                          <rect x="5" y="11" width="14" height="10" rx="2" />
                          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                        </svg>
                        <span className="mks-oculto">Pide un plan con Crecimiento</span>
                      </span>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mk-note mks-paleta-pie" aria-hidden="true">
          <kbd>↑</kbd> <kbd>↓</kbd> para moverse, <kbd>↵</kbd> para abrir y <kbd>esc</kbd> para
          cerrar
        </p>
      </div>
    </HojaV2>
  );
}
