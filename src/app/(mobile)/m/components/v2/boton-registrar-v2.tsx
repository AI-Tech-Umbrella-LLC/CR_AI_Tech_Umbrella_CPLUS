"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";

import { Fab } from "../form-kit/fab";
import { EVENTO_REGISTRAR } from "../../lib/eventos-v2";

import type { DatosDeRegistrar } from "./registrar-v2";

/**
 * La hoja va en su PROPIO trozo de JS, igual que los formularios del menú de siempre: el «+» está
 * en todas las pantallas de `/m`, y la hoja —con su teclado, sus elecciones y sus acciones— no
 * tiene por qué pesarle al arranque de cada una.
 */
const RegistrarV2 = dynamic(() => import("./registrar-v2").then((m) => m.RegistrarV2), {
  ssr: false,
});

/** Cuánto se espera, con la pantalla ya a la vista, para traer la hoja: así el primer toque no la espera. */
const ESPERA_PARA_TRAER_MS = 1200;

/**
 * El «+» de `/m` v2: abre la hoja «Registrar un movimiento» del mockup (`RegistrarV2`). Se llama
 * igual que el de siempre («Registrar movimiento») y ocupa su mismo lugar sobre la barra.
 */
export function BotonRegistrarV2({
  alPedirMasOpciones,
  datosIniciales,
}: {
  /** «Más opciones»: abre el menú de siempre, con lo que la hoja del mockup no dibuja. */
  alPedirMasOpciones: () => void;
  /** Los datos ya resueltos, si quien lo monta los tiene (así se mide contra el mockup sin sesión). */
  datosIniciales?: DatosDeRegistrar;
}) {
  const [abierta, setAbierta] = useState(false);
  const [vez, setVez] = useState(0);
  const [traida, setTraida] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setTraida(true), ESPERA_PARA_TRAER_MS);
    return () => window.clearTimeout(id);
  }, []);

  // Pedido desde la paleta «Buscar o ir a…» (doc 22): abre la hoja y avisa que la atendió. Si
  // la pantalla no tiene «+», la paleta trae aquí con `?registrar=1` y la hoja abre al llegar.
  useEffect(() => {
    const abrirHoja = () => {
      setTraida(true);
      setVez((v) => v + 1);
      setAbierta(true);
    };
    const alPedir = (e: Event) => {
      e.preventDefault();
      abrirHoja();
    };
    window.addEventListener(EVENTO_REGISTRAR, alPedir);
    const url = new URL(window.location.href);
    if (url.searchParams.get("registrar") === "1") {
      url.searchParams.delete("registrar");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      abrirHoja();
    }
    return () => window.removeEventListener(EVENTO_REGISTRAR, alPedir);
  }, []);

  return (
    <>
      {/* El mismo botón de siempre: lo que cambia es lo que abre. */}
      <Fab
        label="Registrar movimiento"
        atajo="N"
        onClick={() => {
          setTraida(true);
          setVez((v) => v + 1);
          setAbierta(true);
        }}
      />

      {traida ? (
        <RegistrarV2
          abierta={abierta}
          vez={vez}
          alCerrar={() => setAbierta(false)}
          alPedirMasOpciones={alPedirMasOpciones}
          datosIniciales={datosIniciales}
        />
      ) : null}
    </>
  );
}
