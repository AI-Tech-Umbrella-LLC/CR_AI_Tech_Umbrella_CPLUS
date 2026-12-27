"use client";

import { useEffect, useRef, useState } from "react";

import {
  claveDeApplePay,
  cuantosEsperan,
  pasaElPago,
  type PagoPorRevisar,
} from "../../lib/pagos-por-revisar-v2";
import { AyudaV2 } from "./ayuda-v2";
import { GlifoV2 } from "./glifo-v2";
import { HojaDePagoV2 } from "./hoja-de-pago-v2";
import { HojaV2, useAvisoV2 } from "./hoja-v2";
import type { PropsDePagosV2 } from "./pagos-v2";

/**
 * Los pagos que llegaron solos (desde el teléfono o por el correo del banco) y esperan el sobre o el
 * monto: una tarjeta en Hoy y un grupo arriba de todo en Transacciones. Los dos abren la misma hoja,
 * sin salir de la pantalla.
 */
export function PagosPorRevisarV2({
  pagos: recibidos,
  sobres,
  lugar,
  hoyISO,
  criterio,
}: PropsDePagosV2) {
  const [aviso, avisar] = useAvisoV2();
  const [lista, setLista] = useState(false);
  const [abierta, setAbierta] = useState(false);
  /** El de la hoja. Se guarda entero: al resolverse sale de la lista, y la hoja todavía lo muestra
   *  mientras baja. */
  const [elegido, setElegido] = useState<PagoPorRevisar | null>(null);

  /** Las dudas contestadas con un «No». Las de Apple Pay ya quedaron guardadas en el servidor: esto
   *  solo evita que se vean hasta que llega la pantalla al día. */
  const [contestadas, setContestadas] = useState<ReadonlySet<string>>(new Set());
  /** El pago que recibió recién su aviso del banco: el monto viene con la próxima lectura. */
  const [esperaMonto, setEsperaMonto] = useState<string | null>(null);

  // Lo resuelto se va de la vista en el momento, sin esperar al servidor. Cuando el servidor ya no
  // lo trae se olvida: si ese pago vuelve (se descartó aquel al que se había unido), se ve de nuevo.
  const [resueltos, setResueltos] = useState<ReadonlySet<string>>(new Set());
  const [vistos, setVistos] = useState(recibidos);
  if (recibidos !== vistos) {
    setVistos(recibidos);
    const siguen = new Set(recibidos.map((p) => p.id));
    if ([...resueltos].some((id) => !siguen.has(id)))
      setResueltos(new Set([...resueltos].filter((id) => siguen.has(id))));
  }
  const pagos = recibidos.filter((p) => !resueltos.has(p.id));
  const aLaVista = criterio ? pagos.filter((p) => pasaElPago(p, criterio)) : pagos;

  const vigente = recibidos.find((p) => p.id === elegido?.id);
  if (vigente && vigente !== elegido) setElegido(vigente);
  // Lo resolvieron en otro lado (otro teléfono, el correo del banco): se dice y se cierra. Si lo que
  // está en curso es de esta hoja, no: su propia respuesta dice cómo terminó.
  const enCurso = useRef(false);
  const yaNoEsta = abierta && elegido !== null && !vigente;
  useEffect(() => {
    if (!yaNoEsta || enCurso.current) return;
    setAbierta(false);
    avisar("Ese pago ya no está en la lista", "mal");
  }, [yaNoEsta, avisar]);

  // Al irse un pago, el foco que tenía se pierde: vuelve a la sección o, si era el último, al título.
  const seccion = useRef<HTMLElement>(null);
  const antes = useRef(pagos.length);
  useEffect(() => {
    // Recién cerrada, la hoja todavía tiene el foco aunque ya sea `inert`: también cuenta como perdido.
    const enfocado = document.activeElement;
    const perdido = !enfocado || enfocado === document.body || enfocado.closest("[inert]");
    if (pagos.length < antes.current && perdido) {
      const destino = seccion.current ?? document.querySelector<HTMLElement>(".m-shell .mk-h1");
      destino?.setAttribute("tabindex", "-1");
      destino?.focus({ preventScroll: true });
    }
    antes.current = pagos.length;
  }, [pagos.length]);

  /** El de la hoja en este momento: se pudo cerrar y abrir otro mientras el anterior se guardaba. */
  const enLaHoja = useRef<string | null>(null);
  const hojaAbierta = useRef(false);
  useEffect(() => {
    hojaAbierta.current = abierta;
  }, [abierta]);
  const abrir = (pago: PagoPorRevisar) => {
    enLaHoja.current = pago.id;
    setLista(false);
    setElegido(pago);
    setAbierta(true);
  };
  // Sin `router.refresh()`: las acciones revalidan Hoy y Transacciones, y su respuesta ya trae la
  // pantalla al día. Pedirla de nuevo la calcularía dos veces.
  const alResolver = (id: string, texto: string) => {
    setResueltos((v) => new Set(v).add(id));
    if (enLaHoja.current === id) setAbierta(false);
    avisar(texto);
  };

  const primero = aLaVista[0];
  const ayuda = (
    <AyudaV2 titulo="Por qué aparecen acá">
      Llegaron solos, desde tu teléfono o por el correo de tu banco. Todavía no suman en tus gastos:
      elegí el sobre y guardalos para que cuenten en tu mes.
    </AyudaV2>
  );

  return (
    <>
      {!primero ? null : lugar === "hoy" ? (
        <section ref={seccion} tabIndex={-1} aria-label={cuantosEsperan(pagos)} data-pagos="hoy">
          <div className="mk-card">
            <div className="mk-r mk-sp">
              <div className="mk-r">
                <h2 className="mk-h2">{cuantosEsperan(pagos)}</h2>
                {ayuda}
              </div>
              {pagos.length > 1 ? (
                <button
                  type="button"
                  className="mk-lk mkv-enlace"
                  aria-haspopup="dialog"
                  onClick={() => setLista(true)}
                >
                  Ver los {pagos.length}
                </button>
              ) : null}
            </div>
            <div className="mk-row mkv-pago">
              <Contenido pago={primero} detalle={primero.cuando} />
            </div>
            <button
              type="button"
              className="mk-btn mkv-btn-44"
              aria-haspopup="dialog"
              onClick={() => abrir(primero)}
            >
              {primero.monto === null ? "Completar pago" : "Elegir sobre"}
            </button>
          </div>
        </section>
      ) : (
        <section
          ref={seccion}
          tabIndex={-1}
          aria-label={cuantosEsperan(aLaVista)}
          data-pagos="transacciones"
          className="mk-col mkv-pagos"
        >
          <div className="mk-r mk-sp">
            <div className="mk-r">
              <h2 className="mk-ey mkv-rotulo">Pagos por guardar</h2>
              {ayuda}
            </div>
            <span className="mk-mono">{aLaVista.length}</span>
          </div>
          <div className="mk-card mkv-lista">
            <Renglones pagos={aLaVista} alElegir={abrir} />
          </div>
        </section>
      )}

      {/* «Ver los N»: solo en Hoy. En Transacciones ya están todos a la vista. */}
      {lugar === "hoy" ? (
        <HojaV2
          abierta={lista && pagos.length > 0}
          titulo={cuantosEsperan(pagos)}
          alCerrar={() => setLista(false)}
        >
          <div className="mk-card mkv-lista">
            <Renglones pagos={pagos} alElegir={abrir} />
          </div>
        </HojaV2>
      ) : null}

      <HojaV2
        abierta={abierta}
        titulo={elegido?.tipo === "ingreso" ? "Ingreso por guardar" : "Pago por guardar"}
        alCerrar={() => setAbierta(false)}
      >
        {elegido ? (
          <HojaDePagoV2
            key={elegido.id}
            pago={elegido}
            sobres={sobres}
            hoyISO={hoyISO}
            alOcupar={(si) => {
              enCurso.current = si;
            }}
            alFallar={(id, texto) => {
              if (!hojaAbierta.current || enLaHoja.current !== id) avisar(texto, "mal");
            }}
            contestadas={contestadas}
            esperaMonto={esperaMonto === elegido.id && elegido.monto === null}
            alContestar={(clave) => setContestadas((v) => new Set(v).add(clave))}
            alResolver={alResolver}
            alSeguirCon={(avisoId, pagoId, texto) => {
              // La pregunta va con el aviso, y el aviso ya no espera.
              setContestadas((v) => new Set(v).add(claveDeApplePay(avisoId, pagoId)));
              setResueltos((v) => new Set(v).add(avisoId));
              setEsperaMonto(pagoId);
              avisar(texto);
              if (enLaHoja.current !== avisoId && enLaHoja.current !== pagoId) return;
              const pago = recibidos.find((p) => p.id === pagoId);
              enLaHoja.current = pagoId;
              if (pago) setElegido(pago);
              else setAbierta(false);
            }}
          />
        ) : null}
      </HojaV2>

      {aviso}
    </>
  );
}

