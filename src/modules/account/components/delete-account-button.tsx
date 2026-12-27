"use client";

/**
 * Zona de peligro — borrado de cuenta (#82). Flujo: aviso fuerte → escribir
 * "BORRAR" → enviar OTP al correo → ingresar OTP → descargar export .xlsx →
 * borrar. En móvil nativo, `onBeforeDelete` inyecta el gate biométrico (#64).
 * `variant` adapta las clases: "web" (btn/card/inp) o "mobile" (m-btn/m-inp,
 * sin card interno porque va dentro de un MContentCard).
 *
 * Si una tienda (App Store / Google Play) cobra la suscripción, se avisa antes de confirmar que
 * borrar la cuenta no la cancela, con un botón a la gestión de suscripciones (Apple 5.1.1(v)).
 * Es solo un aviso: no bloquea el borrado.
 *
 * Si la cuenta entró con Apple y estamos en la app iOS, al confirmar se vuelve a pedir Sign in
 * with Apple para que el servidor revoque el token (TN3194). Cancelar esa hoja cancela el borrado.
 */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  requestAccountDeletionOtpAction,
  exportHouseholdDataAction,
  deleteAccountAction,
  datosParaBorrarCuentaAction,
} from "@/modules/account/api/actions";
import {
  avisoTiendaAlBorrar,
  NOMBRE_TIENDA,
  type Tienda,
} from "@/lib/billing/aviso-tienda-borrado";
import { abrirSuscripcionesDeTienda } from "@/lib/capacitor/gestion-tienda";
import { capacitorPlatform } from "@/lib/capacitor/native";
import { pasoAppleAntesDeBorrar } from "@/lib/capacitor/apple-borrado";
import { downloadBase64Xlsx } from "./download-xlsx";

type Step = "idle" | "confirm" | "otp";
type Variant = "web" | "mobile";

