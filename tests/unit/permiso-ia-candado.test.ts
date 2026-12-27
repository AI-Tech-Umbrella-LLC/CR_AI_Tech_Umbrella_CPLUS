/**
 * EL CANDADO DEL PERMISO DE LA IA (App Store 5.1.2(i)): sin permiso no sale nada hacia Google.
 *
 * Dos mitades. La primera corre el proveedor REAL con el candado REAL y mira si `fetch` se llamó.
 * La segunda lee el código: falla si aparece una llamada a Gemini que no pasa por el candado, para
 * que nadie se lo salte sin querer.
 *
 * ¿Falló porque agregaste una llamada? 1) Declará de quién son los datos (`DE_LA_SESION` o
 * `delDueno`). 2) Sumá tu archivo a `MAPA` con lo que manda. 3) Si manda algo que la pantalla del
 * permiso no dice (`components/ai/permiso-ia`), cambiá el texto y subí `PERMISO_IA_VERSION`.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  /** Última decisión de quien tiene la sesión; null = ninguna. */
  fila: null as { decision: string; version: string; created_at: string } | null,
  errorDeBase: null as string | null,
  lecturas: 0,
}));

vi.mock("@/lib/env", () => ({ getServerEnv: () => ({ GEMINI_API_KEY: "k-de-prueba" }) }));
vi.mock("@/lib/auth/session", () => ({
  isSupabaseConfigured: () => true,
  requireUser: async () => ({ id: "ana" }),
}));

/** Una base mínima: responde la última decisión y anota por quién se preguntó. */
function base(leer: () => typeof h.fila, preguntas: string[] = []) {
  const q = {
    select: () => q,
    eq: (col: string, valor: string) => {
      preguntas.push(`${col}=${valor}`);
      return q;
    },
    order: () => q,
    limit: () => q,
    maybeSingle: async () => {
      h.lecturas += 1;
      return h.errorDeBase
        ? { data: null, error: { message: h.errorDeBase } }
        : { data: leer(), error: null };
    },
  };
  return { from: () => q };
}
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => base(() => h.fila),
}));

import { DE_LA_SESION, delDueno, sinDatosDePersonas } from "@/lib/ai/permiso/candado";
import { PERMISO_IA_VERSION } from "@/lib/ai/permiso/version";
import { embedTexts, GeminiProvider } from "@/lib/ai/providers/gemini";

const fila = (decision: string, version: string = PERMISO_IA_VERSION) => ({
  decision,
  version,
  created_at: "2026-12-27T12:00:00Z",
});

const respuesta = (parts: unknown[] = [{ text: "ok" }]) => ({
  ok: true,
  status: 200,
  json: async () => ({ candidates: [{ content: { parts } }], embeddings: [{ values: [0] }] }),
});
const red = vi.fn();

