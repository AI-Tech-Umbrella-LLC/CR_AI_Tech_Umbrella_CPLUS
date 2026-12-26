import { HelpTip } from "@/components/shared/help-tip";
import type { UltimoAviso } from "@/modules/account/services/ultimos-avisos-service";

const AYUDA =
  "Cuándo llegó el último aviso que pudimos leer de cada banco. Si pagaste hace poco y la fecha no cambia, revisá en tu correo que el reenvío siga encendido.";

/** «Último aviso de cada banco», en «Correos del banco» (web y /m). Sin avisos no dibuja nada. */
export function UltimosAvisos({ avisos }: { avisos: UltimoAviso[] }) {
  if (avisos.length === 0) return null;
  return (
    <div className="statecard" style={{ marginBottom: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span id="ultimos-avisos" style={{ fontWeight: 600, fontSize: 13.5 }}>
          Último aviso de cada banco
        </span>
        <HelpTip text={AYUDA} label="Para qué sirve esta fecha" />
      </div>
      <ul
        // Sin viñetas, VoiceOver deja de decir que es una lista.
        role="list"
        aria-labelledby="ultimos-avisos"
        style={{ listStyle: "none", margin: "8px 0 0", padding: 0, display: "grid", gap: 6 }}
      >
        {avisos.map((a) => (
          <li
            key={a.codigo}
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              gap: "0 12px",
              fontSize: 13,
              lineHeight: 1.5,
            }}
          >
            <span>{a.banco}</span>
            <span className="muted tnum">{a.cuando}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
