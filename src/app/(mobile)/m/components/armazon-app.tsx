import { Suspense, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { AceptarTerminosBanner } from "@/components/legal/aceptar-terminos-banner";
import { motivoAceptacion } from "@/lib/legal/aceptacion";
import { getPrimaryCurrency, getDisplayCurrency } from "@/modules/financial-base";
import { getUserTimezone, knownUserTz } from "@/lib/time/user-time";
import { pushEnabled } from "@/lib/flags";
import { TimezoneSync } from "@/components/tz/timezone-sync";
import { TimezoneProvider } from "@/components/tz/timezone-context";
import { CurrencyProvider } from "@/components/layout/currency-context";
import { AppLockOverlay } from "./app-lock-overlay";
import { WidgetSnapshotWriter } from "./widget-snapshot-writer";
import { MobileRhythmNudge } from "./mobile-rhythm-nudge";
import { PurchasesBootstrap } from "./purchases-bootstrap";
import { PushBootstrap } from "./push-bootstrap";
import { BarraInferiorMovil } from "./barra-inferior-movil";
import { BuscarV2 } from "./buscar-v2";
import { CrecimientoBloqueadoProvider } from "./crecimiento-context";

/** Aparte: solo la necesita quien tiene la bandera prendida, y recién después de anotar un gasto. */
const InvitacionPush = dynamic(() => import("./invitacion-push").then((m) => m.InvitacionPush));

/**
 * Lo que rodea a una pantalla con sesión: los proveedores, los avisos y la barra de los cinco
 * núcleos. Lo montan el layout de `(app)` en `/m` y el de `/suscripcion` en la web v2, para que
 * la barra sea una sola.
 *
 * NO decide accesos: la sesión y el muro de plan son de cada layout, porque no son los mismos
 * (el de `/m` manda a `/m/sin-plan`, y `/suscripcion` es justo a donde va quien no tiene plan).
 *
 * Ya NO monta una tab bar. Las cuatro pestañas (Inicio · Portafolio · Patrimonio · Ajustes)
 * duplicaban cuatro de los trece destinos que el menú ☰ del header ya ofrece en TODAS las
 * pantallas, a cambio de 64px de alto fijos. Lo que queda abajo es el botón de crear, que
 * cada pantalla monta con <Fab> y significa "lo que se registra aquí".
 *
 * Monta CurrencyProvider (igual que el shell web), con las DOS monedas: la principal
 * —estable, la que se usa para CAPTURAR un importe libre— y la de visualización del topbar.
 * Antes no lo montaba, así que los formularios de alta sembraban su moneda de la de
 * visualización y `useCaptureCurrency()` caía al fallback "CRC". Con el provider aquí, cada
 * formulario lee la principal del contexto y deja de heredar la volátil.
 */
export async function ArmazonApp({
  user,
  crecimientoBloqueado,
  conBarra,
  sinPlan = false,
  children,
}: {
  /** `null` solo en el modo demo de `/m`. */
  user: { id: string } | null;
  crecimientoBloqueado: boolean;
  conBarra: boolean;
  /** Sin plan no hay mes que llevar: el aviso del ritmo («¿Algún gasto de hoy?») no se monta. */
  sinPlan?: boolean;
  children: ReactNode;
}) {
  // Sin sesión (modo demo) no se consultan monedas del usuario: CRC/CRC de relleno. Con
  // sesión, las dos reales; best-effort para no tumbar el layout si el fetch falla.
  let currencies = { primary: "CRC", display: "CRC" };
  let savedTz: string | null = null;
  // Zona EFECTIVA (cookie → perfil) para las capturas del cliente; null = sin capturar aún.
  let knownTz: string | null = null;
  if (user) {
    const [primary, display, tz, effectiveTz] = await Promise.all([
      getPrimaryCurrency().catch(() => "CRC"),
      getDisplayCurrency().catch(() => "CRC"),
      getUserTimezone().catch(() => null),
      knownUserTz().catch(() => null),
    ]);
    currencies = { primary, display };
    savedTz = tz;
    knownTz = effectiveTz;
  }

  // Sin `.catch()` mudo: el helper ya degrada a false y lo LOGUEA.
  const motivoTerminos = user ? await motivoAceptacion(user.id) : null;

  return (
    <TimezoneProvider value={knownTz}>
      <CurrencyProvider value={currencies}>
        <CrecimientoBloqueadoProvider value={crecimientoBloqueado}>
          {/* Fondo ambiental "Cristal Cálido": halos de marca detrás de todo el contenido.
          Fijo, no interactivo (pointer-events:none) → no afecta scroll ni hit-testing. */}
          <div className="m-ambient" aria-hidden />
          {/* Candado local con biometría (solo app nativa): se monta primero para tapar
          la UI lo antes posible al reanudar. No afecta a la web. */}
          <AppLockOverlay />
          {/* Escribe el snapshot del widget nativo en cada carga (solo app nativa; no-op en web). */}
          <WidgetSnapshotWriter />
          {/* RevenueCat con el UUID de la cuenta (solo app nativa): así el webhook sabe de
          quién es cada compra en la tienda. No-op en web. */}
          {user ? <PurchasesBootstrap userId={user.id} /> : null}
          {/* Avisos push (solo app nativa con el plugin): vuelve a registrar este teléfono si la
          persona ya dijo que sí, y abre la pantalla de un aviso tocado. Con la bandera apagada no
          se monta. */}
          {user && pushEnabled() ? <PushBootstrap userId={user.id} /> : null}
          {/* La invitación a los avisos push, después de anotar un gasto. Nunca al abrir. */}
          {user && pushEnabled() ? <InvitacionPush userId={user.id} /> : null}
          {/* Captura silenciosa de la zona horaria del dispositivo (una vez, si no hay guardada). */}
          <TimezoneSync savedTz={savedTz} />
          {/* Ritmo del mes: ventana de configuración, cierre y recordatorio de registro.
          Un aviso a la vez, descartable, y se auto-oculta cuando no hay nada que decir. */}
          {sinPlan ? null : <MobileRhythmNudge />}
          {/* Aceptación de Términos: solo para cuentas anteriores al registro, o cuando
              LEGAL_VERSION suba. Barra inferior, no modal: quien ya tiene sus datos adentro
              no puede quedar encerrado por un aviso legal. */}
          {motivoTerminos ? <AceptarTerminosBanner motivo={motivoTerminos} /> : null}
          {children}
          {/* Shell v2 (pista M): los cinco núcleos, abajo. Detrás de su propia bandera, apagada
            en producción. Va DESPUÉS del contenido: es `position: fixed`, y así el orden de
            tabulación llega primero a la pantalla y después a la navegación. `Suspense`
            porque lee los parámetros de la URL para marcar el núcleo activo. */}
          {conBarra ? (
            <Suspense fallback={null}>
              <BarraInferiorMovil />
              {/* «Buscar o ir a…» (doc 22, PR 1): ⌘K en todo el shell, el botón en la barra
                  lateral del escritorio y el ícono de Hoy en el teléfono. */}
              <BuscarV2 />
            </Suspense>
          ) : null}
        </CrecimientoBloqueadoProvider>
      </CurrencyProvider>
    </TimezoneProvider>
  );
}
