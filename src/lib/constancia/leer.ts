import "server-only";

/**
 * De dónde salen los días de la constancia. Se CALCULA con lo que ya se guarda: no hay tabla, ni
 * migración, ni contador que mantener al día. Lee con la sesión de la persona (RLS) y además
 * filtra por su id: en un hogar, la constancia es de cada quien.
 *
 * Qué movimientos cuentan: los que tienen `created_at` ese día, sea cual sea la fecha del gasto.
 * Cuentan también los que entraron por Apple Pay o por el correo del banco: ese día quedó al día, y
 * el aviso diario tampoco le pregunta a quien ya los tiene. NO cuenta lo que la app escribe sola al
 * abrir una pantalla (el aporte y la prima del mes, y lo recurrente): si contara, abrir la app
 * alcanzaría para sumar un día.
 */
import { resolveAuth, type AuthContext } from "@/lib/auth/auth-context";
import { logger } from "@/lib/logger";
import { resolveUserTz, userToday } from "@/lib/time/user-time";

import { calcularConstancia, diasEnZona, primeroDeMes, type Constancia } from "./motor";
import { MESES_DE_LECTURA } from "./reglas";

/** El máximo de filas que devuelve la API de datos por pedido (`max_rows` en supabase/config.toml). */
const FILAS_POR_PAGINA = 1000;

/** Medianoche UTC de `iso`, corrida `dias`. El margen de un día cubre cualquier zona horaria. */
function limiteUtc(iso: string, dias: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + dias * 86_400_000).toISOString();
}

/** Los días que cuentan entre `desde` (inclusive) y `antesDe` (exclusive; `null` = hasta hoy). */
async function leerDias(
  { db, userId }: AuthContext,
  tz: string,
  desde: string,
  antesDe: string | null,
): Promise<Set<string>> {
  const desdeUtc = limiteUtc(desde, -1);
  const hastaUtc = antesDe ? limiteUtc(antesDe, 1) : null;

  const movimientos = async () => {
    const filas: { id: string; created_at: string }[] = [];
    for (let pagina = 0; ; pagina += 1) {
      let q = db
        .from("transactions")
        .select("id, created_at")
        .eq("user_id", userId)
        .neq("origin", "recurring")
        .gte("created_at", desdeUtc);
      if (hastaUtc) q = q.lt("created_at", hastaUtc);
      const { data, error } = await q
        .order("created_at", { ascending: false })
        .order("id")
        .range(pagina * FILAS_POR_PAGINA, (pagina + 1) * FILAS_POR_PAGINA - 1);
      if (error) throw new Error(error.message);
      filas.push(...data);
      if (data.length < FILAS_POR_PAGINA) return filas;
    }
  };

  let nada = db
    .from("product_events")
    .select("local_day")
    .eq("user_id", userId)
    .eq("name", "aviso_respondido")
    .contains("props", { aviso: "registro_diario", respuesta: "descartar" })
    .gte("local_day", desde);
  if (antesDe) nada = nada.lt("local_day", antesDe);

  const [filas, hoyNoGaste, automaticos] = await Promise.all([
    movimientos(),
    nada,
    // Los gastos que nacieron de un aporte o una prima del mes, que la app registra sola.
    db
      .from("holding_contributions")
      .select("transaction_id")
      .eq("user_id", userId)
      .not("transaction_id", "is", null)
      .gte("created_at", desdeUtc),
  ]);
  if (hoyNoGaste.error) throw new Error(hoyNoGaste.error.message);
  if (automaticos.error) throw new Error(automaticos.error.message);

  const solos = new Set(automaticos.data.map((a) => a.transaction_id));
  const dias = diasEnZona(
    filas.filter((f) => !solos.has(f.id)).map((f) => f.created_at),
    tz,
  );
  for (const e of hoyNoGaste.data) dias.add(e.local_day);
  return dias;
}

/**
 * La constancia de la persona, o `null` si no se pudo leer: es un acompañante, y sin él Hoy se ve
 * como siempre. Lee de a tramos (`MESES_DE_LECTURA`) y para en cuanto alcanza.
 */
export async function leerConstancia(ctx?: AuthContext): Promise<Constancia | null> {
  try {
    const auth = await resolveAuth(ctx);
    const [tz, hoy] = await Promise.all([resolveUserTz(ctx), userToday(ctx)]);

    const dias = new Set<string>();
    let antesDe: string | null = null;
    let constancia: Constancia | null = null;
    for (const meses of MESES_DE_LECTURA) {
      const desde = primeroDeMes(hoy, meses);
      for (const d of await leerDias(auth, tz, desde, antesDe)) dias.add(d);
      const r = calcularConstancia({ hoy, desde, dias });
      constancia = r.constancia;
      if (r.completa) break;
      antesDe = desde;
    }
    return constancia;
  } catch (err) {
    logger.warn("leerConstancia fallido", { message: err instanceof Error ? err.message : "?" });
    return null;
  }
}
