import { getAccountInfo, textoPlanHeredado } from "@/modules/account/services/account-service";
import { getDetalleSuscripcion } from "@/modules/account/services/subscription-detail";
import { lineaDeRenovacion } from "@/lib/billing/subscription-detail-rules";
import { HelpTip } from "@/components/shared/help-tip";
import { getUserTimezone } from "@/lib/time/user-time";
import { MobileHeader } from "../../components/mobile-header";
import { CerrarSesionForm } from "../../components/cerrar-sesion-form";
import { PLAN_LABEL } from "@/lib/plan";
import { getUser, isSupabaseConfigured } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { origenDeSuscripcion, type OrigenSuscripcion } from "@/lib/billing/subscription-source";
import { SuscripcionTienda } from "./suscripcion-tienda";
import { isEmailConfigured } from "@/lib/email/send";
// Los servicios directos y NO los barrels (`@/modules/personal-profile`, `@/modules/assistant`):
// reexportan componentes y acciones que traen Control y Patrimonio al JS de arranque de esta ruta.
import {
  listHouseholdMembers,
  type HouseholdMembersView,
} from "@/modules/personal-profile/services/household-members-service";
import { getOrCreateIngestAddress } from "@/modules/account/services/ingest-address-service";
import { listUltimosAvisos } from "@/modules/account/services/ultimos-avisos-service";
import { getCorreoRegistraSolo } from "@/modules/account/services/correo-solo-service";
import {
  getWalletSettings,
  type WalletSettingsView,
} from "@/modules/account/services/wallet-service";
import {
  listMyIngestNotices,
  EMPTY_NOTICES,
  type IngestNoticesView,
} from "@/modules/account/services/ingest-notices-service";
import { MSectionHeader, MContentCard, MDataRow, MProgress } from "../../components/content-kit";
import { ConfiguracionManager } from "./configuracion-manager";
import { InterruptorIA, MemoryPanel } from "../../components/permiso-ia-aparte";
import { miPermisoIAParaAjustes } from "@/lib/ai/permiso/servicio";
import { BuildIdentity } from "./build-identity";
import { MisReferidos } from "@/components/referrals/mis-referidos";
import { ReferralCard } from "@/components/referrals/referral-card";
import { getMyReferral, getMyReferralsList } from "@/lib/referrals/service";
import { listMyMemory, type MemoryItem } from "@/modules/assistant/services/memory-service";
import { ayudaDelUso, fraccionUsada, porcentajeUsado } from "@/lib/planes/uso-del-mes";
import { mShellV2Enabled } from "@/lib/flags";
import { HomeAddLauncher } from "../../components/home-add-launcher";
import { CuentaV2 } from "../../components/v2/cuenta-v2";
import { PlanYFacturacion } from "../../components/ver-planes-navegador";
import { getCuentaV2 } from "../../lib/cuenta-datos";
import { quienPaga, tieneFacturacion } from "../../lib/quien-paga";

/**
 * /m/perfil — identidad + ajustes agrupados (plan, moneda, hogar, cuenta).
 * Reutiliza la MISMA lógica de la web: getAccountInfo (identidad/plan/uso IA/moneda)
 * y la Server Action signOutAction (cerrar sesión, vía CerrarSesionForm).
 * Piel del diseño (data-screen="configuracion"), es-MX tono "tú", tema claro.
 */
export const dynamic = "force-dynamic"; // datos por sesión

