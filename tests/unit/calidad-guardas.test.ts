/**
 * Guardas de proceso del control de calidad (doc 16).
 *
 * Vigilan los archivos que hacen cumplir las reglas, para que un control no se apague en
 * silencio: el CI no despliega ni toca producción, no actualiza líneas base visuales, los
 * checks requeridos por el ruleset siguen existiendo con su nombre, los controles nuevos
 * corren, los hooks apuntan a scripts reales y axe mide WCAG 2.2.
 *
 * Lo que NO pueden ver: la configuración del ruleset en GitHub (vive fuera del código).
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const raiz = process.cwd();
const leer = (...p: string[]) => readFileSync(join(raiz, ...p), "utf8");
const sinComentarios = (t: string) =>
  t
    .split("\n")
    .filter((l) => !l.trim().startsWith("#"))
    .join("\n");

const WORKFLOWS = readdirSync(join(raiz, ".github", "workflows")).filter((f) => /\.ya?ml$/.test(f));
const CI = leer(".github", "workflows", "ci.yml");

/** Los contextos requeridos por el ruleset «main protegida» (25-dic-2026). */
const REQUERIDOS = [
  "Lint, Typecheck, Test & Build",
  "Migraciones aplican en BD fresca",
  "E2E smoke",
  "E2E nav-v2",
  "E2E a11y (1/2)",
  "E2E a11y (2/2)",
  "Diff visual",
];

/** El bloque de un job, por su clave. */
function job(clave: string): string {
  const lineas = CI.split("\n");
  const i = lineas.findIndex((l) => l === `  ${clave}:`);
  if (i < 0) return "";
  const fin = lineas.findIndex((l, j) => j > i && /^  [a-z0-9_]+:$/.test(l));
  return lineas.slice(i, fin < 0 ? undefined : fin).join("\n");
}

describe("el CI no cambia producción", () => {
  it.each(WORKFLOWS)("%s no despliega, no migra producción y no escribe en el repo", (f) => {
    const t = sinComentarios(leer(".github", "workflows", f));
    expect(t).not.toMatch(/vercel\b[^\n]*(--prod|--production|promote|rollback)/);
    expect(t).not.toMatch(/supabase\s+(db\s+push|link|migration\s+repair|secrets\s+set|functions\s+deploy)/);
    expect(t).not.toMatch(/--project-ref|--db-url|--linked/);
    expect(t).not.toMatch(/\bgit\s+(push|commit)\b/);
  });
});

describe("las líneas base visuales no se actualizan solas", () => {
  it.each(WORKFLOWS)("%s", (f) => {
    const t = sinComentarios(leer(".github", "workflows", f));
    expect(t).not.toMatch(/--update-snapshots|playwright test[^\n]*\s-u\b|vitest[^\n]*\s(-u|--update)\b/);
    expect(t).not.toMatch(/scripts\/qa\/aprobacion\.mjs/);
    expect(t).not.toMatch(/>\s*qa\/visual-aprobado\.json/);
  });
});

describe("los checks requeridos siguen existiendo con su nombre", () => {
  const nombres = [...CI.matchAll(/^ {4}name: (.+)$/gm)].map((m) => (m[1] ?? "").trim().replace(/^["']|["']$/g, ""));
  const expandidos = nombres.flatMap((n) =>
    n.includes("${{ matrix.shard }}")
      ? [1, 2, 3, 4].map((s) => n.replace("${{ matrix.shard }}", String(s)))
      : [n],
  );
  it.each(REQUERIDOS)("%s", (contexto) => {
    expect(expandidos).toContain(contexto);
  });
});

describe("los controles nuevos corren en el CI", () => {
  it("el job principal revisa el diff del PR (texto, tokens, secretos)", () => {
    const j = job("ci");
    expect(j).toMatch(/fetch-depth: 2/);
    expect(j).toMatch(/node scripts\/calidad\/calidad\.mjs --base HEAD\^1/);
  });
  it("el job de migraciones corre el simulador y comprueba que no se saltó", () => {
    const j = job("migrations");
    expect(j).toMatch(/npm run sim/);
    expect(j).toMatch(/simulador omitió|sim.*skipped/i);
  });
  it("E2E nav-v2 corre el spec responsivo de /m", () => {
    expect(job("e2e_nav_v2")).toMatch(/responsivo-movil-v2/);
  });
});

describe("los hooks de Claude Code apuntan a scripts reales", () => {
  const settings = JSON.parse(leer(".claude", "settings.json"));
  const comandos: string[] = Object.values(settings.hooks ?? {})
    .flat()
    .flatMap((g: unknown) => ((g as { hooks: { command: string }[] }).hooks ?? []).map((h) => h.command));
  it("hay hooks para PreToolUse, PostToolUse y Stop", () => {
    expect(Object.keys(settings.hooks)).toEqual(expect.arrayContaining(["PreToolUse", "PostToolUse", "Stop"]));
  });
  it.each(comandos)("%s", (c) => {
    const m = /\.claude\/hooks\/[\w-]+\.mjs/.exec(c);
    expect(m).not.toBeNull();
    expect(existsSync(join(raiz, m![0]))).toBe(true);
  });
});

describe("axe mide WCAG 2.2 AA en todos los specs", () => {
  const specs = readdirSync(join(raiz, "tests", "a11y")).filter((f) => f.endsWith(".spec.ts"));
  const conAxe = specs.filter((f) => /withTags\(/.test(leer("tests", "a11y", f)));
  it("las etiquetas viven en un solo lugar e incluyen wcag22aa", () => {
    expect(leer("tests", "a11y", "etiquetas-axe.ts")).toMatch(/"wcag22aa"/);
  });
  it.each(conAxe)("%s usa las etiquetas compartidas", (f) => {
    const t = leer("tests", "a11y", f);
    expect(t).toMatch(/from "\.\/etiquetas-axe"/);
    expect(t).not.toMatch(/\["wcag2a"/);
  });
});
