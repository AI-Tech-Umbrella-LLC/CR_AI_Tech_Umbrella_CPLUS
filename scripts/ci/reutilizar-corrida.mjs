#!/usr/bin/env node
/**
 * ¿Esta corrida repite, byte por byte, una que ya pasó?
 *
 * Aprobar capturas es un commit que solo edita `qa/visual-aprobado.json`, y ese commit disparaba
 * otra vez lint, pruebas, build, E2E, a11y y las capturas sobre un código idéntico. Si se puede
 * DEMOSTRAR que lo único distinto es ese fichero, los jobs terminan sin repetir el trabajo y solo
 * vuelve a correr «Diff visual», con las capturas de la corrida anotada.
 *
 * La regla de todo el fichero: **ante cualquier duda, corrida completa**. Cada comprobación que no
 * se cumple, y cada error (API caída, commit que no se pudo bajar, JSON raro), devuelve «no». Nunca
 * pone el job en rojo y nunca dice «sí» por omisión.
 *
 * Del fichero de aprobación se toma UN dato, el número de corrida, y solo como pista de dónde
 * mirar. El commit, los resultados y las capturas salen de la API de GitHub; los árboles, de git.
 *
 * Se ejecuta la copia de este fichero que está en `main` (ver el paso en `ci.yml`), no la del PR.
 * Por eso no importa nada del repo: solo módulos de Node.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const APROBACION = "qa/visual-aprobado.json";
export const WORKFLOW = ".github/workflows/ci.yml";
export const DIFF_VISUAL = "Diff visual";

/** El paso que solo corre cuando un job reutilizó. Es la marca que impide encadenar. */
export const PASO_REUTILIZADO = "Resultado reutilizado";

export const SHARDS_CAPTURAS = [1, 2, 3, 4];

/** Los jobs que tienen que estar en `success` en la corrida anotada, por su nombre exacto. */
export const JOBS_EN_VERDE = [
  "Lint, Typecheck, Test & Build",
  "Migraciones aplican en BD fresca",
  "E2E smoke",
  "E2E nav-v2",
  "E2E a11y (1/2)",
  "E2E a11y (2/2)",
  "¿El PR toca interfaz?",
  ...SHARDS_CAPTURAS.map((n) => `Capturas de la rama (${n}/4)`),
];

/** Las capturas se bajan minutos después de decidir: que no venzan en el medio. */
const MARGEN_VENCIMIENTO_MS = 2 * 60 * 60 * 1000;

const SHA = /^[0-9a-f]{40}$/;

/** Una comprobación que no se cumplió. Su mensaje es el motivo que se lee en el log. */
class CorridaCompleta extends Error {}

const exigir = (condicion, motivo) => {
  if (!condicion) throw new CorridaCompleta(motivo);
};

const mismasClaves = (o, claves) =>
  o !== null &&
  typeof o === "object" &&
  !Array.isArray(o) &&
  Object.keys(o).sort().join() === [...claves].sort().join();

/**
 * El fichero de aprobación, con forma ESTRICTA.
 *
 * Reutilizar se salta el control de información sensible sobre el diff, así que por acá no puede
 * entrar texto libre: ni una clave de más, ni una clave repetida (que `JSON.parse` se calla).
 */
export function leerAprobacion(texto) {
  let a;
  try {
    a = JSON.parse(texto);
  } catch {
    throw new CorridaCompleta(`${APROBACION} no es JSON válido`);
  }
  const forma =
    mismasClaves(a, ["pr", "corrida", "capturas"]) &&
    Number.isSafeInteger(a.pr) &&
    Number.isSafeInteger(a.corrida) &&
    a.corrida > 0 &&
    Array.isArray(a.capturas) &&
    a.capturas.every(
      (c) =>
        mismasClaves(c, ["ruta", "tema", "ancho", "sha256_despues"]) &&
        /^\/[\w\-/[\]]{0,120}$/.test(c.ruta) &&
        ["light", "dark"].includes(c.tema) &&
        Number.isSafeInteger(c.ancho) &&
        /^[0-9a-f]{64}$/.test(c.sha256_despues),
    );
  exigir(forma, `${APROBACION} no tiene la forma esperada (pr, corrida y capturas, nada más)`);
  exigir(
    texto.replace(/\s/g, "") === JSON.stringify(a).replace(/\s/g, ""),
    `${APROBACION} tiene claves repetidas o texto escapado`,
  );
  return a;
}

