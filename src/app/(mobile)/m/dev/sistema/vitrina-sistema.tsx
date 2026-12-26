"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

import { PantallaV2 } from "../../components/v2/pantalla-v2";
import { AyudaContextualV2 } from "../../components/sistema/ayuda-contextual-v2";
import { ConfirmarV2 } from "../../components/sistema/confirmar-v2";
import { EsqueletoV2 } from "../../components/sistema/esqueleto-v2";
import { EstadoV2 } from "../../components/sistema/estado-v2";
import { FechaV2 } from "../../components/sistema/fecha-v2";
import { MenuV2 } from "../../components/sistema/menu-v2";
import { MontoV2 } from "../../components/sistema/monto-v2";
import { PopoverV2, usePopover } from "../../components/sistema/popover-v2";
import { SelectorV2 } from "../../components/sistema/selector-v2";
import { TablaFinancieraV2 } from "../../components/sistema/tabla-financiera-v2";
import {
  CIFRAS,
  COLORES,
  COLUMNAS,
  ELEVACIONES,
  ESPACIOS,
  FILAS,
  RADIOS,
  SERIES,
  SOBRES,
  TIPOGRAFIA,
  TOTAL,
} from "./vitrina-datos";

type Direccion = "actual" | "c";
type Apariencia = "app" | "light" | "dark";

/**
 * La dirección y la apariencia de la vitrina se aplican al `<html>` MIENTRAS la vitrina está
 * abierta y se devuelven como estaban al salir: no se guardan en ningún lado. Así se ve cada
 * componente en las cuatro combinaciones sin tocar la preferencia de la persona.
 *
 * La URL elige el punto de partida (`?direccion=c&apariencia=dark`), para que las pruebas
 * abran siempre la misma combinación.
 */
function useVistaDeLaVitrina() {
  const [direccion, setDireccion] = useState<Direccion>("actual");
  const [apariencia, setApariencia] = useState<Apariencia>("app");
  const [lista, setLista] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("direccion") === "c") setDireccion("c");
    const a = q.get("apariencia");
    if (a === "light" || a === "dark") setApariencia(a);
    setLista(true);
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    const antes = {
      direccion: html.getAttribute("data-direccion"),
      tema: html.getAttribute("data-theme"),
    };
    if (direccion === "c") html.setAttribute("data-direccion", "c");
    else html.removeAttribute("data-direccion");
    if (apariencia !== "app") html.setAttribute("data-theme", apariencia);
    return () => {
      if (antes.direccion === null) html.removeAttribute("data-direccion");
      else html.setAttribute("data-direccion", antes.direccion);
      if (antes.tema !== null) html.setAttribute("data-theme", antes.tema);
    };
  }, [direccion, apariencia]);

  return { direccion, setDireccion, apariencia, setApariencia, lista };
}

const columna: CSSProperties = { display: "flex", flexDirection: "column", gap: "var(--esp-3)" };
const fila: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: "var(--esp-2)",
  alignItems: "center",
};
// Los nombres de token en letra mono y sin ligaduras: «--» no puede leerse como un solo guion.
const nombre: CSSProperties = {
  font: "var(--nota)",
  fontFamily: "var(--font-space-mono), ui-monospace, monospace",
  fontVariantLigatures: "none",
  color: "var(--texto-secundario)",
  overflowWrap: "anywhere",
};

/** Una entrada de la vitrina. Las reglas de uso van en el «?», no en un párrafo. */
function Seccion({
  id,
  titulo,
  reglas,
  children,
}: {
  id: string;
  titulo: string;
  reglas: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="mk-card" aria-labelledby={`${id}-titulo`} data-vitrina-seccion>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "var(--esp-2)",
        }}
      >
        <h2 id={`${id}-titulo`} className="mk-h2">
          {titulo}
        </h2>
        <AyudaContextualV2 titulo={`Cómo usar: ${titulo}`}>{reglas}</AyudaContextualV2>
      </div>
      {children}
    </section>
  );
}

/** Una muestra con su nombre debajo: el estado se ve y se lee. */
function Muestra({ nombre: n, children }: { nombre: string; children: ReactNode }) {
  return (
    <div style={columna} data-muestra={n}>
      {children}
      <span style={nombre}>{n}</span>
    </div>
  );
}

