"use client";

import dynamic from "next/dynamic";

/**
 * El aviso del ritmo, cargado aparte: vive en todas las pantallas de la web y casi siempre no tiene
 * nada que decir, así que su código no va en el arranque de cada una. En el servidor no pinta nada,
 * así que diferirlo no mueve la pantalla.
 */
export const RhythmNudge = dynamic(() => import("./rhythm-nudge").then((m) => m.RhythmNudge), {
  ssr: false,
});
