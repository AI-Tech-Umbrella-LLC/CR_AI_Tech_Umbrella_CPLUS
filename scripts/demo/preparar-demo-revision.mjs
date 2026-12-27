/**
 * Deja la cuenta demo lista para quien revisa la app en las tiendas.
 *
 * Se corre DESPUÉS de `seed-demo-familia.mjs`, que carga la historia y no se toca: las capturas de
 * CI dependen de él. Acá va solo lo que la revisión necesita y la historia no trae: el plan que se
 * vende hoy, dos pólizas inventadas y ningún resto de lo que alguien haya probado en la cuenta.
 *
 *   DEMO_ENV_FILE=.env.local node scripts/demo/preparar-demo-revision.mjs --dry
 *   DEMO_ENV_FILE=.env.local node scripts/demo/preparar-demo-revision.mjs
 *
 * `--dry` no escribe nada: dice qué haría. Exige `DEMO_ENV_FILE`, como el otro. Idempotente.
 */
import { readFileSync } from "node:fs";

import { createClient } from "@supabase/supabase-js";

import { resolveDemoEmails } from "./demo-emails.mjs";

const PLAN = "progrupo"; // Pro
const SECO = process.argv.includes("--dry");

const ENVFILE = process.env.DEMO_ENV_FILE;
if (!ENVFILE) {
  console.error("Falta DEMO_ENV_FILE. Se exige explícito para no tocar producción sin querer.");
  process.exit(2);
}
const env = {};
for (const line of readFileSync(new URL(`../../${ENVFILE}`, import.meta.url), "utf8").split("\n")) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}
const URL_ = env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !KEY) throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
const db = createClient(URL_, KEY, { auth: { persistSession: false } });

const hoy = process.env.QA_FREEZE ? new Date(process.env.QA_FREEZE) : new Date();
/** Mismo día, `meses` después. */
const enMeses = (meses, dia) =>
  new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() + meses, dia))
    .toISOString()
    .slice(0, 10);

function bien(que, { data, error }) {
  if (error) throw new Error(`${que}: ${error.message}`);
  return data;
}

// ── las dos cuentas, por correo ──────────────────────────────────────────────
const correos = resolveDemoEmails(env.DEMO_EMAIL_OVERRIDE ?? process.env.DEMO_EMAIL_OVERRIDE);
const { users } = bien("cuentas", await db.auth.admin.listUsers({ page: 1, perPage: 1000 }));
const idDe = (correo) => users.find((u) => u.email === correo)?.id;
const jose = idDe(correos.owner);
const marta = idDe(correos.marta);
if (!jose || !marta) {
  console.error("No están las dos cuentas demo. Corré primero seed-demo-familia.mjs.");
  process.exit(1);
}
const ids = [jose, marta];
const hogar = bien(
  "hogar",
  await db.from("household_members").select("household_id").eq("user_id", jose).single(),
).household_id;
console.log(`destino: ${new URL(URL_).host}${SECO ? "  [SIMULACRO: no escribe]" : ""}`);

// ── 1) restos de pruebas que la carga no borra ───────────────────────────────
for (const tabla of [
  "ingest_proposals",
  "ingest_notices",
  "user_memory",
  "user_action_states",
  "wallet_ingest_tokens",
  "transaction_rules",
  "price_alerts",
  "ai_receipt_scans",
  // La conversación sembrada cita cifras fijas que no coinciden con las del día de la carga.
  "chat_messages",
]) {
  const { count } = await db
    .from(tabla)
    .select("*", { count: "exact", head: true })
    .in("user_id", ids);
  if (count) console.log(`· ${tabla}: ${count} por borrar`);
  if (count && !SECO) bien(tabla, await db.from(tabla).delete().in("user_id", ids));
}

// ── 2) plan ──────────────────────────────────────────────────────────────────
console.log(`· plan: ${PLAN} en las dos cuentas`);
if (!SECO) bien("plan", await db.from("profiles").update({ plan: PLAN }).in("id", ids));

