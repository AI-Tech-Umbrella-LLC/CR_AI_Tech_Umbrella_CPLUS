import { AssistantConversation } from "@/components/ai/assistant-conversation";

import type { AsesorDatos } from "../../lib/asesor-datos";
import { ConversacionesV2 } from "./conversaciones-v2";
import { PantallaV2 } from "./pantalla-v2";

/**
 * Asesor de `/m` v2: el mockup `Asesor.dc.html`, con su marcado y sus clases. La conversación es
 * `AssistantConversation` —el mismo componente del panel y de la página de la web, con el mismo
 * hilo y las mismas tarjetas de confirmación— con la piel del mockup; acá va lo que es propio de
 * la pantalla: la cabecera con la marca y el botón de conversaciones.
 */
export function AsesorV2({
  datos,
  borrador,
  alCampo = false,
}: {
  datos: AsesorDatos;
  /** La pregunta ya redactada con la que se llega, sin enviar. */
  borrador?: string;
  /** Llegar con el cursor en el campo (quien viene a dictar). */
  alCampo?: boolean;
}) {
  const { vm } = datos;
  return (
    <PantallaV2
      ojo="My Agent C+"
      titulo="Asesor"
      cabecera={
        <div className="mk-r" style={{ gap: 12 }}>
          <span className="mk-cp mk-l" aria-hidden="true">
            C<i>+</i>
          </span>
          <div>
            <div className="mk-ey">My Agent C+</div>
            <h1 className="mk-h1" style={{ marginTop: 2 }}>
              Asesor
            </h1>
          </div>
        </div>
      }
      derecha={<ConversacionesV2 />}
    >
      <div className="mkv-asesor" data-asesor-v2>
        <AssistantConversation
          variant="mockup"
          greeting={vm.saludo}
          chips={vm.sugerencias}
          transcript={false}
          scanner
          initialDraft={borrador}
          autoFocus={alCampo}
          permisoIA={datos.permisoIA}
          placeholder="Preguntá sobre tu plata"
          inputLabel="Escribile al Asesor"
        />
      </div>
    </PantallaV2>
  );
}
