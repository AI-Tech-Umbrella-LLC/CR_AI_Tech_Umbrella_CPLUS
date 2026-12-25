/**
 * El movimiento del mockup `Movimiento.dc.html` que faltaba en `/m` v2: la app que queda «detrás»
 * de una hoja, el gráfico que se explora con el dedo, la cifra que rueda y el aviso del mockup al
 * decidir sobre una acción. Los motores (`rueda-v2`, `exploracionDelRitmo`) tienen su prueba
 * aparte; acá va la app «detrás», que es lógica de pantalla, y el cableado de todo.
 */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const leer = (ruta: string) => readFileSync(ruta, "utf8");
const V2 = "src/app/(mobile)/m/components/v2";
const vivo = leer("src/app/(mobile)/m/mockup-v2-vivo.css");
const mockup = leer("src/app/(mobile)/m/mockup-v2.css");

// ── Una pantalla de mentira: el contenido, la barra y el «+», con sus cajas ───────────────────
type Pieza = {
  selector: string;
  clases: Set<string>;
  style: { transformOrigin: string };
  classList: {
    add: (c: string) => void;
    remove: (c: string) => void;
    contains: (c: string) => boolean;
  };
  getBoundingClientRect: () => { left: number; top: number };
  querySelector: (s: string) => unknown;
};

function pieza(selector: string, left: number, top: number, adentro: string[] = []): Pieza {
  const clases = new Set<string>();
  return {
    selector,
    clases,
    style: { transformOrigin: "" },
    classList: {
      add: (c) => void clases.add(c),
      remove: (c) => void clases.delete(c),
      contains: (c) => clases.has(c),
    },
    getBoundingClientRect: () => ({ left, top }),
    querySelector: (s) => (adentro.includes(s) ? {} : null),
  };
}

function pantalla(piezas: Pieza[]) {
  vi.stubGlobal("window", { innerWidth: 390, innerHeight: 844 });
  vi.stubGlobal("document", {
    querySelector: (s: string) => piezas.find((p) => p.selector === s) ?? null,
    querySelectorAll: (s: string) =>
      s === ".mkv-detras" || s === ".mkv-vuelve"
        ? piezas.filter((p) => p.clases.has(s.slice(1)))
        : piezas.filter((p) => s.split(", ").includes(p.selector)),
  });
}

const CONTENIDO = ".m-shell .mk-app > .mk-sc";
const BARRA = ".m-shell .ms2-barra";
const MAS = ".m-shell .m-fab";

