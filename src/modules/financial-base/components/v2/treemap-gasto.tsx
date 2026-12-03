"use client";

import { useCallback, useMemo, useState, type CSSProperties, type PointerEvent } from "react";

import { ChartFrame, useAncho } from "@/components/charts/core";
import { formatCompact, formatMoney } from "@/lib/format";
import {
  describirArbolDeGasto,
  parteLegible,
  tablaDelArbolDeGasto,
  type ArbolDeGasto,
  type GrupoDeGasto,
} from "@/modules/financial-base/engine/arbol-gasto";
import {
  colorDePuesto,
  disponerTreemap,
} from "@/modules/financial-base/components/v2/treemap-disposicion";

const ALTO = 300;

/** Lo que se está señalando con el ratón: de acá sale el tooltip. */
type Senalado = {
  titulo: string;
  nombre: string;
  valor: number;
  parte: number;
  color: string;
  x: number;
  y: number;
};

const enPx = (c: { x: number; y: number; w: number; h: number }): CSSProperties => ({
  left: c.x,
  top: c.y,
  width: c.w,
  height: c.h,
});

/**
 * «Dónde se fue el gasto»: el treemap grupo → sobre de Flujo · Gastos.
 *
 * Un treemap es un ranking que además muestra proporción: el rectángulo más grande es donde más
 * se fue. La vista total muestra los grupos con sus sobres adentro; un clic en un grupo (o su
 * botón, que es el mismo control para teclado) acerca a ese grupo y sus sobres ocupan el lienzo.
 *
 * Decisiones:
 *
 *   - **Son elementos del DOM, no un lienzo.** El texto se recorta con elipsis de verdad, hereda la
 *     tipografía y el tema sin resolver nada a mano, y el acercamiento es una transición de CSS.
 *   - **El color nunca va solo.** Cada rectángulo donde cabe lleva su nombre; el color agrupa. Y
 *     no va pleno: se mezcla con el fondo de la tarjeta, así el texto —que usa el token de texto—
 *     conserva contraste en los dos temas con cualquiera de los colores
 *     (`tests/unit/treemap-contraste.test.ts`).
 *   - **Los botones de grupo son la leyenda Y el control.** El dibujo va `aria-hidden` y no tiene
 *     nada focalizable: quien usa teclado entra a un grupo con su botón, y quien usa lector tiene
 *     la descripción y la tabla del marco, que siguen al nivel en el que se está.
 */
