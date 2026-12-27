/**
 * Flujo · Transacciones de `/m` v2 (`lib/flujo-transacciones-v2`). Lo que hay que demostrar: que
 * cada renglón dice lo que el mockup dice, que el neto de un día es el de lo que se ve, que el
 * buscador encuentra por comercio, por sobre y por monto, y que solo se ofrece borrar o cambiar de
 * sobre lo que se puede borrar o cambiar acá.
 */
import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";

import {
  cargaDeLaEdicion,
  huboCambios,
  montoEscrito,
} from "../../src/app/(mobile)/m/lib/edicion-de-movimiento";
import {
  confirmacionDeBorrado,
  diasALaVista,
  direccionConBusqueda,
  enMedioDeFrase,
  filtroDeLaDireccion,
  flujoTransaccionesV2,
  glifoDelMovimiento,
  pasaElFiltro,
  rotuloDelDia,
  sinAcentos,
  sinCoincidencias,
  type MovimientoDeEntrada,
} from "../../src/app/(mobile)/m/lib/flujo-transacciones-v2";

const leer = (ruta: string) => readFileSync(ruta, "utf8");
const fmt = (n: number, moneda = "CRC") =>
  `${moneda === "USD" ? "$" : "₡"}${Math.round(n).toLocaleString("de-DE")}`;

const mov = (o: Partial<MovimientoDeEntrada> & { id: string }): MovimientoDeEntrada => ({
  fecha: "2026-12-18",
  tipo: "gasto",
  efecto: "out",
  comercio: null,
  nota: null,
  sobreId: "s",
  sobre: "Supermercado",
  icono: "food",
  cuenta: "tarjeta",
  monto: 1_000,
  moneda: "CRC",
  enMonedaPrincipal: o.monto ?? 1_000,
  vinculo: "none",
  ...o,
});

/** Los seis movimientos del mockup. */
const DEL_MOCKUP: MovimientoDeEntrada[] = [
  mov({ id: "1", comercio: "Compra de la semana", monto: 18_400 }),
  mov({
    id: "2",
    comercio: "Almuerzo",
    sobreId: "r",
    sobre: "Restaurantes",
    cuenta: "efectivo",
    monto: 5_300,
  }),
  mov({
    id: "3",
    fecha: "2026-12-17",
    tipo: "ingreso",
    efecto: "in",
    comercio: "Pago de cliente",
    sobreId: "ti",
    sobre: "Trabajo independiente",
    icono: null,
    cuenta: "banco",
    monto: 180_000,
  }),
  mov({
    id: "4",
    fecha: "2026-12-17",
    comercio: "Gasolina",
    sobreId: "t",
    sobre: "Transporte",
    icono: "car",
    monto: 14_000,
  }),
  mov({
    id: "5",
    fecha: "2026-12-17",
    comercio: "Compra con tarjeta",
    sobreId: null,
    sobre: null,
    icono: null,
    monto: 4_500,
  }),
  mov({
    id: "6",
    fecha: "2026-12-17",
    comercio: "Farmacia",
    sobreId: "sa",
    sobre: "Salud",
    icono: "heart",
    monto: 7_200,
  }),
];

const armar = (movimientos = DEL_MOCKUP, o: { enCurso?: boolean; hoyISO?: string } = {}) =>
  flujoTransaccionesV2(
    { enCurso: true, hoyISO: "2026-12-18", diasDelMes: 31, movimientos, ...o },
    fmt,
  );
type Criterio = Parameters<typeof diasALaVista>[1];
const TODO: Criterio = { filtro: "todo", texto: "" };
const ver = (vm: ReturnType<typeof armar>, criterio: Criterio = TODO) =>
  diasALaVista(vm.dias, criterio, (n) => fmt(n));