export default async function MobilePerfil({
  searchParams,
}: {
  searchParams: Promise<{ administrar?: string }>;
}) {
  // Shell v2 (decisión 20): la pantalla es el mockup `Cuenta.dc.html`. La de siempre, con todo lo
  // que el mockup no dibuja (perfil financiero, suscripción, hogar, correos del banco, contraseña,
  // borrar la cuenta), queda detrás de «Más opciones de la cuenta».
  const { administrar } = await searchParams;
  if (mShellV2Enabled() && !administrar) {
    const [datos, paga] = await Promise.all([getCuentaV2(), quienPaga()]);
    return (
      <div className="m-scroll">
        <CuentaV2 datos={datos} conFacturacion={tieneFacturacion(paga)} />
        <HomeAddLauncher />
      </div>
    );
  }

  const acc = await getAccountInfo();
  const savedTz = isSupabaseConfigured() ? await getUserTimezone().catch(() => null) : null;
  // Período y renovación de la suscripción propia (null si hereda, no paga o Stripe falla).
  const detalle = await getDetalleSuscripcion(acc);
  const renovacion = detalle ? lineaDeRenovacion(detalle) : null;
  // Referidos (paridad con Ajustes web, mismo componente con la piel móvil).
  const referral = isSupabaseConfigured() ? await getMyReferral() : null;
  const referidos = referral ? await getMyReferralsList() : [];
  // Memoria del asesor (paridad con Ajustes web, mismo componente con la piel móvil).
  let memoria: MemoryItem[] = [];
  if (isSupabaseConfigured()) {
    try {
      memoria = await listMyMemory();
    } catch {
      memoria = [];
    }
  }

  // Datos extra para la gestión (best-effort: si algo falla, degradamos sin romper).
  let ingestAddress: string | null = null;
  let ingestNotices: IngestNoticesView = EMPTY_NOTICES;
  let household: HouseholdMembersView | null = null;
  if (isSupabaseConfigured()) {
    try {
      ingestAddress = await getOrCreateIngestAddress();
    } catch {
      ingestAddress = null;
    }
    try {
      ingestNotices = await listMyIngestNotices();
    } catch {
      ingestNotices = EMPTY_NOTICES;
    }
    try {
      household = await listHouseholdMembers();
    } catch {
      household = null;
    }
  }
  // Registro automático de los correos: null si la migración no está aplicada o algo falla.
  const registraSolo = ingestAddress ? await getCorreoRegistraSolo().catch(() => null) : null;
  const ultimosAvisos = ingestAddress ? await listUltimosAvisos().catch(() => []) : [];
  // Pagos con Apple Wallet: null si la migración no está aplicada o algo falla.
  const wallet: WalletSettingsView | null = isSupabaseConfigured()
    ? await getWalletSettings().catch(() => null)
    : null;
  const emailConfigured = isEmailConfigured();
  const permisoIA = await miPermisoIAParaAjustes(savedTz);

  // ¿Por dónde paga? Decide si Ajustes ofrece gestionar/restaurar en la tienda (solo en la app
  // nativa). Best-effort: si la consulta falla, se ofrecen las filas de tienda.
  let origen: OrigenSuscripcion = "ninguna";
  let plataformaTienda: "ios" | "android" | null = null;
  if (isSupabaseConfigured()) {
    try {
      const user = await getUser();
      if (user) {
        const supabase = await createSupabaseServerClient();
        const { data } = await supabase
          .from("profiles")
          .select("plan, stripe_subscription_id, store_subscription_active, store_platform")
          .eq("id", user.id)
          .maybeSingle();
        if (data) {
          origen = origenDeSuscripcion(data);
          plataformaTienda = (data.store_platform as "ios" | "android" | null) ?? null;
        }
      }
    } catch {
      origen = "ninguna";
    }
  }

  // En un navegador, quien no hereda el plan llega a su suscripción desde acá.
  const paga = await quienPaga();

  const initials = (acc.name || acc.email || "CA").slice(0, 2).toUpperCase();
  const ayudaUso = ayudaDelUso(acc.planEfectivo);
  const usoDelMes = (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      Uso de My Agent C+ este mes
      {ayudaUso ? <HelpTip text={ayudaUso} label="Cuánto incluye tu plan" /> : null}
    </span>
  );

  return (
    <div className="m-scroll">
      <div className="m-pad">
        <MobileHeader variant="inner" home eyebrow="Cuenta" title="Configuración" />

        {/* Identidad — avatar + nombre + correo. Cabecera honesta de la cuenta (sin métricas
            inventadas): superficie del kit para igualar el resto del barrido. */}
        <MContentCard style={{ marginBottom: 14 }}>
          <div className="row" style={{ gap: 14 }}>
            <span
              style={{
                width: 52,
                height: 52,
                borderRadius: "50%",
                background: "var(--accent)",
                color: "var(--accent-ink)",
                display: "grid",
                placeItems: "center",
                fontFamily: "var(--font-display)",
                fontWeight: 700,
                fontSize: 19,
                flex: "none",
              }}
            >
              {initials}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 16 }}>{acc.name ?? "Tu cuenta"}</div>
              <div
                className="muted"
                style={{
                  fontSize: 13,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {acc.email ?? "Sesión activa"}
              </div>
            </div>
          </div>
        </MContentCard>

        {/* Cuenta: acceso al ADN financiero (navegación) + el uso de IA del plan (métrica real). */}
        <MSectionHeader title="Cuenta" />
        <MContentCard style={{ marginBottom: 14 }}>
          {/* Acceso a Mi Perfil Financiero: muestra resultados si está completo, o el wizard.
              `leading` = el glifo propio (no hay uno equivalente en el set de MIcon). */}
          <MDataRow
            href="/m/mi-perfil-financiero"
            leading={
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.9}
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ width: 19, height: 19 }}
              >
                <path d="M12 2a7 7 0 0 0-4 12.7V17a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-2.3A7 7 0 0 0 12 2Z" />
                <path d="M9 22h6" />
              </svg>
            }
            title="Tu ADN financiero"
            subtitle="Completá o editá tu perfil"
            chevron
          />
          {/* Acceso a los cuatro asistentes (paridad con Ajustes web): Configuración
              es donde se busca "cambiar algo", así que el camino a modificar la
              configuración vive acá y no solo en el hub del Inicio. */}
          <MDataRow
            href="/m/configurar"
            title="Mi configuración"
            subtitle="Presupuesto, Control, Defensa y Crecimiento"
            chevron
          />
          {/* Uso de IA: es una métrica de verdad → MDataRow + barra MProgress (no una rejilla inventada).
              Plan EFECTIVO (el propio o el heredado del hogar); la suscripción de abajo es la propia. */}
          <MDataRow
            title={
              acc.heredadoDe ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  Plan {PLAN_LABEL[acc.planEfectivo]}
                  <HelpTip
                    text={textoPlanHeredado(acc.heredadoDe)}
                    label="De dónde viene tu plan"
                  />
                </span>
              ) : (
                `Plan ${PLAN_LABEL[acc.planEfectivo]}${detalle ? ` · ${detalle.periodo}` : ""}`
              )
            }
            subtitle={
              renovacion ? (
                <>
                  {/* `.m-ds` es de un renglón: acá baja, para que la fecha se vea entera. */}
                  <span style={{ display: "block", whiteSpace: "normal" }}>{renovacion}</span>
                  {usoDelMes}
                </>
              ) : (
                usoDelMes
              )
            }
            value={porcentajeUsado(acc.tokensUsed, acc.tokenLimit)}
            slot={
              <MProgress
                value={fraccionUsada(acc.tokensUsed, acc.tokenLimit)}
                tone="success"
                height={8}
              />
            }
          />
        </MContentCard>

        {/* Suscripción en la tienda (App Store / Google Play): solo en la app nativa. */}
        {/* Quien hereda el plan del hogar no cambia una suscripción que no paga: sin plataforma,
            no ve «Cambiar de plan». */}
        <SuscripcionTienda
          origen={origen}
          plataformaTienda={acc.heredadoDe ? null : plataformaTienda}
        />

        {/* El plan de la web: solo en un navegador, nunca en la app nativa. */}
        {tieneFacturacion(paga) ? <PlanYFacturacion /> : null}

        {/* Invitar: el mismo ReferralCard de la web con skin="mobile" — ahí está el
            share nativo y la descarga del QR para compartirlo. */}
        {referral ? (
          <>
            {/* `#invitar`: el ancla de la fila «Invitar y referidos» de Cuenta v2. */}
            <div id="invitar">
              <MSectionHeader title="Invitá a alguien" />
            </div>
            <MContentCard style={{ marginBottom: 14 }}>
              <ReferralCard code={referral.code} count={referral.count} skin="mobile" />
              <MisReferidos items={referidos} skin="mobile" />
            </MContentCard>
          </>
        ) : null}

        <MSectionHeader title="Inteligencia artificial" />
        <MContentCard style={{ marginBottom: 14 }}>
          <InterruptorIA piel="movil" {...permisoIA} />
        </MContentCard>

        {/* Lo que el asesor recuerda de su vida: mismo MemoryPanel de la web con skin="mobile".
            Va acá, junto al resto de sus datos, y no escondido dentro del chat. */}
        <MSectionHeader title="Lo que recuerdo de vos" />
        <MContentCard style={{ marginBottom: 14 }}>
          <p className="mem-empty" style={{ marginBottom: 10 }}>
            Lo que le contaste al asesor sobre tu vida y recuerda entre conversaciones. Nunca guarda
            montos: esos se leen en vivo de tu cuenta.
          </p>
          <MemoryPanel items={memoria} skin="mobile" />
        </MContentCard>

        {/* Ajustes gestionables (moneda · hogar · notificaciones · ingesta · borrar) */}
        <ConfiguracionManager
          currency={acc.currency}
          timezone={savedTz}
          notifications={acc.notifications}
          avisoDeGastos={acc.avisoDeGastos}
          ingestAddress={ingestAddress}
          registraSolo={registraSolo}
          ultimosAvisos={ultimosAvisos}
          ingestNotices={ingestNotices}
          wallet={wallet}
          walletShortcutUrl={process.env.NEXT_PUBLIC_WALLET_SHORTCUT_URL || null}
          walletShortcut27Url={process.env.NEXT_PUBLIC_WALLET_SHORTCUT_27_URL || null}
          household={household}
          emailConfigured={emailConfigured}
        />

        {/* Cerrar sesión (Server Action reutilizada de la web; antes desvincula RevenueCat) */}
        <CerrarSesionForm>
          <button
            className="m-btn m-btn-block m-btn-secondary"
            type="submit"
            style={{ color: "var(--danger)" }}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              style={{ width: 18, height: 18 }}
            >
              <path
                d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Cerrar sesión
          </button>
        </CerrarSesionForm>

        {/* Identidad del build: en dos segundos sabes si esto es producción o un build raro. */}
        <BuildIdentity />
      </div>
    </div>
  );
}
