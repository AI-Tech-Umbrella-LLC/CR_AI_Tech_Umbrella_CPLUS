/**
 * Aprobar capturas no repite la corrida, y no sirve para saltarse pruebas.
 *
 * Dos mitades. La decisión (`scripts/ci/reutilizar-corrida.mjs`) se prueba contra un repo de git de
 * verdad, porque lo que se comprueba son árboles y padres, con la API de GitHub de mentira: un caso
 * que reutiliza y, a partir de él, un cambio por vez que tiene que terminar en corrida completa.
 * El cableado se prueba leyendo `ci.yml`.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  APROBACION,
  DIFF_VISUAL,
  JOBS_EN_VERDE,
  PASO_REUTILIZADO,
  SHARDS_CAPTURAS,
  decidir,
  leerAprobacion,
  // @ts-expect-error — `.mjs` sin tipos: es un script del arnés, no código de la app.
} from "../../scripts/ci/reutilizar-corrida.mjs";

const REPO = "org/repo";
const PR = 77;
const CORRIDA = 5001;
const AHORA = Date.parse("2026-12-27T12:00:00Z");

const captura = (n: number) => ({
  ruta: "/m/patrimonio",
  tema: "light",
  ancho: 390,
  sha256_despues: String(n).repeat(64),
});
const aprobacion = (cambios: object = {}) =>
  JSON.stringify({ pr: PR, corrida: CORRIDA, capturas: [captura(1)], ...cambios }, null, 2) + "\n";

/** `dir` hace de GitHub: ahí se arman los commits. Cada decisión corre en un checkout aparte. */
let dir = "";
const gitEn = (cwd: string) => (args: string[]) =>
  execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "p",
      GIT_AUTHOR_EMAIL: "p@ci.local",
      GIT_COMMITTER_NAME: "p",
      GIT_COMMITTER_EMAIL: "p@ci.local",
      GIT_CONFIG_GLOBAL: "/dev/null",
    },
  });
const git = (args: string[]) => gitEn(dir)(args);
const sha = (ref = "HEAD") => git(["rev-parse", ref]).trim();

/** Un commit nuevo sobre `padre` con estos ficheros. `null` borra. */
function commit(padre: string, ficheros: Record<string, string | null>) {
  git(["checkout", "-q", "--detach", padre]);
  for (const [f, texto] of Object.entries(ficheros)) {
    if (texto === null) rmSync(join(dir, f));
    else {
      mkdirSync(dirname(join(dir, f)), { recursive: true });
      writeFileSync(join(dir, f), texto);
    }
  }
  git(["add", "-A"]);
  git(["commit", "-q", "--allow-empty", "-m", "c"]);
  return sha();
}

const CODIGO = "export const total = (a: number, b: number) => a + b;\n".repeat(20);
let main = "";
let anotado = "";
/** El commit de siempre: sobre el anotado, solo la aprobación. */
let soloAprueba = "";

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "reutilizar-"));
  git(["init", "-q"]);
  git(["config", "uploadpack.allowAnySHA1InWant", "true"]);
  git(["commit", "-q", "--allow-empty", "-m", "raiz"]);
  main = commit("HEAD", { "src/a.ts": CODIGO, [APROBACION]: aprobacion({ pr: 1, corrida: 1 }) });
  anotado = commit(main, { "src/b.ts": CODIGO + "// b\n" });
  soloAprueba = commit(anotado, { [APROBACION]: aprobacion() });
});
const copias = new Map<string, string>();
afterAll(() =>
  [dir, ...copias.values()].forEach((d) => rmSync(d, { recursive: true, force: true })),
);

type Job = { name: string; conclusion: string; status: string; head_sha: string; steps: object[] };
type Datos = {
  corrida: Record<string, unknown>;
  jobs: Job[];
  artefactos: Record<string, unknown>[];
  totalJobs?: number;
  totalArtefactos?: number;
};

