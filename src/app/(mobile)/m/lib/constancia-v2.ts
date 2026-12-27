/**
 * Lo que ESCRIBEN el chip de constancia de Hoy y su hoja del mes. Puro: el componente no decide una
 * frase ni un plural.
 *
 * Tono: se cuenta lo hecho. Ninguna frase dice que algo se perdió, ni avisa que se puede perder; con
 * la cuenta en cero se lee igual si la persona recién empieza que si vuelve después de un tiempo.
 */
import type { Constancia, EstadoDelDia } from "@/lib/constancia/motor";
import { COMODINES_POR_MES } from "@/lib/constancia/reglas";

import { nombreDelMes } from "./hoy-movil";

export type DiaDeConstancia = {
  dia: number;
  estado: EstadoDelDia;
  esHoy: boolean;
  /** Lo que lee un lector de pantalla: «12 de diciembre, al día». */
  etiqueta: string;
};

export type ConstanciaV2 = {
  chip: {
    /** `null` con la cuenta en cero: el chip es solo el ícono. */
    numero: string | null;
    /** «días»; se esconde en los teléfonos más angostos. */
    unidad: string;
    etiqueta: string;
  };
  titular: string;
  /** Qué pasa con hoy. `null` con la cuenta en cero: ya lo dice el titular. */
  hoy: string | null;
  /** «Diciembre». */
  mes: string;
  /** `null` si las reglas no dan comodines. */
  comodines: string | null;
  /** Casillas vacías antes del día 1, con la semana de lunes a domingo. */
  vaciosAntes: number;
  dias: DiaDeConstancia[];
  /** Solo lo que aparece en el mes; `pendiente` es el anillo de hoy. */
  leyenda: { estado: EstadoDelDia; texto: string }[];
  ayuda: string;
};

const NOMBRE_DEL_ESTADO: Record<EstadoDelDia, string | null> = {
  al_dia: "Al día",
  comodin: "Comodín",
  sin_registro: "Sin registro",
  pendiente: "Hoy",
  fuera: null,
};

const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

function comodinesDelMes(restantes: number, mes: string): string | null {
  if (COMODINES_POR_MES === 0) return null;
  if (restantes === 0) {
    return COMODINES_POR_MES === 1
      ? `Ya usaste el comodín de ${mes}.`
      : `Ya usaste los ${COMODINES_POR_MES} comodines de ${mes}.`;
  }
  return `Te ${plural(restantes, "queda", "quedan")} ${restantes} ${plural(restantes, "comodín", "comodines")} en ${mes}.`;
}

const AYUDA =
  "Un día cuenta cuando registrás un movimiento o respondés «Hoy no gasté». Vale el día en que lo registrás, no la fecha del gasto." +
  (COMODINES_POR_MES > 0
    ? ` Cada mes tenés ${COMODINES_POR_MES} ${plural(COMODINES_POR_MES, "comodín", "comodines")}. Un día sin registro usa uno automáticamente: no suma, pero seguís contando. Sin comodines, volvés a empezar con tu próximo registro.`
    : " Si un día no registrás nada, volvés a empezar con tu próximo registro.");

export function constanciaV2(c: Constancia): ConstanciaV2 {
  const iso = `${c.mes.anio}-${String(c.mes.mes).padStart(2, "0")}-01`;
  const mes = nombreDelMes(iso);
  const n = c.seguidos;
  const unidad = plural(n, "día", "días");
  // Lunes = 0. En UTC: la fecha ya viene en la zona de la persona.
  const vaciosAntes = (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7;
  // Hoy siempre lleva su anillo, cuente o no.
  const presentes = new Set<EstadoDelDia>([...c.mes.dias.map((d) => d.estado), "pendiente"]);

  const titular =
    n === 0
      ? "Empezás a contar con tu próximo registro"
      : c.oMas
        ? "Más de un año seguido"
        : `${n} ${unidad} ${plural(n, "seguido", "seguidos")}`;

  return {
    chip:
      n === 0
        ? { numero: null, unidad: "", etiqueta: "Tu constancia, ver el mes" }
        : c.oMas
          ? { numero: "+1 año", unidad: "", etiqueta: "+1 año seguido, ver el mes" }
          : {
              numero: String(n),
              unidad,
              etiqueta: `${n} ${unidad} ${plural(n, "seguido", "seguidos")}, ver el mes`,
            },
    titular,
    hoy: c.hoyCuenta
      ? "Hoy ya cuenta."
      : n === 0
        ? null
        : "Hoy se suma cuando registrás un movimiento.",
    mes: mes.charAt(0).toUpperCase() + mes.slice(1),
    comodines: comodinesDelMes(c.comodinesRestantes, mes),
    vaciosAntes,
    dias: c.mes.dias.map((d) => {
      const que = d.estado === "pendiente" ? "todavía sin registro" : NOMBRE_DEL_ESTADO[d.estado];
      return {
        ...d,
        etiqueta: [`${d.dia} de ${mes}`, d.esHoy ? "hoy" : null, que?.toLowerCase()]
          .filter(Boolean)
          .join(", "),
      };
    }),
    leyenda: (["al_dia", "comodin", "sin_registro", "pendiente"] as const)
      .filter((e) => presentes.has(e))
      .map((estado) => ({ estado, texto: NOMBRE_DEL_ESTADO[estado]! })),
    ayuda: AYUDA,
  };
}
