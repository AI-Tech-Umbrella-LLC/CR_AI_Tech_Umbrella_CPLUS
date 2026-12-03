import { formatMoney } from "@/lib/format";
import type { LibreParaGastar } from "@/modules/financial-base";

import { hoyMovil, LIENZO_RITMO } from "../lib/hoy-movil";

const ICONO_TONO = {
  pos: "M5 12l5 5 9-10",
  aviso: "M12 8v5M12 16.5v.5",
  neg: "M12 8v5M12 16.5v.5",
  neutro: "M6 12h12",
} as const;

/**
 * El titular de Hoy en `/m` (pista M · M3): cuánto queda libre para gastar, si se va al ritmo y
 * cómo viene el mes. Solo se monta con el shell v2 (`NEXT_PUBLIC_M_SHELL_V2`): con la bandera
 * apagada —producción, mientras Apple revisa el binario— `/m` no cambia.
 *
 * Es un componente de servidor: el gráfico es SVG calculado en `hoyMovil`, sin librería y sin
 * hidratación. El veredicto va escrito (no solo pintado) y el dibujo lleva su descripción.
 */
export function HoyTitularMovil({
  libre,
  hoyISO,
}: {
  libre: LibreParaGastar;
  /** El día de hoy del usuario, `YYYY-MM-DD`. */
  hoyISO: string;
}) {
  const fmt = (n: number) => formatMoney(n, libre.moneda);
  const vm = hoyMovil(libre, fmt, hoyISO);
  const { ancho, alto } = LIENZO_RITMO;

  return (
    <section className="ms2-hoy" data-hoy-movil aria-label="Hoy">
      <div className="ms2-hoy-titular">
        <div className="ms2-hoy-etq">{vm.etiqueta}</div>
        <div className="ms2-hoy-cifra">{fmt(vm.monto)}</div>
        <p className="ms2-hoy-veredicto" data-tono={vm.tono}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={ICONO_TONO[vm.tono]} />
          </svg>
          {vm.frase}
        </p>
        {vm.pie ? <p className="ms2-hoy-pie">{vm.pie}</p> : null}
      </div>

      {vm.ritmo ? (
        <div className="wgt ms2-hoy-ritmo">
          <div className="ms2-hoy-ritmo-cab">
            <h2 className="ms2-hoy-ritmo-titulo">Ritmo del mes</h2>
            <span className="ms2-hoy-leyenda" aria-hidden="true">
              <span>
                <i data-serie="real" />
                Real
              </span>
              <span>
                <i data-serie="ideal" />
                Ideal
              </span>
            </span>
          </div>
          <svg
            className="ms2-hoy-grafico"
            viewBox={`0 0 ${ancho} ${alto}`}
            role="img"
            aria-label={vm.ritmo.descripcion}
          >
            <path className="ms2-hoy-rejilla" d={`M0 20H${ancho}M0 65H${ancho}M0 110H${ancho}`} />
            <path className="ms2-hoy-ideal" d={vm.ritmo.ideal} />
            <path className="ms2-hoy-area" d={vm.ritmo.area} />
            {/* `pathLength` normaliza el largo del trazo a 1: es lo que permite revelarlo de izquierda
                a derecha con una sola animación, mida lo que mida. */}
            <path className="ms2-hoy-real" d={vm.ritmo.real} pathLength={1} />
            <circle className="ms2-hoy-punto" cx={vm.ritmo.hoy.x} cy={vm.ritmo.hoy.y} r="4.5" />
          </svg>
        </div>
      ) : null}
    </section>
  );
}
