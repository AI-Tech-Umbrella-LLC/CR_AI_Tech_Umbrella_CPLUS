"use client";

/**
 * El permiso para mandar datos a la IA de Google (App Store 5.1.2(i)): qué se manda, a quién y para
 * qué, con dos botones iguales. Se carga aparte y solo cuando hace falta.
 *
 * LO QUE DICE TIENE QUE SER LO QUE EL CÓDIGO MANDA. El mapa de los envíos está en
 * `tests/unit/permiso-ia-candado.test.ts`; si uno cambia, se cambia este texto y se sube
 * `PERMISO_IA_VERSION`, y todos vuelven a decidir.
 */
import { useEffect, useId, useRef, useState, type RefObject } from "react";

import { decidirPermisoIAAction } from "@/lib/ai/permiso/actions";
import { PERMISO_IA_VERSION } from "@/lib/ai/permiso/version";

import "./permiso-ia.css";

export type PielPermiso = "web" | "movil" | "mk";

const BOTON: Record<PielPermiso, string> = {
  web: "btn btn-secondary",
  movil: "m-btn m-btn-secondary",
  mk: "mk-btn mk-sec",
};

/** Cómo se llama en cada lugar: en la app del teléfono es «el Asesor». */
const ASESOR: Record<PielPermiso, string> = {
  web: "My Agent C+",
  movil: "My Agent C+",
  mk: "el Asesor",
};
const conMayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const TITULO_PERMISO_IA = "Antes de usar la IA";

export function PermisoIA({
  piel,
  conTitulo = true,
  enfocar = false,
  alDecidir,
}: {
  piel: PielPermiso;
  /** Falso dentro de una hoja o un modal, que ya llevan el título. */
  conTitulo?: boolean;
  /** La abrió la persona con un botón que ya no está: el foco entra por el comienzo. */
  enfocar?: boolean;
  /** Después de guardar: `true` si permitió. */
  alDecidir: (permitio: boolean) => void;
}) {
  const asesor = ASESOR[piel];
  const id = useId();
  const entrada = useRef<HTMLElement>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (enfocar) entrada.current?.focus();
  }, [enfocar]);

  const decidir = async (permite: boolean) => {
    if (guardando) return;
    setGuardando(true);
    setError(null);
    const r = await decidirPermisoIAAction(
      permite ? "permitido" : "rechazado",
      PERMISO_IA_VERSION,
    ).catch(() => ({ ok: false, message: "No hay conexión. Probá de nuevo." }));
    setGuardando(false);
    // «Ahora no» vale aunque no se haya podido guardar: sin permiso escrito no se manda nada.
    if (r.ok || !permite) return alDecidir(permite && r.ok);
    setError(r.message ?? "No pudimos guardar tu decisión. Probá de nuevo.");
  };

  return (
    <section
      className={conTitulo ? "pia" : "pia pia-hoja"}
      aria-labelledby={conTitulo ? id : undefined}
      aria-label={conTitulo ? undefined : TITULO_PERMISO_IA}
      data-permiso-ia
    >
      {/* En una ventana el texto se desplaza: con foco propio se lee desde arriba con el teclado. */}
      <div
        className="pia-texto"
        ref={conTitulo ? undefined : (entrada as RefObject<HTMLDivElement>)}
        tabIndex={conTitulo ? undefined : 0}
      >
        {conTitulo ? (
          <h2 id={id} ref={entrada as RefObject<HTMLHeadingElement>} tabIndex={-1}>
            {TITULO_PERMISO_IA}
          </h2>
        ) : null}
        <p>
          {conMayuscula(asesor)} y la lectura de fotos funcionan con Gemini, la IA de Google. Para
          usarlos, tenemos que mandarle datos tuyos a Google.
        </p>
        <div>
          <h3>Qué se manda</h3>
          <ul>
            <li>
              Lo que le escribís{piel === "mk" ? " al Asesor" : ` a ${asesor}`}: tus preguntas, la
              conversación reciente y los estados de cuenta que pegás.
            </li>
            <li>
              Tus finanzas: ingresos, movimientos, presupuesto, deudas, metas, inversiones, seguros
              y patrimonio. Si compartís un hogar, también las del hogar.
            </li>
            <li>
              Tu nombre y tu perfil: cómo te sentís y decidís con la plata, tu etapa de vida y
              cuántas personas dependen de vos. También lo que {asesor} recuerda de vos.
            </li>
            <li>Las fotos de recibos y pólizas que subís.</li>
          </ul>
        </div>
        <div>
          <h3>Para qué</h3>
          <p>
            Responder tus preguntas, leer tus fotos, sugerirte el sobre de un movimiento, escribir
            la nota de tu perfil y recordar lo que nos contás de vos.
          </p>
        </div>
        <p>
          Si elegís «Ahora no», todo eso se apaga y lo demás sigue igual. Si compartís un hogar y
          otra persona usa el Asesor, sus consultas incluyen las finanzas de todo el hogar, también
          las tuyas aunque elijas «Ahora no». Podés cambiarlo cuando quieras en{" "}
          {piel === "mk" ? "Cuenta" : "Configuración"}.
        </p>
        {/* Aparte, para no perder la foto que espera ni el lugar: leer no puede costar nada. */}
        <a href="/privacidad" target="_blank" rel="noopener">
          Leer la política de privacidad
        </a>
      </div>
      <div className="pia-botones">
        <button
          type="button"
          className={BOTON[piel]}
          aria-disabled={guardando}
          onClick={() => void decidir(true)}
        >
          Permitir
        </button>
        <button
          type="button"
          className={BOTON[piel]}
          aria-disabled={guardando}
          onClick={() => void decidir(false)}
        >
          Ahora no
        </button>
      </div>
      {error ? (
        <p className="pia-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}

/** Donde iba el campo de escribir, cuando la persona no permitió la IA. */
export function IAApagada({
  piel,
  conFoto = false,
  enfocar = false,
  alPedir,
}: {
  piel: PielPermiso;
  /** Llegó con la foto de un recibo elegida: sigue en el teléfono, sin mandar. */
  conFoto?: boolean;
  /** Lo que tenía el foco («Ahora no» o el campo) ya no está: pasa a este botón. */
  enfocar?: boolean;
  alPedir: () => void;
}) {
  const id = useId();
  const boton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (enfocar) boton.current?.focus();
  }, [enfocar]);
  return (
    <div className="pia-apagada" data-ia-apagada>
      <p role="status" id={id}>
        {conFoto
          ? "No leímos tu recibo porque la IA está apagada. Podés permitirla o registrar el gasto a mano."
          : `La IA está apagada: ${ASESOR[piel]} no responde ni leemos fotos. Lo demás sigue igual.`}
      </p>
      <button
        ref={boton}
        type="button"
        className={BOTON[piel]}
        aria-describedby={id}
        onClick={alPedir}
      >
        Permitir la IA
      </button>
    </div>
  );
}