function Tokens() {
  const caja: CSSProperties = {
    width: 44,
    height: 44,
    borderRadius: "var(--radio-campo)",
    boxShadow: "inset 0 0 0 1px var(--linea)",
  };
  return (
    <>
      <Seccion
        id="colores"
        titulo="Color"
        reglas="Siempre el token semántico (--estado-negativo), nunca el valor. El rojo es para lo que resta; el verde, para lo que suma. Las series de gráficos van en este orden fijo: el mismo dato lleva el mismo color en toda la app."
      >
        <div style={fila}>
          {COLORES.map((t) => (
            <Muestra key={t} nombre={t}>
              <span style={{ ...caja, background: `var(${t})` }} aria-hidden="true" />
            </Muestra>
          ))}
        </div>
        <div style={fila}>
          {SERIES.map((t) => (
            <Muestra key={t} nombre={t}>
              <span style={{ ...caja, background: `var(${t})` }} aria-hidden="true" />
            </Muestra>
          ))}
        </div>
      </Seccion>

      <Seccion
        id="tipografia"
        titulo="Tipografía y cifras"
        reglas="Sora para títulos y cifras; Manrope para el texto. Toda cifra lleva números tabulares, para que las columnas no bailen al cambiar un dígito. La dirección C agranda el título y la cifra principal: no se escriben tamaños sueltos."
      >
        {TIPOGRAFIA.map(({ token, muestra }) => (
          <Muestra key={token} nombre={token}>
            <span style={{ font: `var(${token})` }}>{muestra}</span>
          </Muestra>
        ))}
        {CIFRAS.map(({ token, muestra }) => (
          <Muestra key={token} nombre={token}>
            <span style={{ font: `var(${token})`, fontVariantNumeric: "var(--cifra-numeros)" }}>
              {muestra}
            </span>
          </Muestra>
        ))}
      </Seccion>

      <Seccion
        id="forma"
        titulo="Espacio, radios y elevación"
        reglas="La separación sale de la escala --esp-1 a --esp-7. Cada pieza tiene su radio: campo, botón, tarjeta, vidrio, hoja. La elevación es de tres pasos; en oscuro la da el borde más que la sombra."
      >
        <div style={fila}>
          {ESPACIOS.map((t) => (
            <Muestra key={t} nombre={t}>
              <span
                style={{
                  display: "block",
                  width: `var(${t})`,
                  height: 24,
                  background: "var(--color-acento)",
                }}
                aria-hidden="true"
              />
            </Muestra>
          ))}
        </div>
        <div style={fila}>
          {RADIOS.map((t) => (
            <Muestra key={t} nombre={t}>
              <span
                style={{
                  ...caja,
                  width: 64,
                  height: 64,
                  borderRadius: `var(${t})`,
                  background: "var(--color-superficie-2)",
                }}
                aria-hidden="true"
              />
            </Muestra>
          ))}
        </div>
        <div style={fila}>
          {ELEVACIONES.map((t) => (
            <Muestra key={t} nombre={t}>
              <span
                style={{
                  display: "block",
                  width: 64,
                  height: 64,
                  borderRadius: "var(--radio-tarjeta)",
                  background: "var(--color-superficie)",
                  boxShadow: `var(${t})`,
                }}
                aria-hidden="true"
              />
            </Muestra>
          ))}
        </div>
      </Seccion>

      <Seccion
        id="materiales"
        titulo="Materiales"
        reglas="Vidrio y vidrio líquido solo sobre gráficos, filas del libro y la barra; nunca debajo de una cifra que haya que leer. Con «Reducir transparencia» del sistema, los dos vuelven a una superficie opaca."
      >
        <div className="mk-card" data-material="opaco">
          <span className="mk-h2">Opaco</span>
          <span style={nombre}>--material-opaco</span>
        </div>
        <div className="mk-card mk-vidrio" data-material="vidrio">
          <span className="mk-h2">Vidrio</span>
          <span style={nombre}>--material-vidrio · solo en la dirección C</span>
        </div>
        <div
          className="mk-lq"
          data-material="liquido"
          style={{ padding: "var(--esp-4)", borderRadius: "var(--radio-vidrio)" }}
        >
          <span className="mk-h2">Vidrio líquido</span>
          <span style={{ ...nombre, display: "block" }}>
            --material-liquido · solo en la dirección C
          </span>
        </div>
      </Seccion>
    </>
  );
}

function Botones() {
  return (
    <Seccion
      id="botones"
      titulo="Botones y estados"
      reglas="Un botón principal por pantalla, con el verbo y el objeto («Guardar el gasto»). El rojo, solo para lo que no se deshace. Deshabilitado se atenúa; ocupado muestra el giro y no recibe toques. El foco del teclado siempre se ve."
    >
      <div style={columna}>
        <button type="button" className="mk-btn">
          Guardar el gasto
        </button>
        <button type="button" className="mk-btn mk-sec">
          Ahora no
        </button>
        <button type="button" className="mk-btn mk-ink">
          Ver el plan
        </button>
        <button type="button" className="mk-btn mks-peligro">
          Borrar la meta
        </button>
        <button type="button" className="mk-btn" disabled>
          Guardar el gasto
        </button>
        <button type="button" className="mk-btn" aria-busy="true">
          Guardando…
        </button>
      </div>
      <div style={fila}>
        <button type="button" className="mk-pl mk-on" aria-pressed="true">
          Mes
        </button>
        <button type="button" className="mk-pl" aria-pressed="false">
          Año
        </button>
        <button type="button" className="mk-ib" aria-label="Buscar">
          <svg className="mk-ic" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="6" />
            <path d="M20 20l-4.5-4.5" />
          </svg>
        </button>
      </div>
    </Seccion>
  );
}

