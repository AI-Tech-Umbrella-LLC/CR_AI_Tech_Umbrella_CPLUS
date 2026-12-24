/**
 * Patrimonio · Protección de `/m` v2 — todo lo que la pantalla escribe. Puro: el componente
 * (`patrimonio-proteccion-v2.tsx`) no decide un texto, un estado ni un color.
 *
 * La pantalla es la del mockup `Patrimonio-Proteccion.dc.html`: cuántos de los cinco riesgos
 * tienen póliza (vida, salud, vehículo, hogar e ingresos), una ficha por riesgo con su estado, la
 * ficha para agregar una póliza y el enlace a los fondos con los meses que se aguanta sin ingresos.
 *
 * Nada se decide de nuevo: las pólizas, la suma asegurada por tipo y la prima anual son las del
 * resumen de protección de siempre (`getWealthSummary`); los meses, los de Planes · Fondos.
 */

/** Los tipos de póliza de la app (`PolicyType`), sin importar el módulo: acá solo se comparan. */
type Tipo = string;

type Estado = "cubierto" | "parcial" | "sin_cubrir" | "no_aplica";

/** Lo que la pantalla le puede preguntar a la persona (se guarda en su perfil). */
export type PreguntaDeProteccion = "cotizaSeguroSocial" | "tieneVehiculo";

/**
 * Los cinco riesgos del mockup, en su orden, con los tipos de póliza que cubren cada uno, cómo se
 * nombra en el titular («tu casa»), su género y número para concordar, y qué se arriesga si no
 * hay póliza (el texto de la ficha «Sin cubrir»).
 */
const RIESGOS = [
  {
    id: "vida",
    nombre: "Vida",
    tipos: ["vida"],
    tuyo: "tu vida",
    femenino: true,
    plural: false,
    sinPoliza: "Si faltás, quienes dependen de vos",
    primero: "suma",
  },
  {
    id: "salud",
    nombre: "Salud",
    tipos: ["gastos_mayores", "medico", "gastos_menores"],
    tuyo: "tu salud",
    femenino: true,
    plural: false,
    sinPoliza: "Hospitalización, cirugías, consultas",
    primero: "renovacion",
  },
  {
    id: "vehiculo",
    nombre: "Vehículo",
    tipos: ["vehiculo"],
    tuyo: "tu vehículo",
    femenino: false,
    plural: false,
    sinPoliza: "Choque, robo, daños a terceros",
    primero: "renovacion",
  },
  {
    id: "hogar",
    nombre: "Hogar",
    tipos: ["hogar"],
    tuyo: "tu casa",
    femenino: true,
    plural: false,
    sinPoliza: "Incendio, robo, terremoto",
    primero: "renovacion",
  },
  {
    id: "ingresos",
    nombre: "Ingresos",
    tipos: ["incapacidad"],
    tuyo: "tus ingresos",
    femenino: false,
    plural: true,
    sinPoliza: "Incapacidad o invalidez",
    primero: "suma",
  },
] as const;

export type RiesgoId = (typeof RIESGOS)[number]["id"];

/** A qué riesgo del mockup cubre un tipo de póliza; `null` si no es de ninguno de los cinco. */
export function riesgoDelTipo(tipo: string): RiesgoId | null {
  return RIESGOS.find((r) => (r.tipos as readonly string[]).includes(tipo))?.id ?? null;
}

/** El tipo de salud que la app considera esencial: sin él, la salud está cubierta a medias. */
const SALUD_ESENCIAL = "gastos_mayores";
const EN_PALABRAS = ["Ningún", "Un", "Dos", "Tres", "Cuatro", "Cinco"] as const;
const CHIP: Record<Estado, string> = {
  cubierto: "Cubierto",
  parcial: "Parcial",
  sin_cubrir: "Sin cubrir",
  no_aplica: "No aplica",
};

/** Lo que se pregunta y qué se contesta, para la hoja que abre la ficha. */
export const PREGUNTAS: Record<
  PreguntaDeProteccion,
  { titulo: string; nota: string; si: string; no: string }
> = {
  cotizaSeguroSocial: {
    titulo: "¿Cotizás al seguro social?",
    nota: "Si te incapacitás, la CCSS paga una parte de tu salario. No reemplaza un seguro de incapacidad, pero cuenta.",
    si: "Sí, cotizo",
    no: "No cotizo",
  },
  tieneVehiculo: {
    titulo: "¿Tenés vehículo?",
    nota: "Si no tenés, ese riesgo no aplica y no cuenta entre los que te faltan.",
    si: "Sí, tengo",
    no: "No tengo",
  },
};

