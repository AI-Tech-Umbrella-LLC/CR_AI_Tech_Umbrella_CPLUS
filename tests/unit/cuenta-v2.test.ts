/**
 * Cuenta de `/m` v2 (`lib/cuenta-v2`). Lo que hay que demostrar: que la tarjeta dice quién es y
 * qué plan tiene sin inventar nada, que cada fila nombra lo elegido como el mockup, y que las dos
 * preferencias del teléfono se aplican antes de pintar sin poder romper la página.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  SECCIONES_DE_CUENTA,
  rutaDeSeccion,
  seccionDeCuenta,
} from "@/app/(mobile)/m/lib/cuenta-secciones";

import {
  APARIENCIAS,
  ATRIBUTO,
  AVISOS,
  AVISO_DEL_TELEFONO,
  GUION_DE_PREFERENCIAS,
  PREFERENCIA,
  aparienciaALaVista,
  avisosALaVista,
  cuentaV2,
  monedaALaVista,
  rotuloDeBiometria,
  type EntradaDeCuenta,
} from "../../src/app/(mobile)/m/lib/cuenta-v2";

const entrada = (o: Partial<EntradaDeCuenta> = {}): EntradaDeCuenta => ({
  nombre: "Ana Rojas",
  correo: "ana@correo.com",
  conPlan: true,
  nombreDelPlan: "Max+",
  heredado: false,
  periodo: "mensual",
  termina: false,
  cancelacion: null,
  moneda: { codigo: "CRC", simbolo: "₡" },
  avisos: { inApp: true, email: true },
  ...o,
});

describe("quién es", () => {
  it("el nombre y su inicial; sin nombre, el correo; sin nada, «Tu cuenta»", () => {
    expect(cuentaV2(entrada())).toMatchObject({ nombre: "Ana Rojas", inicial: "A" });
    expect(cuentaV2(entrada({ nombre: "  émile  " }))).toMatchObject({
      nombre: "émile",
      inicial: "É",
    });
    expect(cuentaV2(entrada({ nombre: null }))).toMatchObject({
      nombre: "ana@correo.com",
      inicial: "A",
    });
    expect(cuentaV2(entrada({ nombre: "   ", correo: null }))).toMatchObject({
      nombre: "Tu cuenta",
      inicial: "C",
    });
  });
});

describe("el plan", () => {
  it("un plan propio dice su período, y está activo", () => {
    expect(cuentaV2(entrada())).toMatchObject({
      plan: "Plan Max+ · mensual",
      chip: { texto: "Activo", tono: "pos" },
    });
    expect(cuentaV2(entrada({ periodo: "anual", nombreDelPlan: "Pro+" })).plan).toBe(
      "Plan Pro+ · anual",
    );
  });

  it("si el período no se pudo leer, no se inventa uno", () => {
    expect(cuentaV2(entrada({ periodo: null })).plan).toBe("Plan Max+");
  });

  it("un plan heredado dice de dónde viene, y nunca «no se renueva»: no es lo que paga", () => {
    expect(cuentaV2(entrada({ heredado: true, periodo: "anual", termina: true }))).toMatchObject({
      plan: "Plan Max+ · de tu hogar",
      chip: { texto: "Activo", tono: "pos" },
    });
  });

  it("una suscripción que termina al vencer lo dice, y hasta cuándo", () => {
    const cancelacion = "Cancelaste tu plan: lo conservás hasta el 8 de enero de 2027.";
    expect(cuentaV2(entrada({ termina: true, cancelacion }))).toMatchObject({
      chip: { texto: "No se renueva", tono: "warn" },
      cancelacion,
    });
    // Quien hereda el plan, o no canceló, no lee nada.
    expect(
      cuentaV2(entrada({ termina: true, heredado: true, cancelacion })).cancelacion,
    ).toBeNull();
    expect(cuentaV2(entrada({ cancelacion })).cancelacion).toBeNull();
  });

  it("sin plan no hay período ni «activo»", () => {
    expect(
      cuentaV2(entrada({ conPlan: false, nombreDelPlan: "Sin plan", periodo: "mensual" })),
    ).toMatchObject({ plan: "Sin plan", chip: { texto: "Sin plan", tono: "neu" } });
  });
});

describe("lo que dice cada fila", () => {
  it("la moneda, en plural y con su símbolo, como el mockup", () => {
    expect(cuentaV2(entrada()).moneda).toBe("Colones (₡)");
    expect(monedaALaVista("USD", "$")).toBe("Dólares ($)");
    expect(monedaALaVista("EUR", "€")).toBe("Euros (€)");
    expect(monedaALaVista("MXN", "MX$")).toBe("Pesos mexicanos (MX$)");
    expect(monedaALaVista("COP", "COL$")).toBe("Pesos colombianos (COL$)");
    expect(monedaALaVista("GBP", "£")).toBe("Libras (£)");
    // Una moneda que no está en la lista se nombra por su código, sin repetirlo como símbolo.
    expect(monedaALaVista("JPY", "¥")).toBe("JPY (¥)");
    expect(monedaALaVista("XYZ", "XYZ")).toBe("XYZ");
    expect(monedaALaVista("XYZ", "")).toBe("XYZ");
  });

  it("la apariencia: «Según el sistema» primero, como el mockup", () => {
    expect(APARIENCIAS.map((a) => [a.id, a.nombre])).toEqual([
      ["system", "Según el sistema"],
      ["light", "Claro"],
      ["dark", "Oscuro"],
    ]);
    expect(aparienciaALaVista("system")).toBe("Según el sistema");
    expect(aparienciaALaVista("light")).toBe("Claro");
    expect(aparienciaALaVista("dark")).toBe("Oscuro");
    // Antes de leer la preferencia no se nombra ninguna.
    expect(aparienciaALaVista(null)).toBeUndefined();
  });

  it("los avisos: cuántos de los que se ofrecen están prendidos", () => {
    expect(AVISOS.map((a) => a.id)).toEqual(["inApp", "email"]);
    expect(cuentaV2(entrada()).avisos).toBe("2 activos");
    expect(avisosALaVista({ inApp: true, email: false })).toBe("1 activo");
    expect(avisosALaVista({ inApp: false, email: false })).toBe("Apagados");
    // Un canal que la pantalla no ofrece (push) no cuenta, esté como esté.
    expect(avisosALaVista({ inApp: false, email: true, push: true })).toBe("1 activo");
    expect(avisosALaVista({})).toBe("Apagados");
  });

  it("la fila de este teléfono suma solo cuando se ve", () => {
    expect(AVISO_DEL_TELEFONO).toEqual({
      nombre: "En este teléfono",
      nota: "Recordatorios y gastos de tu banco.",
    });
    const ambos = { inApp: true, email: true };
    // Sin la fila (bandera apagada, navegador, binario sin plugin): idéntico a antes.
    expect(avisosALaVista(ambos)).toBe("2 activos");
    expect(avisosALaVista(ambos, undefined)).toBe("2 activos");
    // Con la fila a la vista: prendida suma, apagada no.
    expect(avisosALaVista(ambos, true)).toBe("3 activos");
    expect(avisosALaVista(ambos, false)).toBe("2 activos");
    expect(avisosALaVista({ inApp: false, email: false }, true)).toBe("1 activo");
    expect(avisosALaVista({ inApp: false, email: false }, false)).toBe("Apagados");
    // La preferencia push de la cuenta no es la fila: no cuenta.
    expect(avisosALaVista({ inApp: false, email: false, push: true }, false)).toBe("Apagados");
  });

  it("los gastos del banco suman solo si están prendidos y este teléfono avisa", () => {
    const dos = { inApp: true, email: true, push: true };
    expect(avisosALaVista({ ...dos, gastoNuevo: true }, true)).toBe("4 activos");
    // En el navegador, o con este teléfono apagado, no llega ninguno.
    expect(avisosALaVista({ ...dos, gastoNuevo: true })).toBe("2 activos");
    expect(avisosALaVista({ ...dos, gastoNuevo: true }, false)).toBe("2 activos");
    expect(avisosALaVista({ ...dos, gastoNuevo: false }, true)).toBe("3 activos");
    expect(avisosALaVista({ ...dos, push: false, gastoNuevo: true }, true)).toBe("3 activos");
  });

  it("la biometría se llama como en el teléfono: Face ID en iPhone, huella en Android", () => {
    expect(rotuloDeBiometria("ios")).toBe("Pedir Face ID al abrir");
    expect(rotuloDeBiometria(null)).toBe("Pedir Face ID al abrir");
    expect(rotuloDeBiometria("android")).toBe("Pedir la huella al abrir");
  });
});

describe("el guion de arranque", () => {
  /** Corre el guion con un `<html>` y dos almacenes de mentira; devuelve los atributos puestos. */
  const correr = (
    local: Record<string, string> | "roto",
    sesion: Record<string, string> | "roto" = {},
  ) => {
    const puestos: string[] = [];
    const almacen = (datos: Record<string, string> | "roto") => ({
      getItem(clave: string) {
        if (datos === "roto" || datos[clave] === "falla") throw new Error("sin almacenamiento");
        return datos[clave] ?? null;
      },
    });
    new Function("document", "localStorage", "sessionStorage", GUION_DE_PREFERENCIAS)(
      { documentElement: { setAttribute: (n: string) => puestos.push(n) } },
      almacen(local),
      almacen(sesion),
    );
    return puestos;
  };

  it("sin preferencias no pone nada", () => {
    expect(correr({})).toEqual([]);
    expect(correr({ [PREFERENCIA.reducirMovimiento]: "0" })).toEqual([]);
  });

  it("cada preferencia pone su atributo", () => {
    expect(correr({ [PREFERENCIA.reducirMovimiento]: "1" })).toEqual([ATRIBUTO.reducirMovimiento]);
    expect(correr({ [PREFERENCIA.ocultarMontos]: "1" })).toEqual([ATRIBUTO.montosOcultos]);
    expect(
      correr({ [PREFERENCIA.reducirMovimiento]: "1", [PREFERENCIA.ocultarMontos]: "1" }),
    ).toEqual([ATRIBUTO.reducirMovimiento, ATRIBUTO.montosOcultos]);
  });

  it("quien ya eligió ver los montos en esta apertura los sigue viendo", () => {
    expect(
      correr({ [PREFERENCIA.ocultarMontos]: "1" }, { [PREFERENCIA.montosALaVista]: "1" }),
    ).toEqual([]);
  });

  it("un navegador sin almacenamiento no rompe nada, y una preferencia no arrastra a la otra", () => {
    expect(correr("roto", "roto")).toEqual([]);
    // Sin almacén de sesión no se sabe si ya los vio: se respeta lo otro que sí se pudo leer.
    expect(
      correr({ [PREFERENCIA.reducirMovimiento]: "1", [PREFERENCIA.ocultarMontos]: "1" }, "roto"),
    ).toEqual([ATRIBUTO.reducirMovimiento]);
    // Y al revés: que falle la lectura de la primera no deja sin aplicar la segunda.
    expect(
      correr({ [PREFERENCIA.reducirMovimiento]: "falla", [PREFERENCIA.ocultarMontos]: "1" }),
    ).toEqual([ATRIBUTO.montosOcultos]);
  });

  it("los nombres con los que la hoja de estilos se entera", () => {
    expect(ATRIBUTO).toEqual({
      reducirMovimiento: "data-reducir-movimiento",
      montosOcultos: "data-montos-ocultos",
      reducirTransparencia: "data-reducir-transparencia",
      sistemaSinTransparencia: "data-sistema-sin-transparencia",
      sinInsignias: "data-sin-insignias",
    });
  });
});

