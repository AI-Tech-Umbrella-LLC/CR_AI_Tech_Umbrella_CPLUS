"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

// Ruta directa y no el barrel: componente de cliente, y el barrel re-exporta servicios.
import { setEnvelopeBudgetAction } from "@/modules/financial-base/api/v2-actions";
import { formatMoney } from "@/lib/format";
import { vibrar } from "@/lib/capacitor/haptica";

import {
  CASILLAS_FUERA_DE_VENTANA,
  cargaDelLimite,
  donantesPara,
  excesoDe,
  montoSugerido,
  movidaEntreSobres,
  type AjusteDelSobre,
  type CargaDeLimite,
} from "../../lib/ajuste-de-sobre";
import { HojaV2, useAvisoV2 } from "./hoja-v2";

type Modo = "mover" | "limite";
type Resultado = { ok: boolean; message?: string; needsConfirmation?: boolean };

/**
 * El «Ajustar» / «Balancear» de Flujo · Sobre, en una hoja del mockup: cambiarle el límite del mes
 * al sobre, o mover plata desde otro sobre con espacio («Así quedan los dos sobres después del
 * ajuste», como en `Movimiento.dc.html`). Guarda con `setEnvelopeBudgetAction`, la acción de
 * siempre: el SERVIDOR decide si la ventana del día 1 al 5 está abierta; si no, la hoja pide las
 * tres casillas de siempre y vuelve a guardar con la confirmación (queda registrado).
 */
