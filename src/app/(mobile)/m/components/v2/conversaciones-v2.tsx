"use client";

import { useState } from "react";

import { retentionNoticeText } from "@/lib/ai/chat-retention";
import { emailTranscriptAction } from "@/modules/assistant/api/actions";

import { HojaV2 } from "./hoja-v2";

/**
 * El botón «Conversaciones anteriores» de la cabecera del Asesor. La app guarda UNA conversación
 * (no una lista de ellas) durante un tiempo; la hoja dice hasta dónde llega y deja pedir por
 * correo la de hoy, que es lo que la pantalla anterior ofrecía arriba del hilo.
 */
export function ConversacionesV2() {
  const [abierta, setAbierta] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<string | null>(null);

  const enviar = async () => {
    if (enviando) return;
    setEnviando(true);
    setResultado(null);
    try {
      const res = await emailTranscriptAction();
      setResultado(res.message ?? (res.ok ? "Te la mandamos." : "No se pudo enviar."));
    } catch {
      setResultado("No se pudo enviar.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className="mk-ib"
        aria-label="Conversaciones anteriores"
        aria-haspopup="dialog"
        onClick={() => setAbierta(true)}
      >
        <svg className="mk-ic" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      </button>
      <HojaV2
        abierta={abierta}
        titulo="Conversaciones anteriores"
        alCerrar={() => setAbierta(false)}
      >
        <p className="mk-note">
          Con el Asesor hay una sola conversación, que sigue donde la dejaste.{" "}
          {retentionNoticeText()}
        </p>
        <div className="mk-r">
          <button type="button" className="mk-pl" onClick={enviar} disabled={enviando}>
            {enviando ? "Enviando…" : "Enviarme por correo la de hoy"}
          </button>
        </div>
        {resultado ? (
          <p className="mk-note" role="status">
            {resultado}
          </p>
        ) : null}
      </HojaV2>
    </>
  );
}