function Campos() {
  const [fecha, setFecha] = useState("2026-12-18");
  const [sobre, setSobre] = useState("comida");
  return (
    <>
      <Seccion
        id="monto"
        titulo="Campo de moneda"
        reglas="Antes de guardar, el campo dice cómo lo va a guardar («Se guarda como ₡2.000»). «2 mil» y «1,5 millones» se entienden; otra palabra es un error con nombre, nunca otro número. Colones sin céntimos; dólares con dos decimales."
      >
        <MontoV2
          etiqueta="Monto del gasto"
          valorInicial="2 mil"
          ayuda="Podés escribir 2.000 o 2 mil."
        />
        <MontoV2 etiqueta="Monto en dólares" moneda="USD" valorInicial="1.250,50" />
        <MontoV2 etiqueta="Monto con error" valorInicial="dos mil" />
      </Seccion>

      <Seccion
        id="fecha"
        titulo="Fecha"
        reglas="Es el selector de fecha del teléfono: no se reemplaza por uno propio. El error dice qué está mal y cómo arreglarlo."
      >
        <FechaV2 etiqueta="Fecha del movimiento" valor={fecha} alCambiar={setFecha} />
        <FechaV2
          etiqueta="Fecha con error"
          valor="2027-02-01"
          maximo="2026-12-31"
          error="La fecha no puede ser después de hoy."
          alCambiar={() => undefined}
        />
      </Seccion>

      <Seccion
        id="selector"
        titulo="Selector"
        reglas="Para elegir uno entre pocos (hasta unos diez). Abre la lista nativa del teléfono. Si las opciones son dos o tres y se cambian seguido, mejor píldoras."
      >
        <SelectorV2 etiqueta="Sobre" opciones={SOBRES} valor={sobre} alCambiar={setSobre} />
      </Seccion>
    </>
  );
}

function Capas() {
  const [ultima, setUltima] = useState("");
  const detalle = usePopover();
  const [confirmar, setConfirmar] = useState<"cerrada" | "abierta" | "confirmando" | "hecha">(
    "cerrada",
  );

  useEffect(() => {
    if (confirmar !== "confirmando") return;
    const t = window.setTimeout(() => setConfirmar("hecha"), 900);
    return () => window.clearTimeout(t);
  }, [confirmar]);

  return (
    <>
      <Seccion
        id="menu"
        titulo="Menú contextual"
        reglas="Las acciones de una fila o tarjeta, detrás de «⋯». Se recorre con las flechas, Inicio y Fin; Escape lo cierra y el foco vuelve al botón. La acción de borrar va última y en rojo."
      >
        <div style={fila}>
          <span className="mk-h2">Almuerzo · ₡6.500</span>
          <MenuV2
            etiqueta="Más acciones del gasto"
            acciones={[
              { texto: "Editar el gasto", alElegir: () => setUltima("Editar el gasto") },
              { texto: "Mover a otro sobre", alElegir: () => setUltima("Mover a otro sobre") },
              {
                texto: "Borrar el gasto",
                alElegir: () => setUltima("Borrar el gasto"),
                peligro: true,
              },
            ]}
          />
        </div>
        <span role="status" style={nombre} data-vitrina-ultima>
          {ultima ? `Elegiste: ${ultima}` : ""}
        </span>
      </Seccion>

      <Seccion
        id="popover"
        titulo="Popover y ayuda"
        reglas="El popover no es modal: se abre junto a su botón y se cierra con Escape o tocando afuera. La ayuda del «?» es la regla del proyecto: las explicaciones van ahí, no en párrafos. En el teléfono abre una hoja; en escritorio, un globo."
      >
        <div style={columna}>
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
              <span className="mk-h2">Netflix · ₡7.900</span>
              <span style={{ ...nombre, display: "block" }}>Se cobra el 12 de cada mes.</span>
            </PopoverV2>
          </span>
          <AyudaContextualV2 titulo="¿Qué es el patrimonio neto?">
            Lo que tenés menos lo que debés. Sube cuando ahorrás o pagás deudas.
          </AyudaContextualV2>
        </div>
      </Seccion>

      <Seccion
        id="confirmar"
        titulo="Confirmación"
        reglas="Solo para lo que no se deshace. Dice la consecuencia en una frase y el botón nombra la acción («Borrar la meta», nunca «Aceptar»). Cancelar queda a mano. En la vitrina no se borra nada."
      >
        {confirmar === "hecha" ? (
          <EstadoV2
            tipo="confirmacion"
            titulo="La meta se borró"
            accion={{ texto: "Volver a probar", alTocar: () => setConfirmar("cerrada") }}
          >
            Es una prueba: no se borró nada de verdad.
          </EstadoV2>
        ) : (
          <button
            type="button"
            className="mk-btn mks-peligro"
            onClick={() => setConfirmar("abierta")}
          >
            Borrar la meta «Viaje»
          </button>
        )}
        <ConfirmarV2
          abierta={confirmar === "abierta" || confirmar === "confirmando"}
          titulo="¿Borrar la meta «Viaje»?"
          accion="Borrar la meta"
          peligro
          confirmando={confirmar === "confirmando"}
          alConfirmar={() => setConfirmar("confirmando")}
          alCancelar={() => setConfirmar("cerrada")}
        >
          Se borran la meta y su historial de aportes. Lo ahorrado no se toca.
        </ConfirmarV2>
      </Seccion>
    </>
  );
}