function datos(): Datos {
  const job = (name: string, conclusion: string): Job => ({
    name,
    conclusion,
    status: "completed",
    head_sha: anotado,
    steps: [{ name: PASO_REUTILIZADO, conclusion: "skipped" }],
  });
  return {
    corrida: {
      id: CORRIDA,
      head_sha: anotado,
      path: ".github/workflows/ci.yml",
      event: "pull_request",
      status: "completed",
      conclusion: "failure",
      head_repository: { full_name: REPO },
    },
    jobs: [
      ...JOBS_EN_VERDE.map((n: string) => job(n, "success")),
      job("Capturas de main (${{ matrix.shard }}/4)", "skipped"),
      job(DIFF_VISUAL, "failure"),
    ],
    artefactos: SHARDS_CAPTURAS.map((n: number) => ({
      name: `capturas-pr${PR}-${n}`,
      expired: false,
      expires_at: "2027-01-10T00:00:00Z",
      workflow_run: { head_sha: anotado },
    })),
  };
}

/**
 * Como `actions/checkout` con `fetch-depth: 2`: el merge que arma GitHub, sus dos padres y nada más.
 * Uno por par de commits: decidir no los cambia, y armarlos es casi todo el tiempo de la prueba.
 */
function checkoutDelMerge(base: string, cabeza: string) {
  const clave = `${base} ${cabeza}`;
  const hecha = copias.get(clave);
  if (hecha) return hecha;
  git(["checkout", "-q", "--detach", base]);
  git(["merge", "-q", "--no-ff", "-m", "merge", cabeza]);
  const copia = mkdtempSync(join(tmpdir(), "reutilizar-checkout-"));
  copias.set(clave, copia);
  const g = gitEn(copia);
  g(["init", "-q"]);
  g(["remote", "add", "origin", `file://${dir}`]);
  g(["fetch", "-q", "--depth=2", "origin", sha()]);
  g(["update-ref", "--no-deref", "HEAD", "FETCH_HEAD"]);
  return copia;
}

/** Decide sobre el merge de `cabeza` con `base`. */
function correr({
  cabeza,
  base = main,
  d = datos(),
  nombreEvento = "pull_request",
  api: apiPropia,
  shaDelEvento = cabeza,
}: {
  cabeza: string;
  base?: string;
  d?: Datos;
  nombreEvento?: string;
  api?: (ruta: string) => unknown;
  shaDelEvento?: string;
}) {
  const gitCopia = gitEn(checkoutDelMerge(base, cabeza));
  const api = (ruta: string) => {
    if (ruta.includes("/jobs")) return { total_count: d.totalJobs ?? d.jobs.length, jobs: d.jobs };
    if (ruta.includes("/artifacts"))
      return { total_count: d.totalArtefactos ?? d.artefactos.length, artifacts: d.artefactos };
    if (ruta.includes("/actions/runs/")) return d.corrida;
    // `compare/<main>...<sha>`, con la respuesta que daría GitHub, calculada con git.
    const [a, b] = /compare\/(\w+)\.\.\.(\w+)/.exec(ruta)!.slice(1) as [string, string];
    return {
      behind_by: Number(git(["rev-list", "--count", `${b}..${a}`])),
      merge_base_commit: { sha: git(["merge-base", a, b]).trim() },
    };
  };
  return decidir({
    evento: { pull_request: { number: PR, head: { sha: shaDelEvento } } },
    nombreEvento,
    repo: REPO,
    git: gitCopia,
    api: apiPropia ?? api,
    ahora: AHORA,
  }) as { si: boolean; corrida?: number; sha?: string; motivo?: string };
}

describe("el commit que solo aprueba capturas reutiliza la corrida anotada", () => {
  it("dice que sí, con el commit que leyó de la API", () => {
    expect(correr({ cabeza: soloAprueba })).toEqual({ si: true, corrida: CORRIDA, sha: anotado });
  });

  it("también si la aprobación se corrigió en un segundo commit", () => {
    const uno = commit(anotado, { [APROBACION]: aprobacion({ capturas: [] }) });
    expect(correr({ cabeza: commit(uno, { [APROBACION]: aprobacion() }) }).si).toBe(true);
  });
});

