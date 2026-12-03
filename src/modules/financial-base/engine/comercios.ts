/**
 * Los comercios del gasto: a quién se le pagó, agregados. Puro.
 *
 * `merchant_or_source` es texto libre y llega por tres caminos (a mano, por el asistente, por el
 * correo del banco), así que el mismo comercio aparece escrito de varias formas. Acá se decide
 * cuándo dos textos son el mismo comercio, con dos reglas conservadoras:
 *
 *   1. **Misma clave**: sin tildes, mayúsculas, puntuación ni razón social («Auto Mercado S.A.» =
 *      «AUTO MERCADO»). La normalización es la de la guarda anti-duplicado: una sola definición
 *      de «mismo comercio» en todo el repo.
 *   2. **El banco alarga los nombres**: «SUBWAY» y «SUBWAY LAGUNILLA» son la misma cadena. Se une
 *      solo cuando una clave es PREFIJO POR PALABRAS de la otra (no «contenida»: «mas» no se
 *      traga a «mas x menos», ni «super» a «hipermas super»), y la corta tiene al menos 4 letras.
 *
 * Lo que no trae comercio NO se inventa a partir de la descripción: va aparte, en `sinComercio`,
 * para que la lista diga la verdad sobre cuánto del gasto se puede atribuir.
 */
import { normalizarComercio } from "@/lib/ai/duplicate-guard";

export type GastoConComercio = {
  comercio: string | null;
  /** Ya en la moneda de visualización. */
  valor: number;
  /** `YYYY-MM-DD`. */
  fecha: string;
};

export type ComercioAgregado = {
  clave: string;
  /** Como lo escribió la persona más veces (empate: el más reciente). */
  nombre: string;
  total: number;
  movimientos: number;
  /** Parte del gasto TOTAL del periodo (con y sin comercio), 0…1. */
  parte: number;
  ticketPromedio: number;
  ultimaFecha: string;
};

export type ComerciosDelPeriodo = {
  comercios: ComercioAgregado[];
  /** Los que no entraron en `limite`, sumados. */
  resto: { comercios: number; total: number; movimientos: number };
  sinComercio: { total: number; movimientos: number };
  /** Todo el gasto recibido, con y sin comercio. */
  total: number;
};

/** Palabras que no distinguen a un comercio de otro. */
const RAZON_SOCIAL = new Set(["sa", "srl", "ltda", "cr", "inc", "corp"]);
const LARGO_MINIMO_DE_CADENA = 4;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** La clave de agrupación de un comercio, o `""` si el texto no dice nada. */
export function claveDeComercio(texto: string | null | undefined): string {
  const palabras = normalizarComercio(texto ?? "")
    .split(" ")
    .filter(Boolean);
  // Las siglas llegan deletreadas tras quitar la puntuación: «S.A.» es «s a», «S.R.L.» es «s r l».
  // Dos o más letras sueltas seguidas se vuelven a juntar; una sola («camino a casa») se deja.
  const unidas: string[] = [];
  for (let i = 0; i < palabras.length;) {
    let fin = i;
    while (fin < palabras.length && palabras[fin]!.length === 1) fin++;
    if (fin - i >= 2) {
      unidas.push(palabras.slice(i, fin).join(""));
      i = fin;
    } else {
      unidas.push(palabras[i]!);
      i++;
    }
  }
  while (unidas.length > 1 && RAZON_SOCIAL.has(unidas[unidas.length - 1]!)) unidas.pop();
  return unidas.join(" ");
}

const esPrefijoPorPalabras = (corta: string, larga: string) =>
  corta.length >= LARGO_MINIMO_DE_CADENA && larga.startsWith(`${corta} `);

export function agregarComercios(
  gastos: GastoConComercio[],
  { limite = 8 }: { limite?: number } = {},
): ComerciosDelPeriodo {
  type Grupo = {
    total: number;
    movimientos: number;
    ultima: string;
    nombres: Map<string, { n: number; ultima: string }>;
  };
  const porClave = new Map<string, Grupo>();
  const sinComercio = { total: 0, movimientos: 0 };
  let total = 0;

  for (const g of gastos) {
    if (!(g.valor > 0) || !Number.isFinite(g.valor)) continue;
    total += g.valor;
    const clave = claveDeComercio(g.comercio);
    if (!clave) {
      sinComercio.total += g.valor;
      sinComercio.movimientos += 1;
      continue;
    }
    const grupo = porClave.get(clave) ?? {
      total: 0,
      movimientos: 0,
      ultima: "",
      nombres: new Map(),
    };
    grupo.total += g.valor;
    grupo.movimientos += 1;
    if (g.fecha > grupo.ultima) grupo.ultima = g.fecha;
    const nombre = (g.comercio ?? "").trim().replace(/\s+/g, " ");
    const visto = grupo.nombres.get(nombre) ?? { n: 0, ultima: "" };
    visto.n += 1;
    if (g.fecha > visto.ultima) visto.ultima = g.fecha;
    grupo.nombres.set(nombre, visto);
    porClave.set(clave, grupo);
  }

  // La cadena absorbe a sus sucursales: de la clave más corta a la más larga, cada una busca la
  // cadena más corta de la que es extensión.
  const claves = [...porClave.keys()].sort((a, b) => a.length - b.length || a.localeCompare(b));
  const raiz = new Map<string, string>();
  for (const clave of claves) {
    const cadena = claves.find(
      (c) => c !== clave && raiz.get(c) === c && esPrefijoPorPalabras(c, clave),
    );
    raiz.set(clave, cadena ?? clave);
  }
  const unidos = new Map<string, Grupo>();
  for (const clave of claves) {
    const destino = raiz.get(clave)!;
    const g = porClave.get(clave)!;
    const u = unidos.get(destino);
    if (!u) {
      unidos.set(destino, { ...g, nombres: new Map(destino === clave ? g.nombres : []) });
      continue;
    }
    u.total += g.total;
    u.movimientos += g.movimientos;
    if (g.ultima > u.ultima) u.ultima = g.ultima;
    // El nombre que se muestra es el de la CADENA: los de las sucursales no compiten.
    if (destino === clave) for (const [n, v] of g.nombres) u.nombres.set(n, v);
  }

  const todos: ComercioAgregado[] = [...unidos.entries()]
    .map(([clave, g]) => {
      const nombre =
        [...g.nombres.entries()].sort(
          (a, b) =>
            b[1].n - a[1].n || b[1].ultima.localeCompare(a[1].ultima) || a[0].localeCompare(b[0]),
        )[0]?.[0] ?? clave;
      return {
        clave,
        nombre,
        total: round2(g.total),
        movimientos: g.movimientos,
        parte: total > 0 ? g.total / total : 0,
        ticketPromedio: round2(g.total / g.movimientos),
        ultimaFecha: g.ultima,
      };
    })
    .sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));

  const comercios = todos.slice(0, Math.max(0, limite));
  const fuera = todos.slice(comercios.length);
  return {
    comercios,
    resto: {
      comercios: fuera.length,
      total: round2(fuera.reduce((s, c) => s + c.total, 0)),
      movimientos: fuera.reduce((s, c) => s + c.movimientos, 0),
    },
    sinComercio: { total: round2(sinComercio.total), movimientos: sinComercio.movimientos },
    total: round2(total),
  };
}
