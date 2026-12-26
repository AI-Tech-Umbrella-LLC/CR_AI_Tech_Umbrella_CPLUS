/**
 * Hooks de Claude Code (.claude/hooks): se corren como los corre Claude Code, con el JSON del
 * evento por stdin, y se mira la decisión que devuelven.
 */
import { spawnSync, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { argumentosDeScript, ejecutar, revisarCierre } from "../../.claude/hooks/cierre.mjs";

const HOOKS = join(process.cwd(), ".claude", "hooks");

function correr(hook: string, entrada: object, env: Record<string, string> = {}) {
  const p = spawnSync("node", [join(HOOKS, hook)], {
    input: JSON.stringify(entrada),
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
  expect(p.status).toBe(0);
  return p.stdout ? JSON.parse(p.stdout) : null;
}
const decision = (hook: string, entrada: object) =>
  correr(hook, entrada)?.hookSpecificOutput?.permissionDecision ?? "sin-opinion";
const bash = (command: string) => decision("guardian-produccion.mjs", { tool_name: "Bash", tool_input: { command } });

describe("guardián de producción · comandos", () => {
  it.each([
    "git push origin main",
    "git push origin HEAD:main",
    "git push --force origin feat/x",
    "git commit --no-verify -m x",
    "gh pr merge 812 --rebase --admin",
    "gh api repos/o/r/rulesets/1 -X PUT --input r.json",
    "vercel --prod",
    "npx vercel deploy --prod",
    "vercel env pull .env.local",
    "supabase db push",
    "supabase link --project-ref abc",
    "git clean -fd",
    "git stash -u",
    "cd x && git push origin main",
  ])("niega: %s", (c) => {
    expect(bash(c)).toBe("deny");
  });

  it.each([
    'git commit -m "feat: algo"',
    "git push -u origin feat/x",
    "git push --force-with-lease origin feat/x",
    "git rebase origin/main",
    "git reset --hard HEAD~1",
    "git branch -d feat/x",
    "gh pr merge 812 --rebase",
    "npm install lodash",
    "npx playwright test -u",
    "npx vitest run -u",
    "node scripts/qa/aprobacion.mjs --pr 5",
    "vercel deploy",
  ])("pide confirmación: %s", (c) => {
    expect(bash(c)).toBe("ask");
  });

  it.each(["git status", "git log --oneline -8", "git diff --staged", "npm run test", "npm run build", "npm ci", "npx eslint src", "ls -la", "vercel ls"])(
    "no opina: %s",
    (c) => {
      expect(bash(c)).toBe("sin-opinion");
    },
  );

  it("el cuerpo de un heredoc (mensaje de commit) no se lee como comando", () => {
    expect(bash("git commit -F - <<'EOF'\nfix: no hacer git push origin main\nEOF")).toBe("ask");
  });
});

describe("guardián de producción · archivos y MCP", () => {
  const editar = (file_path: string) => decision("guardian-produccion.mjs", { tool_name: "Edit", tool_input: { file_path } });
  const mcp = (tool_name: string) => decision("guardian-produccion.mjs", { tool_name, tool_input: {} });

  it.each([
    "qa/visual-aprobado.json",
    "tests/unit/__snapshots__/x.snap",
    "tests/unit/regresion-financiera.test.ts",
    ".github/workflows/ci.yml",
    ".claude/settings.json",
    "supabase/migrations/20261225_x.sql",
  ])("pide confirmación para editar %s", (f) => {
    expect(editar(f)).toBe("ask");
  });
  it("no opina sobre un archivo de interfaz", () => {
    expect(editar("src/app/(mobile)/m/components/v2/hoja-v2.tsx")).toBe("sin-opinion");
  });
  it.each(["mcp__Supabase__apply_migration", "mcp__Supabase__execute_sql", "mcp__Vercel__create_deployment", "mcp__Vercel__edit_project_env", "mcp__Stripe__stripe_api_write"])(
    "pide confirmación: %s",
    (t) => {
      expect(mcp(t)).toBe("ask");
    },
  );
  it.each(["mcp__Supabase__list_tables", "mcp__Vercel__get_project", "mcp__Notion__notion-search"])("no opina: %s", (t) => {
    expect(mcp(t)).toBe("sin-opinion");
  });
});

describe("guardián de secretos", () => {
  const sec = (tool_name: string, tool_input: object) => decision("guardian-secretos.mjs", { tool_name, tool_input });
  const falso = "sk_" + "live_" + "A1b2".repeat(6);

  it("niega leer o escribir archivos de entorno y llaves", () => {
    expect(sec("Read", { file_path: "/repo/.env.local" })).toBe("deny");
    expect(sec("Write", { file_path: "/repo/AuthKey_X.p8", content: "x" })).toBe("deny");
    expect(sec("Bash", { command: "cat .env.local" })).toBe("deny");
    expect(sec("Bash", { command: "vercel env pull" })).toBe("deny");
  });
  it("niega escribir contenido con forma de secreto", () => {
    expect(sec("Write", { file_path: "/repo/src/x.ts", content: `const k = "${falso}";` })).toBe("deny");
    expect(sec("Edit", { file_path: "/repo/src/x.ts", new_string: `k = "${falso}"` })).toBe("deny");
  });
  it("deja pasar lo normal y el .env.example", () => {
    expect(sec("Read", { file_path: "/repo/.env.example" })).toBe("sin-opinion");
    expect(sec("Bash", { command: "cat .env.example" })).toBe("sin-opinion");
    expect(sec("Write", { file_path: "/repo/src/x.ts", content: "const k = process.env.STRIPE_SECRET_KEY;" })).toBe("sin-opinion");
  });
});

describe("revisión al editar (sobre un repo temporal)", () => {
  const dir = mkdtempSync(join(tmpdir(), "calidad-hook-"));
  const g = (...a: string[]) => execFileSync("git", a, { cwd: dir, encoding: "utf8" });
  g("init", "-q");
  g("config", "user.email", "qa@example.com");
  g("config", "user.name", "QA");
  const v2 = "src/app/(mobile)/m/components/v2";
  mkdirSync(join(dir, v2), { recursive: true });
  writeFileSync(join(dir, v2, "a-v2.tsx"), "export const A = () => <p>Tienes una meta</p>;\n");
  g("add", ".");
  g("commit", "-q", "-m", "base");
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const editar = (contenido: string) => {
    writeFileSync(join(dir, v2, "a-v2.tsx"), contenido);
    return correr(
      "revision-al-editar.mjs",
      { tool_name: "Edit", tool_input: { file_path: join(dir, v2, "a-v2.tsx") }, cwd: dir },
      { CLAUDE_PROJECT_DIR: dir },
    );
  };

  it("lo heredado no bloquea", () => {
    expect(editar("export const A = () => <p>Tienes una meta</p>;\n")).toBeNull();
  });
  it("una línea nueva con tuteo, emoji o color suelto vuelve a Claude como bloqueo", () => {
    const r = editar('export const A = () => <p>Tienes una meta</p>;\nexport const B = () => <p style={{ color: "#378451" }}>Puedes más 🎉</p>;\n');
    expect(r.decision).toBe("block");
    expect(r.reason).toMatch(/tuteo/);
    expect(r.reason).toMatch(/emoji/);
    expect(r.reason).toMatch(/color-suelto/);
  });
  it("un aviso vuelve como contexto, sin bloquear", () => {
    const r = editar("export const A = () => <p>Tienes una meta</p>;\nexport const B = () => <p>Activo · mensual · fijo</p>;\n");
    expect(r.decision).toBeUndefined();
    expect(r.hookSpecificOutput.additionalContext).toMatch(/separadores/);
  });
});

describe("cierre", () => {
  const ok = () => ({ ok: true, salida: "" });
  it("sin cambios no corre nada", () => {
    expect(revisarCierre([], ok)).toBeNull();
  });
  it("con todo en verde deja cerrar", () => {
    expect(revisarCierre(["src/a.tsx"], ok)).toBeNull();
  });
  it("un fallo de tipos no deja cerrar y explica cuál", () => {
    const r = revisarCierre(["src/a.tsx"], (n: string) => (n === "typecheck" ? { ok: false, salida: "src/a.tsx(1,1): error TS2322" } : ok()));
    expect(r?.decision).toBe("block");
    expect(r?.reason).toMatch(/typecheck/);
    expect(r?.reason).toMatch(/TS2322/);
  });
  it("corre ESLint solo sobre los archivos tocados", () => {
    const pasos: string[][] = [];
    revisarCierre(["src/a.tsx", "src/b.css"], (n: string, _c: string, args: string[]) => {
      pasos.push([n, ...args]);
      return ok();
    });
    const eslint = pasos.find((p) => p[0] === "eslint");
    expect(eslint?.[1]).toMatch(/eslint[\\/]bin[\\/]eslint\.js$/);
    expect(eslint?.slice(2)).toEqual(["--no-warn-ignored", "src/a.tsx"]);
  });
  it("no entra en ciclo: con stop_hook_active no opina", () => {
    expect(correr("cierre.mjs", { stop_hook_active: true })).toBeNull();
  });
});

describe("cierre · corre igual en Windows", () => {
  const RARA = "src/app/(mobile)/con espacio & más/a.tsx";
  const dir = mkdtempSync(join(tmpdir(), "cierre hook (qa)-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const escribir = (f: string, texto: string) => {
    mkdirSync(join(dir, f, ".."), { recursive: true });
    writeFileSync(join(dir, f), texto);
  };

  it("ningún paso usa npm, npx, un .cmd ni un shell: todo va por Node con un archivo que existe", () => {
    const pasos: { cmd: string; args: string[] }[] = [];
    revisarCierre([RARA], (_n: string, cmd: string, args: string[]) => {
      pasos.push({ cmd, args });
      return { ok: true, salida: "" };
    });
    expect(pasos).toHaveLength(3);
    for (const { cmd, args } of pasos) {
      expect(cmd).toBe(process.execPath);
      expect(args[0]).toMatch(/\.m?js$/);
      expect(existsSync(args[0]!)).toBe(true);
      expect(args.join("\n")).not.toMatch(/\bnpm\b|\bnpx\b|\.cmd\b/);
    }
    expect(readFileSync(join(HOOKS, "cierre.mjs"), "utf8")).not.toMatch(/shell\s*:/);
  });

  it("el typecheck sale de package.json, y un script que pide shell se rechaza", () => {
    const script = (typecheck?: string) => escribir("package.json", JSON.stringify({ scripts: { typecheck } }));
    script("node otro/tsc.js --noEmit -p x.json");
    expect(argumentosDeScript(dir, "typecheck")).toEqual(["otro/tsc.js", "--noEmit", "-p", "x.json"]);
    for (const malo of ["tsc --noEmit", "node a.js && node b.js", 'node "a b.js"', undefined]) {
      script(malo);
      expect(() => argumentosDeScript(dir, "typecheck")).toThrow(/typecheck/);
    }
  });

  it("una ruta con paréntesis, espacios y & llega entera, como un solo argumento", () => {
    escribir("eco (1).js", "console.log(JSON.stringify(process.argv.slice(2)))");
    const r = ejecutar(process.execPath, [join(dir, "eco (1).js"), "--x", RARA]);
    expect(r.ok).toBe(true);
    expect(JSON.parse(r.salida)).toEqual(["--x", RARA]);
  });

  it("lo que no arranca bloquea y dice el nombre del error", () => {
    const r = revisarCierre(["src/a.css"], () => ejecutar(join(dir, "no-existe"), []));
    expect(r?.decision).toBe("block");
    expect(r?.reason).toMatch(/## typecheck\nNo se pudo correr: ENOENT/);
    expect(r?.reason).toMatch(/## calidad\nNo se pudo correr: ENOENT/);
  });

  it("lo que se corta por tiempo bloquea, lo dice y conserva lo que alcanzó a salir", () => {
    const lento = ["-e", 'console.log("iba por acá"); setInterval(() => {}, 1000)'];
    const r = revisarCierre(["src/a.css"], (n: string) =>
      n === "typecheck" ? ejecutar(process.execPath, lento, { tope: 1500 }) : { ok: true, salida: "" },
    );
    expect(r?.decision).toBe("block");
    expect(r?.reason).toMatch(/a los 1\.5 s \(ETIMEDOUT\)\.\niba por acá/);
  });

  it("nunca deja una sección vacía", () => {
    expect(ejecutar(process.execPath, ["-e", "process.exit(3)"]).motivo).toMatch(/código 3/);
    expect(revisarCierre(["src/a.css"], () => ({ ok: false, salida: "" }))?.reason).toMatch(/## typecheck\nFalló sin decir por qué/);
  });

  it("el hook real: sin ESLint instalado bloquea con el motivo; con todo en su lugar deja cerrar", () => {
    const g = (...a: string[]) => execFileSync("git", a, { cwd: dir, encoding: "utf8" });
    escribir("package.json", JSON.stringify({ scripts: { typecheck: "node tipos.js" } }));
    escribir("tipos.js", "");
    escribir("scripts/calidad/calidad.mjs", "");
    escribir(".gitignore", "node_modules\n");
    g("init", "-q");
    g("add", ".");
    g("-c", "user.email=qa@example.com", "-c", "user.name=QA", "commit", "-q", "-m", "base");
    escribir("src/app/(mobile)/con espacio/a.tsx", "export {};\n");
    // Sin NODE_PATH: un ESLint global de la máquina no cuenta como instalado.
    const cerrar = () => correr("cierre.mjs", { cwd: dir }, { CLAUDE_PROJECT_DIR: dir, NODE_PATH: "" });

    const r = cerrar();
    expect(r.decision).toBe("block");
    expect(r.reason).toMatch(/## eslint\nNo se pudo correr: MODULE_NOT_FOUND/);
    expect(r.reason).not.toMatch(/## typecheck|## calidad/);

    // Un ESLint de mentira que solo acepta la ruta si le llega entera.
    escribir("node_modules/eslint/package.json", JSON.stringify({ name: "eslint", bin: { eslint: "./bin/eslint.js" } }));
    escribir(
      "node_modules/eslint/bin/eslint.js",
      'process.exit(process.argv.slice(3).join("|") === "src/app/(mobile)/con espacio/a.tsx" ? 0 : 1)',
    );
    expect(cerrar()).toBeNull();
  });
});
