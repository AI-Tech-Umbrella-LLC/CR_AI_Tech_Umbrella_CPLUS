import Link from "next/link";

import "../../mockup-v2.css";
import "../../mockup-v2-vivo.css";

import { CerrarSesionForm } from "../cerrar-sesion-form";
import { AvisoAperturaV2 } from "./aviso-apertura-v2";
import { IconoV2 } from "./pantalla-v2";
import { RestaurarComprasV2 } from "./restaurar-compras-v2";

const LO_QUE_VIENE = [
  {
    titulo: "Saber cuánto podés gastar hoy",
    detalle: "Sin descuidar lo que viene en el mes",
    icono: (
      <>
        <rect x="3" y="6" width="18" height="13" rx="3" />
        <path d="M3 10h18M16 14.5h2" />
      </>
    ),
  },
  {
    titulo: "Registrar con una foto",
    detalle: "El recibo se lee solo y vos confirmás",
    icono: (
      <>
        <rect x="3" y="7" width="18" height="13" rx="3" />
        <circle cx="12" cy="13.5" r="3.5" />
        <path d="M8 7l1.5-3h5L16 7" />
      </>
    ),
  },
  {
    titulo: "Preguntarle a tu Asesor",
    detalle: "Responde con tus números",
    icono: <path d="M21 15a2 2 0 0 1-2 2H8l-4 3V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z" />,
  },
];

/**
 * La primera pantalla de una cuenta sin plan mientras las suscripciones estén cerradas: el mockup
 * `Primera-Vez-Cerrada.dc.html` del lienzo, aprobado por Memo el 25-dic-2026. No muestra planes,
 * precios ni nada que comprar. `data-sin-plan`: la barra de Términos va al pie (`legal-movil.css`).
 */
export function PrimeraVezV2({ nombre, yaPedido }: { nombre: string | null; yaPedido: boolean }) {
  return (
    <div className="mk-ph mk-app" data-primera-vez data-sin-plan>
      <main className="mk-sc" style={{ gap: 16 }}>
        <div className="mk-r mk-sp">
          <span className="mk-cp mk-l" aria-hidden="true">
            C<i>+</i>
          </span>
          <Link className="mk-lk mkv-enlace" href="/m/perfil">
            Mi cuenta
          </Link>
        </div>
        <div className="mk-col" style={{ gap: 10, marginTop: 28 }}>
          <h1 className="mk-h1" style={{ margin: 0 }}>
            Tu cuenta está lista{nombre ? `, ${nombre}` : ""}. Nosotros, casi
          </h1>
          <p className="mk-sub" style={{ fontSize: 15 }}>
            Estamos terminando los planes nuevos. Todavía no hay nada que pagar ni que elegir.
          </p>
        </div>
        <h2 className="mk-h2" style={{ marginTop: 12 }}>
          Lo que vas a poder hacer
        </h2>
        <div className="mk-card" style={{ padding: "4px 16px" }}>
          <div className="mk-rows">
            {LO_QUE_VIENE.map((x) => (
              <div className="mk-row" style={{ minHeight: 72 }} key={x.titulo}>
                <span className="mk-bub">
                  <IconoV2 className="mk-tp">{x.icono}</IconoV2>
                </span>
                <div className="mk-t">
                  <b>{x.titulo}</b>
                  <span>{x.detalle}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="mk-col mk-mt" style={{ gap: 8, paddingTop: 12 }}>
          <AvisoAperturaV2 yaPedido={yaPedido} />
          <div
            className="mk-r"
            style={{ justifyContent: "center", flexWrap: "wrap", gap: "0 18px" }}
          >
            <RestaurarComprasV2 />
            <CerrarSesionForm>
              <button className="mk-lk mkv-enlace" type="submit">
                Cerrar sesión
              </button>
            </CerrarSesionForm>
          </div>
        </div>
      </main>
    </div>
  );
}
