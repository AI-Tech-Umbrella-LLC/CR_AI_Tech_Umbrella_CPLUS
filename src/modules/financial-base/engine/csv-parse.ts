/**
 * Lector puro del archivo del banco (solo strings). Lo comparten la ventana de la web y la hoja de
 * /m, para que las dos lean los mismos archivos con las mismas reglas.
 *
 * El encabezado: no siempre es la primera línea. Se busca por sus columnas —fecha y monto, o fecha y
 * débito o crédito— y de esa línea sale el separador (coma, punto y coma o tabulador). Lo de arriba
 * (nombre, cuenta, período) y las líneas de totales o saldos no son movimientos y no se cuentan.
 *
 * Gasto o ingreso, en este orden: la columna de débito o de crédito, la de tipo, el signo. Si el
 * archivo viene todo en positivo y no dice nada, NO se adivina: `pregunta` lo pide.
 *
 * Fechas: día/mes, salvo que el archivo muestre que es mes/día (ver `ordenDeFechas`).
 *
 * Montos: ver `montoDeCelda`. La coma decimal se entiende; antes se borraba y «1500,50»
 * entraba como 150050.
 *
 * Las filas resultantes se validan de nuevo en el servidor con csvTxnSchema
 * (comparar-archivo-actions) — este lector NO es la capa de seguridad.
 */
import { SUPPORTED_CURRENCIES } from "@/lib/fx";
import { parseMonto } from "@/lib/parse-monto";

export type ParsedCsvRow = {
  kind: "ingreso" | "gasto";
  amount: number;
  occurredOn: string;
  description?: string;
  currency: string;
};

/**
 * Delimitador del archivo. Los bancos de la región exportan con punto y coma,
 * precisamente PORQUE la coma es el separador decimal: un archivo con «1500,50» y
 * delimitador coma se parte en dos celdas y el monto llega mutilado.
 *
 * Se decide por la cabecera y no por todo el archivo: es una sola línea, no tiene
 * montos, y si ahí hay más «;» que «,» no hay ambigüedad posible.
 */
export function detectarDelimitador(header: string): string {
  const puntoYComa = (header.match(/;/g) ?? []).length;
  const coma = (header.match(/,/g) ?? []).length;
  const tabulador = (header.match(/\t/g) ?? []).length;
  if (tabulador > 0 && tabulador >= Math.max(puntoYComa, coma)) return "\t";
  return puntoYComa > coma ? ";" : ",";
}

/** Separa una línea CSV respetando comillas dobles ("a,b" es una sola celda; "" escapa la comilla). */
export function splitLine(line: string, delimiter: string = ","): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (q) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += c;
    } else if (c === delimiter) {
      out.push(cur);
      cur = "";
    } else if (c === '"') q = true;
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/** Minúsculas sin acentos, para comparar cabeceras ("Descripción" → "descripcion"). */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/** Cómo escribe el archivo sus fechas con barras. En `mixto` hay de las dos formas. */
export type OrdenDeFechas = "dia-mes" | "mes-dia" | "mixto";

const FECHA_CON_BARRAS = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?!\d)/;

/**
 * El orden de un archivo se decide mirándolo entero: «27/12/2026» solo puede ser día/mes y
 * «12/27/2026», mes/día. Sin ninguna que lo diga, día/mes, que es como se escribe acá. Leer fila por
 * fila dejaría el archivo a medias: el 27 de diciembre bien y el 5 de diciembre como 12 de mayo.
 */
export function ordenDeFechas(celdas: string[]): OrdenDeFechas {
  let diaMes = false;
  let mesDia = false;
  for (const celda of celdas) {
    const m = celda.trim().match(FECHA_CON_BARRAS);
    if (!m) continue;
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a > 12 && b <= 12) diaMes = true;
    if (b > 12 && a <= 12) mesDia = true;
  }
  return diaMes && mesDia ? "mixto" : mesDia ? "mes-dia" : "dia-mes";
}

