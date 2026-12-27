/**
 * CÁPSULAS — motor puro: qué cápsula toca en una pantalla, si toca alguna. Sin IO.
 *
 * Reglas de atención: una sola por día, nunca junto a otro aviso, y la que se abrió o se descartó no
 * vuelve. Una que se vio varios días sin tocarla también se retira: insistir no enseña.
 *
 * Las cifras llegan calculadas por la pantalla que ya las muestra. Acá solo se redactan.
 */
import { mesDelRitual, nombreDelMes } from "@/lib/cierre-ritual/engine";
import { formatMoney } from "@/lib/format";
import { VENTANA_ULTIMO_DIA } from "@/lib/rhythm/engine";

import { CAPSULAS, type CapsulaId } from "./catalogo";

/** Con menos movimientos que estos en el mes todavía no hay nada que sumar. */
export const MINIMO_DE_MOVIMIENTOS = 5;
/** Cuántos días se ofrece una cápsula que nadie toca. */
export const DIAS_SIN_RESPUESTA = 3;

/** Lo que cada pantalla sabe al dibujarse. */
export type ContextoDeCapsula =
  | {
      lugar: "fondos";
      /** Los fondos que se reinician cada año, en su moneda propia. */
      anuales: { nombre: string; aporteMensual: number; moneda: string }[];
      /** «1,3»: los meses cubiertos, si el objetivo todavía no se cumple. */
      mesesCubiertos: string | null;
    }
  | { lugar: "gastos"; enCurso: boolean; gastado: number; moneda: string }
  /** `hayOtroAviso`: la fila «Cerrá tu mes», que sale los mismos días. */
  | { lugar: "progreso"; meses: { mes: string; texto: string }[]; hayOtroAviso: boolean }
  /** La deuda de tasa más alta entre las que pasan el 12 %. */
  | { lugar: "deudas"; cara: { nombre: string; tasa: string } | null }
  /** `valor`: el de mercado, o `null` si falta un precio y lo que hay es el costo. */
  | { lugar: "inversiones"; posiciones: number; valor: number | null; moneda: string }
  | { lugar: "perfil"; riesgo: string; arquetipo: string }
  /** El año en que la proyección llega al capital objetivo, o `null` si no hay uno que decir. */
  | { lugar: "libertad"; anio: string | null }
  | { lugar: "ingresos"; enCurso: boolean; recibido: number; moneda: string }
  | { lugar: "transacciones"; enCurso: boolean; movimientos: number; hayOtroAviso: boolean };

/** Lo que quedó anotado de cada cápsula, un renglón por día. */
export type HistoriaDeCapsulas = { capsula: string; dia: string; que: "vista" | "respondida" }[];

/** Una cápsula lista para mostrar: solo texto, para que el catálogo no viaje al navegador. */
export type CapsulaALaVista = {
  id: CapsulaId;
  /** El día de la persona en que se eligió, «YYYY-MM-DD». */
  dia: string;
  pregunta: string;
  cuerpo: string;
  tuNumero: string | null;
  accion: { texto: string; href: string };
};

type Candidata = {
  id: CapsulaId;
  tuNumero: string | null;
  /** En vez de la del catálogo. */
  accion?: { texto: string; href: string };
};

/** El aporte con sus centavos si los tiene: «$8,34» no es «$8». Menos de un centavo es cripto. */
const conCentavos = (monto: number, moneda: string) =>
  formatMoney(monto, moneda, monto % 1 === 0 ? 0 : monto < 0.01 ? undefined : 2);