describe("cualquier otra cosa es corrida completa", () => {
  const no = (r: { si: boolean; motivo?: string }, motivo: RegExp) => {
    expect(r.si).toBe(false);
    expect(r.motivo).toMatch(motivo);
  };

  it("cambió otro fichero además de la aprobación", () => {
    const cabeza = commit(anotado, { [APROBACION]: aprobacion(), "src/a.ts": "roto\n" });
    no(correr({ cabeza }), /cambió algo más/);
  });

  it("otro fichero se RENOMBRÓ encima de la aprobación", () => {
    // Con detección de renombres, git lista esto como un solo cambio en la aprobación.
    const origen = commit(main, { "src/copia.json": aprobacion(), [APROBACION]: null });
    const cabeza = commit(origen, { "src/copia.json": null, [APROBACION]: aprobacion() });
    expect(git(["diff", "-M", "--name-only", origen, cabeza]).trim()).toBe(APROBACION);
    const d = datos();
    d.corrida.head_sha = origen;
    no(correr({ cabeza, d }), /cambió algo más/);
  });

  it("la aprobación pasó a ser un enlace simbólico", () => {
    git(["checkout", "-q", "--detach", anotado]);
    rmSync(join(dir, APROBACION));
    // El texto del enlace es JSON válido: así lo único que lo frena es el tipo del fichero.
    symlinkSync(aprobacion(), join(dir, APROBACION));
    git(["add", "-A"]);
    git(["commit", "-q", "-m", "enlace"]);
    no(correr({ cabeza: sha() }), /cambió algo más/);
  });

  it("el código cambió y volvió la aprobación, pero no el código", () => {
    const roto = commit(anotado, { "src/b.ts": "roto\n" });
    no(correr({ cabeza: commit(roto, { [APROBACION]: aprobacion() }) }), /cambió algo más/);
  });

  it("main avanzó, aunque la rama no lo haya incorporado", () => {
    const base = commit(main, { "src/nuevo.ts": "x\n" });
    no(correr({ cabeza: soloAprueba, base }), /ya unido a main/);
  });

  it("main avanzó con un commit que no cambia ficheros", () => {
    no(correr({ cabeza: soloAprueba, base: commit(main, {}) }), /main avanzó/);
  });

  it("no hay cambios respecto de la corrida anotada", () => {
    const origen = commit(anotado, { [APROBACION]: aprobacion() });
    const d = datos();
    d.corrida.head_sha = origen;
    no(correr({ cabeza: commit(origen, {}), d }), /cambió algo más/);
  });

  it("la aprobación es de otro PR, y ni siquiera se consulta la API", () => {
    const cabeza = commit(anotado, { [APROBACION]: aprobacion({ pr: 76 }) });
    const api = () => {
      throw new Error("no debía llamar");
    };
    no(correr({ cabeza, api }), /es del PR 76/);
  });

  it("el checkout no es el merge de este commit", () => {
    no(correr({ cabeza: soloAprueba, shaDelEvento: anotado }), /no es el merge/);
  });

  it("es un push a main", () => {
    no(correr({ cabeza: soloAprueba, nombreEvento: "push" }), /no es un pull request/);
  });

  it("la API falla o la corrida no existe", () => {
    const api = () => {
      throw new Error("gh: HTTP 404\nmás texto");
    };
    no(correr({ cabeza: soloAprueba, api }), /no se pudo comprobar \(gh: HTTP 404\)/);
  });

  it.each<[string, Record<string, unknown>]>([
    ["otra corrida", { id: 9 }],
    ["de otro workflow", { path: ".github/workflows/android-shell.yml" }],
    ["de un push", { event: "push" }],
    ["de un fork", { head_repository: { full_name: "otra/repo" } }],
    ["en curso", { status: "in_progress" }],
    ["con un sha que no es un sha", { head_sha: "--upload-pack=x" }],
  ])("la corrida anotada es %s", (_n, cambio) => {
    const d = datos();
    Object.assign(d.corrida, cambio);
    expect(correr({ cabeza: soloAprueba, d }).si).toBe(false);
  });

  it.each(JOBS_EN_VERDE as string[])(
    "en la corrida anotada, «%s» no terminó en verde",
    (nombre) => {
      for (const conclusion of ["failure", "skipped", "cancelled", "timed_out"]) {
        const d = datos();
        d.jobs.find((j) => j.name === nombre)!.conclusion = conclusion;
        expect(correr({ cabeza: soloAprueba, d }).si, conclusion).toBe(false);
      }
      const sin = datos();
      sin.jobs = sin.jobs.filter((j) => j.name !== nombre);
      expect(correr({ cabeza: soloAprueba, d: sin }).si, "falta").toBe(false);
    },
  );

  it("falló un job que no está en la lista", () => {
    const d = datos();
    d.jobs.push({ ...d.jobs[0]!, name: "Uno nuevo", conclusion: "failure" });
    no(correr({ cabeza: soloAprueba, d }), /Uno nuevo/);
  });

  it("el diff visual se canceló o se saltó", () => {
    for (const conclusion of ["cancelled", "skipped"]) {
      const d = datos();
      d.jobs.find((j) => j.name === DIFF_VISUAL)!.conclusion = conclusion;
      no(correr({ cabeza: soloAprueba, d }), /no llegó a dar un veredicto/);
    }
  });

  it("la corrida anotada también había reutilizado", () => {
    const d = datos();
    d.jobs[2]!.steps = [{ name: PASO_REUTILIZADO, conclusion: "success" }];
    no(correr({ cabeza: soloAprueba, d }), /también reutilizó/);
  });

  it("un job de la corrida anotada es de otro commit o no terminó", () => {
    for (const cambio of [{ head_sha: "f".repeat(40) }, { status: "in_progress" }]) {
      const d = datos();
      Object.assign(d.jobs[0]!, cambio);
      no(correr({ cabeza: soloAprueba, d }), /de otro commit o sin terminar/);
    }
  });

  it("la lista de artefactos vino cortada", () => {
    const d = { ...datos(), totalArtefactos: 101 };
    no(correr({ cabeza: soloAprueba, d }), /artefactos .* incompleta/);
  });

  it("la lista de jobs vino cortada", () => {
    no(correr({ cabeza: soloAprueba, d: { ...datos(), totalJobs: 101 } }), /incompleta/);
  });

  it.each<[string, (a: Record<string, unknown>[]) => void]>([
    ["venció", (a) => (a[1]!.expired = true)],
    ["vence en una hora", (a) => (a[1]!.expires_at = "2026-12-27T13:00:00Z")],
    ["falta", (a) => a.pop()],
    ["es de otro PR", (a) => (a[0]!.name = "capturas-pr76-1")],
    ["es de otro commit", (a) => (a[0]!.workflow_run = { head_sha: "f".repeat(40) })],
  ])("una tanda de capturas %s", (_n, cambiar) => {
    const d = datos();
    cambiar(d.artefactos);
    expect(correr({ cabeza: soloAprueba, d }).si).toBe(false);
  });
});