function Datos() {
  return (
    <>
      <Seccion
        id="tabla"
        titulo="Tabla financiera"
        reglas="Solo muestra: el total llega hecho por el motor, la tabla nunca suma. Cifras tabulares a la derecha y negativos con «−» y en rojo. En un teléfono angosto cada fila se apila con el nombre de su columna."
      >
        <TablaFinancieraV2
          titulo="De qué está hecho"
          columnas={COLUMNAS}
          filas={FILAS}
          total={TOTAL}
        />
      </Seccion>

      <Seccion
        id="carga"
        titulo="Cargando"
        reglas="El esqueleto ocupa el mismo alto que lo que va a llegar, para que la pantalla no salte. El lector de pantalla oye «Cargando…» una vez. Con «Reducir movimiento» no late."
      >
        <div data-estado="cargando">
          <EsqueletoV2 formas={["linea", "cifra", "fila"]} />
        </div>
        <div
          data-estado="con-datos"
          style={{ display: "flex", flexDirection: "column", gap: "var(--esp-4)" }}
        >
          <span className="mk-ey">Disponible hoy</span>
          <span className="mk-big">₡84.500</span>
          <span className="mk-row">Ahorro en metas y fondos</span>
        </div>
      </Seccion>

      <Seccion
        id="estados"
        titulo="Vacío, error y confirmación"
        reglas="Una frase que dice qué pasa y una sola acción que lo resuelve. El error tranquiliza («tus datos están a salvo») y ofrece reintentar. La confirmación se anuncia sin robar el foco."
      >
        <EstadoV2
          tipo="vacio"
          titulo="Todavía no hay movimientos"
          accion={{ texto: "Registrar el primero" }}
        >
          Cuando registres un gasto o un ingreso, aparece acá.
        </EstadoV2>
        <EstadoV2
          tipo="error"
          titulo="No pudimos cargar tus metas"
          accion={{ texto: "Intentar de nuevo" }}
        >
          Revisá la conexión. Tus datos están a salvo.
        </EstadoV2>
        <EstadoV2 tipo="confirmacion" titulo="Gasto guardado">
          Quedó en Comida, el 18 de diciembre.
        </EstadoV2>
      </Seccion>
    </>
  );
}

export function VitrinaSistema() {
  const vista = useVistaDeLaVitrina();
  return (
    <PantallaV2 ojo="Interno · no se publica" titulo="Sistema 2.0">
      <div className="mk-card" data-vitrina-lista={vista.lista ? "" : undefined}>
        <SelectorV2
          etiqueta="Dirección"
          opciones={[
            { valor: "actual", texto: "Actual" },
            { valor: "c", texto: "C (aprobada)" },
          ]}
          valor={vista.direccion}
          alCambiar={(v) => vista.setDireccion(v === "c" ? "c" : "actual")}
        />
        <SelectorV2
          etiqueta="Apariencia"
          opciones={[
            { valor: "app", texto: "La de la app" },
            { valor: "light", texto: "Clara" },
            { valor: "dark", texto: "Oscura" },
          ]}
          valor={vista.apariencia}
          alCambiar={(v) => vista.setApariencia(v === "light" || v === "dark" ? v : "app")}
        />
      </div>
      <Tokens />
      <Botones />
      <Campos />
      <Capas />
      <Datos />
    </PantallaV2>
  );
}