// ── 3) dos pólizas de aseguradoras que no existen ────────────────────────────
const comun = {
  household_id: hogar,
  currency: "CRC",
  premium_frequency: "anual",
  scope: "familiar",
};
const polizas = [
  {
    ...comun,
    user_id: jose,
    created_by: jose,
    policy_type: "vida",
    provider: "Aseguradora Ejemplo",
    coverage: 40_000_000,
    premium: 168_000,
    renewal_date: enMeses(7, 14),
    beneficiaries: "Marta Solano",
    is_essential: true,
  },
  {
    ...comun,
    user_id: jose,
    created_by: jose,
    policy_type: "vehiculo",
    provider: "Seguros Ejemplo",
    coverage: 9_000_000,
    premium: 216_000,
    renewal_date: enMeses(4, 9),
    is_essential: true,
  },
];
console.log(`· pólizas: ${polizas.map((p) => `${p.policy_type} (${p.provider})`).join(", ")}`);
if (!SECO) {
  bien("pólizas", await db.from("insurance_policies").delete().in("user_id", ids));
  bien("pólizas", await db.from("insurance_policies").insert(polizas));
}

// ── 4) un mes que ya empezó ──────────────────────────────────────────────────
// La historia paga los sueldos el 15, el 25 y el 27. Cargada a principios de mes, la cuenta diría
// «Salió más de lo que entró» con ₡0 de ingresos. Si todavía no entró nada, el sueldo de José llega
// entero el día 1; no se tocan los meses cerrados.
const mes = enMeses(0, 1);
const { count: ingresos } = await db
  .from("transactions")
  .select("*", { count: "exact", head: true })
  .eq("household_id", hogar)
  .eq("kind", "ingreso")
  .gte("occurred_on", mes);
if (ingresos) console.log(`· ingresos del mes: ya hay ${ingresos}`);
else {
  console.log(`· ingresos del mes: ninguno; el sueldo de José entra el ${mes}`);
  const [ultimo] = bien(
    "último sueldo",
    await db
      .from("transactions")
      .select("category_id")
      .eq("household_id", hogar)
      .like("description", "Salario quincena%")
      .order("occurred_on", { ascending: false })
      .limit(1),
  );
  const [fuente] = bien(
    "fuente",
    await db
      .from("budget_items")
      .select("id, amount")
      .eq("household_id", hogar)
      .eq("type", "income")
      .like("name", "Salario José%")
      .eq("period_year", Number(mes.slice(0, 4)))
      .eq("period_month", Number(mes.slice(5, 7))),
  );
  if (!ultimo || !fuente) throw new Error("La carga no dejó el sueldo de José en el mes en curso.");
  if (!SECO) {
    const sueldo = { user_id: jose, household_id: hogar, created_by: jose, currency: "CRC" };
    const { id } = bien(
      "sueldo",
      await db
        .from("transactions")
        .insert({
          ...sueldo,
          kind: "ingreso",
          description: "Salario — Grupo Q",
          amount: fuente.amount,
          occurred_on: mes,
          category_id: ultimo.category_id,
          income_source_id: fuente.id,
        })
        .select("id")
        .single(),
    );
    bien(
      "liquidez",
      await db.from("liquidity_ledger").insert({
        ...sueldo,
        delta: fuente.amount,
        reason: "transaccion",
        transaction_id: id,
        occurred_on: mes,
      }),
    );
  }
}

// ── 5) el permiso de la IA: solo se mira ─────────────────────────────────────
// `ai_consents` solo crece: ni el service-role puede borrarla. Si alguien ya decidió desde esta
// cuenta, la pantalla del permiso no le sale sola a quien revisa.
const permiso = await db
  .from("ai_consents")
  .select("user_id", { count: "exact", head: true })
  .in("user_id", ids);
if (permiso.error) console.log("· permiso de la IA: la tabla todavía no está en esta base");
else if (permiso.count)
  console.warn(
    `· OJO: ya hay ${permiso.count} decisión(es) sobre la IA. La pantalla del permiso no va a salir sola.`,
  );
else console.log("· permiso de la IA: sin decidir, la pantalla sale al abrir el Asesor");

console.log(SECO ? "Simulacro terminado." : "Cuenta demo lista para la revisión.");
