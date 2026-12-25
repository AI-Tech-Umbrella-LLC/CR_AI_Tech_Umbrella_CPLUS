#!/usr/bin/env node
/**
 * Protección de información sensible en lo que entra al repo (que es PÚBLICO).
 *
 * Bloquea:
 * - archivos que no se versionan nunca (`.env*`, llaves, certificados, perfiles de firma);
 * - secretos con forma conocida (Stripe, AWS, GitHub, Anthropic, OpenAI, Slack, Supabase,
 *   Resend, Google, llaves privadas, JWT de service role, asignaciones a variables secretas);
 * - datos personales: correos reales, teléfonos +506, tarjetas (con Luhn), cédulas, IBAN de CR.
 *
 * Un dato personal SINTÉTICO pasa si la misma línea lleva `qa-permitir-dato: <motivo>`, a la
 * vista de quien revisa. Los secretos no tienen excepción.
 * Complementa (no reemplaza) el secret scanning y la push protection de GitHub.
 */
import { pathToFileURL } from "node:url";
import { AVISO, BLOQUEA, argumentos, imprimir, lineasAgregadas, resolverBase, todasLasLineas } from "./lib.mjs";

const EJEMPLO = /\.example$|\.sample$|\.template$/;

export function archivoProhibido(archivo) {
  const base = archivo.split("/").pop();
  if (EJEMPLO.test(base)) return null;
  if (/^\.env(\..+)?$/.test(base)) return "archivo de entorno";
  if (/\.(p8|pem|key|p12|pfx|jks|keystore|mobileprovision|cer|crt|der|ppk)$/i.test(base)) return "llave o certificado";
  if (/^(id_rsa|id_ed25519|id_ecdsa)(\.pub)?$/.test(base)) return "llave SSH";
  if (/^keystore\.properties$|^google-services\.json$|^GoogleService-Info\.plist$/.test(base))
    return "configuración de firma o de servicios";
  if (/(service[-_]?account|credentials?)[^/]*\.json$/i.test(base)) return "credencial de servicio";
  return null;
}

const SECRETOS = [
  ["stripe", /\b(?:sk|rk)_(?:live|test)_[0-9A-Za-z]{16,}/],
  ["stripe-webhook", /\bwhsec_[0-9A-Za-z]{16,}/],
  ["aws", /\bAKIA[0-9A-Z]{16}\b/],
  ["llave-privada", /-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----/],
  ["github", /\b(?:gh[pousr]_[0-9A-Za-z]{36,}|github_pat_[0-9A-Za-z_]{40,})/],
  ["anthropic", /\bsk-ant-[0-9A-Za-z_-]{20,}/],
  ["openai", /\bsk-(?:proj-)?[0-9A-Za-z_-]{32,}/],
  ["slack", /\bxox[abprs]-[0-9A-Za-z-]{10,}/],
  ["supabase", /\b(?:sbp_[0-9a-f]{40}|sb_secret_[0-9A-Za-z_-]{20,})/],
  ["resend", /\bre_[0-9A-Za-z]{8,}_[0-9A-Za-z]{16,}/],
  ["google", /\bAIza[0-9A-Za-z_-]{35}\b/],
];

const ASIGNACION =
  /\b([A-Z0-9_]*(?:SERVICE_ROLE_KEY|SECRET|PASSWORD|PASSWD|API_KEY|PRIVATE_KEY|ACCESS_TOKEN|AUTH_TOKEN|WEBHOOK_SECRET))\b\s*[:=]\s*["']?([A-Za-z0-9/+_.=-]{20,})/;
const MARCADOR = /x{4,}|<[^>]*>|your|tu[_-]|example|ejemplo|changeme|placeholder|dummy|fake|test|prueba|1234567890|\.\.\.|process\.env|\$\{/i;

const JWT = /\beyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/;

const CORREO = /[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})/g;
/** Dominios de ejemplo, de la casa o de servicios: nunca son datos de una persona. */
const DOMINIOS_PERMITIDOS =
  /(^|\.)(example\.(com|org|net)|ejemplo\.com|correo\.com|email\.com|dominio\.com|tudominio\.com|persona\.com|[a-z]\.com|example|test|local|localhost|invalid|ci\.local|anthropic\.com|users\.noreply\.github\.com|aitechumbrella\.com|carteraplus\.com|sentry\.io|supabase\.(co|io)|vercel\.app)$/i;
/** Proveedores de correo personal: un correo así es casi siempre de una persona real. */
const DOMINIOS_PERSONALES =
  /^(gmail|googlemail|hotmail|outlook|live|msn|yahoo|ymail|icloud|me|mac|aol|proton(mail)?|pm|gmx|zoho|yandex|ice\.co|racsa\.co)\.(com|cr|es|me|net|co\.cr)$|^privaterelay\.appleid\.com$/i;
/** El buzón de la cuenta demo (mismo permiso que `tests/unit/higiene-repo-publico.test.ts`). */
const CORREOS_PERMITIDOS = new Set(["information.theglowup@gmail.com", "information.theglowup+marta@gmail.com"]);
const TELEFONO = /\+506[\s.-]?\d{4}[\s.-]?\d{4}\b/;
const CEDULA = /(?<![\d.,-])[1-9]-\d{4}-\d{4}(?![\d-])/;
const IBAN_CR = /\bCR\d{2}[\s]?(?:\d{4}[\s]?){4}\d{2}\b/;
/** Seguidos, en grupos de 4, o como Amex (4-6-5). No toma UUID ni coordenadas. */
const TARJETA = /(?<![\d.,-])(?:\d{13,19}|\d{4}([ -])\d{4}\1\d{4}\1\d{1,7}|\d{4}([ -])\d{6}\2\d{5})(?![\d.,-])/g;
/** Números de prueba publicados por Stripe (no son tarjetas reales). */
const TARJETAS_DE_PRUEBA = new Set([
  "4242424242424242", "4000056655665556", "5555555555554444", "2223003122003222", "5200828282828210",
  "378282246310005", "371449635398431", "6011111111111117", "3056930009020004", "36227206271667",
  "4000000000000002", "4000000000009995", "4000002500003155", "4000000000003220",
]);

/** Prefijos de Visa, Mastercard (incluida la serie 2), Amex, Discover y Diners. */
const MARCA_TARJETA = /^(4|5[1-5]|2(22[1-9]|2[3-9]\d|[3-6]\d\d|7[01]\d|720)|3[47]|3(0[0-5]|[68])|6(011|5|4[4-9]))/;

function luhn(num) {
  let s = 0;
  let par = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = Number(num[i]);
    if (par) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    s += d;
    par = !par;
  }
  return s % 10 === 0;
}

