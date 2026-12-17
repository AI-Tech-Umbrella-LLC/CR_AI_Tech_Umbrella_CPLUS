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
import { capacitorPlatform } from "@/lib/capacitor/native";
import {
  abrirAtajos,
  abrirEnlaceExterno,
  copiarCuandoLlegue,
  PRUEBA_CADA_MS,
  PRUEBA_TOPE_MS,
  URL_ATAJOS,
  URL_AYUDA,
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

type Prueba = "idle" | "esperando" | "conectado" | "no-llego";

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
  const visible = useWalletVisible();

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
            <Paso n={1} />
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

          {shortcutUrl ? (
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
                  <a href={URL_AYUDA} target="_blank" rel="noreferrer">
                    Ayuda
                  </a>
                </span>
              ) : null}
            </span>
          </div>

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
    </div>
  );
}
