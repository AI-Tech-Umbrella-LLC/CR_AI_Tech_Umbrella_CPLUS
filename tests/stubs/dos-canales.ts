/**
 * Una cuenta que paga por la web (Stripe) y en la tienda (RevenueCat), con los días contados desde
 * hoy. Cada método hace lo que hace la persona o el calendario, manda el aviso al webhook REAL y
 * anota qué queda pagado de verdad: `pagado()` es el plan que la cuenta tiene que tener.
 *
 * Los períodos de los dos canales nunca vencen en el mismo minuto, como en la realidad.
 */
import { vi, type Mock } from "vitest";

import { PLAN_RANK, type PaidPlan, type Plan } from "@/lib/plan";
import { manejarEventoTienda } from "@/modules/account/services/store-fulfillment";
import { manejarSuscripcion } from "@/modules/account/services/stripe-fulfillment";
import { aplicarCambiosVencidos } from "@/modules/account/services/subscription-service";

import { base, PERFIL_VACIO, type Fila } from "./base-en-memoria";

export const USER = "11111111-2222-4333-8444-555555555555";
export const HOY = Date.parse("2026-12-27T18:00:00.000Z");
const DIA = 86_400_000;
const MES = 30;
/** El de la tienda dura un poco más, para que los dos cierres nunca caigan juntos. */
const MES_TIENDA = 30.13;

const menor = (a: Plan, b: Plan) => PLAN_RANK[a] < PLAN_RANK[b];

export class Cuenta {
  dia = 0;
  /** Lo pagado por la web: el plan de este período, el precio del que sigue y hasta cuándo. */
  web: { plan: PaidPlan; precio: PaidPlan; fin: number; cancelada: boolean } | null = null;
  tienda: { plan: PaidPlan; sigue: PaidPlan; fin: number; cancelada: boolean } | null = null;
  /**
   * En qué operación de la base falla la primera entrega de cada aviso (null: ninguna). Después el
   * canal lo reintenta igual, unos minutos más tarde.
   */
  falla: () => number | null = () => null;
  private n = 0;

  constructor(private enStripe: Mock) {
    vi.setSystemTime(HOY);
    base.falla = () => false;
    base.tablas = {
      household_members: [],
      profiles: [{ ...PERFIL_VACIO, id: USER } as Fila],
    };
    enStripe.mockReset().mockRejectedValue(new Error("no hay suscripción"));
  }

  get fila(): Fila {
    return base.tablas.profiles![0]!;
  }
  get plan(): Plan {
    return this.fila.plan as Plan;
  }
  /** El mayor de los que siguen pagados. */
  pagado(): Plan {
    const a: Plan = this.web?.plan ?? "ninguno";
    const b: Plan = this.tienda?.plan ?? "ninguno";
    return menor(a, b) ? b : a;
  }
  pasaAl(dia: number) {
    this.dia = dia;
    vi.setSystemTime(HOY + dia * DIA);
  }
  cron() {
    return aplicarCambiosVencidos();
  }

  private async entregar<T>(aviso: () => Promise<T>): Promise<T> {
    const k = this.falla();
    if (k === null) return aviso();
    let i = 0;
    base.falla = () => ++i === k;
    try {
      return await aviso();
    } catch {
      base.falla = () => false;
      this.pasaAl(this.dia + 5 / 1440);
      return await aviso();
    } finally {
      base.falla = () => false;
    }
  }

