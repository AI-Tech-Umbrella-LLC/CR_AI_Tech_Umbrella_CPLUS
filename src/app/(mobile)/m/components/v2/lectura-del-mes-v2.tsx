import type { FichaDelMes, LecturaDelMesV2 as Datos } from "../../lib/lectura-del-mes-v2";
import { AyudaV2 } from "./ayuda-v2";

/**
 * El mes en números y la lectura de la base (ola 1 del doc 24, artboard `C-Base-Lectura`). De
 * servidor; lo único que se abre es el «?» de la presión.
 */
export function LecturaDelMesV2({ datos }: { datos: Datos }) {
  return (
    <>
      <h2 className="mk-ey" style={{ margin: "4px 0 0" }}>
        Tu mes en números
      </h2>
      <div className="mk-g2" data-lectura-del-mes-v2>
        {datos.fichas.slice(0, 2).map((f) => (
          <Ficha key={f.etiqueta} {...f} />
        ))}
        <div className="mk-k">
          <span className="mk-l mk-r" style={{ gap: 4 }}>
            Presión financiera
            <AyudaV2 titulo="Qué mide la presión financiera">
              Cuánto de tu ingreso ya está comprometido en pagos fijos y cuotas de deuda. Cuanto más
              alta, menos margen te queda para lo imprevisto.
            </AyudaV2>
          </span>
          <span className="mk-v">
            <span className={datos.presion.tono}>{datos.presion.rotulo}</span>
          </span>
          <span className="mk-d mk-tm">Del mes</span>
        </div>
        {datos.fichas.slice(2).map((f) => (
          <Ficha key={f.etiqueta} {...f} />
        ))}
      </div>

      {datos.capital ? <p className="mk-note">{datos.capital}</p> : null}

      {datos.lectura ? (
        <div className="mk-card" style={{ gap: 8 }} data-lectura-de-la-base>
          <span className="mk-ey">La lectura de tu base</span>
          <h2 className="mk-h2">{datos.lectura.titulo}</h2>
          <span className="mk-sub">{datos.lectura.diagnostico}</span>
          {datos.lectura.puntos.length > 0 ? (
            <ul className="mk-rows" style={{ margin: 0, padding: 0, listStyle: "none" }}>
              {datos.lectura.puntos.map((t) => (
                <li className="mk-row" key={t} style={{ minHeight: 0 }}>
                  <span className="mk-sub" style={{ color: "var(--text)" }}>
                    {t}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {datos.lectura.proximo ? (
            <span className="mk-note">Próximo paso: {datos.lectura.proximo}</span>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

function Ficha({ etiqueta, valor, nota, tono }: FichaDelMes) {
  return (
    <div className="mk-k">
      <span className="mk-l">{etiqueta}</span>
      <span className={tono ? `mk-v ${tono}` : "mk-v"}>{valor}</span>
      <span className="mk-d mk-tm">{nota}</span>
    </div>
  );
}
