/**
 * GET/POST /api/investments/price-alerts — barrido de alertas de inversión. Cron.
 *
 * Evalúa los tres tipos con datos externos traídos UNA vez:
 *   · price     → un precio por símbolo distinto; cruza target/direction. Cripto: velas de 1
 *                 minuto de Binance de los últimos VENTANA_MS (precio = cierre de la última vela),
 *                 así también dispara un TOQUE que se devolvió entre dos corridas y el barrido no
 *                 gasta créditos de CoinGecko. Si Binance no trae velas, cae a getMarketPrice sin
 *                 rango. Acciones/ETF: getMarketPrice. Un precio guardado (sin proveedor) no
 *                 dispara nada. El objetivo de una inversión en otra moneda que la del precio se
 *                 convierte antes de comparar.
 *   · time_held → hoy − holding.purchaseDate ≥ years_threshold (purchaseDate se lee del
 *                 holding en cada corrida, robusto si la fecha cambia).
 *   · vesting   → hoy ≥ trigger_date.
 * Al cruzar: notifica por los canales activos (email + campana in-app, según preferencias),
 * marca triggered_at y desactiva si one_shot (no re-avisa). Best-effort por alerta.
 *
 * Acceso SOLO cron (patrón de /api/debts/reminders): X-Cron-Secret = CRON_SECRET o
 * Authorization: Bearer <CRON_SECRET>. Service-role (recorre todos los usuarios).
 * NO es tiempo real: tan oportuna como el cron (cadencia en vercel.json).
 */
import { NextResponse } from "next/server";
import { corsHeaders } from "@/lib/security/cors";
import { cronAuthorized } from "@/lib/security/cron-auth";
import { escapeHtml } from "@/lib/security/escape-html";
import { toSafeResponse, AppError } from "@/lib/errors";
import { convertCurrency } from "@/lib/fx";
import { logger } from "@/lib/logger";
import type { AssetType as MarketAssetType } from "@/lib/market-data";
import type { Vela } from "@/lib/market-data/providers";
import { precioPorUnidad } from "@/modules/wealth/engine/precio-por-unidad";
import type { RangoPrecio } from "@/modules/wealth/engine/price-alerts";
import type { ActiveInvestmentAlert } from "@/modules/wealth/services/price-alerts-service";

export const runtime = "nodejs";

/**
 * Ventana de velas cripto: 15 min de cadencia del cron + 5 de margen por el jitter de Vercel Cron.
 * Si la cadencia cambia, esta ventana tiene que seguir cubriendo el intervalo entero.
 */
const VENTANA_MS = 20 * 60 * 1000;

function isCronRequest(req: Request): boolean {
  return cronAuthorized(
    {
      authorization: req.headers.get("authorization"),
      xCronSecret: req.headers.get("x-cron-secret"),
    },
    process.env.CRON_SECRET,
  );
}

/** asset_type del holding → tipo de mercado de getMarketPrice. */
const MARKET_TYPE: Partial<Record<string, MarketAssetType>> = {
  etf: "etf",
  accion: "stock",
  cripto: "crypto",
};

type HoldingMeta = { label: string; purchaseDate: string | null };

/**
 * Texto (título + cuerpo) de una alerta disparada, por tipo. Extensible: un case por kind.
 * `tocado`: si lo que disparó fue el máximo/mínimo de la ventana y no el precio actual, el precio
 * que se tocó; el aviso lo cuenta así ("tocó X y ahora está en Y").
 */
