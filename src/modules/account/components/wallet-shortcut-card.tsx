"use client";

/**
 * «Pagos con Apple Wallet»: el atajo de iOS manda cada pago a CARTERA+. Compartida
 * por Configuración web y el perfil de /m (como IngestAddressCard).
 *
 * Flujo guiado, sin armar nada en Atajos: (1) encender → la llave queda copiada;
 * (2) «Agregar atajo» abre el atajo compartido por iCloud, que pide la llave al
 * importarlo; (3) «Activar automatización» abre Atajos; (4) «Probar conexión» corre
 * el atajo y mira si el servidor lo recibió (último uso de la llave).
 *
 * El token se muestra UNA sola vez, recién emitido: el servidor solo guarda su
 * hash, así que después no hay forma de volver a verlo (se regenera). No aparece en
 * el shell de Android: Wallet y Atajos son de iPhone.
 */
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/ui/modal";
import { HelpTip } from "@/components/shared/help-tip";
import QRCode from "qrcode";
import { capacitorPlatform } from "@/lib/capacitor/native";
import {
  abrirAtajos,
  abrirEnlaceExterno,
  copiarCuandoLlegue,
  PRUEBA_CADA_MS,
  PRUEBA_TOPE_MS,
  CORREO_SOPORTE,
  esDispositivoIOS,
  URL_ATAJOS,
  URL_PROBAR,
} from "@/modules/account/components/wallet-guiado";
import { formateadorFecha } from "@/lib/format";
import {
  activarWalletAction,
  desactivarWalletAction,
  regenerarTokenWalletAction,
  setWalletAutoConfirmAction,
  ultimoUsoWalletAction,
  type WalletActionResult,
} from "@/modules/account/api/wallet-actions";
import type { WalletSettingsView } from "@/modules/account/services/wallet-service";

const TIP_IMPORTAR =
  "Un atajo de tu iPhone manda cada pago con Apple Wallet a CARTERA+. Si conocemos el comercio lo registramos; si no, queda en Por revisar.";
const TIP_AUTO =
  "Encendido: si el comercio ya tiene sobre asignado, el pago se registra solo. Apagado: todo pasa por Por revisar.";
const TIP_AGREGAR = "Atajos te pide la llave: pegala y tocá Agregar atajo.";
const TIP_AUTOMATIZACION =
  "En Automatización, encendé «Cartera + Pago» y elegí Ejecutar inmediatamente.";
const TIP_PROBAR = "Corre el atajo una vez y miramos si llegó. Volvé a CARTERA+ cuando termine.";
const TIP_DESDE_IPHONE =
  "Atajos y Apple Wallet solo existen en el iPhone. Escaneá el código con la cámara, entrá a tu perfil y seguí los pasos ahí.";
const TIP_TOKEN =
  "La llave que identifica tu cuenta en el atajo. La mostramos una sola vez; si la perdés, generá una nueva y la anterior deja de servir.";

type DondeWallet = "ios" | "otro" | "android-app";

/** Dónde corre la tarjeta. null hasta montar: el user agent solo se conoce en el navegador. */
function useDondeWallet(): DondeWallet | null {
  const [donde, setDonde] = useState<DondeWallet | null>(null);
  useEffect(() => {
    const shell = capacitorPlatform();
    if (shell === "android") setDonde("android-app");
    else setDonde(esDispositivoIOS(navigator, shell) ? "ios" : "otro");
  }, []);
  return donde;
}

/**
 * ¿Se ofrece Wallet en esta plataforma? false hasta montar (evita pintar la sección
 * un instante en el shell de Android) y false en Android.
 */
export function useWalletVisible(): boolean {
  const donde = useDondeWallet();
  return donde !== null && donde !== "android-app";
}