/** Las que tienen sentido acá y hoy, en orden de prioridad. */
function candidatas(c: ContextoDeCapsula, hoyISO: string): Candidata[] {
  switch (c.lugar) {
    case "fondos": {
      const [primero, ...mas] = c.anuales;
      const salida: Candidata[] = [];
      if (primero && mas.length === 0)
        salida.push({
          id: "primer_fondo_anual",
          tuNumero:
            primero.aporteMensual > 0
              ? `Aporte planeado para «${primero.nombre}»: ${conCentavos(primero.aporteMensual, primero.moneda)} por mes`
              : null,
        });
      if (c.mesesCubiertos !== null)
        salida.push({
          id: "fondo_de_emergencia",
          // Con todo en cero el número no enseña nada.
          tuNumero: /[1-9]/.test(c.mesesCubiertos)
            ? `Meses que cubren hoy tus fondos de emergencia y de paz: ${c.mesesCubiertos}`
            : null,
        });
      return salida;
    }
    case "gastos": {
      const dia = Number(hoyISO.slice(8, 10));
      if (!c.enCurso) return [];
      // Al terminar el mes, la del cierre: acá está el mapa de en qué se fue.
      if (mesDelRitual(hoyISO)?.enCurso)
        return c.gastado > 0
          ? [
              {
                id: "cierre_de_mes",
                tuNumero: `Gastado este mes: ${formatMoney(c.gastado, c.moneda, 0)}`,
                accion: CAPSULAS.planear_antes.accion,
              },
            ]
          : [];
      if (dia > VENTANA_ULTIMO_DIA) return [];
      return [
        {
          id: "planear_antes",
          tuNumero:
            c.gastado > 0
              ? `Hoy es día ${dia} y llevás ${formatMoney(c.gastado, c.moneda, 0)} gastados`
              : `Hoy es día ${dia} y todavía no hay gastos este mes`,
        },
      ];
    }
    case "progreso": {
      const ritual = mesDelRitual(hoyISO);
      if (!ritual || c.hayOtroAviso) return [];
      const mes = `${ritual.year}-${String(ritual.month).padStart(2, "0")}`;
      // «Nov · cerró ₡175.000 a favor», como lo dice la barra; un mes sin movimientos trae solo eso.
      const dicho = c.meses
        .find((m) => m.mes === mes)
        ?.texto.split(" · ")
        .slice(1);
      if (!dicho?.some((t) => /\d/.test(t))) return [];
      const nombre = nombreDelMes(ritual.month);
      return [
        {
          id: "cierre_de_mes",
          // Un mes que cerró en contra ya lo dice la barra: junto a esta lección sonaría a reproche.
          tuNumero: dicho.some((t) => t.includes("por encima"))
            ? null
            : `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)}: ${dicho.join(", ")}`,
          accion: {
            texto: CAPSULAS.cierre_de_mes.accion.texto,
            href: `${CAPSULAS.cierre_de_mes.accion.href}?mes=${mes}`,
          },
        },
      ];
    }
    case "deudas":
      return c.cara
        ? [
            {
              id: "deuda_cara",
              tuNumero: `Tu tasa más alta: ${c.cara.tasa} % anual, en «${c.cara.nombre}»`,
            },
          ]
        : [];
    case "inversiones":
      return c.posiciones === 1
        ? [
            {
              id: "primer_aporte",
              tuNumero:
                c.valor !== null && c.valor > 0
                  ? `Valor de tus inversiones hoy: ${formatMoney(c.valor, c.moneda, 0)}`
                  : null,
            },
          ]
        : [];
    case "perfil":
      return [
        { id: "perfil_de_riesgo", tuNumero: `Riesgo: ${c.riesgo}. Arquetipo: ${c.arquetipo}` },
      ];
    case "libertad":
      return c.anio
        ? [
            {
              id: "interes_compuesto",
              tuNumero: `Proyección con tu aporte actual y un rendimiento supuesto: llegás a tu capital objetivo en ${c.anio}`,
            },
          ]
        : [];
    case "ingresos":
      return c.enCurso && c.recibido > 0
        ? [
            {
              id: "repartir_ingreso",
              tuNumero: `Recibido este mes: ${formatMoney(c.recibido, c.moneda, 0)}`,
            },
          ]
        : [];
    case "transacciones":
      return c.enCurso && !c.hayOtroAviso && c.movimientos >= MINIMO_DE_MOVIMIENTOS
        ? [{ id: "gasto_chico", tuNumero: `Movimientos registrados este mes: ${c.movimientos}` }]
        : [];
  }
}

/** ¿Hay algo que ofrecer acá? Se pregunta antes de leer la historia, para no consultar de más. */
export const hayCandidata = (c: ContextoDeCapsula, hoyISO: string): boolean =>
  candidatas(c, hoyISO).length > 0;

/** La cápsula de hoy para esta pantalla, o `null`. */
export function elegirCapsula(
  c: ContextoDeCapsula,
  historia: HistoriaDeCapsulas,
  hoyISO: string,
): CapsulaALaVista | null {
  const respondidas = new Set(historia.filter((h) => h.que === "respondida").map((h) => h.capsula));
  // La del día es una sola, la que se vio primero: las demás esperan a otro día.
  const deHoy = historia.find((h) => h.dia === hoyISO)?.capsula;
  const diasVista = (id: CapsulaId) =>
    historia.filter((h) => h.que === "vista" && h.capsula === id && h.dia < hoyISO).length;

  const elegida = candidatas(c, hoyISO).find(
    ({ id }) =>
      !respondidas.has(id) &&
      (deHoy === undefined || deHoy === id) &&
      diasVista(id) < DIAS_SIN_RESPUESTA,
  );
  if (!elegida) return null;
  const { pregunta, cuerpo, accion } = CAPSULAS[elegida.id];
  return {
    id: elegida.id,
    dia: hoyISO,
    pregunta,
    cuerpo,
    tuNumero: elegida.tuNumero,
    accion: elegida.accion ?? accion,
  };
}