describe("flujoTransaccionesV2 · los renglones del mockup", () => {
  const vm = armar();
  const filas = vm.dias.flatMap((d) => d.filas);
  const fila = (id: string) => filas.find((f) => f.id === id)!;

  it("la cabecera cuenta el día del mes; un mes cerrado lo dice", () => {
    expect(vm.ojo).toBe("Día 18 de 31");
    expect(armar(DEL_MOCKUP, { enCurso: false }).ojo).toBe("Mes cerrado");
  });

  it("agrupa por día, del más reciente al más viejo, y rotula hoy como hoy", () => {
    expect(vm.dias.map((d) => d.fecha)).toEqual(["2026-12-18", "2026-12-17"]);
    // El 18 de diciembre de 2026 es viernes (el mockup dice «jue»: su calendario es de adorno).
    expect(vm.dias.map((d) => d.rotulo)).toEqual(["Hoy · vie 18", "Jue 17"]);
    expect(vm.dias[1]!.filas.map((f) => f.id)).toEqual(["3", "4", "5", "6"]);
  });

  it("un gasto dice su sobre y de dónde salió, con el signo de lo que sale", () => {
    expect(fila("1")).toMatchObject({
      titulo: "Compra de la semana",
      detalle: "Supermercado · tarjeta",
      monto: "−₡18.400",
      entra: false,
      glifo: "carrito",
      gestionable: true,
      sinSobre: false,
      valor: -18_400,
    });
    expect(fila("2")).toMatchObject({ detalle: "Restaurantes · efectivo", glifo: "cubiertos" });
    expect(fila("4")).toMatchObject({ detalle: "Transporte · tarjeta", glifo: "auto" });
    expect(fila("6")).toMatchObject({ detalle: "Salud · tarjeta", glifo: "corazon" });
  });

  it("un ingreso va en positivo, en verde, y dice de qué es en minúscula", () => {
    expect(fila("3")).toMatchObject({
      detalle: "Ingreso · trabajo independiente",
      monto: "+₡180.000",
      entra: true,
      glifo: "ingreso",
      tipo: "ingreso",
      valor: 180_000,
    });
  });

  it("uno sin sobre lo dice, avisa y se cuenta en la píldora", () => {
    expect(fila("5")).toMatchObject({
      detalle: "Sin sobre · tocá para asignar",
      glifo: "pregunta",
      sinSobre: true,
      gestionable: true,
    });
    expect(vm.filtros).toEqual([
      { id: "todo", etiqueta: "Todo" },
      { id: "gastos", etiqueta: "Gastos" },
      { id: "ingresos", etiqueta: "Ingresos" },
      { id: "sin_sobre", etiqueta: "Sin sobre · 1" },
    ]);
  });

  it("si todo tiene sobre, la píldora «Sin sobre» no está", () => {
    const todos = armar(DEL_MOCKUP.filter((m) => m.id !== "5"));
    expect(todos.filtros.map((f) => f.id)).toEqual(["todo", "gastos", "ingresos"]);
  });

  it("el neto de cada día es el del mockup", () => {
    expect(ver(vm).map((d) => d.neto)).toEqual(["−₡23.700", "+₡154.300"]);
  });
});