function alertCopy(
  alert: ActiveInvestmentAlert,
  price: number,
  priceCurrency: string,
  name: string,
  tocado?: number,
): { title: string; body: string; detail: string } {
  if (alert.kind === "time_held") {
    const n = alert.yearsThreshold ?? 0;
    const yrs = `${n} ${n === 1 ? "año" : "años"}`;
    return {
      title: `${name} cumplió ${yrs} invertido`,
      body: `${name} cumplió ${yrs} invertido (tu alerta: ≥ ${yrs}). Es información, no una recomendación.`,
      detail: `Tu inversión <strong>${escapeHtml(name)}</strong> cumplió <strong>${escapeHtml(yrs)}</strong> desde la compra (tu alerta: ≥ ${escapeHtml(yrs)}).`,
    };
  }
  if (alert.kind === "vesting") {
    const d = alert.triggerDate ?? "";
    return {
      title: `Llegó la fecha de vesting de ${name}`,
      body: `Llegó la fecha de vesting de ${name} (${d}). Es información, no una recomendación.`,
      detail: `Llegó la fecha de vesting de <strong>${escapeHtml(name)}</strong> (<strong>${escapeHtml(d)}</strong>).`,
    };
  }
  // price (default)
  const priceStr = precioPorUnidad(price, priceCurrency);
  const targetStr = precioPorUnidad(alert.targetPrice ?? 0, alert.currency ?? priceCurrency);
  const cmp = alert.direction === "above" ? "≥" : "≤";
  const verb = alert.direction === "above" ? "alcanzó" : "bajó a";
  const sym = alert.symbol ?? name;
  const tocadoStr = tocado !== undefined ? precioPorUnidad(tocado, priceCurrency) : null;
  const extremo = alert.direction === "above" ? "máximo" : "mínimo";
  const titulo = tocadoStr ? `${sym} tocó ${tocadoStr}` : `${sym} ${verb} ${priceStr}`;
  const hecho = tocadoStr
    ? `tocó ${tocadoStr} (${extremo} de los últimos minutos) y ahora está en ${priceStr}`
    : `${verb} ${priceStr}`;
  const hechoHtml = tocadoStr
    ? `tocó <strong>${escapeHtml(tocadoStr)}</strong> (${extremo} de los últimos minutos) y ahora está en <strong>${escapeHtml(priceStr)}</strong>`
    : `${verb} <strong>${escapeHtml(priceStr)}</strong>`;
  return {
    title: titulo,
    body: `${sym} ${hecho} (tu alerta: ${cmp} ${targetStr}). Es información, no una recomendación.`,
    detail: `${escapeHtml(sym)} ${hechoHtml} (tu alerta: ${cmp} <strong>${escapeHtml(targetStr)}</strong>).`,
  };
}

/**
 * Notifica una alerta disparada por los canales ACTIVOS del usuario (email + campana).
 * Respeta las preferencias. Copy con disclaimer (no es asesoría) + link de baja. Best-effort.
 */
async function notifyTriggered(
  alert: ActiveInvestmentAlert,
  price: number,
  priceCurrency: string,
  name: string,
  tocado?: number,
): Promise<void> {
  const { createServiceRoleClient } = await import("@/lib/supabase/service-role");
  const admin = createServiceRoleClient();
  const { getNotificationPrefs } = await import("@/lib/notifications/preferences");
  const { getActiveHouseholdId } = await import("@/lib/household/active");

  const prefs = await getNotificationPrefs(alert.userId, { db: admin, userId: alert.userId });
  const { title, body, detail } = alertCopy(alert, price, priceCurrency, name, tocado);

  // Campana in-app: related_kind queda null (el check de user_insights no admite 'holding');
  // la relación va por related_id = alert.id.
  if (prefs.inApp) {
    try {
      const household_id = await getActiveHouseholdId(admin, alert.userId);
      await admin.from("user_insights").insert({
        user_id: alert.userId,
        household_id,
        kind: "alerta_precio",
        severity: "info",
        title,
        body,
        related_id: alert.id,
        status: "activo",
      });
    } catch (err) {
      logger.error("investment-alert: campana falló", {
        message: err instanceof Error ? err.message : "?",
      });
    }
  }

  // Email (si el canal está activo y hay proveedor + correo).
  if (prefs.email) {
    try {
      const { sendEmail, isEmailConfigured } = await import("@/lib/email/send");
      if (!isEmailConfigured()) return;
      const { data } = await admin.auth.admin.getUserById(alert.userId);
      const to = data.user?.email ?? null;
      if (!to) return;

      const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
      const secret = process.env.UNSUBSCRIBE_SECRET;
      let footer = "";
      let headers: Record<string, string> | undefined;
      if (baseUrl && secret) {
        const { signUnsubscribeToken } = await import("@/lib/notifications/unsubscribe-token");
        const token = signUnsubscribeToken(alert.userId, "email", secret);
        const url = `${baseUrl}/api/notifications/unsubscribe?token=${token}`;
        const { listUnsubscribeHeaders } = await import("@/lib/email/list-unsubscribe");
        headers = listUnsubscribeHeaders(url);
        footer = `<p style="color:#888;font-size:12px;margin-top:16px">¿No querés estos correos? <a href="${url}">Darte de baja de las alertas por correo</a>.</p>`;
      }
      const html =
        `<p><strong>${escapeHtml(title)}</strong></p>` +
        `<p>${detail}</p>` +
        `<p style="color:#666;font-size:12px">Es información, no una recomendación de inversión. ` +
        `Se revisa periódicamente, no en tiempo real.</p>` +
        `<p style="color:#888;font-size:12px">CARTERA+ · alerta de inversión automática</p>` +
        footer;
      await sendEmail({ to, subject: title, html, ...(headers ? { headers } : {}) });
    } catch (err) {
      logger.error("investment-alert: email falló", {
        message: err instanceof Error ? err.message : "?",
      });
    }
  }
}

