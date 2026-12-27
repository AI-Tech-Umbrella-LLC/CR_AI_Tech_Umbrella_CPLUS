/**
 * Día de pago (H-08) en `/m` v2 — todo lo que la hoja «Repartir este ingreso» escribe. Puro: el
 * componente (`repartir-ingreso-v2.tsx`) no decide un texto ni una cuenta; las cuentas son las de
 * `@/lib/dia-de-pago`.
 */
import type { RenglonDelRegistro } from "@/lib/dia-de-pago/registro";
import {
  equivale,
  estadoDelReparto,
  type Destino,
  type EstadoDelReparto,
  type IngresoARepartir,
  type Montos,
  type Tasas,
  type TipoDeDestino,
} from "@/lib/dia-de-pago/reparto";
import { formatMoney } from "@/lib/format";
import { leerMontoTecleado } from "@/lib/monto-tecleado";

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];

/**
 * «15 dic». La misma forma de `flujo-ingresos-v2`, que no se puede importar acá: trae consigo
 * servicios de servidor, y esto corre en el navegador.
 */
export function diaYMes(fecha: string): string {
  return `${Number(fecha.slice(8, 10))} ${MESES[Number(fecha.slice(5, 7)) - 1] ?? ""}`.trim();
}

/** Cuántos sobres se ven de entrada; los demás quedan detrás de «Ver los otros». */
export const SOBRES_A_LA_VISTA = 4;

/** El importe entero, con sus céntimos solo si los tiene: lo que se lee es lo que se guarda. */
export function dinero(n: number, moneda: string): string {
  return formatMoney(n, moneda, Math.abs(n - Math.round(n)) < 0.005 ? 0 : 2);
}

/** Un monto como lo escribiría la persona en el campo: «150.000», «83.333,33»; vacío si es cero. */
export function montoEnElCampo(n: number | undefined): string {
  if (!n || !(n > 0)) return "";
  // Sin moneda, `formatMoney` escribe solo el número con la puntuación de la casa.
  return dinero(n, "");
}

/** Lo escrito en un campo. Vacío es cero: a ese destino no va nada. */
export function leerCampo(texto: string): { monto: number; error?: string } {
  const { valor, error } = leerMontoTecleado(texto, { decimales: 2 });
  return { monto: valor ?? 0, ...(error ? { error } : {}) };
}

/** «Salario, 15 dic». */
export function rotuloDelIngreso(i: Pick<IngresoARepartir, "nombre" | "fecha">): string {
  return `${i.nombre}, ${diaYMes(i.fecha)}`;
}

export const GRUPOS: Record<TipoDeDestino, { titulo: string; nota?: string; alDia: string }> = {
  sobre: {
    titulo: "Tus sobres",
    nota: "Es solo tu plan: no se registra ni cambia los límites.",
    alDia: "Ya usaste el límite de todos este mes.",
  },
  fondo: { titulo: "Tus fondos", alDia: "Sin aportes pendientes este mes." },
  meta: { titulo: "Tus metas", alDia: "Sin aportes pendientes este mes." },
};

/** Lo que dice cada destino debajo de su nombre. */
export function detalleDelDestino(d: Destino): string {
  if (d.tipo === "sobre")
    return d.falta > 0
      ? `Por cubrir ${dinero(d.falta, d.moneda)} de ${dinero(d.plan, d.moneda)}`
      : "Ya se usó todo su límite";
  if (d.falta > 0) return `Faltan ${dinero(d.falta, d.moneda)} de su aporte del mes`;
  return d.plan > 0 ? "Su aporte del mes está al día" : "Sin aporte mensual";
}

export type GrupoALaVista = {
  tipo: TipoDeDestino;
  visibles: Destino[];
  /** Los que quedan detrás de un botón: no les falta nada, o son sobres de más. */
  ocultos: Destino[];
  /** «Ver los otros 8 sobres»; `null` si no hay ocultos. */
  verMas: string | null;
};

const NOMBRE: Record<TipoDeDestino, [string, string]> = {
  sobre: ["sobre", "sobres"],
  fondo: ["fondo", "fondos"],
  meta: ["meta", "metas"],
};

/**
 * Los grupos que existen, con lo que más falta primero. Un fondo o una meta que recibe algo de la
 * sugerencia va siempre a la vista, porque eso se guarda; los sobres se recortan.
 */
export function gruposALaVista(
  destinos: readonly Destino[],
  ingreso: Pick<IngresoARepartir, "moneda">,
  tasas: Tasas,
): GrupoALaVista[] {
  const pesa = (d: Destino) => equivale(d.falta, d.moneda, ingreso.moneda, tasas) ?? 0;
  return (["sobre", "fondo", "meta"] as const).flatMap((tipo) => {
    const grupo = destinos.filter((d) => d.tipo === tipo).sort((a, b) => pesa(b) - pesa(a));
    if (grupo.length === 0) return [];
    const conFalta = grupo.filter((d) => d.falta > 0);
    const visibles = tipo === "sobre" ? conFalta.slice(0, SOBRES_A_LA_VISTA) : conFalta;
    const ocultos = grupo.filter((d) => !visibles.includes(d));
    const n = ocultos.length;
    const [uno, varios] = NOMBRE[tipo];
    const la = tipo === "meta";
    const otro =
      visibles.length > 0 ? (n === 1 ? (la ? "otra " : "otro ") : la ? "otras " : "otros ") : "";
    return [
      {
        tipo,
        visibles,
        ocultos,
        verMas:
          n === 0
            ? null
            : n === 1
              ? `Ver ${la ? "la" : "el"} ${otro}${uno}`
              : `Ver ${la ? "las" : "los"} ${otro}${n} ${varios}`,
      },
    ];
  });
}