export type FichaDeRiesgo = {
  id: RiesgoId;
  nombre: string;
  estado: Estado;
  /** «Cubierto», «Parcial», «Sin cubrir», «No aplica». */
  chip: string;
  nota: string;
  /** Si tocar la ficha abre una pregunta: el estado depende de lo que la persona conteste. */
  pregunta: PreguntaDeProteccion | null;
};

export type PatrimonioProteccionV2 = {
  /** «3 pólizas · ₡48.000 al mes». */
  ojo: string;
  cubiertos: number;
  /** «de 5». */
  deCuantos: string;
  veredicto: { texto: string; tono: "pos" | "warn" };
  fichas: FichaDeRiesgo[];
  /** El enlace a Planes · Fondos. */
  aguante: { titulo: string; nota: string };
};

export type EntradaDeProteccion = {
  hoyISO: string;
  /** Todas las pólizas registradas, de cualquier tipo. */
  polizas: { tipo: Tipo; aseguradora: string | null; renovacion: string | null }[];
  /** La suma asegurada de cada póliza que la tiene, ya en la moneda de la persona. */
  sumas: { tipo: Tipo; suma: number }[];
  /** Lo que cuestan todas las pólizas en un año, en la moneda de la persona. */
  primaAnual: number;
  /** Los meses de gasto esencial que cubren los fondos; `null` si no se conoce ese gasto. */
  mesesCubiertos: number | null;
  /** Si cotiza al seguro social; `null` si no lo dijo. */
  cotizaSeguroSocial?: boolean | null;
  /** Si tiene vehículo (lo dijo, o tiene un crédito de vehículo vigente); `null` si no se sabe. */
  tieneVehiculo?: boolean | null;
};