export function TreemapGasto({
  arbol,
  currency,
  subtitulo,
}: {
  arbol: ArbolDeGasto;
  currency: string;
  subtitulo?: string;
}) {
  const [activoId, setActivoId] = useState<string | null>(null);
  const [senalado, setSenalado] = useState<Senalado | null>(null);
  const [lienzo, ancho] = useAncho<HTMLDivElement>();

  const dinero = useCallback((v: number) => formatMoney(v, currency), [currency]);
  const compacto = (v: number) => formatCompact(v, currency);
  // Si el grupo activo deja de existir (cambió el rango), se vuelve al total sin quedar en blanco.
  const activo: GrupoDeGasto | null = arbol.grupos.find((g) => g.id === activoId) ?? null;

  const { bandas, tejas } = useMemo(
    () => disponerTreemap(arbol, { ancho, alto: ALTO, activoId: activo?.id ?? null }),
    [arbol, ancho, activo],
  );
  const tabla = useMemo(() => tablaDelArbolDeGasto(arbol, dinero, activo), [arbol, dinero, activo]);
  const vacio = arbol.grupos.length === 0;

  const entrar = (grupoId: string) => {
    setSenalado(null);
    // En el total, cualquier rectángulo entra a su grupo. Adentro, el clic no hace nada: se sale
    // con «Todos» (o volviendo a pulsar el grupo), que son controles con nombre.
    setActivoId((actual) => (actual === null ? grupoId : actual));
  };

  /** El tooltip es de ratón: con el dedo, un toque entra al grupo y lo que se lee son los rótulos. */
  const senalar = (dato: Omit<Senalado, "x" | "y">) => (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse") return;
    const caja = lienzo.current?.getBoundingClientRect();
    if (!caja) return;
    setSenalado({ ...dato, x: e.clientX - caja.left, y: e.clientY - caja.top });
  };

  return (
    <div className="card card-pad" data-treemap-gasto data-grupo={activo?.id ?? ""}>
      <ChartFrame
        titulo="Dónde se fue el gasto"
        subtitulo={activo ? `${activo.nombre} · por sobre` : (subtitulo ?? "por grupo y sobre")}
        alto={ALTO}
        estado={vacio ? "vacio" : "datos"}
        mensajeVacio="Todavía no hay gastos en este periodo."
        descripcion={describirArbolDeGasto(arbol, dinero, activo)}
        tabla={tabla}
        ayuda="El tamaño de cada rectángulo es lo gastado. Tocá un grupo para ver sus sobres."
        leyenda={
          vacio ? null : (
            <div className="tmg-grupos" role="group" aria-label="Ver un grupo">
              <button
                type="button"
                className="tmg-grupo"
                aria-pressed={activo === null}
                onClick={() => setActivoId(null)}
              >
                Todos
              </button>
              {arbol.grupos.map((g, i) => (
                <button
                  key={g.id}
                  type="button"
                  className="tmg-grupo"
                  aria-pressed={activo?.id === g.id}
                  onClick={() => setActivoId((actual) => (actual === g.id ? null : g.id))}
                >
                  <span
                    className="tmg-muestra"
                    style={{ background: colorDePuesto(i) }}
                    aria-hidden="true"
                  />
                  {g.nombre}
                  <span className="tmg-parte">{parteLegible(g.parte)}</span>
                </button>
              ))}
            </div>
          )
        }
        pie={
          arbol.fueraDelArbol < 0 ? (
            <p className="tmg-nota">
              No se dibujan {dinero(-arbol.fueraDelArbol)} de categorías con saldo a favor
              (devoluciones): un área no puede ser negativa.
            </p>
          ) : undefined
        }
      >
        <div
          ref={lienzo}
          className="tmg-lienzo"
          data-nivel={activo ? "grupo" : "total"}
          aria-hidden="true"
          onPointerLeave={() => setSenalado(null)}
        >
          {/* Hasta medir el ancho no hay cajas que pintar: el esqueleto ocupa el mismo sitio. */}
          {ancho === 0 ? <div className="skel tmg-espera" /> : null}

          {bandas.map((b) => (
            <div
              key={b.id}
              className="tmg-banda"
              data-oculta={b.visible ? undefined : "true"}
              style={{ ...enPx(b.caja), "--tmg-color": b.color } as CSSProperties}
              onClick={() => entrar(b.id)}
              onPointerMove={senalar({
                titulo: "Grupo",
                nombre: b.nombre,
                valor: b.valor,
                parte: b.parte,
                color: b.color,
              })}
            >
              {b.conRotulo ? (
                <span className="tmg-banda-rotulo">
                  <span className="tmg-banda-nombre">{b.nombre}</span>
                  {b.conMonto ? <span className="tmg-banda-monto">{compacto(b.valor)}</span> : null}
                </span>
              ) : null}
            </div>
          ))}

          {tejas.map((t) => (
            <div
              key={t.id}
              className="tmg-teja"
              data-oculta={t.visible ? undefined : "true"}
              data-rotulo={t.rotulo}
              style={{ ...enPx(t.caja), "--tmg-color": t.color } as CSSProperties}
              onClick={() => entrar(t.grupoId)}
              onPointerMove={senalar({
                titulo: t.grupoNombre,
                nombre: t.nombre,
                valor: t.valor,
                parte: t.parte,
                color: t.color,
              })}
            >
              {t.rotulo !== "nada" ? <span className="tmg-teja-nombre">{t.nombre}</span> : null}
              {t.rotulo === "completo" ? (
                <span className="tmg-teja-monto">{compacto(t.valor)}</span>
              ) : null}
            </div>
          ))}

          {senalado ? (
            <div
              className="cf-tip tmg-tip"
              style={{ left: senalado.x, top: senalado.y }}
              data-lado={senalado.x > ancho / 2 ? "izquierda" : "derecha"}
              data-altura={senalado.y > ALTO / 2 ? "arriba" : "abajo"}
            >
              <div className="cf-tip-x">{senalado.titulo}</div>
              <div className="cf-tip-fila">
                <span className="cf-tip-trazo" style={{ background: senalado.color }} />
                <span className="cf-tip-cuerpo">
                  <span className="cf-tip-linea">
                    <span className="cf-tip-valor">{dinero(senalado.valor)}</span>
                    <span className="cf-tip-serie">{senalado.nombre}</span>
                  </span>
                  <span className="cf-tip-delta">{parteLegible(senalado.parte)} del gasto</span>
                </span>
              </div>
            </div>
          ) : null}
        </div>
      </ChartFrame>
    </div>
  );
}
