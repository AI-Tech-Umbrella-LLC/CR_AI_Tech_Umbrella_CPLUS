"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { guardarDatoDeProteccionAction } from "@/modules/wealth/api/actions";

import { PREGUNTAS, type PreguntaDeProteccion } from "../../lib/patrimonio-proteccion-v2";
import { HojaV2, useAvisoV2 } from "./hoja-v2";

/**
 * Una ficha de Patrimonio · Protección cuyo estado depende de algo que solo la persona sabe (si
 * cotiza al seguro social, si tiene vehículo). Es la misma ficha del mockup; tocarla abre la
 * pregunta, y la respuesta queda en su perfil.
 */
export function PreguntaDeProteccionV2({
  pregunta,
  estilo,
  estado,
  children,
}: {
  pregunta: PreguntaDeProteccion;
  estilo: React.CSSProperties;
  estado: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [abierta, setAbierta] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const [aviso, avisar] = useAvisoV2();
  const p = PREGUNTAS[pregunta];

  const contestar = (valor: boolean) =>
    iniciar(async () => {
      try {
        const res = await guardarDatoDeProteccionAction({ dato: pregunta, valor });
        if (!res.ok) return avisar(res.message ?? "No se pudo guardar", "mal");
        setAbierta(false);
        avisar("Listo, lo tomamos en cuenta");
        router.refresh();
      } catch {
        avisar("No se pudo guardar", "mal");
      }
    });

  return (
    <>
      <button
        type="button"
        className="mk-k mkv-ficha-pregunta"
        style={estilo}
        aria-haspopup="dialog"
        onClick={() => setAbierta(true)}
        data-riesgo={estado}
        data-pregunta={pregunta}
      >
        {children}
      </button>
      <HojaV2 abierta={abierta} titulo={p.titulo} alCerrar={() => setAbierta(false)}>
        <p className="mk-note">{p.nota}</p>
        <div className="mk-r">
          <button
            type="button"
            className="mk-pl mk-go"
            disabled={pendiente}
            onClick={() => contestar(true)}
          >
            {p.si}
          </button>
          <button
            type="button"
            className="mk-pl"
            disabled={pendiente}
            onClick={() => contestar(false)}
          >
            {p.no}
          </button>
        </div>
      </HojaV2>
      {aviso}
    </>
  );
}
