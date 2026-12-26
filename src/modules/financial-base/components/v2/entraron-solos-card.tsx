"use client";

/**
 * «Entraron solos»: las compras que el correo del banco registró sin pasar por «Por revisar», con
 * «Deshacer». Plegada, para no competir con lo que sí espera algo de la persona. Sin filas no
 * dibuja nada. La usan la web y la pantalla anterior de /m, cada una con sus clases y con su
 * propio aviso (son dos proveedores distintos).
 */
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import type { RegistradoSolo } from "@/modules/financial-base/services/registro-solo-service";
import {
  comercioDe,
  detalleDe,
  montoDe,
  QUE_SON,
  useDeshacerSolo,
} from "@/modules/financial-base/components/v2/use-deshacer-solo";

const PIELES = {
  web: { caja: "card", boton: "btn btn-secondary", relleno: "0 18px", margen: 0 },
  m: { caja: "m-cc", boton: "m-btn m-btn-secondary", relleno: "0 14px", margen: 12 },
} as const;

/** La de la web. */
export function EntraronSolosCard({ filas }: { filas: RegistradoSolo[] }) {
  const toast = useToast();
  return (
    <EntraronSolosPlegada
      filas={filas}
      piel="web"
      avisar={(texto, tono) => toast(texto, tono === "mal" ? "error" : undefined)}
    />
  );
}

export function EntraronSolosPlegada({
  filas,
  piel,
  avisar,
}: {
  filas: RegistradoSolo[];
  piel: keyof typeof PIELES;
  avisar: (texto: string, tono: "bien" | "mal") => void;
}) {
  const { visibles, titulo, deshacer, ocupado, deshaciendo } = useDeshacerSolo(filas, avisar);
  if (visibles.length === 0) return null;
  const verboDe = (f: RegistradoSolo) => (deshaciendo(f) ? "Deshaciendo…" : "Deshacer");
  const { caja, boton, relleno, margen } = PIELES[piel];

  return (
    <details className={`${caja} plegable`} style={{ padding: 0, marginBottom: margen }}>
      <summary
        ref={titulo}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          minHeight: 44,
          padding: relleno,
          cursor: "pointer",
          fontSize: 13,
          fontWeight: 500,
          color: "var(--ink-2)",
        }}
      >
        Entraron solos ({visibles.length})
        <Icon name="chev" className="plegable-flecha" />
      </summary>
      <div style={{ padding: relleno }}>
        <p className="muted" style={{ fontSize: 12, margin: "0 0 10px" }}>
          {QUE_SON}
        </p>
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {visibles.map((f) => (
            <li
              key={f.id}
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: "6px 12px",
                padding: "10px 0",
                borderTop: "1px solid var(--line)",
              }}
            >
              <div style={{ flex: "1 1 160px", minWidth: 0, overflowWrap: "break-word" }}>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>{comercioDe(f)}</div>
                <div className="muted" style={{ fontSize: 12 }}>
                  {detalleDe(f)}
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "flex-end",
                  alignItems: "center",
                  gap: "6px 14px",
                  marginLeft: "auto",
                }}
              >
                <span className="tnum" style={{ fontWeight: 600, fontSize: 13.5 }}>
                  {montoDe(f)}
                </span>
                <button
                  type="button"
                  className={boton}
                  style={{ minHeight: 44, fontSize: 13.5 }}
                  aria-label={`${verboDe(f)} ${comercioDe(f)}, ${montoDe(f)}`}
                  disabled={ocupado}
                  onClick={() => deshacer(f.id)}
                >
                  {verboDe(f)}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
