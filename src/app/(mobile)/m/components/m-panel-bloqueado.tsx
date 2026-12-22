import Link from "next/link";

import { Icon } from "@/components/ui/icon";
import { mShellV2Enabled } from "@/lib/flags";
import { BLOQUEO_CRECIMIENTO, type PanelCrecimiento } from "@/lib/planes/bloqueo-crecimiento";

import { inicialDeLaCuenta } from "../lib/inicial-v2";
import { quienPaga, TEXTO_PLAN_ACTIVO } from "../lib/quien-paga";
import { MChip, MContentCard, MDataRow } from "./content-kit";
import { MobileHeader } from "./mobile-header";
import { VerPlanesNavegador } from "./ver-planes-navegador";
import { VerPlanesTienda } from "./ver-planes-tienda";
import { PantallaV2 } from "./v2/pantalla-v2";
import { vistasDe } from "./v2/vistas-v2";

/**
 * Lo que ve en un panel de Crecimiento quien tiene un plan sin esa feature. La página lo muestra
 * ANTES de cargar datos. Los textos son los de `bloqueo-crecimiento.ts`, tal cual.
 *
 * Dentro de la app no se manda a comprar fuera de la tienda ni se nombra dónde se paga (Apple
 * 3.1.1): ahí el botón sale solo para quien paga en la tienda. En un navegador, quien no paga en
 * la tienda ni hereda el plan ve «Ver planes» hacia la web (ver `quienPaga`).
 */
export async function MPanelBloqueado({ panel }: { panel: PanelCrecimiento }) {
  const { nombre, para, beneficios } = BLOQUEO_CRECIMIENTO[panel];
  const paga = await quienPaga();

  return (
    <div data-panel-bloqueado={panel}>
      <MContentCard style={{ marginBottom: 16 }}>
        <MChip>
          <Icon
            name="lock"
            width={2.2}
            style={{ width: 12, height: 12, marginRight: 5, verticalAlign: "-1px" }}
          />
          No incluido en tu plan
        </MChip>
        <h2 className="h-title" style={{ margin: "12px 0 0", fontSize: 19 }}>
          {nombre}
        </h2>
        <p className="muted" style={{ margin: "6px 0 10px", fontSize: 14, lineHeight: 1.5 }}>
          {para}
        </p>
        {beneficios.map((b) => (
          <MDataRow
            key={b}
            dense
            leading={
              <Icon name="check" style={{ width: 17, height: 17, color: "var(--accent)" }} />
            }
            // `.m-dt` corta en un renglón: acá el beneficio se lee entero.
            title={<span style={{ display: "block", whiteSpace: "normal" }}>{b}</span>}
          />
        ))}
        {paga?.tipo === "tienda" ? (
          <VerPlanesTienda plataforma={paga.plataforma} textoSinCompra={TEXTO_PLAN_ACTIVO} />
        ) : paga?.tipo === "web" ? (
          <VerPlanesNavegador textoEnLaApp={TEXTO_PLAN_ACTIVO} />
        ) : paga ? (
          <p className="muted" style={{ margin: "16px 0 0", fontSize: 13 }}>
            {paga.texto}
          </p>
        ) : null}
      </MContentCard>
    </div>
  );
}

/**
 * La pantalla bloqueada: el encabezado, el panel y, si la página lo pide, lo que queda abierto
 * debajo (los fondos, en Protección). En el shell v2 es una pantalla más de Patrimonio, con su
 * marco y sus vistas.
 */
export async function MPantallaBloqueada({
  panel,
  vista,
  titulo,
  children,
}: {
  panel: PanelCrecimiento;
  /** La pestaña del núcleo Patrimonio que se está viendo. */
  vista: "resumen" | "inversiones" | "proteccion" | "libertad";
  /** El título del encabezado de siempre; en el shell v2 es el del núcleo. */
  titulo: string;
  children?: React.ReactNode;
}) {
  if (mShellV2Enabled()) {
    return (
      <div className="m-scroll">
        <PantallaV2
          ojo="Crecimiento"
          titulo="Patrimonio"
          etiquetaVistas="Vistas de Patrimonio"
          vistas={vistasDe("patrimonio", vista)}
          derecha={
            <Link className="mk-ib mk-av" href="/m/perfil" aria-label="Cuenta y configuración">
              {await inicialDeLaCuenta()}
            </Link>
          }
        >
          <MPanelBloqueado panel={panel} />
          {children}
        </PantallaV2>
      </div>
    );
  }

  return (
    <div className="m-scroll">
      <div className="m-pad">
        <MobileHeader
          variant="inner"
          eyebrow="Crecimiento"
          title={titulo}
          backHref="/m"
          backLabel="Volver a Inicio"
        />
        <MPanelBloqueado panel={panel} />
        {children}
      </div>
    </div>
  );
}
