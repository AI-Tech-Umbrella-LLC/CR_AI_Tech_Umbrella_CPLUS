"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { vibrar } from "@/lib/capacitor/haptica";
import { isCapacitor } from "@/lib/capacitor/native";

import { IconoV2, PantallaV2 } from "../../components/v2/pantalla-v2";
import { CifraQueRuedaV2 } from "../../components/v2/cifra-que-rueda-v2";
import { HojaV2 } from "../../components/v2/hoja-v2";
import { RenglonQueSeDesliza } from "../../components/v2/renglon-que-se-desliza-v2";
import { AyudaContextualV2 } from "../../components/sistema/ayuda-contextual-v2";
import { ConfirmarV2 } from "../../components/sistema/confirmar-v2";
import { EsqueletoV2 } from "../../components/sistema/esqueleto-v2";
import { EstadoV2 } from "../../components/sistema/estado-v2";
import { ExpandibleV2 } from "../../components/sistema/expandible-v2";
import { MenuV2 } from "../../components/sistema/menu-v2";
import { MontoV2 } from "../../components/sistema/monto-v2";
import { PopoverV2, usePopover } from "../../components/sistema/popover-v2";
import { SelectorV2 } from "../../components/sistema/selector-v2";
import { ATRIBUTO } from "../../lib/cuenta-v2";
import { CIFRAS_QUE_RUEDAN, COLUMNAS, FILA_QUE_SE_DESLIZA, PROGRESOS } from "./vitrina-datos";

/** Cámara lenta: cuatro veces más despacio, para revisar las curvas. */
export const CAMARA_LENTA = 0.25;

/**
 * Los controles de la vitrina se aplican MIENTRAS está abierta y se devuelven como estaban al
 * salir: no tocan la preferencia de la persona.
 *  · «Reducir movimiento» pone el atributo de la app en `<html>` (la URL `?reducir=1` lo arranca
 *    prendido, para las pruebas).
 *  · La cámara lenta frena cada animación y transición de CSS que arranca. La cifra que rueda la
 *    mueve JavaScript y no se frena.
 */
function useControles() {
  const [reducir, setReducir] = useState(false);
  const [lenta, setLenta] = useState(false);
  const [lista, setLista] = useState(false);
  const original = useRef(false);

  useEffect(() => {
    const html = document.documentElement;
    original.current = html.hasAttribute(ATRIBUTO.reducirMovimiento);
    const q = new URLSearchParams(window.location.search);
    setReducir(original.current || q.get("reducir") === "1");
    setLista(true);
    return () => {
      html.toggleAttribute(ATRIBUTO.reducirMovimiento, original.current);
    };
  }, []);

  useEffect(() => {
    if (lista) document.documentElement.toggleAttribute(ATRIBUTO.reducirMovimiento, reducir);
  }, [reducir, lista]);

  useEffect(() => {
    if (!lenta || typeof document.getAnimations !== "function") return;
    const frenar = () => {
      for (const a of document.getAnimations()) a.playbackRate = CAMARA_LENTA;
    };
    frenar();
    document.addEventListener("transitionrun", frenar, true);
    document.addEventListener("animationstart", frenar, true);
    return () => {
      document.removeEventListener("transitionrun", frenar, true);
      document.removeEventListener("animationstart", frenar, true);
      for (const a of document.getAnimations()) a.playbackRate = 1;
    };
  }, [lenta]);

  return { reducir, setReducir, lenta, setLenta, lista };
}

const columna: CSSProperties = { display: "flex", flexDirection: "column", gap: "var(--esp-3)" };
const fila: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: "var(--esp-2)",
  alignItems: "center",
};
// El nombre del token en letra mono y sin ligaduras: «--» no puede leerse como un solo guion.
const nombreDeToken: CSSProperties = {
  font: "var(--nota)",
  fontFamily: "var(--font-space-mono), ui-monospace, monospace",
  fontVariantLigatures: "none",
  color: "var(--texto-secundario)",
  overflowWrap: "anywhere",
};

/**
 * Una fila de la tabla 3 del doc 21. El «?» dice cuándo se usa; «Repetir» vuelve a montar la
 * muestra, para ver otra vez lo que solo se anima al llegar.
 */