/**
 * YYYY-MM-DD, o día, mes y año con barra, guion o punto; cualquier otra cosa, o un día que no existe,
 * es null. En un archivo mixto solo vale la que no se puede leer de dos maneras.
 */
export function normalizeDate(s: string, orden: OrdenDeFechas = "dia-mes"): string | null {
  const t = s.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return siExiste(t.slice(0, 10));
  const m = t.match(FECHA_CON_BARRAS);
  if (!m) return null;
  const [a, b, anio] = [m[1]!.padStart(2, "0"), m[2]!.padStart(2, "0"), m[3]!];
  if (orden === "mixto" && a !== b && Number(a) <= 12) return null;
  return siExiste(orden === "mes-dia" ? `${anio}-${a}-${b}` : `${anio}-${b}-${a}`);
}

/** «31/02/2026» tiene forma de fecha, pero ese día no existe. */
function siExiste(iso: string): string | null {
  const t = Date.parse(`${iso}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === iso ? iso : null;
}

/**
 * El monto de una celda, con su signo. `NaN` si no hay número — `parseCsv` usa ese NaN
 * para contar la fila como omitida, así que se conserva en vez de propagar `undefined`.
 *
 * La regla vive en `@/lib/parse-monto`, una sola para todo el repositorio. Este envoltorio
 * existe solo para el contrato del engine: los callers no cambian.
 */
export function montoDeCelda(raw: string): number {
  return parseMonto(raw) ?? NaN;
}

/**
 * La moneda de una celda, como la escriben los bancos de acá («COL», «Colones», «₡», «US$»). Vacía si
 * la celda no trae nada; null si trae algo que la app no maneja: antes se guardaba tal cual, con una
 * moneda que no existe.
 */
function monedaDeCelda(raw: string): string | null {
  const m = norm(raw).toUpperCase().trim();
  if (!m) return "";
  if (/^(₡|COL$|COLON|CRC)/.test(m)) return "CRC";
  if (/^(\$|US|DOL)/.test(m)) return "USD";
  if (/^(€|EUR)/.test(m)) return "EUR";
  return SUPPORTED_CURRENCIES.find((c) => m === c) ?? null;
}

/** «Tipo»: la palabra o la marca del estado de cuenta (D o C). Null si no dice nada claro. */
function tipoDeCelda(raw: string): "ingreso" | "gasto" | null {
  const t = norm(raw).trim();
  if (t.includes("ingres") || t.includes("income") || /^(c|cr|cred.*)$/.test(t)) return "ingreso";
  if (t.includes("gast") || t.includes("expense") || /^(d|db|deb.*)$/.test(t)) return "gasto";
  return null;
}

/** Lo que admite `csvTxnSchema`: una descripción más larga hacía que la fila se perdiera. */
const LARGO_DE_DESCRIPCION = 200;

type ColumnaDeImporte = {
  i: number;
  tipo: "gasto" | "ingreso" | null;
  /** La que nombra el encabezado («Monto dólares»). */
  moneda: string | null;
};

/** Dónde está cada cosa. -1 si el archivo no la trae. */
type Columnas = {
  fecha: number;
  descripcion: number;
  /** Las de dinero: una sola, débito y crédito, o una por moneda. Cada fila usa la que trae monto. */
  importes: ColumnaDeImporte[];
  tipo: number;
  moneda: number;
};

const ES_DEBITO = /\b(debitos?|cargos?|debe|retiros?|debits?|withdrawals?)\b/;
const ES_CREDITO = /\b(creditos?|abonos?|haber|depositos?|credits?|deposits?)\b/;
const ES_MONTO = /monto|amount|importe|valor/;
const ES_FECHA = /fecha|date/;
/** «Límite de crédito», «Tarjeta de débito» o «Tipo débito/crédito» nombran la palabra sin ser la
 *  columna del importe. Y un saldo nunca es un monto. */
const NO_ES_IMPORTE =
  /saldo|balance|fecha|date|tipo|tarjeta|limite|numero|codigo|cuenta|referencia|descripcion|detalle|concepto/;

function monedaDelEncabezado(celda: string): string | null {
  const c = norm(celda);
  if (/₡|\bcrc\b|\bcolones\b|\bcol\b/.test(c)) return "CRC";
  if (/\$|\busd\b|\bdolar(es)?\b/.test(c)) return "USD";
  if (/€|\beur(os?)?\b/.test(c)) return "EUR";
  return null;
}

/** De varias columnas del mismo dato, una por moneda. Si no nombran la moneda, solo la primera. */
function unaPorMoneda(columnas: ColumnaDeImporte[]): ColumnaDeImporte[] {
  if (!columnas[0]?.moneda) return columnas.slice(0, 1);
  return columnas.filter(
    (c, k) => c.moneda && columnas.findIndex((x) => x.moneda === c.moneda) === k,
  );
}

/** Las columnas, si la línea es un encabezado; null si no lo es. */
function leerEncabezado(celdas: string[]): Columnas | null {
  // Con una fecha adentro es un movimiento, aunque su texto diga «cargo» o «fecha».
  if (celdas.some((c) => FECHA_CON_BARRAS.test(c) || /^\d{4}-\d{2}-\d{2}/.test(c))) return null;
  const h = celdas.map((c) =>
    norm(c)
      .replace(/[^a-z0-9]+/g, " ")
      .trim(),
  );
  const donde = (vale: (c: string) => boolean) => h.findIndex(vale);
  const conLasDos = (c: string) => ES_DEBITO.test(c) && ES_CREDITO.test(c);
  const importe = (c: string) => !NO_ES_IMPORTE.test(c);

  const deOperacion = donde((c) => ES_FECHA.test(c) && !/valor|corte|pago|vencimiento/.test(c));
  const fecha = deOperacion >= 0 ? deOperacion : donde((c) => ES_FECHA.test(c));
  const columnas = (tipo: ColumnaDeImporte["tipo"], vale: (c: string) => boolean) =>
    unaPorMoneda(
      h.flatMap((c, i) =>
        importe(c) && vale(c) ? [{ i, tipo, moneda: monedaDelEncabezado(celdas[i]!) }] : [],
      ),
    );
  const debitos = columnas("gasto", (c) => ES_DEBITO.test(c) && !conLasDos(c));
  const creditos = columnas("ingreso", (c) => ES_CREDITO.test(c) && !conLasDos(c));
  const montos = columnas(
    null,
    (c) => ES_MONTO.test(c) && !ES_DEBITO.test(c) && !ES_CREDITO.test(c),
  );
  // Una sola de las dos junto a un «Monto»: manda el monto.
  const usarMontos = montos.length > 0 && (debitos.length === 0 || creditos.length === 0);
  const importes = usarMontos ? montos : [...debitos, ...creditos];
  if (fecha < 0 || importes.length === 0) return null;
  // «Fecha de corte: 30/11/2026; Monto: 50.000» es un dato de arriba, no un encabezado.
  if ([fecha, ...importes.map((c) => c.i)].some((i) => /\d/.test(h[i] ?? ""))) return null;

  const conTipo = donde((c) => /tipo|kind/.test(c) && !c.includes("cambio"));
  return {
    fecha,
    descripcion: donde((c) => /descripcion|comercio|concepto|detalle|description|merchant/.test(c)),
    importes,
    tipo: conTipo >= 0 ? conTipo : donde((c) => conLasDos(c) || c === "d c"),
    moneda: donde((c) => /moneda|currency/.test(c)),
  };
}

/** Hasta dónde se busca el encabezado. */
const LINEAS_DE_ARRIBA = 40;

const RESUMEN_SIN_FECHA = /^(sub ?)?total(es)?\b|^saldos?\b|^balance\b/;
const RESUMEN_CON_FECHA =
  /^(saldo|balance)( (anterior|inicial|final|actual|disponible|al|a la|en)\b|$)|^(sub ?)?total (de )?(debitos|creditos|cargos|abonos|retiros|depositos|compras|movimientos|general)\b/;

type Importe = ColumnaDeImporte & { valor: number; escrito: string };

/** El dinero de la fila. null: no trae; "ilegible": hay algo que no se entiende, o monto en más de
 *  una columna (débito y crédito, colones y dólares). Vacía, 0 o 0,00 no cuenta. */
function importeDe(celdas: string[], c: Columnas): Importe | "ilegible" | null {
  const conMonto = c.importes.flatMap((columna) => {
    const escrito = celdas[columna.i] ?? "";
    const valor = /\d/.test(escrito) ? montoDeCelda(escrito) : 0;
    return valor === 0 ? [] : [{ ...columna, escrito, valor }];
  });
  const [m] = conMonto;
  if (!m) return null;
  if (conMonto.length > 1 || !Number.isFinite(m.valor)) return "ilegible";
  // La columna ya dice el sentido: hay bancos que además le ponen el menos al débito.
  return m.tipo ? { ...m, valor: Math.abs(m.valor) } : m;
}

/** Una línea de puros números, sin fecha ni texto: los valores de un resumen. */
function soloNumeros(celdas: string[]): boolean {
  return celdas.every(
    (c) =>
      /^[\d.,\s()+-]*$/.test(c.replace(/US\$|USD|CRC|[₡$€]/gi, "")) &&
      !FECHA_CON_BARRAS.test(c) &&
      !/^\d{4}-\d{2}-\d{2}|^(19|20)\d{6}$/.test(c),
  );
}

type FilaLeida = Omit<ParsedCsvRow, "kind"> & { kind: ParsedCsvRow["kind"] | null; menos: boolean };

/** Lee desde un encabezado hasta el final. */
function leerDesde(
  lineas: string[],
  inicio: number,
  separador: string,
  columnas: Columnas,
  monedaPorDefecto: string,
): { filas: FilaLeida[]; sinEntender: number } {
  const tabla: { celdas: string[]; c: Columnas }[] = [];
  let c = columnas;
  for (const linea of lineas.slice(inicio + 1)) {
    const celdas = splitLine(linea, separador);
    // El encabezado puede repetirse en cada página, o cambiar.
    const otro = leerEncabezado(celdas);
    if (otro) c = otro;
    else tabla.push({ celdas, c });
  }
  const orden = ordenDeFechas(tabla.map((t) => t.celdas[t.c.fecha] ?? ""));

  const filas: FilaLeida[] = [];
  let sinEntender = 0;
  // Al final son un resumen; si después viene otro movimiento, eran filas que no se entendieron.
  let numerosSueltos = 0;
  for (const { celdas, c } of tabla) {
    const conAlgo = celdas.filter(Boolean);
    // Un título, un pie de página: una sola celda no es un movimiento, salvo que adentro tenga la
    // fila entera, mal entrecomillada.
    if (conAlgo.length <= 1 && !(conAlgo[0] ?? "").includes(separador)) continue;

    const escrita = celdas[c.fecha] ?? "";
    const descripcion = (c.descripcion >= 0 && celdas[c.descripcion]) || "";
    const importe = importeDe(celdas, c);
    const resumen = /\d/.test(escrita)
      ? RESUMEN_CON_FECHA.test(norm(descripcion).trim())
      : importe === null || conAlgo.some((x) => RESUMEN_SIN_FECHA.test(norm(x)));
    if (resumen) continue;
    if (soloNumeros(celdas)) {
      numerosSueltos++;
      continue;
    }

    const fecha = normalizeDate(escrita, orden);
    if (!fecha || importe === null || importe === "ilegible") {
      sinEntender++;
      continue;
    }
    // Con una columna por moneda, manda la columna. Si no, la celda de moneda, el símbolo del monto
    // («US$12,99») o el encabezado («Monto USD»).
    const porColumna =
      c.importes.every((x) => x.moneda) && new Set(c.importes.map((x) => x.moneda)).size > 1;
    const moneda = porColumna
      ? importe.moneda
      : monedaDeCelda(
          (c.moneda >= 0 && celdas[c.moneda]) ||
            (/US\$|USD|CRC|₡|€|EUR/i.exec(importe.escrito)?.[0] ?? importe.moneda ?? ""),
        );
    if (moneda === null) {
      sinEntender++;
      continue;
    }
    const tipo = importe.tipo ?? tipoDeCelda((c.tipo >= 0 && celdas[c.tipo]) || "");
    const menos = importe.valor < 0;
    sinEntender += numerosSueltos;
    numerosSueltos = 0;
    filas.push({
      kind: tipo ?? (menos ? "gasto" : null),
      menos: tipo === null && menos,
      amount: Math.abs(importe.valor),
      occurredOn: fecha,
      description: descripcion.slice(0, LARGO_DE_DESCRIPCION) || undefined,
      currency: moneda || monedaPorDefecto,
    });
  }
  return { filas, sinEntender };
}

/** El archivo no dice si sus montos salieron o entraron: hay que preguntarlo. */
export type PreguntaDeMontos = {
  /** Una fila del archivo, para reconocerlo. */
  ejemplo: Omit<ParsedCsvRow, "kind">;
  /** El encabezado dice que es de una tarjeta de crédito. */
  deTarjeta: boolean;
};

export type CsvLeido = {
  rows: ParsedCsvRow[];
  skipped: number;
  /** Si viene, `rows` está vacío: se vuelve a leer con la respuesta en `positivos`. */
  pregunta: PreguntaDeMontos | null;
};

export function parseCsv(
  text: string,
  defaultCurrency: string,
  /** Qué son los montos en positivo, cuando el archivo no lo dice y la persona ya contestó. */
  positivos?: ParsedCsvRow["kind"],
): CsvLeido {
  const lineas = text
    .replace(/^\uFEFF/, "")
    .split(/\r\n|\r|\n/)
    .filter((l) => l.trim());

  // Un resumen de arriba («Fecha de corte», «Monto mínimo») también parece un encabezado: gana el que
  // trae descripción y, después, el que deja entender más filas.
  let mejor: { inicio: number; puntaje: number; leido: ReturnType<typeof leerDesde> } | null = null;
  const vistos = new Set<string>();
  for (const [inicio, linea] of lineas.slice(0, LINEAS_DE_ARRIBA).entries()) {
    const separador = detectarDelimitador(linea);
    const columnas = leerEncabezado(splitLine(linea, separador));
    if (!columnas || vistos.has(linea)) continue;
    vistos.add(linea);
    const leido = leerDesde(lineas, inicio, separador, columnas, defaultCurrency);
    const n = leido.filas.length;
    const puntaje = n === 0 ? 0 : n + (columnas.descripcion >= 0 ? lineas.length : 0);
    if (!mejor || puntaje > mejor.puntaje) mejor = { inicio, puntaje, leido };
  }
  if (!mejor) return { rows: [], skipped: 0, pregunta: null };

  const { filas, sinEntender } = mejor.leido;
  const sinSentido = filas.find((f) => f.kind === null);
  if (sinSentido && !positivos && !filas.some((f) => f.menos)) {
    const { amount, occurredOn, description, currency } = sinSentido;
    const arriba = norm(lineas.slice(0, mejor.inicio + 1).join(" "));
    return {
      rows: [],
      skipped: sinEntender,
      pregunta: {
        ejemplo: { amount, occurredOn, description, currency },
        deTarjeta: /tarjeta (de )?credito|credit card/.test(arriba),
      },
    };
  }
  return {
    rows: filas.map(({ menos: _menos, kind, ...f }) => ({
      kind: kind ?? positivos ?? "ingreso",
      ...f,
    })),
    skipped: sinEntender,
    pregunta: null,
  };
}
