"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { seLeyoAlgo, type PolizaEscaneada } from "@/lib/ai/poliza-escaneada";
import { prepararImagenRecibo } from "@/lib/image/prepare-image";

import { HojaV2, useAvisoV2 } from "./hoja-v2";
import { IconoV2 } from "./pantalla-v2";
import { dejarPolizaPendiente } from "./poliza-pendiente";

/** Lo que tarda como mucho la lectura del documento (la ruta tiene 60 s; la visión, ~40). */
const ESPERA_MS = 45_000;

/**
 * «Agregar póliza · O escaneá el documento»: la ficha punteada del mockup
 * `Patrimonio-Proteccion.dc.html`. Abre una hoja con las dos formas de agregarla: leerla de una
 * foto (la visión llena el formulario y la persona lo revisa antes de guardar) o llenarla a mano.
 */
export function AgregarPolizaV2({ hrefAgregar }: { hrefAgregar: string }) {
  const router = useRouter();
  const [abierta, setAbierta] = useState(false);
  const [leyendo, setLeyendo] = useState(false);
  const [aviso, avisar] = useAvisoV2();
  const foto = useRef<HTMLInputElement>(null);

  async function leer(archivo: File) {
    setLeyendo(true);
    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), ESPERA_MS);
    try {
      const img = await prepararImagenRecibo(archivo);
      const res = await fetch("/api/assistant/scan-policy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: img.base64, mimeType: img.mimeType }),
        signal: corte.signal,
      });
      const cuerpo = (await res.json().catch(() => null)) as {
        poliza?: PolizaEscaneada;
        error?: { message?: string };
      } | null;
      if (!res.ok || !cuerpo?.poliza)
        return avisar(cuerpo?.error?.message ?? "No se pudo leer el documento", "mal");
      if (!seLeyoAlgo(cuerpo.poliza))
        return avisar(
          "No pude leer la póliza. Probá con una foto más nítida o llenala a mano",
          "mal",
        );
      dejarPolizaPendiente(cuerpo.poliza);
      setAbierta(false);
      router.push(hrefAgregar);
    } catch {
      avisar(
        corte.signal.aborted ? "La lectura tardó demasiado. Probá de nuevo" : "Sin conexión",
        "mal",
      );
    } finally {
      clearTimeout(reloj);
      setLeyendo(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="mk-k"
        style={{
          gap: 8,
          padding: 14,
          border: "1.5px dashed var(--dim)",
          background: "none",
          boxShadow: "none",
          alignItems: "flex-start",
          justifyContent: "center",
          // Como el `button` del mockup, que no hereda el tamaño ni el interlineado del texto (acá
          // la hoja de estilos global hace que herede: se devuelve a lo del navegador).
          fontSize: "13.3333px",
          lineHeight: "normal",
        }}
        aria-haspopup="dialog"
        onClick={() => setAbierta(true)}
        data-agregar-poliza
      >
        <IconoV2 d="M12 5v14M5 12h14" />
        <b>Agregar póliza</b>
        <span className="mk-note">O escaneá el documento</span>
      </button>

      <HojaV2 abierta={abierta} titulo="Agregar póliza" alCerrar={() => setAbierta(false)}>
        <p className="mk-note">
          Con una foto de la póliza o del recibo de la prima, la leemos y llenamos el formulario. Lo
          revisás antes de guardar.
        </p>
        <input
          ref={foto}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(ev) => {
            const archivo = ev.target.files?.[0];
            ev.target.value = "";
            if (archivo) void leer(archivo);
          }}
        />
        <div className="mk-col" style={{ gap: 8 }}>
          <button
            type="button"
            className="mk-pl mk-go"
            disabled={leyendo}
            aria-busy={leyendo}
            onClick={() => foto.current?.click()}
            data-escanear-poliza
          >
            {leyendo ? "Leyendo el documento…" : "Escanear el documento"}
          </button>
          <Link className="mk-pl" href={hrefAgregar} onClick={() => setAbierta(false)}>
            Llenarla a mano
          </Link>
        </div>
      </HojaV2>
      {aviso}
    </>
  );
}