function Seccion({
  id,
  titulo,
  tokens,
  reglas,
  children,
}: {
  id: string;
  titulo: string;
  tokens: string;
  reglas: ReactNode;
  children: ReactNode;
}) {
  const [vez, setVez] = useState(0);
  return (
    <section id={id} className="mk-card" aria-labelledby={`${id}-titulo`} data-vitrina-seccion>
      <div style={{ ...fila, justifyContent: "space-between", flexWrap: "nowrap" }}>
        <h2 id={`${id}-titulo`} className="mk-h2">
          {titulo}
        </h2>
        <div style={{ ...fila, flexWrap: "nowrap" }}>
          <button
            type="button"
            className="mk-ib"
            aria-label={`Repetir: ${titulo}`}
            data-repetir={id}
            onClick={() => setVez((v) => v + 1)}
          >
            <IconoV2 d="M4 12a8 8 0 1 0 2.3-5.7M4 4v4h4" />
          </button>
          <AyudaContextualV2 titulo={`Cuándo: ${titulo}`}>{reglas}</AyudaContextualV2>
        </div>
      </div>
      <span style={nombreDeToken}>{tokens}</span>
      <div key={vez} style={columna} data-muestra={id}>
        {children}
      </div>
    </section>
  );
}

/** Un interruptor de la vitrina, con la cara de los ajustes de Cuenta. */
function Interruptor({
  nombre,
  prendido,
  alCambiar,
}: {
  nombre: string;
  prendido: boolean;
  alCambiar: (v: boolean) => void;
}) {
  return (
    <div className="mk-row">
      <div className="mk-t">
        <b>{nombre}</b>
      </div>
      <button
        type="button"
        className={prendido ? "mk-sw" : "mk-sw mk-off"}
        aria-label={nombre}
        aria-pressed={prendido}
        onClick={() => alCambiar(!prendido)}
      />
    </div>
  );
}

function Respuesta() {
  return (
    <>
      <Seccion
        id="hover"
        titulo="Pasar el mouse"
        tokens="--mov-hover 120 ms"
        reglas="Solo en escritorio, con un puntero que de verdad pasa por encima: en el teléfono no hay «encima». Sube un poco el brillo del botón, sombrea el renglón y levanta un píxel la tarjeta que lleva a otro lado."
      >
        <button type="button" className="mk-btn">
          Principal
        </button>
        <button type="button" className="mk-btn mk-sec">
          Secundario
        </button>
        <div style={fila}>
          <button type="button" className="mk-ib" aria-label="Más opciones">
            <IconoV2 d="M5 12h.01M12 12h.01M19 12h.01" />
          </button>
        </div>
        <div className="mk-rows">
          <button type="button" className="mk-row">
            Un renglón que se toca
          </button>
        </div>
        <a className="mk-card" href="#hover">
          Una tarjeta que lleva a otro lado
        </a>
      </Seccion>

      <Seccion
        id="foco"
        titulo="Foco"
        tokens="--mov-foco 100 ms"
        reglas="Con el teclado (Tab): el anillo aparece con un fundido corto. Su lugar no se anima: salta a lo que tiene el foco, para que la vista no tenga que seguirlo."
      >
        <button type="button" className="mk-btn mk-sec">
          Primero
        </button>
        <button type="button" className="mk-btn mk-sec">
          Segundo
        </button>
      </Seccion>

      <Seccion
        id="presion"
        titulo="Presionar"
        tokens="--mov-presion-baja 90 ms, --mov-presion-sube 200 ms"
        reglas="Baja enseguida (90 ms) y sube con resorte (200 ms): la respuesta se siente en el dedo antes de que la acción termine. El vidrio de la dirección C, además, brilla un instante."
      >
        <button type="button" className="mk-btn">
          Mantener presionado
        </button>
        <div style={fila}>
          <button type="button" className="mk-pl">
            Píldora
          </button>
          <button type="button" className="mk-ib" aria-label="Agregar">
            <IconoV2 d="M12 5v14M5 12h14" />
          </button>
        </div>
      </Seccion>
    </>
  );
}