describe("flujoTransaccionesV2 · lo que no es un gasto o un ingreso suelto", () => {
  it("un pago de deuda o un aporte a una meta no se borra ni se cambia de sobre acá", () => {
    const vm = armar([
      mov({ id: "d", vinculo: "debt", sobre: "Deudas", icono: "debt" }),
      mov({ id: "g", vinculo: "goal", sobre: "Ahorro", icono: "savings" }),
      mov({ id: "h", vinculo: "holding", sobre: "Inversiones", icono: "invest" }),
    ]);
    const [d, g, h] = vm.dias[0]!.filas;
    expect([d!.gestionable, g!.gestionable, h!.gestionable]).toEqual([false, false, false]);
    expect([d!.glifo, g!.glifo, h!.glifo]).toEqual(["gasto", "meta", "inversion"]);
  });

  it("una transferencia no lleva signo, no suma al neto y no pide sobre", () => {
    const vm = armar([
      mov({
        id: "t",
        tipo: "transferencia",
        efecto: "neutral",
        comercio: "Banco → Efectivo",
        sobreId: null,
        sobre: null,
        monto: 50_000,
      }),
      mov({ id: "a", tipo: "ajuste", efecto: "neutral", sobreId: null, sobre: null, monto: 900 }),
    ]);
    const [t, a] = vm.dias[0]!.filas;
    expect(t).toMatchObject({
      titulo: "Banco → Efectivo",
      detalle: "Entre cuentas",
      monto: "₡50.000",
      glifo: "traslado",
      sinSobre: false,
      gestionable: false,
      tipo: "otro",
      valor: 0,
    });
    expect(a).toMatchObject({ titulo: "Movimiento", detalle: "Ajuste de saldo", valor: 0 });
    expect(vm.filtros.some((f) => f.id === "sin_sobre")).toBe(false);
    expect(ver(vm)[0]!.neto).toBe("₡0");
  });

  it("el gasto de un frasco de meta no toca la liquidez: sin signo y fuera del neto", () => {
    const vm = armar([mov({ id: "j", efecto: "neutral", vinculo: "goal", monto: 30_000 })]);
    expect(vm.dias[0]!.filas[0]).toMatchObject({ monto: "₡30.000", valor: 0 });
  });

  it("un movimiento en otra moneda se escribe en la suya y suma al neto en la de la cuenta", () => {
    const vm = armar([
      mov({ id: "u", monto: 20, moneda: "USD", enMonedaPrincipal: 10_400 }),
      mov({ id: "c", monto: 1_600 }),
    ]);
    expect(vm.dias[0]!.filas[0]).toMatchObject({ monto: "−$20", valor: -10_400, cifras: "20" });
    expect(ver(vm)[0]!.neto).toBe("−₡12.000");
  });

  it("el título cae del comercio a la nota, al sobre y al tipo", () => {
    const titulos = armar([
      mov({ id: "1", comercio: "  ", nota: "Regalo de Ana" }),
      mov({ id: "2" }),
      mov({ id: "3", sobreId: null, sobre: null }),
      mov({ id: "4", tipo: "ingreso", efecto: "in", sobreId: null, sobre: null }),
    ]).dias[0]!.filas.map((f) => f.titulo);
    expect(titulos).toEqual(["Regalo de Ana", "Supermercado", "Gasto", "Ingreso"]);
    // Con comercio y nota, manda el comercio; la nota igual se puede buscar.
    const conLosDos = armar([mov({ id: "5", comercio: "Walmart", nota: "Cumpleaños de Ana" })]);
    expect(conLosDos.dias[0]!.filas[0]!.titulo).toBe("Walmart");
    expect(
      diasALaVista(conLosDos.dias, { filtro: "todo", texto: "cumpleanos" }, (n) => fmt(n)).length,
    ).toBe(1);
  });

  it("un ingreso en otra moneda suma al neto lo que vale en la de la cuenta", () => {
    const vm = armar([
      mov({
        id: "u",
        tipo: "ingreso",
        efecto: "in",
        monto: 100,
        moneda: "USD",
        enMonedaPrincipal: 52_000,
      }),
    ]);
    expect(vm.dias[0]!.filas[0]).toMatchObject({ monto: "+$100", valor: 52_000 });
    expect(ver(vm)[0]!.neto).toBe("+₡52.000");
  });

  it("la cuenta de banco se dice «cuenta»; una sin tipo conocido no se dice", () => {
    const detalles = armar([
      mov({ id: "1", cuenta: "banco" }),
      mov({ id: "2", cuenta: "otro" }),
      mov({ id: "3", cuenta: null }),
    ]).dias[0]!.filas.map((f) => f.detalle);
    expect(detalles).toEqual(["Supermercado · cuenta", "Supermercado", "Supermercado"]);
  });

  it("un mes sin movimientos lo dice, distinto si está en curso o cerrado", () => {
    expect(armar([]).vacio?.titulo).toBe("Todavía no hay movimientos este mes");
    expect(armar([], { enCurso: false }).vacio?.titulo).toBe("Ese mes no tuvo movimientos");
    expect(armar().vacio).toBeNull();
  });
});

