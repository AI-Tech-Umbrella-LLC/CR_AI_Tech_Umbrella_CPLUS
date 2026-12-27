// Las mismas hojas que `PantallaV2`, en el mismo orden: el esqueleto llega antes que la página.
import "../../mockup-v2.css";
import "../../mockup-v2-vivo.css";
import "../../tokens-semanticos-v2.css";
import "../../direccion-c-v2.css";

/**
 * El esqueleto de una pantalla de `/m` v2: el marco de `PantallaV2` sin nada que la página no vaya
 * a tener. Sin chat, campana ni menú, que en v2 no existen, y sin título, que no se adivina.
 *
 * El alto de la cabecera lo dan las propias clases del ojo y del título (`mk-ey`, `mk-h1`) con un
 * espacio adentro: si cambia la tipografía, la reserva cambia con ella. El primer bloque mide lo
 * que las vistas del núcleo (`mk-seg a`, 38 px).
 *
 * Sin `data-pantalla-v2`: esa marca dice «la pantalla ya está», y las pruebas la esperan.
 */
export function EsqueletoPantallaV2() {
  return (
    <div className="m-scroll">
      <div className="mk-ph mk-app" data-esqueleto-v2>
        <div className="mk-sc" aria-busy="true">
          <span className="sr-only">Cargando</span>
          <div className="mk-hd" aria-hidden>
            <div>
              <div className="mk-ey">&nbsp;</div>
              <div className="mk-h1 m-skel" style={{ width: 148 }}>
                &nbsp;
              </div>
            </div>
          </div>
          <div className="m-skel" style={{ height: 38 }} aria-hidden />
          <div className="m-skel" style={{ height: 140 }} aria-hidden />
          <div className="m-skel" style={{ height: 180 }} aria-hidden />
          <div className="m-skel" style={{ height: 88 }} aria-hidden />
        </div>
        <div className="mk-fd" />
      </div>
    </div>
  );
}
