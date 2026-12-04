import type { PosicionV2 } from "../../lib/patrimonio-inversiones-v2";

const CLASE_DE_RENDIMIENTO = { pos: "mk-tp", neg: "mk-tn", neutro: undefined } as const;

/**
 * Un renglón de «En qué está», tal cual el mockup: el punto con el color de su clase, el nombre
 * con su clase y su peso, y lo que vale con lo que rinde. Lo usan la tarjeta y la hoja «Ver las N».
 */
export function PosicionRenglonV2({ posicion: p }: { posicion: PosicionV2 }) {
  return (
    <div className="mk-row" data-posicion>
      <i className="mk-dt" style={{ background: p.color }} />
      <div className="mk-t">
        <b>{p.nombre}</b>
        <span>{p.detalle}</span>
      </div>
      <div className="mk-a">
        {p.monto}
        {p.rendimiento ? (
          <span className={CLASE_DE_RENDIMIENTO[p.rendimiento.tono]}>{p.rendimiento.texto}</span>
        ) : null}
      </div>
    </div>
  );
}