export function DeleteAccountButton({
  isOwnerWithMembers = false,
  variant = "web",
  onBeforeDelete,
}: {
  /** Copy más fuerte: al ser dueño con miembros, se borra TODA la data del hogar. */
  isOwnerWithMembers?: boolean;
  variant?: Variant;
  /** Gate extra antes de borrar (biometría en móvil nativo). Debe resolver true para continuar. */
  onBeforeDelete?: () => Promise<boolean>;
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("idle");
  const [confirmText, setConfirmText] = useState("");
  const [otp, setOtp] = useState("");
  const [exported, setExported] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [tienda, setTienda] = useState<Tienda | null>(null);
  const [apple, setApple] = useState(false);
  const [plataforma, setPlataforma] = useState<"ios" | "android" | "web">("web");

  useEffect(() => setPlataforma(capacitorPlatform()), []);

  const m = variant === "mobile";
  const cls = {
    wrap: m ? "" : "card card-pad",
    inp: m ? "m-inp" : "inp",
    ghost: m ? "m-btn m-btn-block" : "btn btn-ghost",
    primary: m ? "m-btn m-btn-block m-btn-primary" : "btn btn-primary",
    danger: m ? "m-btn m-btn-block m-btn-danger" : "btn",
  };
  const wrapStyle = m ? undefined : { borderColor: "var(--neg)" as const };

  const reset = () => {
    setStep("idle");
    setConfirmText("");
    setOtp("");
    setExported(false);
    setError(null);
    setNote(null);
  };

  const empezar = () => {
    setStep("confirm");
    // Best-effort: si falla, no hay aviso y el borrado sigue igual.
    void datosParaBorrarCuentaAction()
      .then((d) => {
        setTienda(d.tienda);
        setApple(d.apple);
      })
      .catch(() => {
        setTienda(null);
        setApple(false);
      });
  };

  const sendOtp = async () => {
    setError(null);
    if (confirmText.trim().toUpperCase() !== "BORRAR") {
      setError('Escribí "BORRAR" para continuar.');
      return;
    }
    setBusy(true);
    const r = await requestAccountDeletionOtpAction();
    setBusy(false);
    if (!r.ok) {
      setError(r.message ?? "No pudimos enviar el código.");
      return;
    }
    setNote("Te enviamos un código a tu correo.");
    setStep("otp");
  };

  const doExport = async () => {
    setBusy(true);
    setError(null);
    const r = await exportHouseholdDataAction();
    setBusy(false);
    if (!r.ok || !r.base64 || !r.filename) {
      setError(r.message ?? "No pudimos generar el export.");
      return;
    }
    downloadBase64Xlsx(r.filename, r.base64);
    setExported(true);
  };

  const doDelete = async () => {
    setError(null);
    if (onBeforeDelete) {
      const ok = await onBeforeDelete();
      if (!ok) {
        setError("Verificación cancelada.");
        return;
      }
    }
    const pasoApple = await pasoAppleAntesDeBorrar({
      apple,
      plataforma,
      pedirCodigo: async () =>
        (await import("@/lib/capacitor/apple-native")).codigoAppleParaBorrar(),
    });
    if (!pasoApple.seguir) {
      setError("Cancelaste la confirmación con Apple. No borramos nada.");
      return;
    }
    setBusy(true);
    const r = await deleteAccountAction({
      confirmText,
      otp,
      ...(pasoApple.code ? { appleAuthorizationCode: pasoApple.code } : {}),
    });
    setBusy(false);
    if (!r.ok) {
      setError(r.message ?? "No pudimos completar el borrado.");
      return;
    }
    // Desde la app (variant "mobile") la salida es la entrada MÓVIL: la web (/login) no ofrece
    // «Continuar con Apple» (Guideline 4.8) ni usa viewport-fit=cover, y entrar desde ahí dejaba
    // el encabezado de /m debajo del reloj hasta reabrir la app.
    router.replace(m ? "/m/login?salida=1" : "/login?deleted=1");
  };

  if (step === "idle") {
    return (
      <div className={cls.wrap} style={wrapStyle}>
        <div style={{ fontWeight: 700, color: "var(--neg)", fontSize: 15 }}>Borrar mi cuenta</div>
        <p className="muted" style={{ fontSize: 13, lineHeight: 1.5, marginTop: 6 }}>
          {isOwnerWithMembers
            ? "Sos el titular del hogar: se borrará TODA la data del hogar (los movimientos de todos los miembros) y tu cuenta. Los demás miembros conservan su cuenta pero pierden los datos compartidos. Es irreversible."
            : "Tus movimientos quedan en el hogar; se borra tu cuenta y tu perfil. Es irreversible."}
        </p>
        <button className={cls.danger} style={{ marginTop: 12 }} onClick={empezar}>
          Borrar mi cuenta…
        </button>
      </div>
    );
  }

  return (
    <div className={cls.wrap} style={wrapStyle}>
      <div style={{ fontWeight: 700, color: "var(--neg)", fontSize: 15 }}>Confirmá el borrado</div>

      {tienda && (
        <div
          role="note"
          style={{
            marginTop: 10,
            padding: "10px 12px",
            borderRadius: 10,
            border: "1px solid var(--border)",
            fontSize: 13,
            lineHeight: 1.5,
          }}
        >
          <p style={{ margin: 0 }}>{avisoTiendaAlBorrar(tienda)}</p>
          <button
            type="button"
            className={cls.ghost}
            style={{ marginTop: 8 }}
            onClick={() => void abrirSuscripcionesDeTienda(tienda)}
          >
            Abrir suscripciones de {NOMBRE_TIENDA[tienda]}
          </button>
        </div>
      )}

      {step === "confirm" && (
        <>
          <p className="muted" style={{ fontSize: 13, lineHeight: 1.5, margin: "6px 0 10px" }}>
            Escribí <strong>BORRAR</strong> para continuar. Te enviaremos un código a tu correo.
          </p>
          <input
            className={cls.inp}
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="BORRAR"
            autoCapitalize="characters"
          />
        </>
      )}

      {step === "otp" && (
        <>
          <p className="muted" style={{ fontSize: 13, lineHeight: 1.5, margin: "6px 0 10px" }}>
            Ingresá el código que enviamos a tu correo. Descargá tus datos antes de borrar.
            {apple && plataforma === "ios"
              ? " Al borrar, Apple te va a pedir que confirmes con tu Apple ID para desvincular la app."
              : null}
          </p>
          <input
            className={cls.inp}
            value={otp}
            onChange={(e) => setOtp(e.target.value)}
            placeholder="Código de 6 dígitos"
            inputMode="numeric"
          />
          <button
            className={cls.ghost}
            style={{ marginTop: 10 }}
            onClick={doExport}
            disabled={busy}
          >
            {exported ? "✓ Datos descargados (.xlsx)" : "Descargar mis datos (.xlsx)"}
          </button>
        </>
      )}

      {note && (
        <div className="muted" style={{ fontSize: 12, color: "var(--pos)", marginTop: 8 }}>
          {note}
        </div>
      )}
      {error && <div style={{ fontSize: 12, color: "var(--neg)", marginTop: 8 }}>{error}</div>}

      <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
        <button className={cls.ghost} onClick={reset} disabled={busy}>
          Cancelar
        </button>
        {step === "confirm" ? (
          <button className={cls.primary} onClick={sendOtp} disabled={busy}>
            {busy ? "Enviando…" : "Enviar código"}
          </button>
        ) : (
          <button
            className={cls.danger}
            onClick={doDelete}
            disabled={busy || !otp || !exported}
            title={!exported ? "Descargá tus datos primero" : undefined}
          >
            {busy ? "Borrando…" : "Borrar mi cuenta"}
          </button>
        )}
      </div>
    </div>
  );
}