describe("la app «detrás» de una hoja", () => {
  let unaHojaAbierta: () => () => void;
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    ({ unaHojaAbierta } = await import(`../../${V2}/detras`));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("cada pieza se achica alrededor del MISMO punto de la ventana: el centro, al 40 % de alto", () => {
    const piezas = [pieza(CONTENIDO, 0, -420), pieza(BARRA, 12, 760), pieza(MAS, 316, 760)];
    pantalla(piezas);
    unaHojaAbierta();
    // 390 × 0,5 = 195 · 844 × 0,4 = 337,6 — medidos desde la esquina de cada pieza.
    expect(piezas.map((p) => p.style.transformOrigin)).toEqual([
      "195px 757.6px",
      "183px -422.4px",
      "-121px -422.4px",
    ]);
    expect(piezas.every((p) => p.clases.has("mkv-detras"))).toBe(true);
  });

  it("al cerrar vuelve con su transición, y terminada la vuelta cada pieza recupera su origen", () => {
    const piezas = [pieza(CONTENIDO, 0, 0), pieza(MAS, 316, 760)];
    pantalla(piezas);
    const cerrar = unaHojaAbierta();
    cerrar();
    expect(piezas.map((p) => [...p.clases])).toEqual([["mkv-vuelve"], ["mkv-vuelve"]]);
    expect(piezas[1]!.style.transformOrigin).not.toBe("");
    vi.advanceTimersByTime(599);
    expect(piezas[1]!.clases.has("mkv-vuelve")).toBe(true);
    vi.advanceTimersByTime(1);
    expect(piezas.map((p) => [[...p.clases], p.style.transformOrigin])).toEqual([
      [[], ""],
      [[], ""],
    ]);
  });

  it("una elección que se abre sobre la hoja no achica dos veces, y al cerrarla la app sigue detrás", () => {
    const piezas = [pieza(CONTENIDO, 0, 0), pieza(BARRA, 12, 760)];
    pantalla(piezas);
    const cerrarHoja = unaHojaAbierta();
    const origen = piezas[1]!.style.transformOrigin;
    // Con la app ya achicada la barra mide y está en otro lado: volver a medirla correría el origen.
    piezas[1]!.getBoundingClientRect = () => ({ left: 24, top: 736 });
    const cerrarEleccion = unaHojaAbierta();
    expect(piezas[1]!.style.transformOrigin).toBe(origen);
    cerrarEleccion();
    expect(piezas.every((p) => p.clases.has("mkv-detras"))).toBe(true);
    // Avisar dos veces que se cerró la misma no descuenta dos.
    cerrarEleccion();
    expect(piezas.every((p) => p.clases.has("mkv-detras"))).toBe(true);
    cerrarHoja();
    expect(piezas.every((p) => p.clases.has("mkv-vuelve") && !p.clases.has("mkv-detras"))).toBe(
      true,
    );
  });

  it("si se vuelve a abrir mientras vuelve, conserva el origen y no se limpia a destiempo", () => {
    const piezas = [pieza(CONTENIDO, 0, 0), pieza(BARRA, 12, 760)];
    pantalla(piezas);
    unaHojaAbierta()();
    const origen = piezas[1]!.style.transformOrigin;
    // A medio camino la barra está corrida: medirla ahí daría otro origen.
    piezas[1]!.getBoundingClientRect = () => ({ left: 30, top: 700 });
    vi.advanceTimersByTime(200);
    unaHojaAbierta();
    expect(piezas[1]!.style.transformOrigin).toBe(origen);
    expect([...piezas[1]!.clases]).toEqual(["mkv-detras"]);
    vi.advanceTimersByTime(1000);
    expect([...piezas[1]!.clases]).toEqual(["mkv-detras"]);
    expect(piezas[1]!.style.transformOrigin).toBe(origen);
  });

  it("abrir, cerrar, volver a abrir y cerrar: la limpieza de la primera vuelta no corta la segunda", () => {
    const piezas = [pieza(CONTENIDO, 0, 0), pieza(BARRA, 12, 760)];
    pantalla(piezas);
    unaHojaAbierta()();
    vi.advanceTimersByTime(200);
    const cerrar = unaHojaAbierta();
    vi.advanceTimersByTime(300);
    cerrar();
    // A los 600 ms de la PRIMERA vuelta la segunda lleva 100: sigue volviendo, con su origen.
    vi.advanceTimersByTime(100);
    expect([...piezas[1]!.clases]).toEqual(["mkv-vuelve"]);
    expect(piezas[1]!.style.transformOrigin).not.toBe("");
    vi.advanceTimersByTime(500);
    expect([[...piezas[1]!.clases], piezas[1]!.style.transformOrigin]).toEqual([[], ""]);
  });

  it("solo sobre una pantalla del mockup, y no en el Asesor (su compositor va clavado adentro)", () => {
    const sinMockup = [pieza(BARRA, 12, 760), pieza(MAS, 316, 760)];
    pantalla(sinMockup);
    unaHojaAbierta()();
    expect(sinMockup.every((p) => p.clases.size === 0 && p.style.transformOrigin === "")).toBe(
      true,
    );

    const asesor = [pieza(CONTENIDO, 0, 0, ["[data-asesor-v2]"]), pieza(BARRA, 12, 760)];
    pantalla(asesor);
    unaHojaAbierta();
    expect(asesor.every((p) => p.clases.size === 0)).toBe(true);
  });

  it("lo que flota fijo sobre la pantalla se achica con ella", () => {
    const detras = leer(`${V2}/detras.ts`);
    for (const s of [
      CONTENIDO,
      BARRA,
      MAS,
      ".m-shell .legal-accept-bar",
      ".m-shell .m-rhythm-nudge",
    ])
      expect(detras).toContain(`"${s}"`);
    expect(detras).toContain("const ORIGEN = { x: 0.5, y: 0.4 } as const;");
  });
});