describe("el fichero de aprobación no puede traer nada más", () => {
  // En este camino no corre el control de información sensible sobre el diff.
  it("acepta el que está en el repo", () => {
    expect(() => leerAprobacion(readFileSync(APROBACION, "utf8"))).not.toThrow();
  });
  it.each([
    ["una clave de más", aprobacion({ nota: "texto" })],
    ["una clave de más en una captura", aprobacion({ capturas: [{ ...captura(1), nota: "x" }] })],
    ["sin corrida", JSON.stringify({ pr: PR, capturas: [] })],
    ["la corrida como texto", aprobacion({ corrida: "5001" })],
    ["una clave repetida", aprobacion().replace('"pr": 77', '"pr": "texto", "pr": 77')],
    ["una ruta con texto libre", aprobacion({ capturas: [{ ...captura(1), ruta: "/a b@c.d" }] })],
    ["un hash que no lo es", aprobacion({ capturas: [{ ...captura(1), sha256_despues: "x" }] })],
    ["algo que no es JSON", "hola"],
  ])("rechaza %s", (_n, texto) => {
    expect(() => leerAprobacion(texto)).toThrow();
  });
});

describe("ci.yml", () => {
  const CI = readFileSync(".github/workflows/ci.yml", "utf8");
  const job = (id: string) => CI.split(new RegExp(`^  ${id}:$`, "m"))[1]!.split(/^  \w+:$/m)[0]!;
  const pasos = (id: string) =>
    job(id)
      .split(/^      - /m)
      .slice(1)
      .map((p) => ({
        texto: p,
        titulo: p.split("\n")[0]!,
        si: /^        if: (.+)$/m.exec(p)?.[1] ?? "",
      }));

  const PROPIOS = ["ci", "migrations"];
  const POR_CI = ["e2e", "e2e_nav_v2", "e2e_a11y", "capturas_rama"];

  it.each([...PROPIOS, ...POR_CI])(
    "%s: todo paso se salta al reutilizar, y queda la marca",
    (id) => {
      const salida = PROPIOS.includes(id) ? "steps.reuso.outputs.si" : "needs.ci.outputs.reutiliza";
      const todos = pasos(id);
      const marca = todos.filter((p) => p.titulo === `name: ${PASO_REUTILIZADO}`);
      expect(marca.map((p) => p.si)).toEqual([`${salida} == 'true'`]);

      const resto = todos.filter((p) => !marca.includes(p) && p.si !== "failure()");
      if (PROPIOS.includes(id)) {
        expect(resto.shift()!.titulo).toMatch(/^uses: actions\/checkout/);
        expect(resto.shift()!.texto).toContain("id: reuso");
        expect(job(id)).toMatch(/fetch-depth: 2/);
      }
      expect(resto.length).toBeGreaterThan(5);
      // `!= 'true'`, nunca `== 'false'`: sin salida (un error, un push) el paso corre.
      for (const p of resto) expect(p.si, p.titulo).toContain(`${salida} != 'true'`);
    },
  );

  it("ningún job se salta entero por reutilizar", () => {
    // Una matriz saltada pierde el nombre del shard, y un requerido saltado cuenta como cumplido.
    for (const m of CI.matchAll(/^    if: (.+)$/gm)) expect(m[1]).not.toMatch(/reutiliza|reuso/);
  });

  it("decide el script de main, no el del PR", () => {
    for (const id of PROPIOS) {
      const paso = pasos(id).find((p) => p.texto.includes("id: reuso"))!;
      expect(paso.texto).toContain("git show HEAD^1:scripts/ci/reutilizar-corrida.mjs");
      expect(paso.texto).not.toMatch(/node scripts\/ci/);
      expect(paso.si).toBe("github.event_name == 'pull_request'");
    }
    // Y por eso no puede importar nada que no venga con Node.
    const script = readFileSync("scripts/ci/reutilizar-corrida.mjs", "utf8");
    for (const m of script.matchAll(/^import .* from "([^"]+)"/gm)) expect(m[1]).toMatch(/^node:/);
  });

  it("los nombres que exige el script son los de los jobs", () => {
    const nombres = ["ci", "migrations", "toca_interfaz", ...POR_CI, "diff_visual"].flatMap(
      (id) => {
        const nombre = /^    name: (.+)$/m.exec(job(id))![1]!;
        const shards = /shard: \[([^\]]+)\]/.exec(job(id))?.[1]?.split(",") ?? [""];
        return shards.map((s) => nombre.replace("${{ matrix.shard }}", s.trim()));
      },
    );
    expect([...JOBS_EN_VERDE, DIFF_VISUAL].sort()).toEqual(nombres.sort());
  });

  it("Diff visual corre siempre, con las capturas de una corrida o de la otra", () => {
    const todos = pasos("diff_visual");
    const con = todos.filter((p) => /reutiliza/.test(p.si));
    expect(con.map((p) => [p.titulo, p.si])).toEqual([
      ["name: Bajar las capturas de la rama", "needs.ci.outputs.reutiliza != 'true'"],
      [
        "name: Bajar las capturas de la corrida reutilizada",
        "needs.ci.outputs.reutiliza == 'true'",
      ],
    ]);
    for (const n of SHARDS_CAPTURAS)
      expect(con[1]!.texto).toMatch(new RegExp(`for n in.* ${n}\\b`));
    // El log pide anotar la corrida que tiene las capturas, no la que las reutilizó.
    expect(job("diff_visual")).toContain(
      'GITHUB_RUN_ID="$CORRIDA_CAPTURAS" node scripts/qa/diff.mjs',
    );
  });
});