/** Fuera de iOS: «Esto se configura desde tu iPhone», con un QR al perfil de /m. */
function DesdeTuIPhone() {
  const [qr, setQr] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  useEffect(() => {
    let base = process.env.NEXT_PUBLIC_APP_URL || window.location.origin;
    while (base.endsWith("/")) base = base.slice(0, -1);
    const destino = `${base}/m/perfil`;
    setUrl(destino);
    let vivo = true;
    // Mismo criterio que el QR de invitación: se lee desde otra pantalla a pocos centímetros.
    QRCode.toDataURL(destino, { width: 320, margin: 1, errorCorrectionLevel: "M" })
      .then((d) => vivo && setQr(d))
      .catch(() => vivo && setQr(null));
    return () => {
      vivo = false;
    };
  }, []);
  return (
    <div
      className="statecard"
      style={{ margin: "10px 0", display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}
    >
      {qr ? (
        // eslint-disable-next-line @next/next/no-img-element -- data: URI generado en el cliente, como el QR de invitación.
        <img src={qr} alt="Código QR para abrir CARTERA+ en tu iPhone" width={112} height={112} />
      ) : (
        <div aria-hidden style={{ width: 112, height: 112 }} />
      )}
      <div style={{ flex: 1, minWidth: 180 }}>
        <div className="nt" style={{ display: "flex", alignItems: "center" }}>
          Esto se configura desde tu iPhone
          <Tip text={TIP_DESDE_IPHONE} />
        </div>
        <div className="nd" style={{ wordBreak: "break-all" }}>
          {url}
        </div>
      </div>
    </div>
  );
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

type Prueba = "idle" | "esperando" | "conectado" | "no-llego";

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

/** Hoja «Si no llega nada»: las causas, cada una con su ayuda, y el correo de soporte. */
function AyudaSinLlegar({
  onClose,
  onRegenerar,
  pending,
}: {
  onClose: () => void;
  onRegenerar: () => void;
  pending: boolean;
}) {
  return (
    <Modal title="Si no llega nada" sub="Revisá esto en tu iPhone." onClose={onClose}>
      <div className="modal-body">
        <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 12 }}>
          {AYUDA_SIN_LLEGAR.map((item, i) => (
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

function Paso({ n }: { n: number }) {
  return (
    <span
      aria-hidden
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: 20,
        height: 20,
        marginRight: 8,
        borderRadius: "50%",
        background: "var(--green-soft, rgba(55,132,81,0.12))",
        color: "var(--green, #378451)",
        fontSize: 11.5,
        fontWeight: 700,
        flexShrink: 0,
      }}
    >
      {n}
    </span>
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
  const [ultimoUso, setUltimoUso] = useState(initial.ultimoUso);
  const [prueba, setPrueba] = useState<Prueba>("idle");
  const [ayuda, setAyuda] = useState(false);
  const donde = useDondeWallet();
  const visible = donde !== null && donde !== "android-app";
  const enIOS = donde === "ios";

  // «Probar conexión»: relee el último uso al volver a la app y cada 3 s, hasta 60 s.
  const sondeo = useRef<{ base: string | null; desde: number; timer: number | null } | null>(null);
  const terminarSondeo = useCallback(() => {
    const s = sondeo.current;
    if (s?.timer != null) window.clearInterval(s.timer);
    sondeo.current = null;
  }, []);
  const revisar = useCallback(async () => {
    const s = sondeo.current;
    if (!s) return;
    const res = await ultimoUsoWalletAction();
    if (sondeo.current !== s) return; // ya terminó o empezó otra prueba
    if (res.ok && res.ultimoUso && res.ultimoUso !== s.base) {
      terminarSondeo();
      setUltimoUso(res.ultimoUso);
      setPrueba("conectado");
      return;
    }
    if (Date.now() - s.desde >= PRUEBA_TOPE_MS) {
      terminarSondeo();
      setPrueba("no-llego");
    }
  }, [terminarSondeo]);
  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === "visible") void revisar();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      document.removeEventListener("visibilitychange", alVolver);
      terminarSondeo();
    };
  }, [revisar, terminarSondeo]);

  if (!visible) return null;

  /** Emite la llave (activar o regenerar) y la deja copiada, sin «Bearer». */
  const emitir = (accion: () => Promise<WalletActionResult>, alEncender: boolean) => {
    let entregar: (t: string | null) => void = () => {};
    const llave = new Promise<string | null>((r) => (entregar = r));
    // En el toque, antes del await (ver copiarCuandoLlegue).
    const copia = copiarCuandoLlegue(llave);
    start(async () => {
      if (alEncender) setEnabled(true);
      const res = await accion().catch((): WalletActionResult => ({
        ok: false,
        message: "No se pudo guardar",
      }));
      entregar(res.ok ? (res.token ?? null) : null);
      if (!res.ok || !res.token) {
        if (alEncender) setEnabled(false);
        toast(res.message ?? "No se pudo guardar", "error");
        return;
      }
      setToken(res.token);
      setPrueba("idle");
      const copiada = await copia;
      if (copiada) toast("Llave copiada");
      else toast(alEncender ? "Importación encendida: copiá la llave" : "Llave nueva generada");
      router.refresh();
    });
  };

  const importar = (next: boolean) => {
    if (next) {
      emitir(activarWalletAction, true);
      return;
    }
    start(async () => {
      setEnabled(false);
      const res = await desactivarWalletAction();
      if (!res.ok) {
        setEnabled(true);
        toast(res.message ?? "No se pudo guardar", "error");
        return;
      }
      setToken(null);
      terminarSondeo();
      setPrueba("idle");
      toast("Importación apagada");
      router.refresh();
    });
  };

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

  const copiar = async () => {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      setCopiado(true);
      toast("Llave copiada");
      setTimeout(() => setCopiado(false), 1800);
    } catch {
      // Sin permiso de portapapeles: la persona la selecciona a mano.
    }
  };

  const probar = () => {
    terminarSondeo();
    const s = { base: ultimoUso, desde: Date.now(), timer: null as number | null };
    sondeo.current = s;
    s.timer = window.setInterval(() => void revisar(), PRUEBA_CADA_MS);
    setPrueba("esperando");
    abrirAtajos(URL_PROBAR);
  };

  const fila = { gap: 10, flexWrap: "wrap", alignItems: "center", marginTop: 10 } as const;

  return (
    <div>
      <div className="notif">
        <div>
          <div className="nt" style={{ display: "flex", alignItems: "center" }}>
            {enIOS ? <Paso n={1} /> : null}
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

      {/* Fuera de iOS los pasos 2–4 no sirven: el atajo, Atajos y la prueba viven en el iPhone. */}
      {!enIOS ? <DesdeTuIPhone /> : null}

      {enabled ? (
        <>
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
              <div className="row" style={{ ...fila, marginTop: 8 }}>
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
                  {copiado ? "Copiada" : "Copiar llave"}
                </button>
              </div>
            </div>
          ) : null}

          {enIOS && shortcutUrl ? (
            <div className="row" style={fila}>
              <Paso n={2} />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => abrirEnlaceExterno(shortcutUrl)}
              >
                Agregar atajo
              </button>
              <Tip text={TIP_AGREGAR} />
            </div>
          ) : null}

          {enIOS ? (
            <>
              <div className="row" style={fila}>
                <Paso n={shortcutUrl ? 3 : 2} />
                <button type="button" className="btn" onClick={() => abrirAtajos(URL_ATAJOS)}>
                  Activar automatización
                </button>
                <Tip text={TIP_AUTOMATIZACION} />
              </div>

              <div className="row" style={fila}>
                <Paso n={shortcutUrl ? 4 : 3} />
                <button
                  type="button"
                  className="btn"
                  onClick={probar}
                  disabled={prueba === "esperando"}
                >
                  {prueba === "esperando" ? "Esperando el atajo…" : "Probar conexión"}
                </button>
                <Tip text={TIP_PROBAR} />
                <span role="status" aria-live="polite" style={{ fontSize: 12.5 }}>
                  {prueba === "conectado" ? (
                    <strong style={{ color: "var(--green, #378451)" }}>Conectado ✓</strong>
                  ) : prueba === "no-llego" ? (
                    <span className="muted">
                      Todavía no llegó: revisá el paso {shortcutUrl ? 3 : 2}.{" "}
                      <button
                        type="button"
                        onClick={() => setAyuda(true)}
                        style={{
                          font: "inherit",
                          background: "none",
                          border: 0,
                          padding: 0,
                          color: "var(--green, #378451)",
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        Ayuda
                      </button>
                    </span>
                  ) : null}
                </span>
              </div>
            </>
          ) : null}

          <div className="notif" style={{ marginTop: 12 }}>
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

          <div className="row" style={fila}>
            <button
              type="button"
              className="btn"
              onClick={() => emitir(regenerarTokenWalletAction, false)}
              disabled={pending}
            >
              Revocar y generar nueva
            </button>
            {enIOS ? (
              <button type="button" className="btn btn-ghost" onClick={() => setAyuda(true)}>
                Si no llega nada
              </button>
            ) : null}
            {ultimoUso ? (
              <span className="muted" style={{ fontSize: 12.5 }}>
                Último pago recibido:{" "}
                {formateadorFecha({ dateStyle: "medium", timeStyle: "short" }).format(
                  new Date(ultimoUso),
                )}
              </span>
            ) : null}
          </div>
        </>
      ) : null}

      {ayuda ? (
        <AyudaSinLlegar
          onClose={() => setAyuda(false)}
          pending={pending}
          onRegenerar={() => {
            setAyuda(false);
            emitir(regenerarTokenWalletAction, false);
          }}
        />
      ) : null}
    </div>
  );
}
