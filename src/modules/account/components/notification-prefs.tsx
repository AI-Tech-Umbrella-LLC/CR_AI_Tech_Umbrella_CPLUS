"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateNotificationPrefAction } from "@/modules/account/api/actions";
import { HelpTip } from "@/components/shared/help-tip";
import { useToast } from "@/components/ui/toast";
import { pushEnabled } from "@/lib/flags";
import { filasDeGasto } from "@/lib/notifications/filas-de-gasto";
import type {
  AjusteDeGasto,
  AjustesDeGasto,
  NotificationPrefs,
  NotificationChannel,
} from "@/lib/notifications/preferences";

type Row = {
  key: NotificationChannel | AjusteDeGasto;
  label: string;
  hint?: string;
  ayuda?: string;
  disabled?: boolean;
  badge?: string;
};

const ROWS: Row[] = [
  { key: "inApp", label: "En la app", hint: "Avisos del día en “Qué noté”." },
  { key: "email", label: "Correo", hint: "Resumen semanal por correo." },
  {
    key: "push",
    label: "Notificaciones push",
    hint: "Avisos en tu dispositivo.",
    // Con la bandera prendida el canal existe: se puede apagar desde acá.
    ...(pushEnabled() ? {} : { disabled: true, badge: "Próximamente" }),
  },
];

/** Filas de canales con switch v2 (cuerpo de su set-row). */
export function NotificationPrefs({
  prefs,
  gastos,
}: {
  prefs: NotificationPrefs;
  gastos: AjustesDeGasto;
}) {
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState({ ...prefs, ...gastos });
  const [busy, setBusy] = useState<Row["key"] | null>(null);
  const deGastos: Row[] =
    pushEnabled() && state.push
      ? filasDeGasto(state).map((f) => ({
          key: f.id,
          label: f.nombre,
          hint: f.nota,
          ayuda: f.ayuda,
        }))
      : [];

  const toggle = async (key: Row["key"], next: boolean) => {
    setState((s) => ({ ...s, [key]: next }));
    setBusy(key);
    const res = await updateNotificationPrefAction(key, next);
    setBusy(null);
    if (res.ok) {
      toast(next ? "Canal activado" : "Canal desactivado");
      router.refresh();
    } else {
      setState((s) => ({ ...s, [key]: !next })); // revertir
      toast(res.message ?? "No se pudo guardar", "error");
    }
  };

  return (
    <div>
      {[...ROWS, ...deGastos].map((r) => (
        <div key={r.key} className={`notif${r.disabled ? " dis" : ""}`}>
          <div>
            <div className="nt">
              {r.label}
              {r.badge ? <span className="badge-soon">{r.badge}</span> : null}
              {r.ayuda ? (
                <>
                  {" "}
                  <HelpTip text={r.ayuda} label={`Qué hace «${r.label}»`} />
                </>
              ) : null}
            </div>
            {r.hint ? <div className="nd">{r.hint}</div> : null}
          </div>
          <label className="sw-toggle">
            <input
              type="checkbox"
              checked={state[r.key]}
              disabled={r.disabled || busy === r.key}
              aria-label={r.label}
              onChange={(e) => toggle(r.key, e.target.checked)}
            />
            <span className="tr" />
          </label>
        </div>
      ))}
    </div>
  );
}
