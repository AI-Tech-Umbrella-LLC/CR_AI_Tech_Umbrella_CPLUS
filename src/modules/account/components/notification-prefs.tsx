"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateNotificationPrefAction } from "@/modules/account/api/actions";
import { HelpTip } from "@/components/shared/help-tip";
import { useToast } from "@/components/ui/toast";
import { pushEnabled } from "@/lib/flags";
import { FILA_DE_GASTOS } from "@/lib/notifications/fila-de-gastos";
import type { NotificationPrefs, NotificationChannel } from "@/lib/notifications/preferences";

type Row = {
  key: NotificationChannel | typeof FILA_DE_GASTOS.key;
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
  gastos: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState({ ...prefs, gastoNuevo: gastos });
  const [busy, setBusy] = useState<Row["key"] | null>(null);
  const filas: Row[] = pushEnabled() && state.push ? [...ROWS, FILA_DE_GASTOS] : ROWS;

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
      {filas.map((r) => (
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