/** Un botón por pago, con la cara de un movimiento: qué le falta va donde los demás dicen su sobre. */
function Renglones({
  pagos,
  alElegir,
}: {
  pagos: PagoPorRevisar[];
  alElegir: (pago: PagoPorRevisar) => void;
}) {
  return (
    <div className="mk-rows">
      {pagos.map((p) => (
        <button
          type="button"
          className="mk-row"
          key={p.id}
          data-pago={p.id}
          aria-haspopup="dialog"
          onClick={() => alElegir(p)}
        >
          <Contenido pago={p} detalle={p.marca} derecha={p.cuando} />
        </button>
      ))}
    </div>
  );
}

function Contenido({
  pago,
  detalle,
  derecha,
}: {
  pago: PagoPorRevisar;
  detalle: string;
  derecha?: string;
}) {
  return (
    <>
      <span className="mk-bub mk-warn">
        <GlifoV2 glifo="pregunta" />
      </span>
      <span className="mk-t">
        <b>{pago.titulo}</b>
        <span>{detalle}</span>
      </span>
      <span className="mk-a">
        {pago.importe ? (
          <span className="mk-am mkv-importe">{pago.importe}</span>
        ) : derecha ? null : (
          <span>Falta el monto</span>
        )}
        {derecha ? <span>{derecha}</span> : null}
      </span>
    </>
  );
}