/**
 * Lo único que cambió entre dos commits es el fichero de aprobación.
 *
 * `--no-renames` no es un detalle: con la detección de renombres, mover `src/x.ts` encima del
 * fichero de aprobación se lista como UN solo cambio. Y se mira el modo, para que no se convierta
 * en un enlace simbólico.
 */
export function soloCambiaLaAprobacion(git, desde, hasta) {
  const campos = git(["diff-tree", "-r", "--no-renames", "--raw", "-z", desde, hasta])
    .split("\0")
    .filter(Boolean);
  if (campos.length !== 2 || campos[1] !== APROBACION) return false;
  const [, modoNuevo, , , estado] = campos[0].split(" ");
  return modoNuevo === "100644" && (estado === "M" || estado === "A");
}

/** La corrida anotada probó de verdad, y todo salió bien salvo, quizá, el diff visual. */
export function revisarJobs({ total_count: total, jobs }, sha) {
  exigir(Array.isArray(jobs) && jobs.length > 0, "la corrida anotada no tiene jobs");
  exigir(total === jobs.length, "la lista de jobs de la corrida anotada vino incompleta");
  exigir(
    jobs.every((j) => j.head_sha === sha && j.status === "completed"),
    "la corrida anotada tiene jobs de otro commit o sin terminar",
  );
  const reutilizo = jobs.find((j) =>
    (j.steps ?? []).some((s) => s.name === PASO_REUTILIZADO && s.conclusion !== "skipped"),
  );
  exigir(
    !reutilizo,
    "la corrida anotada también reutilizó resultados: hay que anotar la que ejecutó las pruebas",
  );
  for (const nombre of JOBS_EN_VERDE) {
    const suyos = jobs.filter((j) => j.name === nombre);
    exigir(
      suyos.length > 0 && suyos.every((j) => j.conclusion === "success"),
      `en la corrida anotada, «${nombre}» no está en verde`,
    );
  }
  const diff = jobs.filter((j) => j.name === DIFF_VISUAL);
  exigir(
    diff.length === 1 && ["success", "failure"].includes(diff[0].conclusion),
    `en la corrida anotada, «${DIFF_VISUAL}» no llegó a dar un veredicto`,
  );
  const rojo = jobs.find(
    (j) => j.name !== DIFF_VISUAL && !["success", "skipped"].includes(j.conclusion),
  );
  exigir(!rojo, `en la corrida anotada, «${rojo?.name}» no está en verde`);
}

/** Las cuatro tandas de capturas de ESTE PR siguen vivas en la corrida anotada. */
export function revisarCapturas({ total_count: total, artifacts }, { pr, sha, ahora }) {
  exigir(
    Array.isArray(artifacts) && total === artifacts.length,
    "la lista de artefactos de la corrida anotada vino incompleta",
  );
  for (const n of SHARDS_CAPTURAS) {
    const nombre = `capturas-pr${pr}-${n}`;
    const suyos = artifacts.filter((x) => x.name === nombre);
    exigir(suyos.length > 0, `la corrida anotada no tiene el artefacto ${nombre}`);
    exigir(
      suyos.every(
        (x) =>
          x.expired === false &&
          x.workflow_run?.head_sha === sha &&
          Date.parse(x.expires_at) > ahora + MARGEN_VENCIMIENTO_MS,
      ),
      `el artefacto ${nombre} de la corrida anotada venció o es de otro commit`,
    );
  }
}

/**
 * La decisión entera. `git(args)` y `api(ruta)` se inyectan para poder probarla sin red.
 *
 * Devuelve `{ si: true, corrida, sha }` o `{ si: false, motivo }`. No lanza nunca.
 */