function Seleccion() {
  const [vista, setVista] = useState("mes");
  const [prendido, setPrendido] = useState(true);
  const [moneda, setMoneda] = useState("CRC");
  return (
    <Seccion
      id="seleccion"
      titulo="Selección"
      tokens="--mov-seleccion 200 ms, --mov-interruptor 300 ms"
      reglas="La marca se corre hasta lo elegido con un resorte corto. En la app nativa, elegir una píldora que no estaba elegida, una vista, una opción del selector o del menú da el tic de selección. El interruptor no vibra."
    >
      <div style={fila} role="group" aria-label="Período">
        {(
          [
            ["semana", "Semana"],
            ["mes", "Mes"],
            ["anio", "Año"],
          ] as const
        ).map(([valor, texto]) => (
          <button
            key={valor}
            type="button"
            className={vista === valor ? "mk-pl mk-on" : "mk-pl"}
            aria-pressed={vista === valor}
            onClick={() => setVista(valor)}
          >
            {texto}
          </button>
        ))}
      </div>
      <div className="mk-rows">
        <Interruptor nombre="Avisos del día" prendido={prendido} alCambiar={setPrendido} />
      </div>
      <SelectorV2
        etiqueta="Moneda"
        opciones={[
          { valor: "CRC", texto: "Colones" },
          { valor: "USD", texto: "Dólares" },
        ]}
        valor={moneda}
        alCambiar={setMoneda}
      />
    </Seccion>
  );
}

function Capas() {
  const detalle = usePopover();
  const [ultima, setUltima] = useState("ninguna");
  const [modal, setModal] = useState(false);
  const [hoja, setHoja] = useState(false);
  const [subvista, setSubvista] = useState<"a" | "b">("a");
  return (
    <>
      <Seccion
        id="menu"
        titulo="Menú"
        tokens="--mov-menu-abre 160 ms, --mov-menu-cierra 110 ms"
        reglas="Crece desde su botón y se va más rápido de lo que llegó: cerrar nunca hace esperar. Mientras se va, ya no se puede tocar."
      >
        <div style={fila}>
          <MenuV2
            etiqueta="Más acciones"
            acciones={[
              { texto: "Editar", alElegir: () => setUltima("Editar") },
              { texto: "Duplicar", alElegir: () => setUltima("Duplicar") },
            ]}
          />
          <span style={nombreDeToken} aria-live="polite">
            Elegida: {ultima}
          </span>
        </div>
      </Seccion>

      <Seccion
        id="navegacion"
        titulo="Navegación"
        tokens="--mov-navegacion 420 ms, --mov-subvista 200 ms"
        reglas="La página nueva entra de costado (420 ms) y se puede volver mientras entra. Dentro de una pantalla, la subvista cambia con un fundido corto, sin correr el resto."
      >
        <div style={fila}>
          <button
            type="button"
            className={subvista === "a" ? "mk-pl mk-on" : "mk-pl"}
            aria-pressed={subvista === "a"}
            onClick={() => setSubvista("a")}
          >
            Resumen
          </button>
          <button
            type="button"
            className={subvista === "b" ? "mk-pl mk-on" : "mk-pl"}
            aria-pressed={subvista === "b"}
            onClick={() => setSubvista("b")}
          >
            Detalle
          </button>
        </div>
        <div key={subvista} className={subvista === "a" ? "mk-inA" : "mk-inB"}>
          {subvista === "a" ? "La subvista «Resumen»." : "La subvista «Detalle»."}
        </div>
        <div style={{ overflow: "hidden", borderRadius: "var(--radio-campo)" }}>
          <div
            className="mk-card"
            data-pagina-que-entra
            style={{ animation: "mkv-push var(--mov-navegacion) backwards" }}
          >
            Una página que entra
          </div>
        </div>
      </Seccion>

      <Seccion
        id="tooltip"
        titulo="Ayuda contextual"
        tokens="--mov-tooltip 150 ms, --mov-tooltip-espera (reservado)"
        reglas="Aparece con un fundido, enseguida, al tocar o hacer clic. La espera de 300 ms al pasar el mouse queda para cuando se agregue esa apertura en escritorio."
      >
        <div style={fila}>
          <span>Patrimonio neto</span>
          <AyudaContextualV2 titulo="¿Qué es el patrimonio neto?">
            Lo que tenés menos lo que debés.
          </AyudaContextualV2>
        </div>
      </Seccion>

      <Seccion
        id="popover"
        titulo="Popover"
        tokens="--mov-popover 180 ms"
        reglas="Se asoma 4 px desde su botón. No es modal: se cierra con Escape o tocando afuera, y se va con el mismo fundido."
      >
        <span className="mks-ancla" ref={detalle.ancla} style={{ display: "block" }}>
          <button
            ref={detalle.disparador}
            type="button"
            className="mk-btn mk-sec"
            style={{ width: "100%" }}
            aria-expanded={detalle.abierto}
            aria-controls={detalle.abierto ? detalle.id : undefined}
            onClick={() => detalle.setAbierto(!detalle.abierto)}
          >
            Ver el detalle
          </button>
          <PopoverV2
            abierto={detalle.abierto}
            id={detalle.id}
            lado="inicio"
            etiqueta="Detalle del cobro"
          >
            <span className="mk-h2">Suscripción · ₡4.500</span>
          </PopoverV2>
        </span>
      </Seccion>

      <Seccion
        id="modal"
        titulo="Diálogo modal"
        tokens="--mov-hoja 550 ms, --mov-velo 300 ms, --mov-modal (reservado)"
        reglas="En v2 la confirmación es una hoja: sube con resorte y el velo oscurece detrás. Se puede responder antes de que termine de llegar. --mov-modal (220 ms, de 0,98 a 1) queda para cuando exista un diálogo centrado."
      >
        <button type="button" className="mk-btn mk-sec" onClick={() => setModal(true)}>
          Abrir el diálogo
        </button>
        <ConfirmarV2
          abierta={modal}
          titulo="¿Archivar la meta «Viaje»?"
          accion="Archivar"
          alConfirmar={() => setModal(false)}
          alCancelar={() => setModal(false)}
        >
          La podés recuperar desde Metas.
        </ConfirmarV2>
      </Seccion>

      <Seccion
        id="hoja"
        titulo="Hoja inferior"
        tokens="--mov-hoja 550 ms"
        reglas="Sube desde abajo con resorte y se puede cerrar mientras sube. Es una de las excepciones a los 250 ms: la distancia es larga y el resorte cuenta de dónde viene."
      >
        <button type="button" className="mk-btn mk-sec" onClick={() => setHoja(true)}>
          Abrir la hoja
        </button>
        <HojaV2 abierta={hoja} titulo="Una hoja de ejemplo" alCerrar={() => setHoja(false)}>
          <p className="mk-note">Se cierra con la X, con Escape o tocando el velo.</p>
        </HojaV2>
      </Seccion>
    </>
  );
}

