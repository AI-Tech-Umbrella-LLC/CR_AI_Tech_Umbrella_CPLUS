import Link from "next/link";

import { Icon } from "@/components/ui/icon";
import { AVISO_PUERTA_CRECIMIENTO } from "@/lib/planes/bloqueo-crecimiento";

import { MChip, MContentCard } from "./content-kit";

/**
 * Una puerta a Crecimiento FUERA del panel (D5), para quien no lo tiene en su plan: en vez del
 * formulario, una línea y un enlace al panel bloqueado. Ese panel ya decide qué botón mostrar
 * según quién paga y dónde (Apple 3.1.1), así que acá no se nombra ni enlaza ninguna compra.
 */
export function AvisoPuertaCrecimiento({ texto, href }: { texto: string; href: string }) {
  return (
    <MContentCard style={{ marginTop: 4 }}>
      <div data-puerta-crecimiento>
        <MChip>
          <Icon
            name="lock"
            width={2.2}
            style={{ width: 12, height: 12, marginRight: 5, verticalAlign: "-1px" }}
          />
          No incluido en tu plan
        </MChip>
        <p className="muted" style={{ margin: "10px 0 12px", fontSize: 14, lineHeight: 1.5 }}>
          {texto}
        </p>
        <Link href={href} className="m-btn m-btn-block">
          {AVISO_PUERTA_CRECIMIENTO.enlace}
        </Link>
      </div>
    </MContentCard>
  );
}
