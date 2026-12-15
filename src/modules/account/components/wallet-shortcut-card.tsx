"use client";

/**
 * «Pagos con Apple Wallet»: el atajo de iOS manda cada pago a CARTERA+. Compartida
 * por Configuración web y el perfil de /m (como IngestAddressCard).
 *
 * El token se muestra UNA sola vez, recién emitido: el servidor solo guarda su
 * hash, así que después no hay forma de volver a verlo (se regenera). No aparece en
 * el shell de Android: Wallet y Atajos son de iPhone.
 */
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast";
import { capacitorPlatform } from "@/lib/capacitor/native";
import { formateadorFecha } from "@/lib/format";
import {
  activarWalletAction,
  desactivarWalletAction,
  regenerarTokenWalletAction,
  setWalletAutoConfirmAction,
} from "@/modules/account/api/wallet-actions";
import type { WalletSettingsView } from "@/modules/account/services/wallet-service";

const TIP_IMPORTAR =
  "Un atajo de tu iPhone manda cada pago con Apple Wallet a CARTERA+. Si conocemos el comercio lo registramos; si no, queda en Por revisar.";
const TIP_AUTO =
  "Encendido: si el comercio ya tiene sobre asignado, el pago se registra solo. Apagado: todo pasa por Por revisar.";
const TIP_TOKEN =
  "La llave que identifica tu cuenta en el atajo. La mostramos una sola vez; si la perdés, generá una nueva y la anterior deja de servir.";

/**
 * ¿Se ofrece Wallet en esta plataforma? false hasta montar (evita pintar la sección
 * un instante en el shell de Android) y false en Android.
 */
export function useWalletVisible(): boolean {
  const [plataforma, setPlataforma] = useState<"ios" | "android" | "web" | null>(null);
  useEffect(() => setPlataforma(capacitorPlatform()), []);
  return plataforma !== null && plataforma !== "android";
}

function Tip({ text }: { text: string }) {
  return (
    <span
      className="tip"
      data-tip={text}
      tabIndex={0}
      role="note"
      aria-label={text}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: 16,
        height: 16,
        marginLeft: 6,
        borderRadius: "50%",
        border: "1px solid var(--line)",
        color: "var(--muted)",
        fontSize: 10.5,
        fontWeight: 700,
        verticalAlign: "middle",
        cursor: "help",
      }}
    >
      ?
    </span>
  );
}

function Interruptor({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="sw-toggle">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="tr" />
    </label>
  );
}

export function WalletShortcutCard({
  initial,
  shortcutUrl,
}: {
  initial: WalletSettingsView;
  shortcutUrl: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [enabled, setEnabled] = useState(initial.enabled);
  const [autoConfirm, setAutoConfirm] = useState(initial.autoConfirm);
  const [token, setToken] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const visible = useWalletVisible();
  if (!visible) return null;

  const importar = (next: boolean) =>
    start(async () => {
      setEnabled(next);
      const res = next ? await activarWalletAction() : await desactivarWalletAction();
      if (!res.ok) {
        setEnabled(!next);
        toast(res.message ?? "No se pudo guardar", "error");
        return;
      }
      setToken(res.token ?? null);
      toast(next ? "Importación encendida" : "Importación apagada");
      router.refresh();
    });

  const auto = (next: boolean) =>
    start(async () => {
      setAutoConfirm(next);
      const res = await setWalletAutoConfirmAction(next);
      if (!res.ok) {
        setAutoConfirm(!next);
        toast(res.message ?? "No se pudo guardar", "error");
        return;
      }
      router.refresh();
    });

  const regenerar = () =>
    start(async () => {
      const res = await regenerarTokenWalletAction();
      if (!res.ok || !res.token) {
        toast(res.message ?? "No se pudo generar", "error");
        return;
      }
      setToken(res.token);
      toast("Llave nueva generada: la anterior ya no sirve");
      router.refresh();
    });

  const copiar = async () => {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1800);
    } catch {
      // Sin permiso de portapapeles: la persona la selecciona a mano.
    }
  };

  return (
    <div>
      <div className="notif">
        <div>
          <div className="nt">
            Importar mis pagos de Apple Wallet
            <Tip text={TIP_IMPORTAR} />
          </div>
          {!initial.planIncluye ? <div className="nd">Incluido en el plan Pro.</div> : null}
        </div>
        <Interruptor
          label="Importar mis pagos de Apple Wallet"
          checked={enabled}
          disabled={pending}
          onChange={importar}
        />
      </div>

      {enabled ? (
        <>
          <div className="notif">
            <div>
              <div className="nt">
                Registrar solo cuando ya conozco el comercio
                <Tip text={TIP_AUTO} />
              </div>
            </div>
            <Interruptor
              label="Registrar solo cuando ya conozco el comercio"
              checked={autoConfirm}
              disabled={pending}
              onChange={auto}
            />
          </div>

          {token ? (
            <div className="statecard" style={{ margin: "10px 0" }}>
              <p
                className="muted"
                style={{
                  fontSize: 11.5,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  margin: 0,
                }}
              >
                Tu llave del atajo
                <Tip text={TIP_TOKEN} />
              </p>
              <div
                className="row"
                style={{ gap: 10, flexWrap: "wrap", alignItems: "center", marginTop: 8 }}
              >
                <code
                  style={{
                    fontFamily: "var(--font-mono)",
                    fontSize: 13,
                    fontWeight: 700,
                    wordBreak: "break-all",
                    flex: 1,
                    minWidth: 200,
                  }}
                >
                  {token}
                </code>
                <button type="button" className="btn btn-primary" onClick={copiar}>
                  {copiado ? "Copiada" : "Copiar"}
                </button>
              </div>
              <p className="muted" style={{ fontSize: 12.5, margin: "8px 0 0" }}>
                Solo se muestra ahora.
              </p>
            </div>
          ) : null}

          <div
            className="row"
            style={{ gap: 10, flexWrap: "wrap", alignItems: "center", marginTop: 10 }}
          >
            {shortcutUrl ? (
              <a className="btn btn-primary" href={shortcutUrl} target="_blank" rel="noreferrer">
                Agregar atajo
              </a>
            ) : null}
            <button type="button" className="btn" onClick={regenerar} disabled={pending}>
              Revocar y generar nueva
            </button>
            {initial.ultimoUso ? (
              <span className="muted" style={{ fontSize: 12.5 }}>
                Último pago recibido:{" "}
                {formateadorFecha({ dateStyle: "medium", timeStyle: "short" }).format(
                  new Date(initial.ultimoUso),
                )}
              </span>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