function Resultados() {
  const [guardado, setGuardado] = useState(false);
  const [cifra, setCifra] = useState(0);
  const [progreso, setProgreso] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [ultima, setUltima] = useState("ninguna");
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <Seccion
        id="validacion"
        titulo="Validación"
        tokens="--mov-validacion 150 ms"
        reglas="Al salir del campo con un dato que no sirve, el mensaje aparece y el borde cambia de color. Sin temblor y sin vibrar: un error no se castiga."
      >
        <MontoV2 etiqueta="Monto" valorInicial="-500" />
      </Seccion>

      <Seccion
        id="exito"
        titulo="Acción exitosa"
        tokens="--mov-exito 500 ms"
        reglas="Solo con el «ok» del servidor: el ícono de la confirmación llega con resorte y, en la app nativa, vibra la notificación de éxito."
      >
        {guardado ? (
          <EstadoV2 tipo="confirmacion" titulo="Gasto guardado">
            Quedó en Comida.
          </EstadoV2>
        ) : (
          <button type="button" className="mk-btn" onClick={() => setGuardado(true)}>
            Guardar el gasto
          </button>
        )}
      </Seccion>

      <Seccion
        id="cifra"
        titulo="Cambio de una cifra"
        tokens="La rueda de CifraQueRuedaV2"
        reglas="Los dígitos ruedan de la cifra anterior a la nueva cuando cambia con la pantalla abierta. Al llegar no rueda: está la que es. El lector de pantalla oye el valor final."
      >
        <CifraQueRuedaV2
          texto={CIFRAS_QUE_RUEDAN[cifra % CIFRAS_QUE_RUEDAN.length] ?? CIFRAS_QUE_RUEDAN[0]}
        />
        <button type="button" className="mk-btn mk-sec" onClick={() => setCifra((c) => c + 1)}>
          Cambiar la cifra
        </button>
      </Seccion>

      <Seccion
        id="progreso"
        titulo="Progreso de una meta"
        tokens="--mov-progreso 900 ms, --mov-progreso-cambio 700 ms, --mov-columnas 800 ms"
        reglas="La barra se llena al verse por primera vez y se corre con resorte cuando cambia el valor. Las columnas suben una sola vez. Cuentan un cambio: por eso pasan de 250 ms."
      >
        <div className="mk-bar">
          <i style={{ width: `${PROGRESOS[progreso % PROGRESOS.length] ?? PROGRESOS[0]}%` }} />
        </div>
        <button type="button" className="mk-btn mk-sec" onClick={() => setProgreso((p) => p + 1)}>
          Aportar a la meta
        </button>
        <div className="mk-vb" role="img" aria-label="Gastos de los últimos cuatro meses">
          {COLUMNAS.map((alto, i) => (
            <div key={i}>
              <i style={{ height: `${alto}%`, background: "var(--color-acento)" }} />
            </div>
          ))}
        </div>
      </Seccion>

      <Seccion
        id="carga"
        titulo="Carga"
        tokens="--mov-carga 200 ms, --mov-carga-pulso 1,4 s"
        reglas="El esqueleto late mientras espera (con «Reducir movimiento», quieto) y el contenido llega con un fundido cruzado del mismo alto: la pantalla no salta."
      >
        {cargando ? (
          <EsqueletoV2 formas={["linea", "cifra"]} />
        ) : (
          <div className="mks-aparece" style={columna}>
            <span className="mk-ey">Disponible hoy</span>
            <span className="mk-big">₡84.500</span>
          </div>
        )}
        <button type="button" className="mk-btn mk-sec" onClick={() => setCargando((c) => !c)}>
          {cargando ? "Que llegue el contenido" : "Volver a cargar"}
        </button>
      </Seccion>

      <Seccion
        id="expandir"
        titulo="Contenido que se expande"
        tokens="--mov-expandir 220 ms"
        reglas="El cuerpo se abre a su alto real y la flecha gira. Es la única excepción a «sin cambiar el diseño»: cambiar el alto es lo que se pide."
      >
        <ExpandibleV2 titulo="De qué está hecho el total">
          <p className="mk-note">Ingresos fijos, ingresos variables y lo que llegó de metas.</p>
        </ExpandibleV2>
      </Seccion>

      <Seccion
        id="arrastre"
        titulo="Arrastrar"
        tokens="--mov-arrastre-suelta 420 ms"
        reglas="Bajo el dedo, sin demora. Al soltar se abre o vuelve con la curva de la navegación. Cruzar el punto en que quedaría abierto da un tic en la app nativa."
      >
        <div style={{ overflow: "hidden" }}>
          <div className="mk-rows">
            <RenglonQueSeDesliza
              fila={FILA_QUE_SE_DESLIZA}
              abierta={abierta}
              alAbrir={setAbierta}
              alPedirSobre={() => setUltima("Sobre")}
              alPedirBorrar={() => setUltima("Borrar")}
              alPedirEditar={() => setUltima("Editar")}
            />
          </div>
        </div>
        <span style={nombreDeToken} aria-live="polite">
          Pidió: {ultima}
        </span>
      </Seccion>
    </>
  );
}

