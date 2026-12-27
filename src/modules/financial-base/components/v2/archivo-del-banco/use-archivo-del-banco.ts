"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

import {
  agregarDelArchivoAction,
  compararArchivoAction,
  type ArchivoLeido,
} from "@/modules/financial-base/api/comparar-archivo-actions";
import type { Comparacion } from "@/modules/financial-base/engine/comparar-archivo";
import { parseCsv, type PreguntaDeMontos } from "@/modules/financial-base/engine/csv-parse";

import * as textos from "./textos-del-archivo";

/** Excel y varios bancos exportan en Windows-1252: leído como UTF-8 se pierden las tildes, y con
 *  ellas la columna «Descripción». */
async function leerTexto(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();
  const [a, b] = new Uint8Array(bytes);
  // «Texto Unicode» de Excel, que además separa con tabuladores.
  if (a === 0xff && b === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Lo que deja elegir el explorador de archivos: también lo separado por tabuladores. */
export const ARCHIVOS = ".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain";

/** Qué son los montos en positivo de un archivo que no lo dice. */
export type QueSonLosMontos = "gasto" | "ingreso";

/**
 * Subir el archivo del banco: leerlo, compararlo y agregar lo que falta. La misma lógica para la
 * hoja de /m y la ventana de la web; cada una pone sus controles.
 */
export function useArchivoDelBanco(monedaInicial: string) {
  const router = useRouter();
  const [moneda, setMoneda] = useState(monedaInicial);
  const [archivo, setArchivo] = useState<ArchivoLeido | null>(null);
  const [comparacion, setComparacion] = useState<Comparacion | null>(null);
  const [marcadas, setMarcadas] = useState<ReadonlySet<number>>(new Set());
  // El archivo no dice si los montos salieron o entraron: se pregunta antes de comparar.
  const [pregunta, setPregunta] = useState<(PreguntaDeMontos & { texto: string }) | null>(null);
  const [respuesta, setRespuesta] = useState<QueSonLosMontos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<"comparando" | "agregando" | null>(null);
  // `ocupado` llega recién con el siguiente dibujo; dos toques seguidos se frenan con esto.
  const enCurso = useRef(false);

  const mostrar = (c: Comparacion) => {
    setComparacion(c);
    setMarcadas(new Set(c.faltantes.map((f) => f.indice)));
  };

  const leerYComparar = async (
    leerlo: () => Promise<string | null>,
    positivos?: QueSonLosMontos,
  ) => {
    if (enCurso.current) return;
    enCurso.current = true;
    setOcupado("comparando");
    setError(null);
    try {
      const texto = await leerlo();
      if (texto === null) return setError(textos.NO_ES_CSV);
      const { rows, skipped, pregunta } = parseCsv(texto, moneda, positivos);
      if (pregunta) {
        setPregunta({ ...pregunta, texto });
        // De una tarjeta de crédito lo normal son compras: queda sugerido, pero se confirma.
        return setRespuesta(pregunta.deTarjeta ? "gasto" : null);
      }
      if (rows.length === 0) return setError(textos.SIN_MOVIMIENTOS);
      const leido = { filas: rows, sinEntender: skipped };
      const r = await compararArchivoAction(leido);
      if (!r.ok) return setError(r.message);
      setArchivo(leido);
      mostrar(r.comparacion);
    } catch {
      setError(textos.SIN_CONEXION);
    } finally {
      enCurso.current = false;
      setOcupado(null);
    }
  };

  const elegir = (file: File) => leerYComparar(() => leerTexto(file).catch(() => null));
  const contestar = async () => {
    if (pregunta && respuesta) await leerYComparar(async () => pregunta.texto, respuesta);
  };

  /** Agrega lo marcado y deja en pantalla la cuenta al día. */
  const agregar = async (accountId?: string) => {
    if (enCurso.current || !archivo || marcadas.size === 0) return;
    enCurso.current = true;
    setOcupado("agregando");
    setError(null);
    try {
      const r = await agregarDelArchivoAction(archivo, [...marcadas], accountId);
      if (!r.ok) return setError(r.message);
      mostrar(r.comparacion);
      router.refresh();
      if (r.sinAgregar > 0) setError(textos.noSeAgregaron(r.sinAgregar));
    } catch {
      setError(textos.SIN_CONEXION);
    } finally {
      enCurso.current = false;
      setOcupado(null);
    }
  };

  const alternar = (indice: number) =>
    setMarcadas((previas) => {
      const nuevas = new Set(previas);
      if (!nuevas.delete(indice)) nuevas.add(indice);
      return nuevas;
    });

  return {
    moneda,
    setMoneda,
    pregunta,
    respuesta,
    setRespuesta,
    contestar,
    comparacion,
    marcadas,
    alternar,
    error,
    ocupado,
    elegir,
    agregar,
    /** ¿Queda algo que se pueda marcar? Si no, el botón cierra. */
    hayParaAgregar: comparacion
      ? comparacion.faltantes.length + comparacion.porDecidir.length > 0
      : false,
  };
}
