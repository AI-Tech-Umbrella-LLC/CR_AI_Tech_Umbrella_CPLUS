/**
 * Registrar de `/m` v2 (`lib/registrar-v2`). Lo que hay que demostrar: que el teclado escribe el
 * monto como el mockup y nunca más de lo que cabe, que las fechas se dicen como se dicen, y que lo
 * que se manda a guardar es exactamente la carga de las acciones de siempre, o qué falta.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  CIFRAS_DEL_MONTO,
  DIAS_PARA_ELEGIR,
  TECLAS,
  TIPOS,
  avisoDeGuardado,
  cargaDeRegistro,
  fechasParaElegir,
  montoALaVista,
  nombreDeTecla,
  rotuloDeFecha,
  rotuloDeGuardar,
  sobresParaElegir,
  teclear,
  type EstadoDeRegistro,
} from "../../src/app/(mobile)/m/lib/registrar-v2";

const HOY = "2026-12-18";
const estado = (o: Partial<EstadoDeRegistro> = {}): EstadoDeRegistro => ({
  tipo: "gasto",
  monto: "18400",
  fecha: HOY,
  sobreId: "sobre-super",
  cuentaId: "cta-tarjeta",
  fuenteId: null,
  desdeId: null,
  haciaId: null,
  ...o,
});
const monedas = {
  principal: "CRC",
  deLaCuenta: (id: string) => (id === "cta-dolares" ? "USD" : id === "cta-tarjeta" ? "CRC" : null),
};

describe("el teclado", () => {
  it("son las doce teclas del mockup, en su orden, y borrar se anuncia con palabras", () => {
    expect([...TECLAS]).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9", "000", "0", "←"]);
    expect(nombreDeTecla("←")).toBe("Borrar");
    expect(nombreDeTecla("000")).toBe("000");
    expect(nombreDeTecla("7")).toBe("7");
  });

  it("cada tecla agrega sus cifras y la flecha borra la última", () => {
    expect(teclear("", "1")).toBe("1");
    expect(teclear("18", "4")).toBe("184");
    expect(teclear("184", "000")).toBe("184000");
    expect(teclear("18400", "←")).toBe("1840");
    expect(teclear("1", "←")).toBe("");
    expect(teclear("", "←")).toBe("");
  });

  it("no quedan ceros a la izquierda", () => {
    expect(teclear("", "0")).toBe("");
    expect(teclear("", "000")).toBe("");
    expect(teclear("0", "5")).toBe("5");
  });

  it("lo que no cabe no se escribe, ni a medias", () => {
    expect(CIFRAS_DEL_MONTO).toBe(9);
    expect(teclear("12345678", "9")).toBe("123456789");
    expect(teclear("123456789", "1")).toBe("123456789");
    // «000» sobre siete cifras serían diez: no entra ni un cero.
    expect(teclear("1234567", "000")).toBe("1234567");
    expect(teclear("123456", "000")).toBe("123456000");
  });

  it("una tecla que no es del teclado no escribe nada", () => {
    expect(teclear("12", "a")).toBe("12");
    expect(teclear("12", "1.5")).toBe("12");
    expect(teclear("12", "")).toBe("12");
  });

  it("el monto se ve con puntos de miles, y en cero si no hay nada", () => {
    expect(montoALaVista("18400")).toBe("18.400");
    expect(montoALaVista("123456789")).toBe("123.456.789");
    expect(montoALaVista("999")).toBe("999");
    expect(montoALaVista("")).toBe("0");
  });
});

describe("las fechas", () => {
  it("hoy y ayer se dicen así; lo demás, con día y mes", () => {
    expect(rotuloDeFecha(HOY, HOY)).toBe("Hoy");
    expect(rotuloDeFecha("2026-12-17", HOY)).toBe("Ayer");
    expect(rotuloDeFecha("2026-12-16", HOY)).toBe("16 dic");
    // Cruzando de mes y de año.
    expect(rotuloDeFecha("2026-12-31", "2027-01-01")).toBe("Ayer");
    expect(rotuloDeFecha("2026-12-30", "2027-01-01")).toBe("30 dic");
    // Un día que todavía no llegó no es «Hoy».
    expect(rotuloDeFecha("2026-12-19", HOY)).toBe("19 dic");
  });

  it("se ofrece una semana hacia atrás: hoy, ayer y los anteriores con su día", () => {
    expect(DIAS_PARA_ELEGIR).toBe(7);
    expect(fechasParaElegir(HOY)).toEqual([
      { iso: "2026-12-18", rotulo: "Hoy" },
      { iso: "2026-12-17", rotulo: "Ayer" },
      { iso: "2026-12-16", rotulo: "Mié 16 dic" },
      { iso: "2026-12-15", rotulo: "Mar 15 dic" },
      { iso: "2026-12-14", rotulo: "Lun 14 dic" },
      { iso: "2026-12-13", rotulo: "Dom 13 dic" },
      { iso: "2026-12-12", rotulo: "Sáb 12 dic" },
    ]);
    expect(
      fechasParaElegir("2027-01-02")
        .map((f) => f.iso)
        .slice(0, 4),
    ).toEqual(["2027-01-02", "2027-01-01", "2026-12-31", "2026-12-30"]);
  });
});

describe("los sobres para elegir", () => {
  it("son los de los frascos normales, con su grupo; los vinculados no", () => {
    expect(
      sobresParaElegir([
        {
          kind: "normal",
          name: "Comida",
          icon: "food",
          envelopes: [
            { id: "a", name: "Supermercado" },
            { id: "b", name: "Restaurantes" },
          ],
        },
        { kind: "linked", name: "Deudas", envelopes: [{ id: "d", name: "Tarjeta" }] },
        { kind: "normal", name: "Vacío", envelopes: [] },
        { kind: "normal", name: "Sin armar" },
        { kind: "normal", name: "Casa", envelopes: [{ id: "c", name: "Alquiler" }] },
      ]),
    ).toEqual([
      { id: "a", nombre: "Supermercado", grupo: "Comida", icono: "food" },
      { id: "b", nombre: "Restaurantes", grupo: "Comida", icono: "food" },
      { id: "c", nombre: "Alquiler", grupo: "Casa", icono: null },
    ]);
  });
});

describe("lo que se manda a guardar", () => {
  it("un gasto: la carga de `addTransactionAction`, en la moneda principal", () => {
    expect(cargaDeRegistro(estado(), monedas)).toEqual({
      tipo: "gasto",
      carga: {
        kind: "gasto",
        amount: 18_400,
        currency: "CRC",
        occurredOn: HOY,
        categoryId: "sobre-super",
        accountId: "cta-tarjeta",
      },
    });
    // La moneda del gasto es la principal aunque salga de una cuenta en dólares: en otra moneda
    // se registra desde «Más opciones».
    expect(cargaDeRegistro(estado({ cuentaId: "cta-dolares" }), monedas)).toMatchObject({
      carga: { currency: "CRC", accountId: "cta-dolares" },
    });
    // Sin cuenta elegida el gasto se guarda igual (la acción la admite vacía).
    expect(cargaDeRegistro(estado({ cuentaId: null }), monedas)).toMatchObject({
      carga: { accountId: null },
    });
  });

  it("un ingreso: la carga de `receivePartialIncomeAction`", () => {
    expect(
      cargaDeRegistro(
        estado({ tipo: "ingreso", fuenteId: "fuente-salario", fecha: "2026-12-15" }),
        monedas,
      ),
    ).toEqual({
      tipo: "ingreso",
      carga: { budgetItemId: "fuente-salario", amount: 18_400, date: "2026-12-15" },
    });
  });

  it("un traslado: la carga de `addTransferAction`, en la moneda de la cuenta de la que sale", () => {
    const traslado = estado({ tipo: "traslado", desdeId: "cta-dolares", haciaId: "cta-tarjeta" });
    expect(cargaDeRegistro(traslado, monedas)).toEqual({
      tipo: "traslado",
      carga: {
        fromAccountId: "cta-dolares",
        toAccountId: "cta-tarjeta",
        amount: 18_400,
        currency: "USD",
        occurredOn: HOY,
      },
    });
    // Si no se sabe la moneda de la cuenta, la principal.
    expect(cargaDeRegistro({ ...traslado, desdeId: "cta-rara" }, monedas)).toMatchObject({
      carga: { currency: "CRC" },
    });
  });

  it("sin monto no se guarda nada, sea cual sea el tipo", () => {
    for (const tipo of ["gasto", "ingreso", "traslado"] as const)
      for (const monto of ["", "0"])
        expect(cargaDeRegistro(estado({ tipo, monto }), monedas)).toEqual({
          falta: "Escribí el monto",
        });
  });

  it("dice qué falta: el sobre, la fuente o las cuentas", () => {
    expect(cargaDeRegistro(estado({ sobreId: null }), monedas)).toEqual({
      falta: "Elegí un sobre",
    });
    expect(cargaDeRegistro(estado({ tipo: "ingreso" }), monedas)).toEqual({
      falta: "Elegí de dónde viene",
    });
    const t = estado({ tipo: "traslado" });
    expect(cargaDeRegistro(t, monedas)).toEqual({ falta: "Elegí de qué cuenta sale" });
    expect(cargaDeRegistro({ ...t, desdeId: "a" }, monedas)).toEqual({
      falta: "Elegí a qué cuenta va",
    });
    expect(cargaDeRegistro({ ...t, desdeId: "a", haciaId: "a" }, monedas)).toEqual({
      falta: "Elegí dos cuentas distintas",
    });
  });

  it("lo que es de otro tipo no viaja: un gasto no lleva fuente ni cuentas de traslado", () => {
    const r = cargaDeRegistro(
      estado({ fuenteId: "fuente-salario", desdeId: "a", haciaId: "b" }),
      monedas,
    );
    expect(JSON.stringify(r)).not.toMatch(/fuente-salario|fromAccountId|budgetItemId/);
  });
});

describe("los textos", () => {
  it("los tres tipos del mockup, el botón y el aviso de cada uno", () => {
    expect(TIPOS.map((t) => [t.id, t.nombre])).toEqual([
      ["gasto", "Gasto"],
      ["ingreso", "Ingreso"],
      ["traslado", "Traslado"],
    ]);
    expect(TIPOS.map((t) => rotuloDeGuardar(t.id))).toEqual([
      "Guardar gasto",
      "Guardar ingreso",
      "Guardar traslado",
    ]);
    expect(TIPOS.map((t) => avisoDeGuardado(t.id))).toEqual([
      "Gasto registrado",
      "Ingreso registrado",
      "Traslado registrado",
    ]);
  });
});

describe("el motor no trae nada de servidor", () => {
  it("lo usa el navegador: sin `server-only` ni importaciones", () => {
    const motor = readFileSync("src/app/(mobile)/m/lib/registrar-v2.ts", "utf8");
    expect(motor).not.toContain("server-only");
    expect(motor).not.toMatch(/^import /m);
  });
});

describe("la hoja y su cableado", () => {
  const leer = (ruta: string) => readFileSync(ruta, "utf8");
  const hoja = leer("src/app/(mobile)/m/components/v2/registrar-v2.tsx");
  const boton = leer("src/app/(mobile)/m/components/v2/boton-registrar-v2.tsx");
  const vivo = leer("src/app/(mobile)/m/mockup-v2-vivo.css");

  it("es el marcado del mockup: sus clases, sus textos y su orden", () => {
    // De arriba abajo, como `Registrar.dc.html`: tipos, monto, píldoras, escanear y dictar,
    // teclado y guardar.
    const orden = [
      'aria-label="Tipo de movimiento"',
      'className="mk-big mk-c"',
      "data-pildoras",
      'className="mk-g2"',
      "Escanear recibo",
      "Dictar",
      'className="mk-kp"',
      "rotuloDeGuardar(e.tipo)",
      'className="mk-lk mkv-mas"',
    ].map((t) => hoja.indexOf(t));
    expect(orden.every((i) => i > 0)).toBe(true);
    expect([...orden].sort((a, b) => a - b)).toEqual(orden);
    expect(hoja).toContain('titulo="Registrar un movimiento"');
    expect(hoja).toContain('"mk-pl mk-on"');
    expect(hoja).toContain('className="mk-btn mk-sec"');
    // Ninguna clase del sistema anterior dentro de la hoja.
    expect(hoja.match(/className="m-[a-z-]+"/g)).toBeNull();
    // Y trae sus estilos con ella: puede abrirse sobre una pantalla que todavía no es del mockup.
    expect(hoja).toContain('import "../../mockup-v2.css";');
    expect(hoja).toContain('import "../../mockup-v2-vivo.css";');
  });

  it("el «+» es el botón de siempre, con su nombre, y las teclas y los grupos tienen nombre", () => {
    expect(boton).toContain('import { Fab } from "../form-kit/fab";');
    expect(boton).toMatch(/<Fab\s+label="Registrar movimiento"/);
    expect(hoja).toContain('aria-label="Teclado del monto"');
    expect(hoja).toContain("aria-label={nombreDeTecla(t)}");
    expect(hoja).toContain("aria-pressed={t.id === e.tipo}");
    expect(hoja).toContain('aria-live="polite"');
  });

  it("guarda con las acciones de siempre y no escribe por su cuenta", () => {
    expect(hoja).toContain('from "@/modules/financial-base/api/v2-actions"');
    for (const accion of ["addTransactionAction", "receivePartialIncomeAction"])
      expect(hoja).toContain(`await sinRepetir(${accion}, r.carga)`);
    expect(hoja).toContain("await addTransferAction(r.carga)");
    expect(hoja).toContain("cargaDeRegistro(e,");
    expect(hoja).not.toMatch(/supabase|createClient|\.insert\(/);
    // Tras guardar: el aviso, la hoja cerrada y la pantalla de atrás al día.
    expect(hoja).toMatch(
      /avisar\(queda \?\? avisoDeGuardado\(r\.tipo\)\);\s+cerrar\(\);\s+router\.refresh\(\);/,
    );
    // Tras un gasto dice cuánto queda en el sobre, con el texto del formulario de siempre.
    expect(hoja).toContain("sobreRemainingText(");
  });

  it("lo que falta se avisa y no se manda nada", () => {
    expect(hoja).toMatch(/if \("falta" in r\) \{\s+avisar\(r\.falta, "mal"\);\s+return;/);
    expect(hoja).toContain("if (guardando) return;");
    expect(hoja).toContain("disabled={guardando}");
  });

  it("cada píldora abre su elección, y con una abierta Escape no cierra la hoja entera", () => {
    for (const que of ["sobre", "fecha", "cuenta", "fuente", "desde", "hacia"])
      expect(hoja).toMatch(new RegExp(`pildora\\(\\s*"${que}"`));
    expect(hoja).toContain("data-pildora={que}");
    expect(hoja).toContain("alCerrar={() => (eligiendo ? undefined : cerrar())}");
    expect(hoja).toContain("alCerrar={() => setEligiendo(null)}");
    expect(hoja).toContain("fechasParaElegir(hoy())");
  });

  it("escanear lleva la foto al Asesor, y dictar abre el Asesor con el campo listo", () => {
    expect(hoja).toMatch(
      /dejarReciboPendiente\(archivo\);\s+cerrar\(\);\s+router\.push\("\/m\/asesor"\);/,
    );
    expect(hoja).toContain('href="/m/asesor?dictar=1"');
    const pagina = leer("src/app/(mobile)/m/(app)/asesor/page.tsx");
    expect(pagina).toContain("dictar");
    const asesor = leer("src/app/(mobile)/m/components/v2/asesor-v2.tsx");
    expect(asesor).toContain("autoFocus={alCampo}");
    const hilo = leer("src/components/ai/assistant-conversation.tsx");
    expect(hilo).toContain("tomarReciboPendiente()");
    // La foto se lee cuando el hilo ya cargó: si no, la tarjeta se pisaría con el historial.
    expect(hilo).toMatch(/if \(!hiloListo \|\| !scanner\) return;/);
    // En el compositor del mockup no hay cámara: escanear vive en Registrar.
    expect(vivo).toMatch(/\.m-shell \.mk-cmp \.mkv-cam \{\s+display: none;/);
  });

  it("la foto pendiente se entrega una sola vez", async () => {
    const { dejarReciboPendiente, tomarReciboPendiente } =
      await import("../../src/components/ai/recibo-pendiente");
    expect(tomarReciboPendiente()).toBeNull();
    const foto = new File(["x"], "recibo.jpg", { type: "image/jpeg" });
    dejarReciboPendiente(foto);
    expect(tomarReciboPendiente()).toBe(foto);
    expect(tomarReciboPendiente()).toBeNull();
  });

  it("«Más opciones» cierra la hoja y abre el menú de siempre; con el shell apagado, nada cambia", () => {
    expect(hoja).toMatch(/cerrar\(\);\s+alPedirMasOpciones\(\);/);
    const lanzador = leer("src/app/(mobile)/m/components/home-add-launcher.tsx");
    expect(lanzador).toMatch(
      /mShellV2Enabled\(\) \? \(\s+<BotonRegistrarV2 alPedirMasOpciones=\{\(\) => setMenuOpen\(true\)\} \/>\s+\) : \(\s+<Fab onClick=\{\(\) => setMenuOpen\(true\)\} label="Registrar movimiento" \/>/,
    );
    // Va en el relleno del pie de la hoja, para que la hoja mida lo del mockup y no se desplace.
    expect(vivo).toMatch(/\.m-shell \.mkv-mas \{[^}]*position: absolute;/);
    expect(vivo).toMatch(/\.m-shell \.mkv-mas::after \{\s+inset: -6px -8px;/);
  });

  it("la hoja va en su propio trozo: no le pesa al arranque de las pantallas", () => {
    // El «+» está en todas las pantallas: solo trae React y el botón; la hoja llega aparte.
    expect(boton).toMatch(
      /dynamic\(\(\) => import\("\.\/registrar-v2"\)\.then\(\(m\) => m\.RegistrarV2\), \{\s+ssr: false,/,
    );
    expect(boton).toContain('import type { DatosDeRegistrar } from "./registrar-v2";');
    // React, `next/dynamic`, el botón, el tipo de la hoja y el nombre del evento con que la pide
    // la paleta «Buscar o ir a…» (un módulo de dos constantes, doc 22).
    expect(boton.match(/^import .* from "(.+)";$/gm)).toHaveLength(5);
    expect(boton).toContain('import { EVENTO_REGISTRAR } from "../../lib/eventos-v2";');
    const lanzador = leer("src/app/(mobile)/m/components/home-add-launcher.tsx");
    expect(lanzador).not.toContain('from "./v2/registrar-v2"');
    // Se trae sola con la pantalla ya a la vista, y también al primer toque si llega antes.
    expect(boton).toMatch(/window\.setTimeout\(\(\) => setTraida\(true\), ESPERA_PARA_TRAER_MS\)/);
    expect(boton).toMatch(/setTraida\(true\);\s+setVez\(\(v\) => v \+ 1\);\s+setAbierta\(true\);/);
    // Nace cerrada y abre en el cuadro siguiente, para subir con su resorte también esa vez.
    expect(hoja).toContain("requestAnimationFrame(() => setLista(true))");
    expect(hoja).toContain("abierta={abierta && lista}");
  });

  it("cada vez que se abre arranca en cero, en hoy y sin sobre, y pide los datos una sola vez", () => {
    // El sobre de la vez anterior no queda puesto: un gasto caería ahí sin que nadie lo eligiera.
    expect(hoja).toMatch(
      /if \(vez !== vezVista\) \{\s+setVezVista\(vez\);\s+setE\(\(v\) => \(\{\s+\.\.\.v,\s+monto: "",\s+fecha: hoy\(\),\s+sobreId: null,\s+fuenteId: null,\s+haciaId: null,\s+\}\)\);/,
    );
    expect(hoja).toContain("if (!abierta || datos || pidiendo.current) return;");
    // Si la carga falla, no se reintenta en cada pintada: recién al volver a abrir.
    expect(hoja).toMatch(
      /const cerrar = \(\) => \{\s+setEligiendo\(null\);\s+if \(!datos\) pidiendo\.current = false;\s+alCerrar\(\);/,
    );
  });

  it("cada píldora dice qué dato es, y sin elegir dice qué hacer", () => {
    expect(hoja).toContain("{NOMBRE_DEL_DATO[que]}");
    expect(hoja).toContain('sobre?.nombre ?? "Elegí el sobre"');
    expect(hoja).toContain('fuente?.nombre ?? "Elegí la fuente"');
  });

  it("la hoja de siempre acepta un encabezado y no pierde el foco al redibujarse", () => {
    const hojaV2 = leer("src/app/(mobile)/m/components/v2/hoja-v2.tsx");
    expect(hojaV2).toContain("encabezado");
    // El efecto depende solo de si está abierta: quien la cierra vive en una referencia.
    expect(hojaV2).toMatch(/\}, \[abierta\]\);/);
    expect(hojaV2).toContain("aria-hidden={abierta ? undefined : true}");
  });
});