/** Cómo se llama el campo de un destino para un lector de pantalla. */
export function rotuloDelCampo(d: Destino): string {
  const enMoneda = { CRC: "en colones", USD: "en dólares", EUR: "en euros" }[d.moneda];
  return `${d.nombre}, monto ${enMoneda ?? `en ${d.moneda}`}`;
}

/** Lo que el resumen dice que NO se registra: el plan de los sobres y lo que quedó sin asignar. */
export function loQueNoSeRegistra(
  ingreso: Pick<IngresoARepartir, "monto" | "moneda">,
  destinos: readonly Destino[],
  montos: Montos,
  tasas: Tasas,
): { clave: string; texto: string; monto: string }[] {
  const { porGrupo, queda } = estadoDelReparto(ingreso, destinos, montos, tasas);
  // Si no va nada a fondos ni a metas, el plan es todo lo que hay: se muestra sobre por sobre.
  const soloSobres = porGrupo.fondo === 0 && porGrupo.meta === 0;
  const sobres = destinos.filter((d) => d.tipo === "sobre" && (montos[d.id] ?? 0) > 0);
  return [
    ...(soloSobres
      ? sobres.map((d) => ({
          clave: d.id,
          texto: `Para ${d.nombre}`,
          monto: dinero(montos[d.id] ?? 0, d.moneda),
        }))
      : porGrupo.sobre > 0
        ? [
            {
              clave: "sobres",
              texto: "Tu plan para los sobres",
              monto: dinero(porGrupo.sobre, ingreso.moneda),
            },
          ]
        : []),
    ...(queda > 0
      ? [{ clave: "queda", texto: "Sin asignar", monto: dinero(queda, ingreso.moneda) }]
      : []),
  ];
}

/** La línea que se actualiza mientras la persona escribe. */
export function lineaDeLoQueQueda(
  e: EstadoDelReparto,
  moneda: string,
): { texto: string; tono: "normal" | "exceso" } {
  if (e.exceso > 0) return { texto: `Hay ${dinero(e.exceso, moneda)} de más`, tono: "exceso" };
  if (e.queda > 0)
    return { texto: `Te quedan ${dinero(e.queda, moneda)} sin asignar`, tono: "normal" };
  return { texto: "No queda nada sin asignar", tono: "normal" };
}

/**
 * «Tipo de cambio usado: ₡510 por $1.», una por cada moneda distinta a la del ingreso. Siempre en el
 * sentido en que se dice: cuántas unidades de la más chica por una de la más fuerte.
 */
export function tiposDeCambio(
  moneda: string,
  destinos: readonly Destino[],
  tasas: Tasas,
): string[] {
  const otras = [...new Set(destinos.map((d) => d.moneda))].filter((m) => m !== moneda);
  return otras.flatMap((otra) => {
    const directa = equivale(1, otra, moneda, tasas);
    if (directa === null) return [];
    const [fuerte, debil, tasa] =
      directa >= 1 ? [otra, moneda, directa] : [moneda, otra, 1 / directa];
    return [`${formatMoney(tasa, debil, 2)} por ${formatMoney(1, fuerte, 0)}`];
  });
}

export const COMO_SE_PROPONE =
  "Primero va lo que les falta a tus sobres este mes, después tus fondos y al final tus metas. Si no alcanza para un grupo, a cada uno le toca una parte. Podés cambiar cualquier monto. Las deudas y los seguros no están en esta lista. La app no recuerda lo que ya planeaste para los sobres ni de qué ingreso salió cada aporte.";

export const SOBRE_EL_TIPO_DE_CAMBIO =
  "Es el de referencia de la app. El de tu banco puede ser otro.";

/** Lo que dice el botón que confirma. */
export function rotuloDeRegistrar(n: number): string {
  return n === 1 ? "Registrar aporte" : `Registrar ${n} aportes`;
}

/** «Este mes ya aportaste ₡60.000 a tus fondos y metas»; `null` si todavía no hay aportes. */
export function yaAportado(
  destinos: readonly Destino[],
  moneda: string,
  tasas: Tasas,
): string | null {
  const total = destinos
    .flatMap((d) => d.aportes.map((a) => equivale(a.monto, d.moneda, moneda, tasas) ?? 0))
    .reduce((s, n) => s + n, 0);
  return total > 0 ? `Este mes ya aportaste ${dinero(total, moneda)} a tus fondos y metas.` : null;
}

/** El título y la frase del final, según cómo quedó cada aporte. */
export function resultadoDelRegistro(renglones: readonly RenglonDelRegistro[]): {
  completo: boolean;
  titulo: string;
  texto: string;
} {
  const n = renglones.length;
  const listos = renglones.filter((r) => r.estado === "guardado").length;
  if (listos === n)
    return {
      completo: true,
      titulo: n === 1 ? "Aporte registrado" : "Aportes registrados",
      texto: `Ya ${n === 1 ? "lo" : "los"} ves en Planes y en Transacciones.`,
    };
  return {
    completo: false,
    titulo: "Faltan aportes por registrar",
    texto: `${
      listos === 0
        ? "No se registró ninguno."
        : `${listos === 1 ? "Se registró" : "Se registraron"} ${listos} de ${n}.`
    } Al reintentar, no se repite lo que ya quedó registrado.`,
  };
}

/** Cómo quedó un aporte, en palabras. */
export function estadoEnPalabras(r: RenglonDelRegistro): string {
  switch (r.estado) {
    case "guardado":
      return "Registrado";
    case "fallo":
      return r.mensaje ?? "No se registró";
    case "sin_respuesta":
      return r.mensaje ?? "Sin confirmar: se cortó la conexión";
    case "pendiente":
      return "Sin registrar";
  }
}