/** Un botón por cada vibración. Solo funcionan en la app nativa; en la web no hacen nada. */
function Haptica() {
  const [nativa, setNativa] = useState(false);
  useEffect(() => setNativa(isCapacitor()), []);
  return (
    <Seccion
      id="haptica"
      titulo="Háptica"
      tokens="vibrar(): seleccion, guardado, toque"
      reglas="Tres momentos y nada más: elegir una opción o cruzar un umbral (tic de selección), el éxito confirmado por el servidor (notificación de éxito) y la respuesta de la app (toque ligero). Nunca ante un error ni al presionar un botón común. Estos botones solo vibran dentro de la app."
    >
      <button
        type="button"
        className="mk-btn mk-sec"
        disabled={!nativa}
        onClick={() => vibrar("seleccion")}
      >
        Selección
      </button>
      <button
        type="button"
        className="mk-btn mk-sec"
        disabled={!nativa}
        onClick={() => vibrar("guardado")}
      >
        Éxito
      </button>
      <button
        type="button"
        className="mk-btn mk-sec"
        disabled={!nativa}
        onClick={() => vibrar("toque")}
      >
        Toque
      </button>
    </Seccion>
  );
}

export function VitrinaMovimiento() {
  const c = useControles();
  return (
    <PantallaV2 ojo="Interno · no se publica" titulo="Movimiento">
      <div className="mk-card" data-vitrina-lista={c.lista ? "" : undefined}>
        <div className="mk-rows">
          <Interruptor nombre="Reducir movimiento" prendido={c.reducir} alCambiar={c.setReducir} />
          <Interruptor nombre="Cámara lenta (×0,25)" prendido={c.lenta} alCambiar={c.setLenta} />
        </div>
      </div>
      <Respuesta />
      <Seleccion />
      <Capas />
      <Resultados />
      <Haptica />
    </PantallaV2>
  );
}
