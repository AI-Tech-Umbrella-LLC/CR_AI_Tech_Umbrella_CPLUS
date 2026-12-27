import { MobileHeader } from "./mobile-header";

/**
 * El esqueleto de una pantalla con la cabecera de siempre: todas con el shell v2 apagado, y con él
 * encendido las de «Administrar…», Configurar y el cambio de plan.
 *
 * Header sin título a propósito: el título real llega con la página y escribir uno
 * aquí obligaría a adivinarlo, con el costo de mostrar el equivocado por un instante.
 * Sin título tampoco hay eyebrow —`EyebrowNucleo` no pinta sin uno—, y es la misma
 * razón: el eyebrow del modelo se compara con el título para no repetirlo, así que
 * pintarlo acá era adivinar. En `/m/patrimonio` la adivinanza salía mal y el eyebrow
 * aparecía y desaparecía al llegar la página.
 * Los tres bloques son los altos que más se repiten (resumen, cuerpo, secundario) —
 * no calcan ninguna pantalla, solo evitan que el contenido salte al llegar.
 */
export function EsqueletoAnterior() {
  return (
    <div className="m-scroll">
      <div className="m-pad">
        <MobileHeader variant="inner" />
        <div aria-busy="true" style={{ display: "grid", gap: 12 }}>
          <span className="sr-only">Cargando</span>
          <div className="m-skel" style={{ height: 88 }} aria-hidden />
          <div className="m-skel" style={{ height: 140 }} aria-hidden />
          <div className="m-skel" style={{ height: 88 }} aria-hidden />
        </div>
      </div>
    </div>
  );
}