describe("el buscador y las píldoras", () => {
  const vm = armar();
  const ids = (criterio: Criterio) => ver(vm, criterio).flatMap((d) => d.filas.map((f) => f.id));

  it("las píldoras dejan solo los gastos, solo los ingresos o solo lo sin sobre", () => {
    expect(ids({ filtro: "gastos", texto: "" })).toEqual(["1", "2", "4", "5", "6"]);
    expect(ids({ filtro: "ingresos", texto: "" })).toEqual(["3"]);
    expect(ids({ filtro: "sin_sobre", texto: "" })).toEqual(["5"]);
  });

  it("el neto de un día filtrado es el de lo que se ve, y un día vacío no aparece", () => {
    const gastos = ver(vm, { filtro: "gastos", texto: "" });
    expect(gastos.map((d) => d.neto)).toEqual(["−₡23.700", "−₡25.700"]);
    const ingresos = ver(vm, { filtro: "ingresos", texto: "" });
    expect(ingresos.map((d) => [d.fecha, d.neto])).toEqual([["2026-12-17", "+₡180.000"]]);
  });

  it("busca por comercio, por sobre y sin importar acentos ni mayúsculas", () => {
    expect(ids({ filtro: "todo", texto: "FARMA" })).toEqual(["6"]);
    expect(ids({ filtro: "todo", texto: "transporte" })).toEqual(["4"]);
    expect(
      diasALaVista(
        armar([mov({ id: "x", comercio: "Panadería Ñandú" })]).dias,
        { filtro: "todo", texto: "panaderia" },
        fmt,
      ).length,
    ).toBe(1);
  });

  it("busca por monto, escrito con punto, con símbolo o corrido", () => {
    for (const texto of ["18.400", "₡18400", "18,400", "184"])
      expect(ids({ filtro: "todo", texto })).toEqual(["1"]);
    expect(ids({ filtro: "todo", texto: "999" })).toEqual([]);
    // Una palabra con letras no es un monto: «semana4» no encuentra los ₡18.400 ni nada.
    expect(ids({ filtro: "todo", texto: "semana4" })).toEqual([]);
  });

  it("con varias palabras, tienen que estar todas", () => {
    expect(ids({ filtro: "todo", texto: "compra tarjeta" })).toEqual(["1", "5"]);
    expect(ids({ filtro: "todo", texto: "compra semana" })).toEqual(["1"]);
    expect(ids({ filtro: "todo", texto: "compra 4500" })).toEqual(["5"]);
    expect(ids({ filtro: "gastos", texto: "pago" })).toEqual([]);
  });

  it("un texto en blanco no filtra", () => {
    expect(pasaElFiltro(vm.dias[0]!.filas[0]!, { filtro: "todo", texto: "   " })).toBe(true);
  });

  it("dice por qué no hay nada a la vista", () => {
    expect(sinCoincidencias({ filtro: "gastos", texto: " uber " })).toBe(
      "Nada coincide con «uber».",
    );
    expect(sinCoincidencias({ filtro: "gastos", texto: "" })).toBe("No hay gastos en este mes.");
    expect(sinCoincidencias({ filtro: "ingresos", texto: "" })).toBe(
      "No hay ingresos en este mes.",
    );
    expect(sinCoincidencias({ filtro: "sin_sobre", texto: "" })).toBe(
      "Todos los movimientos tienen sobre.",
    );
    expect(sinCoincidencias(TODO)).toBe("No hay movimientos en este mes.");
  });
});

describe("las piezas sueltas", () => {
  it("rotuloDelDia: hoy es «Hoy · …»; otro día, el día de la semana con mayúscula", () => {
    expect(rotuloDelDia("2026-12-13", "2026-12-18")).toBe("Dom 13");
    expect(rotuloDelDia("2026-12-16", "2026-12-18")).toBe("Mié 16");
    expect(rotuloDelDia("2026-12-05", "2026-12-05")).toBe("Hoy · sáb 5");
  });

  it("enMedioDeFrase baja la inicial de una palabra común y respeta siglas y nombres", () => {
    expect(enMedioDeFrase("Trabajo independiente")).toBe("trabajo independiente");
    expect(enMedioDeFrase("BAC salario")).toBe("BAC salario");
    expect(enMedioDeFrase("PayPal")).toBe("PayPal");
    expect(enMedioDeFrase("A")).toBe("A");
  });

  it("sinAcentos quita tildes y mayúsculas, y deja la eñe como ene", () => {
    expect(sinAcentos("Niñez ÁÉÍÓÚ")).toBe("ninez aeiou");
  });

  it("glifoDelMovimiento: primero lo que el movimiento es, después el nombre, después el frasco", () => {
    const g = (o: Partial<Parameters<typeof glifoDelMovimiento>[0]>) =>
      glifoDelMovimiento({
        tipo: "gasto",
        sinSobre: false,
        vinculo: "none",
        sobre: null,
        icono: null,
        ...o,
      });
    expect(g({ sinSobre: true, sobre: "Supermercado" })).toBe("pregunta");
    expect(g({ tipo: "ingreso", sobre: "Alquiler" })).toBe("ingreso");
    expect(g({ tipo: "transferencia" })).toBe("traslado");
    expect(g({ vinculo: "goal", sobre: "Casa propia" })).toBe("meta");
    // El nombre manda sobre el frasco: restaurante y supermercado comparten «food».
    expect(g({ sobre: "Cafés y restaurantes", icono: "food" })).toBe("cubiertos");
    expect(g({ sobre: "Feria del agricultor", icono: "food" })).toBe("carrito");
    expect(g({ sobre: "Alquiler", icono: null })).toBe("casa");
    expect(g({ sobre: "Mascotas", icono: "home" })).toBe("casa");
    expect(g({ sobre: "Mascotas", icono: "car" })).toBe("auto");
    expect(g({ sobre: "Mascotas", icono: "heart" })).toBe("corazon");
    expect(g({ sobre: "Mascotas", icono: "sparkles" })).toBe("gasto");
    expect(g({ sobre: "Autobús" })).toBe("auto");
    // «bus» es palabra entera: «Busto» no es un transporte.
    expect(g({ sobre: "Busto de bronce" })).toBe("gasto");
  });

  it("antes de borrar dice qué se borra y que no tiene vuelta", () => {
    expect(confirmacionDeBorrado({ titulo: "Almuerzo", monto: "−₡5.300" })).toBe(
      "Almuerzo · −₡5.300. No se puede deshacer.",
    );
  });
});

