/**
 * Reglas de los hooks de Claude Code de CARTERA+ (puras, para poder probarlas).
 *
 * Cada función devuelve null (no opina), { decision: "deny", motivo } o { decision: "ask", motivo }.
 * «deny» no se puede saltar desde la sesión; «ask» obliga a que una persona confirme, aun en
 * modo automático. Nada de esto reemplaza el ruleset de `main` ni el CI: los hooks solo cubren
 * las sesiones de Claude Code abiertas en este repo.
 */
import { archivoProhibido, revisarLineaSecretos } from "../../scripts/calidad/revisar-secretos.mjs";

const niega = (motivo) => ({ decision: "deny", motivo });
const pregunta = (motivo) => ({ decision: "ask", motivo });

/** Parte un comando compuesto en sus comandos (por ;, &&, ||, | y saltos de línea). */
export function partes(comando) {
  // El cuerpo de un heredoc (mensajes de commit) es texto, no comandos.
  const sinHeredoc = comando.replace(/<<-?\s*['"]?(\w+)['"]?[^\n]*\n[\s\S]*?\n\s*\1\b/g, "");
  return sinHeredoc
    .split(/\n|;|&&|\|\||\|/)
    .map((p) => p.trim().replace(/^(sudo|env\s+\S+=\S+|nohup|time|exec)\s+/, ""))
    .filter(Boolean);
}

const REGLAS_COMANDO = [
  // ── Producción y protección de main: no se hacen desde una sesión de Claude ──
  [/^git\s+push\b.*(\s|:|\+)(refs\/heads\/)?(main|master)(\s|$)/, niega, "push directo a main: todo llega por PR con los 7 checks"],
  [/^git\s+push\b.*\s(--force|-f)(\s|$)/, niega, "force-push sin lease: puede borrar trabajo ajeno"],
  [/^git\s+push\b.*--force-with-lease/, pregunta, "force-push con lease a una rama de trabajo"],
  [/^git\s+(commit|push|merge|rebase|cherry-pick|am)\b.*\s(--no-verify|-n)(\s|$)/, niega, "--no-verify salta los controles"],
  [/^git\s+commit\b(?!.*--dry-run)/, pregunta, "commit: requiere aprobación de Memo o David"],
  [/^git\s+push\b/, pregunta, "push: requiere aprobación de Memo o David"],
  [/^git\s+(merge|rebase|reset|tag|revert)\b/, pregunta, "cambio de historia: requiere aprobación"],
  [/^git\s+branch\s+.*(-d|-D|--delete)(\s|$)/, pregunta, "borrar una rama: requiere aprobación"],
  [/^git\s+clean\b.*-[a-zA-Z]*f/, niega, "git clean borra archivos sin seguimiento (trabajo de Memo)"],
  [/^git\s+stash\b.*(-u|--include-untracked|-a|--all)(\s|$)/, niega, "git stash -u se lleva archivos sin seguimiento del árbol de Memo"],
  [/^git\s+(checkout|restore)\s+(--\s+)?\.(\s|$)/, pregunta, "descarta todos los cambios sin commit"],
  [/^gh\s+pr\s+merge\b.*--admin/, niega, "merge con --admin salta el ruleset"],
  [/^gh\s+pr\s+merge\b/, pregunta, "merge de PR: requiere aprobación"],
  [/^gh\s+pr\s+(create|close|ready)\b/, pregunta, "cambio en un PR: requiere aprobación"],
  [/^gh\s+api\b.*(rulesets|protection|branches\/[^/\s]+\/protection).*(-X|--method)\s*(PUT|PATCH|DELETE|POST)/i, niega, "cambiar la protección de main"],
  [/^gh\s+api\b.*(-X|--method)\s*(PUT|PATCH|DELETE|POST)/i, pregunta, "escritura en la API de GitHub"],
  [/^gh\s+(workflow\s+run|run\s+rerun|secret\s+set|secret\s+delete|variable\s+set|repo\s+edit)\b/, pregunta, "acción sobre el repositorio o sus secretos"],
  [/^(npx\s+)?vercel\b.*\s(--prod|--production)(\s|$)/, niega, "despliegue a producción: lo hace el merge a main"],
  [/^(npx\s+)?vercel\s+(promote|rollback|alias|remove|rm|domains|dns|certs)\b/, niega, "cambio de producción en Vercel"],
  [/^(npx\s+)?vercel\s+env\b/, niega, "variables de Vercel: contienen secretos de producción"],
  [/^(npx\s+)?vercel(\s+deploy\b|\s*$|\s+--)/, pregunta, "despliegue en Vercel"],
  [/^(npx\s+)?supabase\s+(db\s+push|link|migration\s+repair|secrets\s+(set|unset)|functions\s+deploy|projects\s+delete)\b/, niega, "cambio sobre el Supabase remoto (producción)"],
  [/^(npx\s+)?supabase\b.*(--linked|--project-ref|--db-url)/, niega, "comando de Supabase contra un proyecto remoto"],
  [/^(npx\s+)?supabase\s+db\s+reset\b/, pregunta, "reinicia la base local"],
  [/^(psql|pg_dump|pg_restore)\b.*(supabase\.co|pooler\.supabase\.com)/, niega, "conexión directa a la base de producción"],
  // ── Líneas base visuales y casos dorados: nunca se actualizan solos ──
  [/(playwright\s+test|vitest|npm\s+(run\s+)?test)\b.*(\s-u(\s|$)|--update(-snapshots)?\b)/, pregunta, "actualizar líneas base o snapshots: requiere aprobación"],
  [/scripts\/qa\/aprobacion\.mjs/, pregunta, "aprobar un diff visual: lo decide una persona"],
  // ── Dependencias nuevas ──
  [/^npm\s+(install|i|add|uninstall|remove|rm|update|up)\s+\S/, pregunta, "cambio de dependencias: requiere aprobación"],
  [/^(pnpm|yarn)\s+(add|remove|install)\b/, pregunta, "cambio de dependencias: requiere aprobación"],
];

export function decidirComando(comando) {
  let peor = null;
  for (const p of partes(comando)) {
    for (const [re, fn, motivo] of REGLAS_COMANDO) {
      if (re.test(p)) {
        const d = fn(`${motivo} («${p.slice(0, 120)}»)`);
        if (d.decision === "deny") return d;
        peor ??= d;
        break;
      }
    }
  }
  return peor;
}

/** Archivos que no se tocan sin que una persona lo confirme. */
const PROTEGIDOS = [
  [/(^|\/)qa\/visual-aprobado\.json$/, "aprobación del diff visual"],
  [/(^|\/)__snapshots__\//, "snapshot de pruebas"],
  [/(^|\/)tests\/unit\/regresion-financiera\.test\.ts$/, "casos dorados de cálculo financiero"],
  [/(^|\/)\.github\/workflows\//, "workflow de CI"],
  [/(^|\/)\.claude\/settings\.json$/, "configuración de hooks y plugins"],
  [/(^|\/)\.claude\/hooks\//, "hook de calidad"],
  [/(^|\/)supabase\/migrations\//, "migración de base de datos"],
  [/(^|\/)scripts\/calidad\//, "control de calidad"],
];

export function decidirEscritura(ruta) {
  for (const [re, que] of PROTEGIDOS) if (re.test(ruta)) return pregunta(`editar ${que} (${ruta}) requiere aprobación`);
  return null;
}

const MCP_SENSIBLE = /^mcp__.*(supabase|vercel|stripe|github).*__/i;
const MCP_LECTURA = /__(list|get|search|read|fetch|describe|query_logs|count|aggregate|filter|find|check|web_fetch)[a-z_]*$/i;

export function decidirMcp(herramienta) {
  if (!MCP_SENSIBLE.test(herramienta)) return null;
  if (MCP_LECTURA.test(herramienta)) return null;
  if (/__execute_sql$/i.test(herramienta)) return pregunta("SQL sobre Supabase: puede escribir en producción");
  return pregunta(`${herramienta.split("__").pop()} cambia un servicio externo (Supabase, Vercel, Stripe o GitHub)`);
}

/** Lectura o escritura de archivos con secretos, y contenido que parece secreto. */
export function decidirSecretos(herramienta, entrada = {}) {
  const ruta = entrada.file_path ?? entrada.notebook_path ?? entrada.path ?? "";
  if (ruta && archivoProhibido(ruta)) return niega(`${ruta} es un ${archivoProhibido(ruta)}: Claude no lo lee ni lo escribe`);
  if (herramienta === "Bash") {
    const c = entrada.command ?? "";
    if (/(^|[\s/'"])\.env(?!\.example)(\.[\w.-]+)?(\s|$|['"])/.test(c)) return niega("el comando toca un archivo .env");
    if (/\b(security\s+find-(generic|internet)-password|printenv|vercel\s+env\s+pull)\b/.test(c))
      return niega("el comando expone secretos del sistema o de producción");
    if (/\.(p8|pem|p12|key|jks|mobileprovision)\b/.test(c) && /\b(cat|less|more|head|tail|cp|base64|openssl|xxd)\b/.test(c))
      return niega("el comando lee una llave o certificado");
    return null;
  }
  const textos = [entrada.content, entrada.new_string, ...(entrada.edits ?? []).map((e) => e.new_string), entrada.new_source]
    .filter((t) => typeof t === "string");
  for (const t of textos) {
    for (const linea of t.split("\n")) {
      const h = revisarLineaSecretos(linea).find((x) => x.nivel === "BLOQUEA" && x.regla.startsWith("secreto"));
      if (h) return niega(`el contenido trae un ${h.regla} (${h.detalle}); los secretos van en Bitwarden y en las variables del entorno`);
    }
  }
  return null;
}
