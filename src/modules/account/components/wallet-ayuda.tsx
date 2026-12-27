"use client";

/** La hoja «Si no llega nada» de «Pagos con Apple Wallet». Se carga al abrirla. */
import { Modal } from "@/components/ui/modal";
import { HelpTip } from "@/components/shared/help-tip";
import { CORREO_SOPORTE } from "@/modules/account/components/wallet-guiado";
import { Paso } from "@/modules/account/components/wallet-paso";

/** Lo que más falla cuando el pago no llega, en orden de probabilidad. */
const AYUDA_SIN_LLEGAR: { titulo: string; tip: string }[] = [
  {
    titulo: "Datos móviles para Wallet y Atajos",
    tip: "En Ajustes → Datos móviles, activá Wallet y Atajos. Sin eso, el atajo no sale cuando pagás fuera del Wi-Fi.",
  },
  {
    titulo: "Ejecutar inmediatamente",
    tip: "En Atajos → Automatización → «Cartera + Pago», elegí Ejecutar inmediatamente. Si pide confirmación, el pago queda esperando hasta que la toques.",
  },
  {
    titulo: "Borrá los atajos duplicados",
    tip: "Si en Atajos aparece «Cartera + Pago 2», «Probar conexión» corre el viejo. Dejá uno solo, llamado exactamente «Cartera + Pago».",
  },
  {
    titulo: "Generar una llave nueva",
    tip: "Si la notificación dice que la llave no es válida, generá una nueva acá, borrá el atajo y volvé a agregarlo con la llave nueva.",
  },
];

/** Lo mismo, para el atajo de notificaciones. */
const AYUDA_SIN_LLEGAR_AVISOS: typeof AYUDA_SIN_LLEGAR = [
  {
    titulo: "La automatización, encendida",
    tip: "En «Cartera + Avisos», revisá que estén elegidas Wallet y la app de tu banco, que no pida confirmación y que pueda correr con el iPhone bloqueado.",
  },
  {
    titulo: "Que la notificación se pueda leer",
    tip: "En Ajustes, Notificaciones, permití ver el contenido de las de Wallet y las de tu banco. Si llega oculta, el atajo no recibe el monto ni el comercio.",
  },
  {
    titulo: "Datos móviles para Atajos",
    tip: "En Ajustes, Datos móviles, activá Atajos. Sin eso, no sale nada cuando pagás fuera del Wi-Fi.",
  },
  AYUDA_SIN_LLEGAR.at(-1)!,
];

/** Hoja «Si no llega nada»: las causas, cada una con su ayuda, y el correo de soporte. */
export function AyudaSinLlegar({
  conAvisos,
  onClose,
  onRegenerar,
  pending,
}: {
  /** El atajo de notificaciones (iOS 27) y no el de Apple Pay. */
  conAvisos: boolean;
  onClose: () => void;
  onRegenerar: () => void;
  pending: boolean;
}) {
  return (
    <Modal title="Si no llega nada" sub="Revisá esto en tu iPhone." onClose={onClose}>
      <div className="modal-body">
        <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 12 }}>
          {(conAvisos ? AYUDA_SIN_LLEGAR_AVISOS : AYUDA_SIN_LLEGAR).map((item, i) => (
            <li key={item.titulo} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Paso n={i + 1} />
              <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--ink)" }}>
                {item.titulo}
              </span>
              <HelpTip text={item.tip} label={item.titulo} />
            </li>
          ))}
        </ol>
        <p style={{ fontSize: 13, color: "var(--ink-2)", margin: "16px 0 0" }}>
          ¿Sigue sin llegar? Escribinos a{" "}
          <a href={`mailto:${CORREO_SOPORTE}?subject=Pagos%20con%20Apple%20Wallet`}>
            {CORREO_SOPORTE}
          </a>
          .
        </p>
      </div>
      <div className="modal-foot">
        <button type="button" className="btn" onClick={onRegenerar} disabled={pending}>
          Generar llave nueva
        </button>
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Listo
        </button>
      </div>
    </Modal>
  );
}
