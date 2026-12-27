/**
 * CONSTANCIA («día al día»): cuántos días seguidos lleva la persona al día con sus movimientos.
 * Puro: entran los días que cuentan y el día de hoy, los dos ya en la zona de la persona.
 *
 * Un día cuenta si ese día la persona registró al menos un movimiento o contestó «Hoy no gasté».
 * Abrir la app no cuenta. Las reglas:
 *
 * - Un día sin nada usa un comodín del mes, si queda. No suma, pero la cuenta sigue.
 * - Sin comodines, la cuenta vuelve a cero y arranca de nuevo con el próximo día que cuente.
 * - Un comodín solo se usa si hay una cuenta que cuidar: con la cuenta en cero no se gasta.
 * - Hoy sin registrar no usa comodín ni corta nada: el día no terminó.
 *
 * Se recorre de atrás para adelante, así que lo ya mostrado no cambia: un comodín usado queda
 * usado aunque después la cuenta se corte.
 */
import { COMODINES_POR_MES } from "./reglas";

export type EstadoDelDia =
  /** Registró algo o dijo «Hoy no gasté». */
  | "al_dia"
  | "comodin"
  | "sin_registro"
  /** Hoy, todavía sin nada. */
  | "pendiente"
  /** Días que no llegaron, y los anteriores al primero leído que cuenta: no hay nada que decir. */
  | "fuera";

export type DiaDelMes = { dia: number; estado: EstadoDelDia; esHoy: boolean };

export type Constancia = {
  /** Días seguidos que cuentan. Los cubiertos por un comodín no suman. */
  seguidos: number;
  /** La cuenta viene de antes de lo que se leyó: son `seguidos` o más. */
  oMas: boolean;
  /** ¿Hoy ya cuenta? */
  hoyCuenta: boolean;
  /** Del mes en curso. */
  comodinesUsados: number;
  comodinesRestantes: number;
  /** El mes en curso, del día 1 al último. */
  mes: { anio: number; mes: number; dias: DiaDelMes[] };
};

export type DiasLeidos = {
  /** Hoy en la zona de la persona, `YYYY-MM-DD`. */
  hoy: string;
  /** Desde qué día se leyó. Siempre un día 1: los comodines son por mes calendario. */
  desde: string;
  /** Los días que cuentan, `YYYY-MM-DD`. Repetidos, desordenados o fuera de rango no molestan. */
  dias: Iterable<string>;
};

const DIA_MS = 86_400_000;
const aMs = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);
// Solo aritmética de calendario: la zona ya la resolvió quien trajo los días.
const aIso = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** El día 1 de `meses` meses antes del mes de `iso`. */
export function primeroDeMes(iso: string, meses = 0): string {
  const [anio, mes] = iso.split("-").map(Number) as [number, number];
  return aIso(Date.UTC(anio, mes - 1 - meses, 1));
}

/** El recorrido, suponiendo si había o no una cuenta en marcha antes de `desde`. */
function recorrer({ hoy, desde, dias }: DiasLeidos, veniaDeAntes: boolean) {
  const cuentan = new Set(dias);
  const mesDeHoy = hoy.slice(0, 7);
  const delMes: DiaDelMes[] = [];
  let viva = veniaDeAntes;
  let huboCorte = !veniaDeAntes;
  let empezo = false;
  let seguidos = 0;
  let usados = 0;

  for (let t = aMs(desde); t <= aMs(hoy); t += DIA_MS) {
    const iso = aIso(t);
    if (iso.endsWith("-01")) usados = 0;
    let estado: EstadoDelDia;
    if (cuentan.has(iso)) {
      estado = "al_dia";
      viva = true;
      empezo = true;
      seguidos += 1;
    } else if (iso === hoy) {
      estado = "pendiente";
    } else if (viva && usados < COMODINES_POR_MES) {
      estado = "comodin";
      usados += 1;
    } else {
      estado = empezo ? "sin_registro" : "fuera";
      if (viva) huboCorte = true;
      viva = false;
      seguidos = 0;
    }
    if (iso.startsWith(mesDeHoy))
      delMes.push({ dia: delMes.length + 1, estado, esHoy: iso === hoy });
  }

  const [anio, mes] = hoy.split("-").map(Number) as [number, number];
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  while (delMes.length < ultimo) {
    delMes.push({ dia: delMes.length + 1, estado: "fuera", esHoy: false });
  }

  const constancia: Constancia = {
    seguidos,
    oMas: !huboCorte,
    hoyCuenta: cuentan.has(hoy),
    comodinesUsados: usados,
    comodinesRestantes: COMODINES_POR_MES - usados,
    mes: { anio, mes, dias: delMes },
  };
  return constancia;
}

/**
 * La constancia con lo leído, y si eso alcanza para saberla (`completa`).
 *
 * Lo anterior a `desde` no se conoce. Por eso se recorre dos veces, con y sin una cuenta en marcha
 * antes de `desde`: si las dos dan lo mismo y hubo un corte en el medio, leer más no cambia nada.
 */
export function calcularConstancia(leido: DiasLeidos): {
  constancia: Constancia;
  completa: boolean;
} {
  const conCuenta = recorrer(leido, true);
  const sinCuenta = recorrer(leido, false);
  const completa = JSON.stringify(conCuenta) === JSON.stringify(sinCuenta);
  return { constancia: conCuenta, completa };
}

/**
 * Instantes (`created_at`) llevados al día de la persona, igual que `product_events.local_day`.
 * Con un solo formateador: crear uno por fila es lo caro, y acá son cientos de filas.
 */
export function diasEnZona(instantes: Iterable<string>, tz: string): Set<string> {
  const formato = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const dias = new Set<string>();
  for (const instante of instantes) {
    const partes = formato.formatToParts(new Date(instante));
    const de = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
    dias.add(`${de("year")}-${de("month")}-${de("day")}`);
  }
  return dias;
}