export function decidir({ evento, nombreEvento, repo, git, api, ahora = Date.now() }) {
  try {
    exigir(nombreEvento === "pull_request", "no es un pull request");
    const pr = evento?.pull_request?.number;
    const cabeza = evento?.pull_request?.head?.sha;
    exigir(Number.isSafeInteger(pr) && SHA.test(cabeza ?? ""), "el evento no trae el PR");

    // HEAD es el merge que arma GitHub: su primer padre es `main` y el segundo, la rama.
    const [, main, rama, ...otros] = git(["rev-list", "--parents", "-n", "1", "HEAD"])
      .trim()
      .split(" ");
    exigir(
      SHA.test(main ?? "") && rama === cabeza && otros.length === 0,
      "el checkout no es el merge del PR con main",
    );

    const a = leerAprobacion(git(["show", `HEAD:${APROBACION}`]));
    // El caso de casi todas las corridas: el fichero es el del último PR que aprobó capturas.
    exigir(a.pr === pr, `${APROBACION} es del PR ${a.pr}, no de este`);

    const corrida = api(`repos/${repo}/actions/runs/${a.corrida}`);
    const sha = corrida?.head_sha ?? "";
    exigir(corrida?.id === a.corrida && SHA.test(sha), "la corrida anotada no existe");
    exigir(corrida.path === WORKFLOW, "la corrida anotada no es de ci.yml");
    exigir(corrida.event === "pull_request", "la corrida anotada no es de un pull request");
    exigir(
      corrida.head_repository?.full_name === repo,
      "la corrida anotada es de otro repositorio",
    );
    exigir(corrida.status === "completed", "la corrida anotada no terminó");

    git(["fetch", "--quiet", "--no-tags", "--depth=1", "origin", sha]);
    exigir(
      soloCambiaLaAprobacion(git, sha, cabeza),
      `entre la corrida anotada y este commit cambió algo más que ${APROBACION}`,
    );
    exigir(
      soloCambiaLaAprobacion(git, sha, "HEAD"),
      "lo que se probaría ahora, ya unido a main, no es lo que probó la corrida anotada",
    );

    // `main` solo avanza. Si su punta de HOY ya estaba dentro del commit anotado, la de aquel
    // momento también, y el merge que probó la corrida tenía exactamente el árbol de ese commit.
    const comparacion = api(`repos/${repo}/compare/${main}...${sha}?per_page=1`);
    exigir(
      comparacion?.behind_by === 0 && comparacion?.merge_base_commit?.sha === main,
      "main avanzó después de la corrida anotada",
    );

    revisarJobs(
      api(`repos/${repo}/actions/runs/${a.corrida}/jobs?filter=latest&per_page=100`),
      sha,
    );
    revisarCapturas(api(`repos/${repo}/actions/runs/${a.corrida}/artifacts?per_page=100`), {
      pr,
      sha,
      ahora,
    });
    return { si: true, corrida: a.corrida, sha };
  } catch (e) {
    if (e instanceof CorridaCompleta) return { si: false, motivo: e.message };
    const detalle = String(e?.message ?? e).split("\n")[0];
    return { si: false, motivo: `no se pudo comprobar (${detalle})` };
  }
}

/** Una línea para el log: sin saltos ni `::`, que GitHub leería como una orden. */
const enUnaLinea = (t) => t.replace(/[\r\n]+/g, " ").replaceAll("::", ":");

function principal() {
  const correr = (programa) => (args) =>
    execFileSync(programa, args, {
      encoding: "utf8",
      timeout: 30_000,
      maxBuffer: 32 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    });
  const gh = correr("gh");
  const r = decidir({
    evento: JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")),
    nombreEvento: process.env.GITHUB_EVENT_NAME,
    repo: process.env.GITHUB_REPOSITORY,
    git: correr("git"),
    api: (ruta) => JSON.parse(gh(["api", ruta])),
  });
  if (!r.si) {
    console.log(`::notice::Corrida completa: ${enUnaLinea(r.motivo)}.`);
    return;
  }
  console.log(
    `::notice::Se reutiliza la corrida ${r.corrida}: desde ${r.sha} solo cambió ${APROBACION}.`,
  );
  // Lo último que hace: si algo de arriba falla, no hay salida y todo corre.
  appendFileSync(process.env.GITHUB_OUTPUT, `si=true\ncorrida=${r.corrida}\nsha=${r.sha}\n`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))
  principal();