beforeEach(() => {
  h.fila = null;
  h.errorDeBase = null;
  h.lecturas = 0;
  red.mockReset();
  red.mockImplementation(async () => respuesta());
  vi.stubGlobal("fetch", red);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const mensajes = [{ role: "user" as const, content: "¿Cómo voy?" }];
const proveedor = () => new GeminiProvider("k", DE_LA_SESION);
/** Las cuatro formas de mandarle algo a Gemini. */
const ENVIOS: Record<string, () => Promise<unknown>> = {
  chat: () => proveedor().chat({ system: "s", messages: mensajes }),
  vision: () => proveedor().vision({ imageBase64: "x", mimeType: "image/png", prompt: "p" }),
  chatWithTools: () =>
    proveedor().chatWithTools({
      system: "s",
      messages: mensajes,
      tools: [],
      execute: async () => ({}),
    }),
  embedTexts: () => embedTexts(["¿Cómo voy?"], "RETRIEVAL_QUERY", DE_LA_SESION),
};

describe.each(Object.keys(ENVIOS))("%s", (cual) => {
  const enviar = ENVIOS[cual]!;

  it.each([
    ["nunca decidió", null],
    ["dijo «Ahora no»", fila("rechazado")],
    ["lo retiró", fila("retirado")],
    ["permitió un texto anterior", fila("permitido", "2020-01-01")],
  ])("%s → no sale nada", async (_, ultima) => {
    h.fila = ultima;
    await expect(enviar()).rejects.toMatchObject({ code: "AI_CONSENT", status: 403 });
    expect(red).not.toHaveBeenCalled();
  });

  it("la tabla todavía no existe → no sale nada, y el error se entiende", async () => {
    h.errorDeBase = 'relation "public.ai_consents" does not exist';
    await expect(enviar()).rejects.toMatchObject({ code: "AI_CONSENT" });
    expect(red).not.toHaveBeenCalled();
  });

  it("con permiso, sale", async () => {
    h.fila = fila("permitido");
    await enviar();
    expect(red).toHaveBeenCalledTimes(1);
  });
});

describe("retirar el permiso corta de inmediato", () => {
  it("en medio de una respuesta con herramientas", async () => {
    h.fila = fila("permitido");
    red.mockImplementation(async () => respuesta([{ functionCall: { name: "x", args: {} } }]));
    const enVuelo = proveedor().chatWithTools({
      system: "s",
      messages: mensajes,
      tools: [],
      // Lo retira mientras corre la primera herramienta: el resultado ya no se manda.
      execute: async () => {
        h.fila = fila("retirado");
        return { saldo: 1 };
      },
    });
    await expect(enVuelo).rejects.toMatchObject({ code: "AI_CONSENT" });
    expect(red).toHaveBeenCalledTimes(1);
  });

  it("también entre un intento fallido y su reintento", async () => {
    vi.useFakeTimers();
    h.fila = fila("permitido");
    red.mockImplementation(async () => {
      h.fila = fila("retirado");
      return { ok: false, status: 503, statusText: "", text: async () => "" };
    });
    const envio = expect(ENVIOS.chat!()).rejects.toMatchObject({ code: "AI_CONSENT" });
    await vi.runAllTimersAsync();
    await envio;
    expect(red).toHaveBeenCalledTimes(1);
  });
});

describe("sin sesión vale el permiso del dueño de los datos", () => {
  const mandar = (userId: string, ultima: typeof h.fila, preguntas: string[]) =>
    new GeminiProvider("k", delDueno(userId, base(() => ultima, preguntas) as never)).chat({
      system: "s",
      messages: mensajes,
    });

  it("se pregunta por esa persona, no por la de la sesión", async () => {
    h.fila = fila("permitido"); // Ana, la de la sesión, sí permitió.
    const preguntas: string[] = [];
    await expect(mandar("beto", null, preguntas)).rejects.toMatchObject({ code: "AI_CONSENT" });
    expect(preguntas).toEqual(["user_id=beto"]);
    expect(red).not.toHaveBeenCalled();
    await mandar("beto", fila("permitido"), preguntas);
    expect(red).toHaveBeenCalledTimes(1);
  });

  it("un id vacío no lee la decisión de otro", async () => {
    await expect(mandar("", fila("permitido"), [])).rejects.toMatchObject({ code: "AI_CONSENT" });
    expect(h.lecturas).toBe(0);
  });
});

it("los textos propios de la app no necesitan permiso", async () => {
  await embedTexts(["corpus"], "RETRIEVAL_DOCUMENT", sinDatosDePersonas("corpus"));
  expect(red).toHaveBeenCalledTimes(1);
  expect(h.lecturas).toBe(0);
});

// ── El código ────────────────────────────────────────────────────────────────────────────────

const PROVEEDOR = "src/lib/ai/providers/gemini.ts";
const CANDADO = "src/lib/ai/permiso/candado.ts";

/** Quién llama a Gemini, con los datos de quién y qué manda. */
const MAPA: Record<string, { alcance: "sesion" | "dueno" | "sin-personas"; manda: string }> = {
  "src/lib/ai/orchestrator.ts": {
    alcance: "sesion",
    manda: "pregunta, conversación reciente, finanzas, perfil y memoria; foto de recibo o póliza",
  },
  "src/lib/ai/router.ts": { alcance: "sesion", manda: "la pregunta, para clasificarla" },
  "src/lib/ai/biblia-retrieval.ts": { alcance: "sesion", manda: "la pregunta, para buscar temas" },
  "src/lib/ai/statement-extract.ts": { alcance: "sesion", manda: "el estado de cuenta pegado" },
  "src/lib/ai/profile-matices.ts": { alcance: "sesion", manda: "nombre y rasgos del perfil" },
  "src/modules/financial-base/services/receipt-service.ts": {
    alcance: "sesion",
    manda: "la foto del recibo",
  },
  "src/modules/financial-base/services/ai-categorize.ts": {
    alcance: "sesion",
    manda: "el comercio y los nombres de los sobres",
  },
  "src/lib/ai/memory-extraction.ts": {
    alcance: "dueno",
    manda: "lo que la persona escribió en el día (cron)",
  },
  "src/app/api/ai/health/route.ts": { alcance: "sin-personas", manda: "«ping»" },
  "src/app/api/ai/biblia/ingest/route.ts": { alcance: "sin-personas", manda: "corpus propio" },
  "src/app/api/ai/biblia/reseed/route.ts": { alcance: "sin-personas", manda: "corpus propio" },
};
const SENAL = {
  sesion: /\bDE_LA_SESION\b/,
  dueno: /\bdelDueno\(/,
  "sin-personas": /\bsinDatosDePersonas\(/,
};

type Archivo = { ruta: string; codigo: string };
const sinComentarios = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

/** Lo que está mal, en palabras. Pura, para probar que de verdad atrapa. */
function problemas(archivos: Archivo[]): string[] {
  const mal: string[] = [];
  for (const { ruta, codigo } of archivos) {
    const c = sinComentarios(codigo);
    if (ruta === PROVEEDOR) {
      const salidas = c.match(/\bfetch\(/g)?.length ?? 0;
      if (salidas !== 1) mal.push(`${ruta}: hay ${salidas} fetch; tiene que haber uno solo`);
      const antes = c.slice(c.indexOf("function postJsonWithRetry"), c.indexOf("fetch("));
      if (!/for \([^{]*\{\s*await exigirPermisoIA\(alcance\);/.test(antes))
        mal.push(`${ruta}: el candado no está antes de cada envío`);
      continue;
    }
    if (
      /generativelanguage\.googleapis|aiplatform\.googleapis|@google\/gen|@google-cloud\/vertexai|@ai-sdk\/|from ["']ai["']|api\.openai\.com|["']openai["']|api\.anthropic\.com|@anthropic-ai\//.test(
        c,
      )
    )
      mal.push(`${ruta}: habla con un proveedor de IA por fuera de ${PROVEEDOR}`);
    if (/GEMINI_API_KEY/.test(c) && !["src/lib/env.ts", "src/app/api/ai/health/route.ts"].includes(ruta))
      mal.push(`${ruta}: usa la llave de Gemini por fuera del proveedor`);

    const llama = /providers\/gemini["'`]/.test(c);
    const enMapa = MAPA[ruta];
    if (llama && !enMapa) mal.push(`${ruta}: llama a Gemini y no está en el mapa`);
    if (enMapa && !SENAL[enMapa.alcance].test(c))
      mal.push(`${ruta}: no declara el alcance «${enMapa.alcance}»`);
    if (
      ruta !== CANDADO &&
      enMapa?.alcance !== "sin-personas" &&
      /sinDatosDePersonas|["']sin-personas["']/.test(c)
    )
      mal.push(`${ruta}: dice que no hay datos de personas y no está entre los de administración`);
  }
  return mal;
}

function archivosDe(dir: string): Archivo[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const ruta = join(dir, e.name);
    if (e.isDirectory()) return archivosDe(ruta);
    return /\.(ts|tsx|mts|js|mjs)$/.test(e.name) && !/\.test\./.test(e.name)
      ? [{ ruta, codigo: readFileSync(ruta, "utf8") }]
      : [];
  });
}

describe("ninguna llamada a Gemini se salta el candado", () => {
  const reales = archivosDe("src");

  it("el código de hoy cumple", () => {
    expect(problemas(reales)).toEqual([]);
  });

  it("el mapa no tiene archivos que ya no llaman", () => {
    const rutas = new Set(
      reales.filter((a) => /providers\/gemini["'`]/.test(a.codigo)).map((a) => a.ruta),
    );
    expect(Object.keys(MAPA).filter((r) => !rutas.has(r))).toEqual([]);
  });

  const nuevo = "src/modules/nuevo/services/resumen.ts";
  const proveedorReal = () => reales.find((a) => a.ruta === PROVEEDOR)!.codigo;
  it.each<[string, Archivo]>([
    [
      "una función nueva que usa el proveedor",
      {
        ruta: nuevo,
        codigo: `const { createGeminiProvider } = await import("@/lib/ai/providers/gemini");`,
      },
    ],
    [
      "un fetch directo a Google",
      { ruta: nuevo, codigo: "fetch(`https://generativelanguage.googleapis.com/v1/x`)" },
    ],
    ["el SDK de Google", { ruta: nuevo, codigo: `import { GoogleGenAI } from "@google/genai";` }],
    [
      "decir que no hay datos de personas donde sí hay",
      {
        ruta: "src/lib/ai/router.ts",
        codigo: `import x from "@/lib/ai/providers/gemini"; DE_LA_SESION; sinDatosDePersonas("x")`,
      },
    ],
    [
      "un segundo fetch en el proveedor",
      { ruta: PROVEEDOR, codigo: `${proveedorReal()}\nexport const y = () => fetch("https://x");` },
    ],
    [
      "sacar el candado del proveedor",
      { ruta: PROVEEDOR, codigo: proveedorReal().replace("await exigirPermisoIA(alcance);", "") },
    ],
  ])("atrapa: %s", (_, archivo) => {
    expect(problemas([archivo])).not.toEqual([]);
  });
});
