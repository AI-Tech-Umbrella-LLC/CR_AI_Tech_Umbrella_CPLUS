import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

import { webV2Enabled } from "@/lib/flags";
import { destinoWebV2, RUTA_WEB_A_MOBILE } from "@/lib/routing/ruta-web-a-movil";
import { aRutaMobile } from "@/app/(mobile)/m/lib/rutas-web-a-mobile";

const leer = (ruta: string) => readFileSync(ruta, "utf8");
const css = leer("src/app/(mobile)/m/escritorio-v2.css");

describe("web v2: la bandera", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("solo se enciende junto con el shell móvil v2, y estricta a «1»", () => {
    for (const [web, shell, esperado] of [
      ["1", "1", true],
      ["1", "", false],
      ["", "1", false],
      ["true", "1", false],
      ["0", "1", false],
    ] as const) {
      vi.stubEnv("NEXT_PUBLIC_WEB_V2", web);
      vi.stubEnv("NEXT_PUBLIC_M_SHELL_V2", shell);
      expect(webV2Enabled()).toBe(esperado);
    }
  });
});

describe("web v2: las rutas de la web anterior llevan a su pantalla de /m", () => {
  it("cada ruta, con su consulta y sin importar la barra final", () => {
    expect(destinoWebV2("/dashboard")).toBe("/m");
    expect(destinoWebV2("/gastos", "?mes=2026-11")).toBe("/m/gastos?mes=2026-11");
    expect(destinoWebV2("/mi-rich-life/")).toBe("/m/patrimonio");
    expect(destinoWebV2("/patrimonio")).toBe("/m/inversiones");
  });

  it("el Asistente lleva al Asesor y Mis acciones a la suya, con lo que traían en la consulta", () => {
    expect(destinoWebV2("/asistente")).toBe("/m/asesor");
    expect(destinoWebV2("/asistente", "?consulta=%C2%BFpago%20m%C3%A1s%3F")).toBe(
      "/m/asesor?consulta=%C2%BFpago%20m%C3%A1s%3F",
    );
    expect(destinoWebV2("/mis-acciones")).toBe("/m/mis-acciones");
    expect(destinoWebV2("/mis-acciones", "?tab=progreso")).toBe("/m/mis-acciones?tab=progreso");
  });

  it("/configurar y cada asistente van a su par en /m; el detalle de una deuda, a la lista", () => {
    expect(destinoWebV2("/configurar")).toBe("/m/configurar");
    expect(destinoWebV2("/configurar/")).toBe("/m/configurar");
    expect(destinoWebV2("/configurar", "?desde=hub")).toBe("/m/configurar?desde=hub");
    expect(destinoWebV2("/configurar/defensa")).toBe("/m/configurar/defensa");
    expect(destinoWebV2("/configurar/control/", "?paso=2")).toBe("/m/configurar/control?paso=2");
    expect(destinoWebV2("/deudas/abc-123")).toBe("/m/deudas");
    expect(destinoWebV2("/deudas/abc-123/", "?pagar=1")).toBe("/m/deudas?pagar=1");
    // Más hondo no hay pantalla que corresponda: no se toca.
    expect(destinoWebV2("/configurar/defensa/extra")).toBeNull();
    expect(destinoWebV2("/deudas/abc/editar")).toBeNull();
  });

  it("las acciones de la app (`aRutaMobile`) no cambian: siguen sin conocer esas rutas", () => {
    expect(RUTA_WEB_A_MOBILE["/configurar"]).toBeUndefined();
    expect(aRutaMobile("/configurar")).toBe("/m");
    expect(aRutaMobile("/deudas/abc-123")).toBe("/m");
    expect(aRutaMobile("/deudas?x=1")).toBe("/m/deudas?x=1");
  });

  it("lo que no tiene pantalla en /m no se toca: cobrar, suscribirse, lo público", () => {
    for (const r of [
      "/",
      "/empezar",
      "/suscripcion",
      "/login",
      "/faqs",
      "/m",
      "/m/gastos",
      "/api/x",
    ])
      expect(destinoWebV2(r)).toBeNull();
    for (const destino of Object.values(RUTA_WEB_A_MOBILE)) expect(destino).toMatch(/^\/m(\/|$)/);
  });

  it("el borde redirige solo con sesión y con la bandera, después del muro del plan", () => {
    const mw = leer("src/lib/supabase/middleware.ts");
    expect(mw).toMatch(
      /if \(user && webV2Enabled\(\)\) \{\s+const destino = destinoWebV2\(pathname, request\.nextUrl\.search\);/,
    );
    expect(mw.indexOf("if (user && webV2Enabled())")).toBeGreaterThan(
      mw.indexOf('plan === "ninguno"'),
    );
    // Una sola tabla: la de las acciones la importa.
    expect(leer("src/app/(mobile)/m/lib/rutas-web-a-mobile.ts")).toContain(
      'import { RUTA_WEB_A_MOBILE } from "@/lib/routing/ruta-web-a-movil";',
    );
  });
});

describe("web v2: el armazón de escritorio no toca el teléfono", () => {
  it("todo vive desde 900 px y cuelga de `.m-shell[data-web-v2]`", () => {
    const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, "");
    // Nada fuera de un @media con min-width: 900px.
    const bloques = [...sinComentarios.matchAll(/@media ([^{]+)\{/g)].map((m) => m[1]!.trim());
    expect(bloques.length).toBeGreaterThan(0);
    for (const b of bloques) expect(b).toContain("(min-width: 900px)");
    const fuera = sinComentarios.replace(/@media[^{]+\{(?:[^{}]|\{[^{}]*\})*\}/g, "").trim();
    expect(fuera).toBe("");
    // Cada selector cuelga del atributo de la bandera.
    const selectores = [...sinComentarios.matchAll(/([^{}]+)\{[^{}]*\}/g)]
      .map((m) => m[1]!.trim())
      .filter((s) => !s.startsWith("@"));
    expect(selectores.length).toBeGreaterThan(20);
    for (const lista of selectores)
      // Comas de primer nivel: las de adentro de `:has(…)` no separan selectores.
      for (const sel of lista.split(/,(?![^(]*\))/).map((x) => x.trim()))
        expect(sel, `selector fuera de la bandera: «${sel}»`).toMatch(/^\.m-shell\[data-web-v2\]/);
  });

  it("el atributo solo existe con la web v2 encendida, y la hoja se carga en /m", () => {
    const layout = leer("src/app/(mobile)/m/layout.tsx");
    expect(layout).toContain('data-web-v2={webV2Enabled() ? "" : undefined}');
    expect(layout).toContain('import "./escritorio-v2.css";');
  });

  it("ningún dato se pierde: la cifra grande se achica con su caja y las columnas se apilan", () => {
    expect(css).toMatch(/\.mk-hero \{\s+container-type: inline-size;/);
    expect(css).toMatch(/\.mk-big \{\s+font-size: clamp\(30px, 7cqi, 46px\);/);
    expect(css).toContain("@media (min-width: 900px) and (max-width: 1179px)");
    expect(css).toContain("@media (min-width: 900px) and (max-width: 1019px)");
  });

  it("la barra lleva la marca (solo letras) y la cuenta, que en el teléfono no se muestran", () => {
    const barra = leer("src/app/(mobile)/m/components/barra-inferior-movil.tsx");
    expect(barra).toContain('className="ms2-marca"');
    expect(barra).toContain('href="/m/perfil" className="ms2-cuenta"');
    // Va fuera de la barra: su ícono necesita su propio selector, o sale negro y a su tamaño libre.
    expect(leer("src/app/(mobile)/m/shell-v2-movil.css")).toMatch(
      /\.m-shell:has\(\.ms2-barra\) \.ms2-cuenta \.ms2-ico \{[^}]*width: 22px;[^}]*fill: none;\s+stroke: currentColor;/,
    );
    expect(css).toMatch(/\.ms2-cuenta \.ms2-ico,[^{]*\{\s+width: 19px;/);
    const movil = leer("src/app/(mobile)/m/shell-v2-movil.css");
    expect(movil).toMatch(
      /\.m-shell \.ms2-barra \.ms2-marca,\s+\.m-shell:has\(\.ms2-barra\) \.ms2-cuenta,\s+\.m-shell \.ms2-barra \.ms2-marca-iso \{\s+display: none;/,
    );
    // La cuenta va fuera de la barra: la barra sigue siendo los cinco núcleos y nada más.
    expect(barra.indexOf('className="ms2-cuenta"')).toBeGreaterThan(barra.indexOf("</nav>"));
    // El nombre y el isotipo nunca a la vez (regla de marca): el isotipo solo en la barra de íconos.
    expect(css).toMatch(
      /max-width: 1019px\)[\s\S]*\.ms2-marca-nombre[\s\S]*display: none;[\s\S]*\.ms2-marca-iso \{\s+display: inline-grid;/,
    );
    expect(movil).toMatch(/\.ms2-marca \{[^}]*font-style: normal;/);
  });
});

describe("web v2: Hoy · Panel en escritorio es el del prototipo", () => {
  const hoy = ".m-shell[data-web-v2] .mk-sc:has(> .mk-hero[data-hoy-panel-v2])";
  it("una fila de cuatro indicadores: libre para gastar y las tres cifras", () => {
    expect(css).toContain(`${hoy} {\n    grid-template-columns: repeat(4, minmax(0, 1fr));`);
    expect(css).toMatch(/> \.mk-g3 \{\s+display: contents;/);
    expect(css).toMatch(/> \.mk-g3 > \.mk-k \{\s+order: 2;/);
  });
  it("debajo, el ritmo (tres columnas) junto a la próxima acción; en ventana angosta, apilados", () => {
    expect(css).toMatch(/> \.mk-card \{\s+order: 3;\s+grid-column: span 3;/);
    expect(css).toMatch(/> \.mk-card ~ \.mk-card \{\s+order: 4;\s+grid-column: span 1;/);
    expect(css).toMatch(
      /max-width: 1179px\) \{\s+\.m-shell\[data-web-v2\] \.mk-sc:has\(> \.mk-hero\[data-hoy-panel-v2\]\) \{\s+grid-template-columns: repeat\(2/,
    );
  });
  it("el eje va con su gráfico: mismo ancho, para que cada rótulo caiga bajo su punto", () => {
    expect(css).toMatch(
      /:is\(\.mk-ch, \.mkv-explorable\) \+ :is\(\.mk-r, \.mk-mono\) \{\s+width: 100%;\s+max-width: 640px;/,
    );
    expect(css).toMatch(
      /\.mk-ch,\s+\.m-shell\[data-web-v2\] \.mkv-explorable \{\s+width: 100%;\s+max-width: 640px;/,
    );
  });
});

describe("web v2: Flujo, Cuenta y Asesor en escritorio", () => {
  it("el mapa de sobres crece (sus cajas van en %) y los movimientos van a todo el ancho", () => {
    expect(css).toMatch(/\.mk-tmap \{\s+height: 280px;/);
    expect(css).toMatch(
      /\.mk-sc:has\(\[data-flujo-transacciones-v2\]\) > \.mk-card,\s+\.m-shell\[data-web-v2\] \.mk-sc:has\(\[data-flujo-transacciones-v2\]\) > \[data-dia\] > \* \{\s+grid-column: 1 \/ -1;/,
    );
  });
  it("Cuenta y Asesor en una columna centrada", () => {
    expect(css).toMatch(
      /\.mk-sc:has\(\[data-cuenta-v2\], \[data-asesor-v2\]\) \{\s+grid-template-columns: minmax\(0, 1fr\);\s+max-width: 820px;/,
    );
  });
  it("el compositor del Asesor baja al pie y se alinea con la conversación, sin tapar la barra", () => {
    expect(css).toMatch(
      /:is\(\.mk-cmp, \.mkv-respondiendo, \.mkv-aviso\) \{\s+left: calc\(var\(--esc-lateral\) \+/,
    );
    expect(css).toMatch(/\.mk-cmp \{\s+bottom: calc\(24px \+ var\(--mkv-flota\)/);
  });
});

describe("web v2: Acceso en escritorio, como el prototipo", () => {
  const acceso = ".m-shell[data-web-v2] [data-acceso-v2] > .mk-sc";
  it("dos columnas: la marca y el lema sobre el verde, el formulario centrado", () => {
    expect(css).toContain(`${acceso} {\n    max-width: none;`);
    expect(css).toMatch(/grid-template-columns: minmax\(0, 1\.1fr\) minmax\(0, 1fr\);/);
    expect(css).toMatch(
      /> \.mk-col:last-child \{\s+grid-column: auto;\s+align-self: center;\s+justify-self: center;/,
    );
  });
  it("en escritorio, solo el nombre: el isotipo no va al lado (regla de marca)", () => {
    expect(css).toMatch(/> \.mk-col:first-child \.mk-cp \{\s+display: none;/);
  });
});

describe("web v2: el aviso diario y las hojas anteriores respetan la barra lateral", () => {
  // El bloque principal de escritorio: el primer `@media (min-width: 900px) {` hasta su cierre.
  const inicio = css.indexOf("@media (min-width: 900px) {");
  const fin = css.indexOf("\n}\n", inicio);
  const escritorio = css.slice(inicio, fin);

  it("el aviso baja al pie, dentro de la columna de contenido, nunca bajo la barra", () => {
    expect(escritorio).toMatch(
      /\.m-shell\[data-web-v2\] \.m-rhythm-nudge \{\s+left: calc\(var\(--esc-lateral\) \+ max\(40px,/,
    );
    expect(escritorio).toMatch(
      /\.m-rhythm-nudge \{[^}]*max-width: 560px;[^}]*margin-inline: auto;/,
    );
    // La pantalla le sigue reservando su alto.
    expect(leer("src/app/(mobile)/m/mockup-v2-vivo.css")).toMatch(
      /body \.m-shell:has\(\.m-rhythm-nudge\) \.mk-sc \{\s+padding-bottom: calc\(132px \+ var\(--m-aviso-ritmo/,
    );
  });

  it("la hoja anterior es un diálogo de 560 px centrado en el contenido, como las nuevas", () => {
    expect(escritorio).toMatch(
      /\.m-shell\[data-web-v2\] \.m-sheet-overlay \{[^}]*padding: 24px 24px 24px calc\(var\(--esc-lateral\) \+ 24px\);/,
    );
    expect(escritorio).toMatch(
      /\.m-shell\[data-web-v2\] \.m-sheet-overlay \.m-sheet-panel \{\s+width: 560px;[^}]*border-radius: 24px;/,
    );
  });

  it("el portal lleva la bandera, o las reglas de escritorio no le llegan a la hoja", () => {
    const portal = leer("src/app/(mobile)/m/components/mobile-portal.tsx");
    expect(portal).toContain('data-web-v2={webV2Enabled() ? "" : undefined}');
    expect(leer("src/app/(mobile)/m/components/form-kit/bottom-sheet.tsx")).toContain(
      "<MobilePortal>",
    );
  });

  it("«¿Qué registrás?»: el título y la descripción de cada opción van uno debajo del otro", () => {
    const lanzador = leer("src/app/(mobile)/m/components/home-add-launcher.tsx");
    expect(lanzador).toMatch(
      /<span>\s+<span className="m-opt-t">\{label\}<\/span>\s+<span className="m-opt-d">\{desc\}<\/span>\s+<\/span>/,
    );
  });
});

describe("web v2: las hojas en escritorio", () => {
  it("una hoja cerrada no asoma al pie de la ventana", () => {
    expect(css).toMatch(
      /\.mkv-capa \.mk-sh\.mk-mv:not\(\.mk-on\) \{\s+transform: translateY\(calc\(100% \+ 72px\)\);/,
    );
  });
});

describe("web v2: las pantallas anteriores en escritorio", () => {
  it("van en una columna centrada de 820 px, con su barra de arriba al ancho de la columna", () => {
    expect(css).toMatch(
      /\.m-shell\[data-web-v2\] \.m-scroll > \.m-pad \{\s+max-width: 820px;\s+margin: 0 auto;/,
    );
    expect(css).toMatch(
      /\.m-shell\[data-web-v2\] \.m-scroll > \.m-pad > \.m-topbar \{\s+margin-left: -40px;\s+margin-right: -40px;/,
    );
  });
});