describe("la pantalla y su cableado", () => {
  const marco = leer("src/app/(mobile)/m/components/v2/flujo-transacciones-v2.tsx");
  // La lista y su renglón, que vive aparte (lo comparte la vitrina de movimiento): se leen juntos.
  const lista =
    leer("src/app/(mobile)/m/components/v2/lista-de-movimientos-v2.tsx") +
    leer("src/app/(mobile)/m/components/v2/renglon-que-se-desliza-v2.tsx");
  const hoja = leer("src/app/(mobile)/m/components/v2/hoja-v2.tsx");
  const pagina = leer("src/app/(mobile)/m/(app)/transacciones/page.tsx");
  const datos = leer("src/app/(mobile)/m/lib/flujo-transacciones-datos.ts");
  const motor = leer("src/app/(mobile)/m/lib/flujo-transacciones-v2.ts");
  const vivo = leer("src/app/(mobile)/m/mockup-v2-vivo.css");

  it("toda clase es del mockup portado (`mk-`) o de su hoja de diferencias (`mkv-`)", () => {
    for (const fuente of [marco, lista, hoja]) {
      expect(fuente).not.toMatch(/className="(?!mkv?-)/);
      expect(fuente).not.toMatch(/className=\{[^}]*"(?!mkv?-)[a-z]/);
    }
    expect(marco).not.toContain('"use client"');
  });

  it("los textos fijos del mockup están, tal cual", () => {
    for (const texto of ["Buscar movimientos", "Buscar comercio, sobre o monto", "Sobre", "Borrar"])
      expect(lista).toContain(texto);
    expect(motor).toContain("Sin sobre · tocá para asignar");
  });

  it("el renglón corrido usa los valores del mockup: 144 px, 72 por botón y su sombra", () => {
    expect(lista).toContain("const CORRIDA = 144;");
    expect(vivo).toContain("transform: translateX(-144px);");
    expect(vivo).toMatch(/\.mkv-acciones button \{\s*width: 72px;/);
    expect(vivo).toContain("box-shadow: 8px 0 16px -10px rgba(20, 18, 14, 0.35);");
  });

  it("lo que se desliza también se alcanza sin deslizar, y cerrado no existe para el teclado", () => {
    // El toque abre la hoja del movimiento (o la de sobres, si le falta): ahí están las mismas
    // acciones del deslizado, al alcance del teclado.
    expect(lista).toContain('aria-haspopup="dialog"');
    expect(lista).toMatch(
      /if \(abierta\) alAbrir\(false\);\s+else if \(fila\.sinSobre\) alPedirSobre\(\);\s+else alPedirEditar\(\);/,
    );
    expect(lista).toContain("inert={!abierta && corrido === null}");
    expect(hoja).toContain("inert={!abierta}");
    // Cerrada sigue en el documento (para subir con el resorte): sin esto contaba como un diálogo.
    expect(hoja).toContain("aria-hidden={abierta ? undefined : true}");
    expect(hoja).toContain('role="dialog"');
    expect(hoja).toContain('e.key === "Escape"');
  });

  it("borrar pasa por una confirmación; asignar usa la acción de siempre", () => {
    expect(lista).toContain("confirmacionDeBorrado(paraBorrar)");
    expect(lista).toContain("removeTransactionAction(paraBorrar.id)");
    expect(lista).toContain("assignCategoryAction({");
    // El botón «Borrar» del renglón solo abre la hoja: no borra.
    expect(lista).toMatch(/className="mkv-borrar" onClick=\{alPedirBorrar\}/);
  });

  it("con la bandera apagada la página es la de siempre; lo demás sigue a un toque", () => {
    expect(pagina).toMatch(/if \(mShellV2Enabled\(\) && !sp\.administrar\) \{/);
    expect(pagina).toContain("<MobileTxnList");
    expect(pagina).toContain("<RevisionInbox");
    expect(marco).toContain("Administrar movimientos");
    // Lo que llegó solo ya no es una píldora al final: va de primero en la lista.
    expect(marco).not.toContain("Por revisar");
    expect(lista.indexOf("<PagosV2")).toBeLessThan(lista.indexOf("{visibles.map((dia)"));
    // Llevar a la pantalla anterior avisa que está cargando, en el toque y en el esqueleto.
    expect(marco).toContain("<EnlaceConCargaV2 href={hrefAdministrar}>");
    expect(pagina).toContain("fallback={<MobileAppLoading />}");
    expect(datos).toContain("?administrar=1");
  });

  it("los datos se componen de lo que ya calcula la app; nada se decide de nuevo", () => {
    for (const servicio of [
      "describeMoneyFlow(t).effect",
      "sobresAsignables(vista)",
      "leerPagosPorRevisar()",
      "convertCurrency(",
    ])
      expect(datos).toContain(servicio);
    expect(leer("src/app/(mobile)/m/lib/pagos-por-revisar-datos.ts")).toContain(
      "selectableSobresByFrasco(",
    );
    expect(datos).not.toMatch(/\.from\("/);
    // Rutas directas: un barrel con gráficos le sumaría peso al teléfono.
    expect(datos).not.toMatch(/from "@\/modules\/[a-z-]+"/);
    expect(lista).not.toMatch(/from "@\/modules\/[a-z-]+"/);
    // El motor lo usa también el navegador: no puede traer nada de servidor.
    expect(motor).not.toMatch(/server-only|@\/modules|@\/lib/);
  });
});

describe("la hoja del movimiento: corregirlo sin ir a la pantalla anterior", () => {
  const filas = armar([
    mov({
      id: "g",
      comercio: "Compra",
      nota: "semana",
      cuentaId: "c1",
      origen: "scanned",
      monto: 18_400,
    }),
    mov({ id: "p", vinculo: "debt", comercio: "Pago tarjeta", monto: 50_000 }),
    mov({ id: "t", tipo: "transferencia", efecto: "neutral", sobreId: null, sobre: null }),
  ]).dias.flatMap((d) => d.filas);
  const fila = (id: string) => filas.find((f) => f.id === id)!;
  const e = fila("g").edicion!;
  const sin = {
    monto: "18400",
    fecha: "2026-12-18",
    comercio: "Compra",
    nota: "semana",
    cuentaId: "c1",
  };

  it("solo lo gestionable trae qué se puede corregir, tal como está guardado", () => {
    expect(e).toEqual({
      tipo: "gasto",
      monto: 18_400,
      moneda: "CRC",
      fecha: "2026-12-18",
      comercio: "Compra",
      nota: "semana",
      cuentaId: "c1",
      sobreId: "s",
      origen: "scanned",
      llego: null,
    });
    expect(fila("p").edicion).toBeNull();
    expect(fila("t").edicion).toBeNull();
  });

  it("la carga conserva tipo, sobre, moneda y origen; queda confirmada", () => {
    const r = cargaDeLaEdicion(e, {
      ...sin,
      monto: "1.500,50",
      fecha: "2026-12-02",
      cuentaId: "c2",
    });
    expect(r).toEqual({
      ok: true,
      carga: {
        kind: "gasto",
        amount: 1500.5,
        currency: "CRC",
        occurredOn: "2026-12-02",
        categoryId: "s",
        accountId: "c2",
        merchantOrSource: "Compra",
        description: "semana",
        status: "confirmed",
        origin: "scanned",
      },
    });
  });

  it("un origen desconocido se guarda como manual", () => {
    const r = cargaDeLaEdicion({ ...e, origen: "otro" }, sin);
    expect(r.ok && r.carga.origin).toBe("manual");
  });

  it("no guarda un monto en cero, ilegible o una fecha que no existe", () => {
    for (const monto of ["", "0", "abc", "-"])
      expect(cargaDeLaEdicion(e, { ...sin, monto })).toEqual({
        ok: false,
        error: "Escribí un monto mayor a cero.",
      });
    for (const fecha of ["", "2026-02-30", "18/12/2026"])
      expect(cargaDeLaEdicion(e, { ...sin, fecha })).toEqual({
        ok: false,
        error: "Elegí una fecha válida.",
      });
  });

  it("lee el monto con la regla de Costa Rica (coma decimal, punto de miles)", () => {
    expect(montoEscrito("18.400")).toBe(18_400);
    expect(montoEscrito("₡18 400")).toBe(18_400);
    expect(montoEscrito("2,5")).toBe(2.5);
    expect(montoEscrito("0")).toBeNull();
  });

  it("sin cambios no hay nada que guardar; cualquier campo cuenta", () => {
    expect(huboCambios(e, sin)).toBe(false);
    expect(huboCambios(e, { ...sin, monto: "18.400" })).toBe(false);
    expect(huboCambios(e, { ...sin, comercio: " Compra " })).toBe(false);
    expect(huboCambios(e, { ...sin, monto: "18401" })).toBe(true);
    expect(huboCambios(e, { ...sin, nota: "" })).toBe(true);
    expect(huboCambios(e, { ...sin, cuentaId: "c2" })).toBe(true);
  });

  const lista = leer("src/app/(mobile)/m/components/v2/lista-de-movimientos-v2.tsx");
  it("guarda con la acción de siempre y ofrece duplicar, cambiar de sobre y borrar", () => {
    expect(lista).toContain("editTransactionAction(paraEditar.id, r.carga)");
    expect(lista).toContain("duplicateTransactionAction(paraEditar.id)");
    expect(lista).toContain('titulo="Movimiento"');
    for (const t of ["Guardar cambios", "Cambiar de sobre", "Duplicar"]) expect(lista).toContain(t);
    // Borrar desde la hoja pasa por la misma confirmación que el deslizado.
    expect(lista).toMatch(/setParaEditar\(null\);\s+setParaBorrar\(fila\);/);
  });
});

describe("la búsqueda y el filtro quedan en la dirección (doc 22, PR 3)", () => {
  it("escribe lo buscado y el filtro, y borra lo vacío y «todo»", () => {
    expect(direccionConBusqueda("", { texto: " super ", filtro: "gastos" })).toBe(
      "?q=super&filtro=gastos",
    );
    expect(direccionConBusqueda("?q=super&filtro=gastos", { texto: "", filtro: "todo" })).toBe("");
  });
  it("deja intactos los demás parámetros", () => {
    expect(direccionConBusqueda("?administrar=1", { texto: "café", filtro: "sin_sobre" })).toBe(
      "?administrar=1&q=caf%C3%A9&filtro=sin_sobre",
    );
  });
  it("lee el filtro de la dirección y desconfía de lo desconocido", () => {
    expect(filtroDeLaDireccion("ingresos")).toBe("ingresos");
    expect(filtroDeLaDireccion("cualquiera")).toBe("todo");
    expect(filtroDeLaDireccion(null)).toBe("todo");
  });
  it("la lista lee la dirección al abrir y la reescribe sin sumar historial", () => {
    const lista = readFileSync(
      "src/app/(mobile)/m/components/v2/lista-de-movimientos-v2.tsx",
      "utf8",
    );
    expect(lista).toContain('filtroDeLaDireccion(parametros?.get("filtro"))');
    expect(lista).toContain("window.history.replaceState");
    expect(lista).not.toContain("router.replace(");
  });
});