function rolJwt(payload) {
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")).role ?? null;
  } catch {
    return null;
  }
}

/** Reglas sobre una línea de contenido. */
export function revisarLineaSecretos(linea) {
  const h = [];
  for (const [regla, re] of SECRETOS) {
    if (!re.test(linea)) continue;
    if (regla === "llave-privada" && MARCADOR.test(linea)) continue; // plantilla de .env.example
    h.push({ nivel: BLOQUEA, regla: `secreto-${regla}`, detalle: "parece una credencial real" });
  }
  const a = ASIGNACION.exec(linea);
  if (a && !MARCADOR.test(a[2]) && !/^[a-z_.]+$/.test(a[2]))
    h.push({ nivel: BLOQUEA, regla: "secreto-asignado", detalle: `valor asignado a ${a[1]}` });
  const j = JWT.exec(linea);
  if (j) {
    const rol = rolJwt(j[1]);
    h.push(
      rol === "service_role"
        ? { nivel: BLOQUEA, regla: "secreto-jwt", detalle: "JWT con rol service_role" }
        : { nivel: AVISO, regla: "jwt", detalle: `JWT (rol ${rol ?? "desconocido"}): confirmar que es público` },
    );
  }
  if (/qa-permitir-dato:\s*\S.{3,}/.test(linea)) return h;
  for (const m of linea.matchAll(CORREO)) {
    if (CORREOS_PERMITIDOS.has(m[0].toLowerCase()) || DOMINIOS_PERMITIDOS.test(m[1])) continue;
    h.push(
      DOMINIOS_PERSONALES.test(m[1])
        ? { nivel: BLOQUEA, regla: "dato-correo", detalle: `correo personal (${m[1]})` }
        : { nivel: AVISO, regla: "correo", detalle: `correo de ${m[1]}: confirmar que no es de una persona` },
    );
    break;
  }
  if (TELEFONO.test(linea)) h.push({ nivel: BLOQUEA, regla: "dato-telefono", detalle: "teléfono +506" });
  if (CEDULA.test(linea)) h.push({ nivel: BLOQUEA, regla: "dato-cedula", detalle: "formato de cédula" });
  if (IBAN_CR.test(linea)) h.push({ nivel: BLOQUEA, regla: "dato-iban", detalle: "IBAN de Costa Rica" });
  for (const m of linea.matchAll(TARJETA)) {
    const num = m[0].replace(/[ -]/g, "");
    if (num.length >= 13 && num.length <= 19 && MARCA_TARJETA.test(num) && luhn(num) && !TARJETAS_DE_PRUEBA.has(num)) {
      h.push({ nivel: BLOQUEA, regla: "dato-tarjeta", detalle: "número de tarjeta válido (Luhn)" });
      break;
    }
  }
  return h;
}

export function alcanceSecretos(archivo) {
  return !/(^|\/)package-lock\.json$|\.lock$|(^|\/)yarn\.lock$|\.(png|jpe?g|gif|webp|ico|pdf|woff2?|ttf|otf|mp4|mov|zip|gz)$/i.test(archivo);
}

export function revisarRepoSecretos({ cwd = process.cwd(), base = null, trabajo = false, todo = false, rutas = [] } = {}) {
  const mapa = todo ? todasLasLineas({ cwd }) : lineasAgregadas({ cwd, base: resolverBase(base, cwd), trabajo, rutas });
  const out = [];
  for (const [archivo, lineas] of mapa) {
    const prohibido = archivoProhibido(archivo);
    if (prohibido) out.push({ archivo, linea: 0, nivel: BLOQUEA, regla: "archivo-prohibido", detalle: prohibido });
    if (!alcanceSecretos(archivo)) continue;
    for (const [n, t] of lineas) for (const r of revisarLineaSecretos(t)) out.push({ archivo, linea: n, ...r });
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const a = argumentos();
  process.exitCode = imprimir("Información sensible", revisarRepoSecretos(a), a);
}