describe("la app «detrás», en la hoja y en la hoja de estilos", () => {
  it("la hoja avisa cuando abre y cuando cierra", () => {
    const hoja = leer(`${V2}/hoja-v2.tsx`);
    expect(hoja).toMatch(
      /const alCerrarse = unaHojaAbierta\(\);\s+return \(\) => \{\s+document\.removeEventListener\("keydown", conEscape\);\s+alCerrarse\(\);/,
    );
  });

  it("es el `behind` del mockup: 93 %, 6 px abajo y atenuada, con su resorte", () => {
    // El mockup: `.app.behind { transform: scale(0.93) translateY(6px); filter: brightness(0.9) }`.
    expect(mockup).toMatch(
      /\.mk-app\.mk-behind \{\s+transform: scale\(0\.93\) translateY\(6px\);\s+border-radius: 38px;\s+filter: brightness\(0\.9\);/,
    );
    expect(vivo).toMatch(
      /\.m-shell \.mkv-detras \{\s+scale: 0\.93;\s+translate: 0 6px;\s+filter: brightness\(0\.9\);\s+\}/,
    );
    // El resorte es el `--spring` del mockup, tal cual, en las dos propiedades.
    const resorte = /--spring: (linear\([^)]+\));/.exec(mockup)![1]!.replace(/\s+/g, " ");
    const regla = vivo.slice(
      vivo.indexOf(".m-shell .mkv-detras,"),
      vivo.indexOf(".m-shell .mkv-detras {"),
    );
    const usados = [...regla.matchAll(/(scale|translate) 0\.5s\s+(linear\([^)]+\))/g)];
    expect(usados.map((m) => m[1])).toEqual(["scale", "translate"]);
    for (const m of usados) expect(m[2]!.replace(/\s+/g, " ")).toBe(resorte);
    expect(regla).toContain("filter 0.3s cubic-bezier(0.2, 0, 0, 1)");
    // Con `scale` y `translate`, no con `transform`: se suman a lo que la pieza ya tenga.
    expect(regla + vivo.slice(vivo.indexOf(".m-shell .mkv-detras {"))).not.toMatch(
      /\.mkv-detras[^}]*transform:/,
    );
  });

  it("quien pidió menos movimiento la ve achicarse de una vez", () => {
    // SIN transición, no una de 0,01 ms: una transición, por corta que sea, conserva el valor de
    // partida hasta el cuadro siguiente, y quien medía justo después de cerrar la hoja veía la app
    // todavía achicada (83,57 px en vez de 58 en el E2E nav-v2, #1049).
    expect(vivo).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\s+\.m-shell \.mkv-detras,\s+\.m-shell \.mkv-vuelve \{\s+transition: none;/,
    );
  });
});