  // ── La web ────────────────────────────────────────────────────────────────
  suscripcion(estado = "active") {
    const w = this.web!;
    return {
      id: "sub_1",
      status: estado,
      metadata: { userId: USER },
      customer: "cus_1",
      cancel_at: w.cancelada ? (HOY + w.fin * DIA) / 1000 : null,
      cancel_at_period_end: false,
      trial_end: null,
      items: {
        data: [
          {
            current_period_start: (HOY + (w.fin - MES) * DIA) / 1000,
            current_period_end: (HOY + w.fin * DIA) / 1000,
            price: { lookup_key: `carteraplus_${w.precio}_mensual`, metadata: {} },
          },
        ],
      },
    };
  }
  private async avisaStripe(estado?: string) {
    const sub = this.suscripcion(estado);
    this.enStripe.mockReset().mockResolvedValue(sub);
    await this.entregar(() => manejarSuscripcion(sub as never));
  }
  async compraWeb(plan: PaidPlan) {
    this.web = { plan, precio: plan, fin: this.dia + MES, cancelada: false };
    await this.avisaStripe();
  }
  /** Sube ya y se cobra la diferencia, o baja al renovar. */
  async cambiaWeb(plan: PaidPlan) {
    const w = this.web!;
    w.precio = plan;
    if (menor(w.plan, plan)) w.plan = plan;
    await this.avisaStripe();
  }
  async cancelaWeb(cancelada = true) {
    this.web!.cancelada = cancelada;
    await this.avisaStripe();
  }
  /** Llega el fin del período: renueva, o termina si estaba cancelada. */
  async cierraWeb() {
    const w = this.web!;
    this.pasaAl(Math.max(this.dia, w.fin));
    if (w.cancelada) {
      await this.avisaStripe("canceled");
      this.web = null;
      return;
    }
    w.plan = w.precio;
    w.fin += MES;
    await this.avisaStripe();
  }

  // ── La tienda ─────────────────────────────────────────────────────────────
  evento(type: string, plan: PaidPlan, extra: Fila = {}) {
    this.n += 1;
    return {
      id: `rc_${this.n}`,
      type,
      app_user_id: USER,
      original_app_user_id: USER,
      product_id: `cartera_${plan}_mensual`,
      expiration_at_ms: HOY + this.tienda!.fin * DIA,
      event_timestamp_ms: Date.now(),
      store: "APP_STORE",
      ...extra,
    };
  }
  /** Entrega un evento tal cual: sirve para repetirlo o para que llegue tarde. */
  recibe(ev: ReturnType<Cuenta["evento"]>) {
    return this.entregar(() => manejarEventoTienda(ev, USER));
  }
  avisaTienda(type: string, plan: PaidPlan, extra?: Fila) {
    return this.recibe(this.evento(type, plan, extra));
  }
  async compraTienda(plan: PaidPlan) {
    this.tienda = { plan, sigue: plan, fin: this.dia + MES_TIENDA, cancelada: false };
    await this.avisaTienda("INITIAL_PURCHASE", plan);
  }
  /** Sube ya, o baja al renovar (cambio diferido). */
  async cambiaTienda(plan: PaidPlan) {
    const t = this.tienda!;
    const antes = t.plan;
    t.sigue = plan;
    if (!menor(antes, plan)) {
      await this.avisaTienda("PRODUCT_CHANGE", antes, {
        new_product_id: `cartera_${plan}_mensual`,
      });
      return;
    }
    t.plan = plan;
    await this.avisaTienda("PRODUCT_CHANGE", antes, { new_product_id: `cartera_${plan}_mensual` });
    await this.avisaTienda("RENEWAL", plan);
  }
  async cancelaTienda(cancelada = true) {
    const t = this.tienda!;
    t.cancelada = cancelada;
    // Cancelar descarta el cambio que esperaba.
    if (cancelada) t.sigue = t.plan;
    await this.avisaTienda(cancelada ? "CANCELLATION" : "UNCANCELLATION", t.plan);
  }
  /** Llega el fin del período: renueva, o vence si estaba cancelada. */
  async cierraTienda() {
    const t = this.tienda!;
    this.pasaAl(Math.max(this.dia, t.fin));
    if (t.cancelada) {
      await this.avisaTienda("EXPIRATION", t.plan);
      this.tienda = null;
      return;
    }
    t.plan = t.sigue;
    t.fin += MES_TIENDA;
    await this.avisaTienda("RENEWAL", t.plan);
  }
  /** Cierra el período que vence antes. */
  cierraPrimera() {
    const { web, tienda } = this;
    return web && (!tienda || web.fin < tienda.fin) ? this.cierraWeb() : this.cierraTienda();
  }
}