export function patrimonioProteccionV2(
  entrada: EntradaDeProteccion,
  fmt: (n: number) => string,
  /** «₡25 M»: el importe abreviado de la casa. */
  fmtCorto: (n: number) => string,
  /** «mar 2027», de una fecha ISO. */
  fmtMes: (iso: string) => string,
  /** «3,9»: un decimal con la puntuación de la casa. */
  fmtMeses: (n: number) => string,
): PatrimonioProteccionV2 {
  const e = entrada;

  // ── Una ficha por riesgo ────────────────────────────────────────────────────────────────
  const fichas: FichaDeRiesgo[] = RIESGOS.map((r) => {
    const tipos: readonly Tipo[] = r.tipos;
    const suyas = e.polizas.filter((p) => tipos.includes(p.tipo));
    const ficha = (
      estado: Estado,
      nota: string,
      pregunta: PreguntaDeProteccion | null = null,
    ): FichaDeRiesgo => ({
      id: r.id,
      nombre: r.nombre,
      estado,
      chip: CHIP[estado],
      nota,
      pregunta,
    });
    if (suyas.length === 0) {
      // Sin póliza, dos riesgos dependen de algo que solo la persona sabe.
      if (r.id === "vehiculo") {
        if (e.tieneVehiculo === false)
          return ficha("no_aplica", "No tenés vehículo", "tieneVehiculo");
        if (e.tieneVehiculo == null)
          return ficha("sin_cubrir", "¿Tenés vehículo?", "tieneVehiculo");
      }
      if (r.id === "ingresos") {
        if (e.cotizaSeguroSocial === true)
          return ficha("parcial", "Solo el seguro social", "cotizaSeguroSocial");
        return ficha(
          "sin_cubrir",
          e.cotizaSeguroSocial === false ? r.sinPoliza : "¿Cotizás al seguro social?",
          "cotizaSeguroSocial",
        );
      }
      return ficha("sin_cubrir", r.sinPoliza);
    }

    // Con póliza, pero a medias: salud sin gastos mayores, o todas con la renovación ya pasada.
    if (r.id === "salud" && !suyas.some((p) => p.tipo === SALUD_ESENCIAL))
      return ficha("parcial", "Falta el de gastos mayores");
    const fechas = suyas.map((p) => p.renovacion).filter((f): f is string => Boolean(f));
    const vigentes = fechas.filter((f) => f >= e.hoyISO).sort();
    if (fechas.length === suyas.length && vigentes.length === 0)
      return ficha("parcial", `Se renovaba en ${fmtMes(fechas.sort().at(-1)!)}`);

    const suma = e.sumas.filter((s) => tipos.includes(s.tipo)).reduce((t, s) => t + s.suma, 0);
    const porSuma = suma > 0 ? `${fmtCorto(suma)} de suma asegurada` : null;
    const porRenovacion = vigentes[0] ? `Se renueva en ${fmtMes(vigentes[0])}` : null;
    const aseguradora = suyas.map((p) => p.aseguradora?.trim()).find(Boolean);
    return ficha(
      "cubierto",
      (r.primero === "suma" ? (porSuma ?? porRenovacion) : (porRenovacion ?? porSuma)) ??
        (aseguradora ? `Con ${aseguradora}` : "Póliza registrada"),
    );
  });

  // ── El titular ──────────────────────────────────────────────────────────────────────────
  const cubiertos = fichas.filter((f) => f.estado === "cubierto").length;
  // Un riesgo que no aplica (no tiene vehículo) no cuenta: ni entre los cubiertos ni entre los que faltan.
  const aplican = RIESGOS.filter((r) => fichas.find((f) => f.id === r.id)!.estado !== "no_aplica");
  const expuestos = aplican.filter((r) => fichas.find((f) => f.id === r.id)!.estado !== "cubierto");
  const losN = `Los ${EN_PALABRAS[aplican.length]!.toLowerCase()} riesgos`;
  let veredicto: PatrimonioProteccionV2["veredicto"];
  if (expuestos.length === 0) veredicto = { texto: `${losN} tienen póliza`, tono: "pos" };
  else if (e.polizas.length === 0)
    veredicto = { texto: "Todavía no hay pólizas registradas", tono: "warn" };
  else if (expuestos.length <= 2) {
    // «Tu casa y tus ingresos están expuestos»: concuerda en número y en género.
    const [a, b] = expuestos;
    const variosOPlural = Boolean(b) || a!.plural;
    const femenino = expuestos.every((r) => r.femenino);
    const cuales = b ? `${a!.tuyo} y ${b.tuyo}` : a!.tuyo;
    const frase = `${cuales} ${variosOPlural ? "están" : "está"} expuest${femenino ? "a" : "o"}${
      variosOPlural ? "s" : ""
    }`;
    veredicto = { texto: frase.charAt(0).toUpperCase() + frase.slice(1), tono: "warn" };
  } else
    veredicto = {
      texto:
        expuestos.length === aplican.length
          ? `${losN} están expuestos`
          : `${EN_PALABRAS[expuestos.length]} de los ${EN_PALABRAS[aplican.length]!.toLowerCase()} riesgos están expuestos`,
      tono: "warn",
    };

  // ── El ojo ──────────────────────────────────────────────────────────────────────────────
  const cuantas = e.polizas.length;
  const alMes = Math.round(e.primaAnual / 12);
  const ojo =
    cuantas === 0
      ? "Sin pólizas"
      : `${cuantas} ${cuantas === 1 ? "póliza" : "pólizas"}${alMes > 0 ? ` · ${fmt(alMes)} al mes` : ""}`;

  // ── Sin ingresos, cuánto se aguanta ─────────────────────────────────────────────────────
  const m = e.mesesCubiertos;
  let aguante: PatrimonioProteccionV2["aguante"];
  if (m === null)
    aguante = {
      titulo: "¿Cuánto aguantás sin ingresos?",
      nota: "Lo dice tu fondo de emergencia.",
    };
  else if (m < 0.05)
    aguante = {
      titulo: "Sin ingresos, hoy no hay colchón",
      nota: "Tu fondo de emergencia todavía está en cero.",
    };
  else {
    // «4 meses» si es entero (o casi); si no, con su decimal.
    const entero = Math.abs(m - Math.round(m)) < 0.05;
    const cuanto = entero
      ? `${Math.round(m)} ${Math.round(m) === 1 ? "mes" : "meses"}`
      : `${fmtMeses(m)} meses`;
    aguante = {
      titulo: `Sin ingresos, aguantás ${cuanto}`,
      nota: "Es lo que cubre tu fondo de emergencia.",
    };
  }

  return { ojo, cubiertos, deCuantos: `de ${aplican.length}`, veredicto, fichas, aguante };
}