describe("explorar «Ritmo del mes» con el dedo", () => {
  const explorable = leer(`${V2}/ritmo-explorable-v2.tsx`);

  it("es el `scr` del mockup, con su cursor y su etiqueta", () => {
    expect(explorable).toContain('className="mk-ch mk-scr"');
    expect(explorable).toContain(
      '<div className="mk-cx" style={{ left: `${elegido.izquierda}%` }} />',
    );
    expect(explorable).toMatch(
      /className="mk-tip" style=\{\{ left: `\$\{elegido\.etiqueta\}%` \}\}/,
    );
    expect(explorable).toContain("{elegido.texto}");
    for (const gesto of [
      "onPointerDown={explorar}",
      "onPointerMove={explorar}",
      "onPointerLeave={soltar}",
    ])
      expect(explorable).toContain(gesto);
  });

  it("elige el día más cercano al dedo y no decide ningún texto", () => {
    expect(explorable).toContain(
      "if (Math.abs(d.izquierda - donde) < Math.abs(cercano.izquierda - donde)) cercano = d;",
    );
    expect(explorable.slice(explorable.indexOf("export function"))).not.toMatch(
      /Día |ideal|formatMoney/,
    );
  });

  it("el panel de Hoy lo usa con los días que le da el motor", () => {
    const panel = leer(`${V2}/hoy-panel-v2.tsx`);
    expect(panel).toContain("<RitmoExplorableV2 dias={vm.ritmo.exploracion}>");
    // El gráfico sigue siendo el del servidor, con su descripción para quien no lo ve.
    expect(panel).toContain('role="img" aria-label={vm.ritmo.descripcion}');
  });

  it("el dedo que baja sigue desplazando la página, y la etiqueta no se sale del gráfico", () => {
    expect(vivo).toMatch(/\.m-shell \.mk-scr \{\s+touch-action: pan-y;/);
    expect(vivo).toMatch(
      /\.m-shell \.mk-ch \.mk-tip \{\s+max-width: 100%;\s+overflow: hidden;\s+text-overflow: ellipsis;/,
    );
  });
});

describe("la cifra que rueda", () => {
  const cifra = leer(`${V2}/cifra-que-rueda-v2.tsx`);

  it("toda cifra grande de `/m` v2 es la que rueda, sin tocar las pantallas", () => {
    expect(leer(`${V2}/pantalla-v2.tsx`)).toContain(
      'export { CifraQueRuedaV2 as CifraGrandeV2, partesDeImporte } from "./cifra-que-rueda-v2";',
    );
    expect(cifra).toContain('className="mk-big"');
    expect(cifra).toContain('<span className="mk-tm" style={{ fontSize: 26, marginRight: 2 }}>');
  });

  it("al cambiar la cifra, lo que está a la vista no salta: desde ahí arranca la rueda", () => {
    expect(cifra).toMatch(
      /if \(estado\.hacia !== texto\) \{\s+setEstado\(\{\s+hacia: texto,\s+aLaVista: ruedaEntre\(estado\.aLaVista, texto\) \? estado\.aLaVista : texto,/,
    );
    expect(cifra).toContain("if (progreso >= 1) return llegar();");
    expect(cifra).toContain("const progreso = (ahora - inicio) / DURACION_DE_LA_RUEDA;");
    expect(cifra).toContain("return () => cancelAnimationFrame(pedido);");
  });

  it("el cuerpo de la letra lo fija la cifra final, y quien pidió menos movimiento no la ve rodar", () => {
    expect(cifra).toContain("const largo = partesDeImporte(texto).cifra.length + 1;");
    expect(cifra).toContain("document.documentElement.hasAttribute(ATRIBUTO.reducirMovimiento)");
    expect(cifra).toContain('window.matchMedia("(prefers-reduced-motion: reduce)").matches');
  });
});

describe("el aviso del mockup al decidir sobre una acción", () => {
  it("lo que salió bien se avisa en la lista, a la que se vuelve; lo que falló, ahí mismo", () => {
    const botones = leer(`${V2}/accion-v2-botones.tsx`);
    expect(botones).not.toContain("useToast");
    expect(botones).toMatch(
      /if \(!res\.ok\) return avisar\(res\.message \?\? "No se pudo guardar\. Probá de nuevo\.", "mal"\);\s+dejarAviso\(exito\);\s+router\.replace\("\/m\/mis-acciones"\);/,
    );
    expect(leer(`${V2}/hoy-acciones-v2.tsx`)).toContain("<AvisoPendienteV2 />");
  });

  it("el aviso pendiente se muestra una sola vez", async () => {
    const guardado = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (k: string) => guardado.get(k) ?? null,
      setItem: (k: string, v: string) => void guardado.set(k, v),
      removeItem: (k: string) => void guardado.delete(k),
    });
    const { dejarAviso } = await import(`../../${V2}/aviso-pendiente-v2`);
    dejarAviso("Anotado. Bien ahí.");
    expect([...guardado.values()]).toEqual(["Anotado. Bien ahí."]);
    const pendiente = leer(`${V2}/aviso-pendiente-v2.tsx`);
    expect(pendiente).toContain("if (texto) sessionStorage.removeItem(CLAVE);");
    expect(pendiente).toContain("if (texto) avisar(texto);");
    vi.unstubAllGlobals();
  });

  it("el aviso se retira solo aunque la pantalla se desmonte y vuelva", () => {
    const hoja = leer(`${V2}/hoja-v2.tsx`);
    expect(hoja).toMatch(
      /useEffect\(\(\) => \{\s+if \(!aviso\.a\) return;\s+const reloj = setTimeout\(\s*\(\) => setAviso\(\(v\) => \(\{ \.\.\.v, a: false \}\)\),[^;]*DURACION_DEL_AVISO,?\s*\);\s+return \(\) => clearTimeout\(reloj\);\s+\}, \[aviso\]\);/,
    );
  });
});
