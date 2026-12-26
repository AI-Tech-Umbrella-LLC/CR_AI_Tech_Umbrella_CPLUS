/**
 * Las constantes de la vitrina del sistema 2.0. Son cifras de EJEMPLO, inventadas: el repositorio
 * es público y la vitrina no lee datos de nadie.
 */
import type { ColumnaV2, FilaV2 } from "../../components/sistema/tabla-financiera-v2";
import type { OpcionV2 } from "../../components/sistema/selector-v2";

/** Los tokens que se muestran como muestra de color. Todos de `tokens-semanticos-v2.css`. */
export const COLORES = [
  "--color-fondo",
  "--color-superficie",
  "--color-superficie-2",
  "--color-superficie-3",
  "--color-acento",
  "--texto",
  "--texto-secundario",
  "--texto-tenue",
  "--estado-positivo",
  "--estado-negativo",
  "--estado-aviso",
  "--estado-info",
] as const;

export const SERIES = [
  "--serie-1",
  "--serie-2",
  "--serie-3",
  "--serie-4",
  "--serie-5",
  "--serie-6",
] as const;

export const TIPOGRAFIA = [
  { token: "--titulo-1", muestra: "Patrimonio" },
  { token: "--titulo-2", muestra: "De qué está hecho" },
  { token: "--cuerpo", muestra: "Lo que entra y lo que sale este mes." },
  { token: "--etiqueta", muestra: "Patrimonio neto" },
  { token: "--nota", muestra: "Actualizado hoy" },
] as const;

/** Las cifras de ejemplo caben a 320 px: la cifra principal de 54 px (dirección C) no admite
 * más de siete caracteres en una tarjeta de ese ancho. */
export const CIFRAS = [
  { token: "--cifra-principal", muestra: "₡84.500" },
  { token: "--cifra-media", muestra: "₡248.000" },
  { token: "--cifra-fila", muestra: "₡84.500" },
  { token: "--cifra-tabla", muestra: "₡7.500.000" },
] as const;

export const RADIOS = [
  "--radio-campo",
  "--radio-boton",
  "--radio-tarjeta",
  "--radio-vidrio",
  "--radio-hoja",
] as const;

export const ELEVACIONES = ["--elev-0", "--elev-1", "--elev-3"] as const;

export const ESPACIOS = [
  "--esp-1",
  "--esp-2",
  "--esp-3",
  "--esp-4",
  "--esp-5",
  "--esp-6",
  "--esp-7",
] as const;

export const SOBRES: OpcionV2[] = [
  { valor: "comida", texto: "Comida" },
  { valor: "transporte", texto: "Transporte" },
  { valor: "casa", texto: "Casa" },
  { valor: "salud", texto: "Salud" },
];

export const COLUMNAS: ColumnaV2[] = [
  { clave: "concepto", titulo: "Concepto" },
  { clave: "monto", titulo: "Monto", tipo: "monto" },
  { clave: "parte", titulo: "Del total", tipo: "porcentaje" },
];

/** El total llega HECHO, como de un motor: la tabla no suma. */
export const FILAS: FilaV2[] = [
  { concepto: "Ahorro en metas y fondos", monto: 8_475_000, parte: 0.36 },
  { concepto: "Vehículo", monto: 7_500_000, parte: 0.32 },
  { concepto: "Deudas", monto: -4_490_000, parte: -0.19 },
];

export const TOTAL: FilaV2 = { concepto: "Patrimonio neto", monto: 19_145_000, parte: "" };