describe("el motor no trae nada de servidor", () => {
  it("lo usan el navegador y el servidor: sin `server-only` ni importaciones", () => {
    const motor = readFileSync("src/app/(mobile)/m/lib/cuenta-v2.ts", "utf8");
    expect(motor).not.toContain("server-only");
    expect(motor).not.toMatch(/^import /m);
  });
});

describe("la pantalla y su cableado", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8");
  const pantalla = leer("src/app/(mobile)/m/components/v2/cuenta-v2.tsx");
  const ajustes = leer("src/app/(mobile)/m/components/v2/cuenta-ajustes-v2.tsx");
  const vivo = leer("src/app/(mobile)/m/mockup-v2-vivo.css");

  it("es el marcado del mockup: la cabecera, la tarjeta, las ocho secciones y cerrar sesión", () => {
    const orden = [
      // Volver con contexto (doc 22, PR 3): al padre, Hoy, si no se vino de otra pantalla.
      '<VolverV2 padre="/m" nombreDelPadre="Hoy" />',
      'className="mk-ib mk-av"',
      "{vm.nombre}",
      "{vm.plan}",
      "mk-chip mk-${vm.chip.tono}",
      "<IndiceDeCuentaV2 />",
      "<CerrarSesionV2 />",
    ].map((t) => pantalla.indexOf(t));
    expect(orden.every((i) => i > 0)).toBe(true);
    expect([...orden].sort((a, b) => a - b)).toEqual(orden);
    expect(pantalla).toContain("separacion={12}");
    // El avatar del mockup: 56 px, con la inicial en 20.
    expect(pantalla).toContain("style={{ width: 56, height: 56, fontSize: 20 }}");
    // Cuenta por secciones (M6 · paso 16 · PR 5): ni ajustes sueltos ni la puerta a la de siempre.
    expect(pantalla).not.toContain("administrar=1");
    expect(pantalla).toContain('<VolverV2 padre="/m/perfil" nombreDelPadre="Cuenta" />');
    // Ninguna clase del sistema anterior.
    expect(pantalla.match(/className="m-[a-z-]+"/g)).toBeNull();
    expect(ajustes.match(/className="m-[a-z-]+"/g)).toBeNull();
  });

  it("las filas de cada sección, con sus textos y en su orden", () => {
    const orden = [
      'nombre="Moneda principal"',
      'nombre="Apariencia"',
      'nombre="Reducir movimiento"',
      'nota="Sin animaciones ni rebotes"',
      'nombre="Reducir transparencia"',
      'nombre="Ocultar montos al abrir"',
      'nombre="Insignias en la barra"',
      "nombre={rotuloDeBiometria(candado.plataforma)}",
      "{AVISOS.map((a) => (",
      'nombre="Exportar o importar datos"',
      "Cerrar sesión",
    ].map((t) => ajustes.indexOf(t));
    expect(orden.every((i) => i > 0)).toBe(true);
    expect([...orden].sort((a, b) => a - b)).toEqual(orden);
    // El interruptor del mockup: `sw`, apagado con `off`, y dice si está prendido.
    const fila = leer("src/app/(mobile)/m/components/v2/fila-con-interruptor-v2.tsx");
    expect(fila).toContain('className={prendido ? "mk-sw" : "mk-sw mk-off"}');
    expect(fila).toContain("aria-pressed={prendido}");
    expect(ajustes).toContain('<b className="mk-tn">Cerrar sesión</b>');
    // Importar lleva a la sección de los correos del banco, no a la pantalla de siempre.
    expect(ajustes).toContain('href={rutaDeSeccion("correo-y-wallet")}');
    expect(ajustes).not.toContain("administrar=1");
  });

  it("cada ajuste usa lo que la app ya tenía, y no escribe por su cuenta", () => {
    expect(ajustes).toContain("await updateCurrencyAction(codigo)");
    expect(ajustes).toContain("await updateNotificationPrefAction(id, prendido)");
    expect(ajustes).toContain("await exportHouseholdDataAction()");
    expect(ajustes).toContain("prendido ? await enableAppLock() : await disableAppLock()");
    expect(ajustes).toContain("const { mode, setMode } = useThemeMode();");
    expect(ajustes).toContain("<CerrarSesionForm");
    expect(ajustes).not.toMatch(/supabase|createClient/);
  });

  it("un aviso se ve prendido de una vez y vuelve atrás si no se pudo guardar", () => {
    expect(ajustes).toMatch(
      /if \(!res\.ok\) \{\s+setPrendidos\(\(v\) => \(\{ \.\.\.v, \[id\]: !prendido \}\)\);/,
    );
    expect(ajustes).toMatch(
      /\} catch \{\s+setPrendidos\(\(v\) => \(\{ \.\.\.v, \[id\]: !prendido \}\)\);/,
    );
  });

  it("la biometría solo se puede tocar en la app del teléfono", () => {
    expect(ajustes).toContain("if (!isNativeApp()) return;");
    expect(ajustes).toContain("quieto={!candado.enLaApp || guardando}");
    expect(ajustes).toContain('nota={candado.enLaApp ? undefined : "En la app del teléfono"}');
  });

  it("las preferencias del teléfono se guardan en el teléfono y se aplican en `<html>`", () => {
    expect(ajustes).toMatch(
      /document\.documentElement\.toggleAttribute\(atributo, prendido\);\s+guardarEnElTelefono\(clave, prendido\);/,
    );
    expect(ajustes).toContain(
      "cambiarPreferencia(ATRIBUTO.reducirMovimiento, PREFERENCIA.reducirMovimiento, p)",
    );
    // Las insignias: el interruptor dice «prendidas»; lo guardado es haberlas apagado.
    expect(ajustes).toContain("prendido={!sinInsignias}");
    expect(ajustes).toContain(
      "cambiarPreferencia(ATRIBUTO.sinInsignias, PREFERENCIA.sinInsignias, !p)",
    );
    expect(ajustes).toContain("guardarEnElTelefono(PREFERENCIA.ocultarMontos, prendido);");
    // El guion va en el layout raíz de `/m`, y solo con el shell v2.
    const layout = leer("src/app/(mobile)/m/layout.tsx");
    expect(layout).toMatch(
      /mShellV2Enabled\(\) \? \(\s+<script dangerouslySetInnerHTML=\{\{ __html: GUION_DE_PREFERENCIAS \}\} \/>\s+\) : null/,
    );
    // La hoja de estilos: sin movimiento en todo el shell, y los montos difuminados como con el
    // ojo del mockup, solo donde está el ojo para volver a verlos.
    expect(vivo).toMatch(
      /html\[data-reducir-movimiento\] \.m-shell \*,[^{]+\{\s+animation-duration: 0\.01ms !important;\s+animation-iteration-count: 1 !important;\s+transition-duration: 0\.01ms !important;/,
    );
    expect(vivo).toMatch(
      /html\[data-montos-ocultos\] \.m-shell \.mk-app:has\(\[data-ojo-de-montos\]\) \.mk-big,\s+html\[data-montos-ocultos\] \.m-shell \.mk-app:has\(\[data-ojo-de-montos\]\) \.mk-am \{\s+filter: blur\(12px\);/,
    );
  });

  it("el ojo de la cabecera arranca como lo dejó el guion y recuerda lo que se eligió", () => {
    const ojo = leer("src/app/(mobile)/m/components/v2/ojo-de-montos.tsx");
    expect(ojo).toContain("data-ojo-de-montos");
    expect(ojo).toContain(
      "setOculto(document.documentElement.hasAttribute(ATRIBUTO.montosOcultos));",
    );
    expect(ojo).toContain("document.documentElement.removeAttribute(ATRIBUTO.montosOcultos);");
    expect(ojo).toMatch(
      /if \(siguiente\) sessionStorage\.removeItem\(PREFERENCIA\.montosALaVista\);\s+else sessionStorage\.setItem\(PREFERENCIA\.montosALaVista, "1"\);/,
    );
  });

  it("con el shell v2 la pantalla es la del mockup, y la de siempre queda detrás de su puerta", () => {
    const pagina = leer("src/app/(mobile)/m/(app)/perfil/page.tsx");
    expect(pagina).toMatch(
      /if \(mShellV2Enabled\(\) && !administrar\) \{\s+const datos = await getCuentaV2\(\);\s+return \(\s+<div className="m-scroll">\s+<CuentaV2 datos=\{datos\} \/>\s+<HomeAddLauncher \/>/,
    );
    // La carga de la pantalla de siempre no corre para la del mockup.
    expect(pagina.indexOf("mShellV2Enabled() && !administrar")).toBeLessThan(
      pagina.indexOf("const acc = await getAccountInfo();"),
    );
  });

  it("los datos salen de la cuenta de siempre", () => {
    const datos = leer("src/app/(mobile)/m/lib/cuenta-datos.ts");
    expect(datos).toContain('import "server-only";');
    expect(datos).toContain("await getAccountInfo()");
    expect(datos).toContain("await getDetalleSuscripcion(cuenta).catch(() => null)");
    expect(datos).toContain('conPlan: cuenta.planEfectivo !== "ninguno"');
    expect(datos).toContain("nombreDelPlan: PLAN_LABEL[cuenta.planEfectivo]");
    expect(datos).toContain("heredado: cuenta.heredadoDe !== null");
    expect(datos).toContain('termina: detalle?.alVencer.tipo === "termina"');
  });

  it("las filas que abren algo son botones con el ancho y el borde de una fila", () => {
    expect(vivo).toMatch(
      /\.m-shell \.mk-rows > button\.mk-row,\s+\.m-shell \.mk-rows > form > button\.mk-row \{\s+width: 100%;\s+background: none;\s+border: 0;\s+border-top: 1px solid var\(--line\);/,
    );
    expect(vivo).toMatch(
      /\.m-shell \.mk-rows > button\.mk-row:first-child,\s+\.m-shell \.mk-rows > form:first-child > button\.mk-row \{\s+border-top: 0;/,
    );
  });
});

describe("Cuenta por secciones (M6 · paso 16 · PR 5)", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8");

  it("ocho secciones, con los nombres y el orden que aprobó Memo", () => {
    expect(SECCIONES_DE_CUENTA.map((s) => s.nombre)).toEqual([
      "General",
      "Avisos",
      "Correo y Wallet",
      "Apariencia y accesibilidad",
      "Seguridad y privacidad",
      "Plan y hogar",
      "Perfil financiero e IA",
      "Ayuda y legal",
    ]);
    expect(rutaDeSeccion("correo-y-wallet")).toBe("/m/perfil/correo-y-wallet");
    expect(seccionDeCuenta("apariencia")?.nombre).toBe("Apariencia y accesibilidad");
    expect(seccionDeCuenta("plan")).toBeNull();
  });

  it("cada sección es su propia ruta, con su nombre, y sin el shell v2 vuelve a Cuenta", () => {
    for (const s of SECCIONES_DE_CUENTA) {
      const pagina = leer(`src/app/(mobile)/m/(app)/perfil/${s.id}/page.tsx`);
      expect(pagina).toContain(`<SeccionDeCuentaV2 id="${s.id}" nombre="${s.nombre}">`);
      expect(pagina).toContain("exigirShellV2();");
    }
    const datos = leer("src/app/(mobile)/m/(app)/perfil/datos-de-seccion.ts");
    expect(datos).toMatch(/if \(!mShellV2Enabled\(\)\) redirect\("\/m\/perfil"\);/);
  });

  it("cada ajuste de la pantalla de siempre vive en una sola sección", () => {
    const bloques = SECCIONES_DE_CUENTA.flatMap((s) => {
      const pagina = leer(`src/app/(mobile)/m/(app)/perfil/${s.id}/page.tsx`);
      return [...pagina.matchAll(/bloques: \[([^\]]+)\]/g)].flatMap((m) =>
        (m[1] ?? "").split(",").map((b) => b.trim().replace(/"/g, "")),
      );
    });
    expect([...bloques].sort()).toEqual(
      [
        "zona-horaria",
        "probar-correo",
        "correos-del-banco",
        "apple-wallet",
        "contrasena",
        "borrar",
        "hogar",
        "legal",
      ].sort(),
    );
    // Sin `bloques`, la pantalla de siempre muestra todo, como antes.
    const manager = leer("src/app/(mobile)/m/(app)/perfil/configuracion-manager.tsx");
    expect(manager).toContain("const todo = bloques === undefined;");
  });

  it("«Conectar mi Wallet» tiene su lugar, apagado hasta la capa nativa (doc 23)", () => {
    const pagina = leer("src/app/(mobile)/m/(app)/perfil/correo-y-wallet/page.tsx");
    expect(pagina).toContain('aria-disabled="true" data-conectar-wallet-v2');
    expect(pagina).toContain("<b>Conectar mi Wallet</b>");
    expect(pagina).toContain('<span className="mk-chip">Pronto</span>');
  });

  it("las insignias se pueden apagar: el guion lo deja en `<html>` y la barra no las pide", () => {
    const barra = leer("src/app/(mobile)/m/components/barra-inferior-movil.tsx");
    expect(barra).toContain("setApagadas(html.hasAttribute(ATRIBUTO.sinInsignias))");
    expect(barra).toContain("if (apagadas) return;");
    expect(barra).toContain("return apagadas ? null : insignias;");
  });
});
