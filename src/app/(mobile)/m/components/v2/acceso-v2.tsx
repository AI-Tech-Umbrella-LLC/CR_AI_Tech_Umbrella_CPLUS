import Link from "next/link";

import "../../mockup-v2.css";
import "../../mockup-v2-vivo.css";
import "../../tokens-semanticos-v2.css";
import "../../direccion-c-v2.css";
import "../../estados-v2.css";
import "../../movimiento-v2.css";

import { PieLegal } from "@/components/legal/pie-legal";

import { MobileAppleButton } from "../mobile-apple-button";
import { MobileGoogleButton } from "../mobile-google-button";
import { AccesoConCorreoV2 } from "./acceso-con-correo-v2";

/**
 * Acceso de `/m` v2: el mockup `Acceso.dc.html`, con su marcado y sus clases. La marca y la
 * promesa arriba, centradas en lo que sobra; abajo, las formas de entrar y el pie legal.
 *
 * Con lo que la app tiene hoy (decisión de Memo, 4-dic): Apple —solo dentro de la app en iOS,
 * donde existe—, Google, y correo con contraseña. El enlace por correo y «Entrar con Face ID» del
 * mockup entran cuando existan; mientras, no se dibujan botones que no hacen nada.
 */
export function AccesoV2({ next = "/m" }: { next?: string } = {}) {
  return (
    <div className="mk-ph mk-app" data-acceso-v2>
      <main className="mk-sc" style={{ gap: 0 }}>
        <div
          className="mk-col"
          style={{ flex: 1, justifyContent: "center", alignItems: "flex-start", gap: 14 }}
        >
          <span
            className="mk-cp mk-l"
            aria-hidden="true"
            style={{ width: 56, height: 56, fontSize: 25 }}
          >
            C<i>+</i>
          </span>
          <h1 className="mk-cw" style={{ margin: 0 }}>
            CARTERA<i>+</i>
          </h1>
          <p className="mk-sub" style={{ fontSize: 16, maxWidth: 280 }}>
            Sabé cuánto podés gastar hoy sin descuidar lo que viene.
          </p>
        </div>
        <div className="mk-col" style={{ gap: 10 }}>
          <MobileAppleButton className="mk-btn mk-ink" />
          <MobileGoogleButton className="mk-btn mk-sec" next={next} />
          <div className="mk-r" style={{ gap: 12, margin: "6px 0" }}>
            <span style={{ flex: 1, height: 1, background: "var(--line)" }} />
            <span className="mk-mono">o con tu correo</span>
            <span style={{ flex: 1, height: 1, background: "var(--line)" }} />
          </div>
          <AccesoConCorreoV2 next={next} />
          {/* Lo que el mockup no dibuja y la app necesita: recuperar la contraseña y crear una
              cuenta. Como enlaces del mismo mockup. A 320 px no entran en una fila: el segundo baja,
              y el espacio entre filas es el doble de los 14 px que el área táctil (::after) suma
              arriba y abajo, para que las dos áreas no se pisen. */}
          <div
            className="mk-r"
            style={{
              justifyContent: "center",
              flexWrap: "wrap",
              columnGap: 18,
              rowGap: 28,
              marginTop: 4,
            }}
          >
            <Link className="mk-lk" href="/m/reset-password">
              ¿Olvidaste tu contraseña?
            </Link>
            <Link className="mk-lk" href="/m/signup">
              Crear una cuenta
            </Link>
          </div>
          <PieLegal voz="vos" className="mk-note mk-c" />
        </div>
      </main>
    </div>
  );
}
