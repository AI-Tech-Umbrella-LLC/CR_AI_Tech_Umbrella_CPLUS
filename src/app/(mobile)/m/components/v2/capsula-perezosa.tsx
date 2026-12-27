"use client";

import dynamic from "next/dynamic";

/** El chip y su hoja, en su propio trozo de JS: con la bandera apagada no se baja nunca. */
export const CapsulaPerezosa = dynamic(() => import("./capsula-v2").then((m) => m.CapsulaV2));
