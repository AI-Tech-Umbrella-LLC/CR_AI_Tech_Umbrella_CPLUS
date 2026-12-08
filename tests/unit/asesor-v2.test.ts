/**
 * Asesor de `/m` v2. Lo que hay que demostrar: que el saludo dice cómo va el mes con la frase y
 * lo libre de Hoy (y nada si no se sabe), que la barra lleva al Asesor del mockup solo en el shell
 * v2, y que la conversación es el componente de siempre con la piel del mockup.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import { asesorV2 } from "../../src/app/(mobile)/m/lib/asesor-v2";
import { itemsDeBarraMovil } from "../../src/app/(mobile)/m/lib/barra-inferior-movil";
import { nombreDePila } from "../../src/app/(mobile)/m/lib/inicial-v2";
import { nucleoDeRutaSoloV2, RUTA_SOLO_V2 } from "../../src/app/(mobile)/m/lib/rutas-solo-v2";

const fmt = (n: number) => `₡${Math.round(n).toLocaleString("de-DE")}`;
type Entrada = Parameters<typeof asesorV2>[0];
const armar = (o: Partial<Entrada> = {}) =>
  asesorV2(
    {
      hoyISO: "2026-12-18",
      nombre: "Ana",
      ritmo: { frase: "Vas ₡38.000 por debajo del ritmo ideal.", libre: 505_000 },
      ...o,
    },
    fmt,
  );

describe("asesorV2 · el saludo", () => {
  it("es el del mockup: el nombre, cómo va el mes y lo que queda libre", () => {
    expect(armar().saludo).toBe(
      "Buenas, Ana. Hoy vas ₡38.000 por debajo del ritmo ideal y te quedan ₡505.000 libres para lo que falta de diciembre.",
    );
  });

  it("por encima o al ritmo se dice igual, con el mes que corre", () => {
    expect(
      armar({
        hoyISO: "2027-03-02",
        ritmo: { frase: "Vas ₡12.000 por encima del ritmo ideal.", libre: 90_000.4 },
      }).saludo,
    ).toBe(
      "Buenas, Ana. Hoy vas ₡12.000 por encima del ritmo ideal y te quedan ₡90.000 libres para lo que falta de marzo.",
    );
    expect(armar({ ritmo: { frase: "Vas al ritmo del mes.", libre: 1 } }).saludo).toBe(
      "Buenas, Ana. Hoy vas al ritmo del mes y te quedan ₡1 libres para lo que falta de diciembre.",
    );
  });

  it("si ya no queda libre no promete nada: dice cómo va y punto", () => {
    expect(
      armar({ ritmo: { frase: "Vas ₡5.000 por encima del ritmo ideal.", libre: 0 } }).saludo,
    ).toBe("Buenas, Ana. Hoy vas ₡5.000 por encima del ritmo ideal.");
    expect(armar({ ritmo: { frase: "Vas al ritmo del mes.", libre: 0.4 } }).saludo).toBe(
      "Buenas, Ana. Hoy vas al ritmo del mes.",
    );
  });

  it("una frase que no empieza con «Vas» se dice tal cual, y lo libre va aparte si queda", () => {
    expect(
      armar({
        ritmo: { frase: "Mes recién iniciado: todavía no hay ritmo que medir.", libre: 800_000 },
      }).saludo,
    ).toBe(
      "Buenas, Ana. Mes recién iniciado: todavía no hay ritmo que medir. Te quedan ₡800.000 libres para lo que falta de diciembre.",
    );
    const pasado = "Ya gastaste o comprometiste ₡40.000 más de lo que entra este mes.";
    expect(armar({ ritmo: { frase: pasado, libre: -40_000 } }).saludo).toBe(
      `Buenas, Ana. ${pasado}`,
    );
  });

  it("sin ritmo que decir (no se pudo leer, o el mes no tiene presupuesto) invita a preguntar", () => {
    expect(armar({ ritmo: null }).saludo).toBe(
      "Buenas, Ana. Preguntame lo que quieras sobre tu plata.",
    );
  });

  it("sin nombre saluda igual, sin inventar uno", () => {
    expect(armar({ nombre: null }).saludo).toMatch(/^Buenas\. Hoy vas /);
    expect(armar({ nombre: "" }).saludo).toMatch(/^Buenas\. Hoy vas /);
  });

  it("las sugerencias son las del mockup, con el mes que corre", () => {
    expect(armar().sugerencias).toEqual([
      "¿Cómo cierro diciembre?",
      "¿Adelanto una deuda?",
      "Resumí mi semana",
    ]);
    expect(armar({ hoyISO: "2027-09-10" }).sugerencias[0]).toBe("¿Cómo cierro setiembre?");
  });
});

describe("nombreDePila", () => {
  it("es la primera palabra del nombre; sin nombre no hay", () => {
    expect(nombreDePila("Ana María Solís")).toBe("Ana");
    expect(nombreDePila("  José  ")).toBe("José");
    expect(nombreDePila("")).toBeNull();
    expect(nombreDePila("   ")).toBeNull();
    expect(nombreDePila(null)).toBeNull();
    expect(nombreDePila(undefined)).toBeNull();
  });
});

describe("la barra y la ruta del Asesor", () => {
  it("el Asesor del mockup tiene su ruta dentro del shell, y es del núcleo Asesor", () => {
    expect(RUTA_SOLO_V2["asesor:chat"]).toBe("/m/asesor");
    expect(nucleoDeRutaSoloV2("/m/asesor")).toBe("asesor");
  });

  it("la barra lleva al Asesor del mockup y lo marca activo ahí; los demás núcleos no cambian", () => {
    const enHoy = itemsDeBarraMovil("/m");
    expect(enHoy.map((i) => [i.id, i.hrefM])).toEqual([
      ["hoy", "/m"],
      ["flujo", "/m/mi-base-financiera"],
      ["planes", "/m/metas"],
      ["patrimonio", "/m/patrimonio"],
      ["asesor", "/m/asesor"],
    ]);
    const enAsesor = itemsDeBarraMovil("/m/asesor", "consulta=hola");
    expect(enAsesor.filter((i) => i.activo).map((i) => i.id)).toEqual(["asesor"]);
  });
});

describe("la pantalla y su cableado", () => {
  const leer = (ruta: string) => {
    try {
      return readFileSync(ruta, "utf8");
    } catch {
      return "";
    }
  };
  const pantalla = leer("src/app/(mobile)/m/components/v2/asesor-v2.tsx");
  const conversaciones = leer("src/app/(mobile)/m/components/v2/conversaciones-v2.tsx");
  const pagina = leer("src/app/(mobile)/m/(app)/asesor/page.tsx");
  const anterior = leer("src/app/(mobile)/m/asistente/page.tsx");
  const datos = leer("src/app/(mobile)/m/lib/asesor-datos.ts");
  const chat = leer("src/components/ai/assistant-conversation.tsx");
  const vivo = leer("src/app/(mobile)/m/mockup-v2-vivo.css");
  const nav = leer("src/lib/constants/nav-v2.ts");

  it("toda clase es del mockup portado (`mk-`) o de su hoja de diferencias (`mkv-`)", () => {
    for (const fuente of [pantalla, conversaciones]) {
      expect(fuente).not.toBe("");
      expect(fuente).not.toMatch(/className="(?!mkv?-)/);
    }
    expect(pantalla).not.toContain('"use client"');
  });

  it("la cabecera es la del mockup: la marca, «My Agent C+», «Asesor» y las conversaciones", () => {
    for (const texto of [
      'className="mk-cp mk-l"',
      "My Agent C+",
      "Asesor",
      "marginTop: 2",
      "<ConversacionesV2 />",
    ])
      expect(pantalla).toContain(texto);
    for (const texto of [
      'aria-label="Conversaciones anteriores"',
      'd="M12 7v5l3 2"',
      "retentionNoticeText()",
      "emailTranscriptAction()",
    ])
      expect(conversaciones).toContain(texto);
  });

  it("la conversación es el componente de siempre, con la piel del mockup y sus textos", () => {
    for (const texto of [
      "<AssistantConversation",
      'variant="mockup"',
      "greeting={vm.saludo}",
      "chips={vm.sugerencias}",
      "transcript={false}",
      'placeholder="Preguntá sobre tu plata"',
      'inputLabel="Escribile al Asesor"',
      "initialDraft={borrador}",
    ])
      expect(pantalla).toContain(texto);
  });

  it("la piel del mockup usa sus clases: burbujas `bu ai`/`bu me`, compositor `cmp`, píldoras `pl`", () => {
    const piel = chat.slice(
      chat.indexOf("const MOCKUP_SKIN"),
      chat.indexOf("export type AssistantVariant"),
    );
    for (const texto of [
      'bubble: "mk-bu"',
      'bubbleAi: "mk-ai"',
      'bubbleMe: "mk-me"',
      'bar: "mk-cmp"',
      'send: "mk-ib mk-av"',
      'sendIcon: "flecha"',
      'chip: "mk-pl"',
      'btnPrimary: "mk-pl mk-go"',
      'btnSecondary: "mk-pl"',
    ])
      expect(piel).toContain(texto);
    // Ninguna clase de la piel viene de las hojas anteriores: todas son `mk-` o `mkv-`.
    const clases = piel
      .split("\n")
      .filter((l) => /^\s+\w+: "/.test(l) && !/^\s+(sendIcon|typing):/.test(l));
    expect(clases.length).toBeGreaterThan(30);
    for (const l of clases) expect(l).toMatch(/: "((mkv?-[\w-]+)( mkv?-[\w-]+)*)?",$/);
    expect(chat).toContain("mockup: MOCKUP_SKIN");
    // La flecha de enviar del mockup, y en el teléfono Enter no envía.
    expect(chat).toContain('d="M12 19V5M6 11l6-6 6 6"');
    expect(chat).toContain('const enterEnvia = variant !== "mobile" && variant !== "mockup";');
    // Las otras pieles no cambian de textos: los de siempre son el valor por omisión.
    expect(chat).toContain('placeholder = "Pregunta sobre tu dinero…"');
    expect(chat).toContain('inputLabel = "Mensaje para My Agent C+"');
  });

  it("el compositor y la nota suben si algo flota debajo, y el final del hilo no queda tapado", () => {
    expect(vivo).toMatch(
      /\.m-shell \.mk-cmp \{[^}]*bottom: calc\(96px \+ var\(--mkv-flota\) \+ env\(safe-area-inset-bottom, 0px\)\);/,
    );
    expect(vivo).toMatch(
      /\.m-shell \.mkv-aviso \{[^}]*bottom: calc\(158px \+ var\(--mkv-flota\) \+ env\(safe-area-inset-bottom, 0px\)\);/,
    );
    expect(vivo).toMatch(/\.m-shell:has\(\.legal-accept-bar\),[^{]*\{\s+--mkv-flota: 76px;/);
    expect(vivo).toMatch(
      /:has\(\.m-rhythm-nudge\) \{\s+--mkv-flota: calc\(var\(--m-aviso-ritmo, 170px\) \+ 12px\);/,
    );
    expect(vivo).toMatch(/\.mkv-hilo > div:last-child \{\s+scroll-margin-bottom:/);
  });

  it("sin el shell v2 la ruta nueva lleva al asistente de siempre; con él, la de siempre lleva a la nueva", () => {
    expect(pagina).toContain("if (!mShellV2Enabled()) redirect(`/m/asistente${cola}`);");
    expect(anterior).toMatch(/if \(mShellV2Enabled\(\)\)\s+redirect\(`\/m\/asesor\$\{consulta \?/);
    // La sesión se exige antes de mandar a nadie a ningún lado.
    expect(anterior.indexOf('redirect("/m/login")')).toBeLessThan(
      anterior.indexOf("mShellV2Enabled()"),
    );
    // Y la pregunta ya redactada viaja en los dos sentidos.
    for (const fuente of [pagina, anterior])
      expect(fuente).toContain("encodeURIComponent(consulta)");
    // El modelo de navegación no cambia: la ruta nueva se anota aparte.
    expect(nav).toMatch(/id: "asesor",[\s\S]{0,200}hrefM: "\/m\/asistente",/);
  });

  it("el saludo se compone de lo que ya calcula la app", () => {
    for (const pieza of ["getLibreParaGastar()", "lecturaDelRitmo(", "nombreDePilaDeLaCuenta()"])
      expect(datos).toContain(pieza);
    expect(datos).toContain('libre.veredicto !== "sin_presupuesto"');
    expect(datos).not.toMatch(/\.from\("/);
    expect(datos).not.toMatch(/from "@\/modules\/[a-z-]+"/);
  });
});