async function handle(req: Request) {
  const cors = corsHeaders(req.headers.get("origin"));
  try {
    if (!isCronRequest(req)) throw new AppError("UNAUTHORIZED");

    const { getActiveInvestmentAlerts, markInvestmentAlertTriggered } =
      await import("@/modules/wealth/services/price-alerts-service");
    const {
      distinctSymbolFetches,
      selectFiringAlerts,
      priceKey,
      kindsFromParam,
      rangoDesde,
      crossed,
      monedaDelObjetivo,
    } = await import("@/modules/wealth/engine/price-alerts");
    const { getMarketPrice } = await import("@/lib/market-data");
    const { binanceVelas1m } = await import("@/lib/market-data/providers");
    const { createServiceRoleClient } = await import("@/lib/supabase/service-role");

    // ?kinds=price → solo precio (única corrida que llama getMarketPrice); ?kinds=date →
    // time_held+vesting (sin llamadas de mercado); ausente/all → todas (retrocompatible).
    const kindsParam = new URL(req.url).searchParams.get("kinds");
    const kindFilter = kindsFromParam(kindsParam);

    const alerts = await getActiveInvestmentAlerts(kindFilter);
    if (alerts.length === 0) {
      return NextResponse.json(
        { ok: true, kinds: kindsParam ?? "all", alerts: 0, triggered: 0, tocadas: 0 },
        { headers: cors },
      );
    }

    // Precios: un fetch por símbolo distinto (solo alertas price). Best-effort por símbolo.
    // Cripto: velas de 1 minuto de Binance (precio = cierre de la última); sin velas → getMarketPrice.
    const priceAlerts = alerts.filter(
      (a): a is ActiveInvestmentAlert & { symbol: string; assetType: string } =>
        a.kind === "price" && !!a.symbol && !!a.assetType,
    );
    const priceByKey = new Map<string, { price: number; currency: string }>();
    const inicioVentana = Date.now() - VENTANA_MS;
    const velasByKey = new Map<string, Vela[]>();
    for (const f of distinctSymbolFetches(priceAlerts)) {
      const marketType = MARKET_TYPE[f.assetType];
      if (!marketType) continue;
      const key = priceKey(f.symbol, f.assetType);
      if (f.assetType === "cripto") {
        const velas = await binanceVelas1m(f.symbol, inicioVentana);
        const ultima = velas[velas.length - 1];
        if (ultima) {
          priceByKey.set(key, { price: ultima.close, currency: "USD" });
          velasByKey.set(key, velas);
          continue;
        }
      }
      try {
        const quote = await getMarketPrice(f.symbol, marketType);
        // Con `asOf` es un precio guardado, de antes: no dispara. La próxima corrida reintenta.
        if (quote && quote.price > 0 && !quote.asOf) {
          priceByKey.set(key, {
            price: quote.price,
            currency: quote.currency,
          });
        }
      } catch (err) {
        logger.error("investment-alert: precio falló", {
          symbol: f.symbol,
          message: err instanceof Error ? err.message : "?",
        });
      }
    }

    // Holdings referenciados: label + purchaseDate (para time_held/vesting y el nombre en el copy).
    const holdingIds = [...new Set(alerts.map((a) => a.holdingId).filter((x): x is string => !!x))];
    const holdingMeta = new Map<string, HoldingMeta>();
    const purchaseDateByHolding = new Map<string, string | null>();
    if (holdingIds.length > 0) {
      const admin = createServiceRoleClient();
      const { data } = await admin
        .from("investment_holdings")
        .select("id, label, symbol, purchase_date")
        .in("id", holdingIds);
      for (const h of data ?? []) {
        holdingMeta.set(h.id, {
          label: h.label ?? h.symbol ?? "tu inversión",
          purchaseDate: h.purchase_date,
        });
        purchaseDateByHolding.set(h.id, h.purchase_date);
      }
    }

    // Rango tocado por alerta cripto, dentro de la ventana. La ventana de cada alerta arranca en
    // su updated_at (no created_at): editar el objetivo o reactivarla reinicia la ventana, y un
    // pico anterior a la edición no debe dispararla. updated_at >= created_at, así que también
    // cubre la creación.
    const rangoByAlertId = new Map<string, RangoPrecio>();
    for (const a of priceAlerts) {
      const velas = velasByKey.get(priceKey(a.symbol, a.assetType));
      if (!velas) continue;
      const editada = Date.parse(a.updatedAt);
      const desde = Number.isFinite(editada) ? Math.max(editada, inicioVentana) : inicioVentana;
      const rango = rangoDesde(velas, desde);
      if (rango) rangoByAlertId.set(a.id, rango);
    }

    // Objetivo de cada alerta en la moneda de su precio (el de una inversión en colones llega en
    // colones y el precio en dólares). Las tasas se piden solo si hace falta convertir alguno.
    const objetivoById = new Map<string, number>();
    let tasas: Record<string, number> | undefined;
    for (const a of priceAlerts) {
      const quote = priceByKey.get(priceKey(a.symbol, a.assetType));
      if (!quote || a.targetPrice === null) continue;
      const moneda = monedaDelObjetivo(a, quote.currency);
      if (moneda === quote.currency) continue;
      tasas ??= await (await import("@/lib/market-data/fx-rates")).getFxRates();
      objetivoById.set(a.id, convertCurrency(a.targetPrice, moneda, quote.currency, tasas));
    }

    const nowIso = new Date().toISOString();
    let triggered = 0;
    let tocadas = 0;
    const ctx = { nowIso, priceByKey, purchaseDateByHolding, rangoByAlertId };
    const comparables = alerts.map((alerta) => ({
      ...alerta,
      targetPrice: objetivoById.get(alerta.id) ?? alerta.targetPrice,
      alerta, // la original: el aviso muestra el objetivo como lo escribió la persona
    }));
    for (const { alerta: a, targetPrice: objetivo } of selectFiringAlerts(comparables, ctx)) {
      const quote =
        a.symbol && a.assetType ? priceByKey.get(priceKey(a.symbol, a.assetType)) : undefined;
      // ¿Disparó el rango y no el precio actual? Entonces el aviso cuenta el precio tocado.
      const rango = rangoByAlertId.get(a.id);
      const tocado =
        a.kind === "price" &&
        quote &&
        rango &&
        a.direction !== null &&
        objetivo !== null &&
        !crossed(a.direction, quote.price, objetivo)
          ? a.direction === "above"
            ? rango.high
            : rango.low
          : undefined;
      const name = a.holdingId
        ? (holdingMeta.get(a.holdingId)?.label ?? a.symbol ?? "tu inversión")
        : (a.symbol ?? "tu inversión");
      try {
        await notifyTriggered(
          a,
          quote?.price ?? 0,
          quote?.currency ?? a.currency ?? "USD",
          name,
          tocado,
        );
        await markInvestmentAlertTriggered(a.id, a.oneShot, nowIso);
        triggered += 1;
        if (tocado !== undefined) tocadas += 1;
      } catch (err) {
        logger.error("investment-alert: disparo falló", {
          alertId: a.id,
          message: err instanceof Error ? err.message : "?",
        });
      }
    }

    return NextResponse.json(
      {
        ok: true,
        kinds: kindsParam ?? "all",
        alerts: alerts.length,
        symbols: priceByKey.size,
        triggered,
        tocadas,
      },
      { headers: cors },
    );
  } catch (err) {
    const { status, body } = toSafeResponse(err);
    return NextResponse.json(body, { status, headers: cors });
  }
}

export function GET(req: Request) {
  return handle(req);
}

export function POST(req: Request) {
  return handle(req);
}

export function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req.headers.get("origin")) });
}