export function AjustarSobreV2({ ajuste, pasado }: { ajuste: AjusteDelSobre; pasado: boolean }) {
  const router = useRouter();
  const [aviso, avisar] = useAvisoV2();
  const [pendiente, iniciar] = useTransition();
  const { sobre } = ajuste;
  const fmt = (n: number) => formatMoney(n, sobre.moneda, 0);
  const donantes = useMemo(() => donantesPara(sobre, ajuste.otros), [sobre, ajuste.otros]);

  const [abierta, setAbierta] = useState(false);
  const [modo, setModo] = useState<Modo>(pasado && donantes.length > 0 ? "mover" : "limite");
  const [limite, setLimite] = useState(sobre.presupuesto > 0 ? String(sobre.presupuesto) : "");
  const [donanteId, setDonanteId] = useState<string | null>(donantes[0]?.id ?? null);
  const sugerido = (id: string | null) => {
    const d = donantes.find((x) => x.id === id);
    const m = d ? montoSugerido(sobre, d) : null;
    return m !== null ? String(m) : "";
  };
  const [aMover, setAMover] = useState(() => sugerido(donanteId));
  // Fuera de la ventana: el servidor lo dijo, y hacen falta las tres casillas para seguir.
  const [fueraDeVentana, setFueraDeVentana] = useState<string | null>(null);
  const [casillas, setCasillas] = useState([false, false, false]);
  const confirmado = fueraDeVentana !== null && casillas.every(Boolean);

  // Mover solo existe si hay de dónde: sin donantes, la hoja es la del límite.
  const moviendo = modo === "mover" && donantes.length > 0;
  const movida = donanteId ? movidaEntreSobres(ajuste, donanteId, aMover, confirmado, fmt) : null;

  // Llega acá solo con el «ok» del servidor: es el momento de la vibración de éxito.
  const terminar = (texto: string) => {
    vibrar("guardado");
    avisar(texto, "bien");
    setAbierta(false);
    setFueraDeVentana(null);
    setCasillas([false, false, false]);
    router.refresh();
  };
  /** `true` si siguió; `false` si hay que parar (error o fuera de ventana sin confirmar). */
  const tratar = (res: Resultado): boolean => {
    if (res.ok) return true;
    if (res.needsConfirmation) {
      setFueraDeVentana(res.message ?? "Estás fuera de la ventana de configuración.");
      return false;
    }
    avisar(res.message ?? "No se pudo guardar. Probá de nuevo.", "mal");
    return false;
  };
  const guardar = (paso: CargaDeLimite) => setEnvelopeBudgetAction(paso) as Promise<Resultado>;

  const guardarLimite = () => {
    const r = cargaDelLimite(ajuste, limite, confirmado);
    if (!r.ok) return avisar(r.error, "mal");
    iniciar(async () => {
      if (tratar(await guardar(r.carga))) terminar(`Límite de ${sobre.nombre} actualizado`);
    });
  };

  const mover = () => {
    if (!movida) return avisar("Elegí de qué sobre mover.", "mal");
    if (!movida.ok) return avisar(movida.error, "mal");
    const { pasos, deshacer, monto, asiQuedan } = movida.movida;
    iniciar(async () => {
      if (!tratar(await guardar(pasos[0]))) return;
      const segundo = await guardar(pasos[1]);
      if (!segundo.ok) {
        // El primero ya bajó el donante: se le devuelve lo que tenía, para no perder plata.
        await guardar(deshacer);
        tratar(segundo);
        return;
      }
      terminar(`Moviste ${fmt(monto)} de ${asiQuedan.donante.nombre} a ${sobre.nombre}`);
    });
  };

  return (
    <>
      <button
        type="button"
        className={pasado ? "mk-pl mk-go" : "mk-pl"}
        aria-haspopup="dialog"
        onClick={() => setAbierta(true)}
      >
        {pasado ? "Balancear" : "Ajustar"}
      </button>

      <HojaV2
        abierta={abierta}
        titulo={`Ajustar ${sobre.nombre}`}
        alCerrar={() => setAbierta(false)}
      >
        <span className="mk-note" data-estado-del-sobre>
          {sobre.presupuesto > 0
            ? `Llevás ${fmt(sobre.gastado)} de ${fmt(sobre.presupuesto)}${
                excesoDe(sobre) > 0 ? ` · pasado por ${fmt(excesoDe(sobre))}` : ""
              }.`
            : `Llevás ${fmt(sobre.gastado)} y todavía no tiene límite.`}
        </span>

        {donantes.length > 0 ? (
          <div className="mk-r" role="group" aria-label="Cómo ajustarlo">
            <button
              type="button"
              className={moviendo ? "mk-pl mk-on" : "mk-pl"}
              aria-pressed={moviendo}
              onClick={() => setModo("mover")}
            >
              Mover desde otro sobre
            </button>
            <button
              type="button"
              className={!moviendo ? "mk-pl mk-on" : "mk-pl"}
              aria-pressed={!moviendo}
              onClick={() => setModo("limite")}
            >
              Cambiar el límite
            </button>
          </div>
        ) : null}

        {moviendo ? (
          <div className="mk-col" style={{ gap: 12 }} data-mover>
            <span className="mk-ey">Desde</span>
            <div className="mk-r" style={{ flexWrap: "wrap" }}>
              {donantes.map((d) => (
                <button
                  type="button"
                  key={d.id}
                  className={d.id === donanteId ? "mk-pl mk-on" : "mk-pl"}
                  aria-pressed={d.id === donanteId}
                  onClick={() => {
                    setDonanteId(d.id);
                    setAMover(sugerido(d.id));
                  }}
                >
                  {d.nombre} · {fmt(d.libre)} libres
                </button>
              ))}
            </div>
            <label className="mk-fld">
              Cuánto mover ({sobre.moneda})
              <input
                inputMode="decimal"
                autoComplete="off"
                value={aMover}
                onChange={(e) => setAMover(e.target.value)}
              />
            </label>
            {movida?.ok ? (
              <div className="mk-card" style={{ padding: "4px 16px" }} data-asi-quedan>
                <div className="mk-rows">
                  {[movida.movida.asiQuedan.objetivo, movida.movida.asiQuedan.donante].map((s) => (
                    <div className="mk-row" key={s.id}>
                      <span className="mk-t">
                        <b>{s.nombre}</b>
                        <span>
                          {fmt(s.gastado)} de {fmt(s.presupuesto)}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
                <span className="mk-note" style={{ padding: "0 0 10px" }}>
                  Así quedan los dos sobres después del ajuste.
                </span>
              </div>
            ) : null}
          </div>
        ) : (
          <label className="mk-fld" data-limite>
            Límite del mes ({sobre.moneda})
            <input
              inputMode="decimal"
              autoComplete="off"
              value={limite}
              onChange={(e) => setLimite(e.target.value)}
            />
          </label>
        )}

        {fueraDeVentana ? (
          <div className="mk-col" style={{ gap: 8 }} data-fuera-de-ventana role="alert">
            <span className="mk-note">{fueraDeVentana}</span>
            {CASILLAS_FUERA_DE_VENTANA.map((texto, i) => (
              <label className="mk-r mk-note" key={texto} style={{ alignItems: "flex-start" }}>
                <input
                  type="checkbox"
                  checked={casillas[i]}
                  onChange={(e) =>
                    setCasillas((c) => c.map((v, j) => (j === i ? e.target.checked : v)))
                  }
                />
                {texto}
              </label>
            ))}
          </div>
        ) : null}

        <button
          type="button"
          className="mk-btn"
          disabled={pendiente || (fueraDeVentana !== null && !confirmado)}
          onClick={moviendo ? mover : guardarLimite}
        >
          {moviendo
            ? movida?.ok
              ? `Mover ${fmt(movida.movida.monto)} de ${movida.movida.asiQuedan.donante.nombre}`
              : "Mover"
            : "Guardar límite"}
        </button>
      </HojaV2>
      {aviso}
    </>
  );
}
