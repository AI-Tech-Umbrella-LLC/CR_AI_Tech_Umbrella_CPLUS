/**
 * Flujo · Transacciones de `/m` v2 — todo lo que la pantalla escribe y cómo se filtra. Puro: lo
 * usan el servidor (para armar los renglones) y el navegador (para buscar y filtrar sin volver al
 * servidor), y ninguno de los dos decide un texto por su cuenta.
 *
 * La pantalla es la del mockup `Flujo-Transacciones.dc.html`: el buscador, las cuatro píldoras
 * («Todo · Gastos · Ingresos · Sin sobre · N») y los movimientos agrupados por día, cada día con
 * su neto.
 *
 * Nada se decide de nuevo: qué entra y qué sale de la liquidez lo dice `describeMoneyFlow`, y qué
 * movimiento está «sin sobre» es la misma regla de la bandeja «Por clasificar»
 * (`selectUncategorized`).
 */

/** Los dibujos de la burbuja de un renglón; los trazos viven en `glifo-v2.tsx`. */
export type GlifoDeMovimiento =
  | "carrito"
  | "cubiertos"
  | "auto"
  | "corazon"
  | "casa"
  | "ingreso"
  | "gasto"
  | "pregunta"
  | "traslado"
  | "meta"
  | "inversion";

export type FiltroDeMovimientos = "todo" | "gastos" | "ingresos" | "sin_sobre";

const FILTROS_DE_MOVIMIENTOS: readonly FiltroDeMovimientos[] = [
  "todo",
  "gastos",
  "ingresos",
  "sin_sobre",
];

/** El filtro que trae la dirección (`?filtro=`), o «todo» si no trae uno conocido. */
export function filtroDeLaDireccion(valor: string | null | undefined): FiltroDeMovimientos {
  return FILTROS_DE_MOVIMIENTOS.find((f) => f === valor) ?? "todo";
}

/**
 * La dirección con la búsqueda y el filtro de la lista (doc 22, PR 3, H-4): al volver a
 * Transacciones se encuentran como se dejaron. Lo vacío y «todo» no se escriben; los demás
 * parámetros quedan como estaban.
 */
export function direccionConBusqueda(
  busqueda: string,
  { texto, filtro }: { texto: string; filtro: FiltroDeMovimientos },
): string {
  const p = new URLSearchParams(busqueda);
  const q = texto.trim();
  if (q) p.set("q", q);
  else p.delete("q");
  if (filtro !== "todo") p.set("filtro", filtro);
  else p.delete("filtro");
  const s = p.toString();
  return s ? `?${s}` : "";
}

export type FilaDeMovimiento = {
  id: string;
  titulo: string;
  /** «Supermercado · tarjeta», «Ingreso · trabajo independiente», «Sin sobre · tocá para asignar». */
  detalle: string;
  /** «−₡18.400», «+₡180.000»; sin signo si no toca la liquidez. */
  monto: string;
  /** Entra plata: el importe va en verde y la burbuja también. */
  entra: boolean;
  glifo: GlifoDeMovimiento;
  /** Gasto o ingreso sin categoría: burbuja de aviso y, al tocarlo, se le asigna un sobre. */
  sinSobre: boolean;
  /** Se le puede cambiar el sobre o borrar acá (no viene de una deuda, una meta o una inversión). */
  gestionable: boolean;
  tipo: "gasto" | "ingreso" | "otro";
  /** El sobre que tiene hoy, para marcarlo en la hoja de sobres. */
  sobreId: string | null;
  /** Lo que suma al neto del día, en la moneda de la cuenta: positivo si entra. */
  valor: number;
  /** Dónde busca el buscador: comercio, nota y detalle (con el sobre), sin acentos ni mayúsculas. */
  busqueda: string;
  /** El importe en cifras corridas («18400»), para buscar por monto. */
  cifras: string;
  /** Lo que se puede corregir del movimiento en su hoja; `null` si no es gestionable acá. */
  edicion: EdicionDeMovimiento | null;
};

/**
 * Lo que tiene un movimiento tal como está guardado, para su hoja de edición. El tipo no se
 * cambia (como en la web): un gasto mal cargado como ingreso se borra y se vuelve a registrar.
 */
export type EdicionDeMovimiento = {
  tipo: "gasto" | "ingreso";
  /** El importe en su moneda, positivo. */
  monto: number;
  moneda: string;
  /** YYYY-MM-DD. */
  fecha: string;
  comercio: string;
  nota: string;
  cuentaId: string | null;
  sobreId: string | null;
  /** De dónde vino (`manual`, `scanned`, `imported`…): editarlo no le cambia el origen. */
  origen: string;
  /** «Cómo llegó», para leer: «Apple Pay y correo de BAC». null si no hay nada que decir. */
  llego: string | null;
};

export type DiaDeMovimientos = {
  fecha: string;
  /** «Hoy · jue 18», «Mié 17». */
  rotulo: string;
  filas: FilaDeMovimiento[];
};

export type FlujoTransaccionesV2 = {
  /** «Día 18 de 31» / «Mes cerrado». */
  ojo: string;
  dias: DiaDeMovimientos[];
  /** Las píldoras, en el orden del mockup; «Sin sobre · N» solo si hay alguno. */
  filtros: { id: FiltroDeMovimientos; etiqueta: string }[];
  /** Lo que se dice si el mes no tiene ningún movimiento; `null` si tiene. */
  vacio: { titulo: string; nota: string } | null;
};

const DIA_CORTO = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/** Sin acentos ni mayúsculas, para comparar texto escrito a mano. */
export function sinAcentos(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** «Hoy · jue 18» si es hoy; si no, «Mié 17». */
export function rotuloDelDia(fecha: string, hoyISO: string): string {
  const [a, m, d] = fecha.split("-").map(Number) as [number, number, number];
  const dia = DIA_CORTO[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]!;
  return fecha === hoyISO
    ? `Hoy · ${dia} ${d}`
    : `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${d}`;
}

/**
 * Un nombre propio en medio de una frase: «Trabajo independiente» → «trabajo independiente». Solo
 * baja la inicial de una palabra común; una sigla o un nombre con mayúsculas adentro («BAC»,
 * «PayPal») queda como está.
 */
export function enMedioDeFrase(nombre: string): string {
  const primera = nombre.split(/\s+/)[0] ?? "";
  return primera.length > 1 && primera.slice(1) === primera.slice(1).toLowerCase()
    ? nombre.charAt(0).toLowerCase() + nombre.slice(1)
    : nombre;
}

/** Cómo se nombra la cuenta de la que salió, como en el mockup: «tarjeta», «efectivo». */
const CUENTA: Record<string, string> = {
  tarjeta: "tarjeta",
  efectivo: "efectivo",
  banco: "cuenta",
};

const POR_NOMBRE: [RegExp, GlifoDeMovimiento][] = [
  [/restaur|comida fuera|comer fuera|cafe|soda|almuerzo|delivery/, "cubiertos"],
  [/super|mercado|abarrote|despensa|feria|aliment/, "carrito"],
  [/gasolin|combustible|transporte|automovil|vehicul|carro|taxi|uber|bus\b|peaje|parqueo/, "auto"],
  [/salud|farmac|medic|doctor|clinic|dentist|gimnas/, "corazon"],
  [/vivienda|alquiler|hipoteca|casa|hogar|condominio/, "casa"],
];
const POR_ICONO: Record<string, GlifoDeMovimiento> = {
  home: "casa",
  car: "auto",
  food: "carrito",
  heart: "corazon",
};

/**
 * Qué dibujo lleva la burbuja. Primero lo que el movimiento ES (sin sobre, ingreso, traslado, un
 * aporte a una meta o a una inversión); después el sobre: por su nombre —el mockup distingue el
 * supermercado del restaurante, que comparten frasco— y, si el nombre no dice nada, por el ícono
 * de su frasco.
 */
export function glifoDelMovimiento(m: {
  tipo: "ingreso" | "gasto" | "transferencia" | "ajuste";
  sinSobre: boolean;
  vinculo: string;
  sobre: string | null;
  icono: string | null;
}): GlifoDeMovimiento {
  if (m.sinSobre) return "pregunta";
  if (m.tipo === "ingreso") return "ingreso";
  if (m.tipo !== "gasto") return "traslado";
  if (m.vinculo === "goal") return "meta";
  if (m.vinculo === "holding") return "inversion";
  const nombre = sinAcentos(m.sobre ?? "");
  for (const [patron, glifo] of POR_NOMBRE) if (patron.test(nombre)) return glifo;
  return (m.icono && POR_ICONO[m.icono]) || "gasto";
}

export type MovimientoDeEntrada = {
  id: string;
  /** YYYY-MM-DD. */
  fecha: string;
  tipo: "ingreso" | "gasto" | "transferencia" | "ajuste";
  /** Lo que le hace a la liquidez, según `describeMoneyFlow`. */
  efecto: "in" | "out" | "neutral";
  comercio: string | null;
  nota: string | null;
  sobreId: string | null;
  sobre: string | null;
  /** El ícono del sobre o, si no tiene, el de su frasco. */
  icono: string | null;
  /** De qué tipo de cuenta salió: `tarjeta`, `efectivo`, `banco`, `otro`. */
  cuenta: string | null;
  /** El importe en su propia moneda, y esa moneda. */
  monto: number;
  moneda: string;
  /** El mismo importe en la moneda de la cuenta, para el neto del día. */
  enMonedaPrincipal: number;
  /** `none` o la entidad de la que viene (`debt`, `goal`, `holding`, `policy`, `rental`). */
  vinculo: string;
  /** La cuenta de la que salió o a la que entró. */
  cuentaId?: string | null;
  /** De dónde vino el movimiento (`manual`, `scanned`, `imported`…). */
  origen?: string;
  /** Lo mismo, dicho para la persona. */
  llego?: string | null;
};

export function flujoTransaccionesV2(
  entrada: {
    enCurso: boolean;
    hoyISO: string;
    diasDelMes: number;
    movimientos: MovimientoDeEntrada[];
  },
  fmt: (n: number, moneda: string) => string,
): FlujoTransaccionesV2 {
  const e = entrada;
  const porDia = new Map<string, FilaDeMovimiento[]>();
  let sinSobre = 0;

  for (const m of e.movimientos) {
    const esGastoOIngreso = m.tipo === "gasto" || m.tipo === "ingreso";
    const leFaltaSobre = esGastoOIngreso && m.sobreId === null;
    if (leFaltaSobre) sinSobre += 1;

    const importe = fmt(Math.abs(m.monto), m.moneda);
    const cuenta = m.cuenta ? CUENTA[m.cuenta] : undefined;
    const detalle = leFaltaSobre
      ? "Sin sobre · tocá para asignar"
      : m.tipo === "transferencia"
        ? "Entre cuentas"
        : m.tipo === "ajuste"
          ? "Ajuste de saldo"
          : m.tipo === "ingreso"
            ? `Ingreso · ${enMedioDeFrase(m.sobre ?? "sin categoría")}`
            : [m.sobre ?? "Gasto", cuenta].filter(Boolean).join(" · ");

    const gestionable = esGastoOIngreso && m.vinculo === "none";
    const fila: FilaDeMovimiento = {
      id: m.id,
      titulo:
        m.comercio?.trim() ||
        m.nota?.trim() ||
        m.sobre ||
        (m.tipo === "ingreso" ? "Ingreso" : m.tipo === "gasto" ? "Gasto" : "Movimiento"),
      detalle,
      monto: m.efecto === "in" ? `+${importe}` : m.efecto === "out" ? `−${importe}` : importe,
      entra: m.efecto === "in",
      glifo: glifoDelMovimiento({
        tipo: m.tipo,
        sinSobre: leFaltaSobre,
        vinculo: m.vinculo,
        sobre: m.sobre,
        icono: m.icono,
      }),
      sinSobre: leFaltaSobre,
      gestionable,
      tipo: esGastoOIngreso ? (m.tipo as "gasto" | "ingreso") : "otro",
      sobreId: m.sobreId,
      valor:
        m.efecto === "in"
          ? Math.abs(m.enMonedaPrincipal)
          : m.efecto === "out"
            ? -Math.abs(m.enMonedaPrincipal)
            : 0,
      // El sobre ya viene en el detalle.
      busqueda: sinAcentos([m.comercio, m.nota, detalle].filter(Boolean).join(" ")),
      cifras: String(Math.round(Math.abs(m.monto))),
      edicion: gestionable
        ? {
            tipo: m.tipo as "gasto" | "ingreso",
            monto: Math.abs(m.monto),
            moneda: m.moneda,
            fecha: m.fecha,
            comercio: m.comercio?.trim() ?? "",
            nota: m.nota?.trim() ?? "",
            cuentaId: m.cuentaId ?? null,
            sobreId: m.sobreId,
            origen: m.origen ?? "manual",
            llego: m.llego ?? null,
          }
        : null,
    };
    const delDia = porDia.get(m.fecha);
    if (delDia) delDia.push(fila);
    else porDia.set(m.fecha, [fila]);
  }

  return {
    ojo: e.enCurso ? `Día ${Number(e.hoyISO.slice(8, 10))} de ${e.diasDelMes}` : "Mes cerrado",
    // Del día más reciente al más viejo; dentro del día, el orden en que llegaron.
    dias: [...porDia.entries()]
      .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
      .map(([fecha, filas]) => ({ fecha, rotulo: rotuloDelDia(fecha, e.hoyISO), filas })),
    filtros: [
      { id: "todo", etiqueta: "Todo" },
      { id: "gastos", etiqueta: "Gastos" },
      { id: "ingresos", etiqueta: "Ingresos" },
      ...(sinSobre > 0 ? [{ id: "sin_sobre" as const, etiqueta: `Sin sobre · ${sinSobre}` }] : []),
    ],
    vacio:
      e.movimientos.length > 0
        ? null
        : e.enCurso
          ? {
              titulo: "Todavía no hay movimientos este mes",
              nota: "Registrá el primero con el botón de abajo.",
            }
          : {
              titulo: "Ese mes no tuvo movimientos",
              nota: "Lo que registres con una fecha de ese mes va a aparecer acá.",
            },
  };
}

/** Lo que se dice cuando el filtro o la búsqueda no dejan nada a la vista. */
export function sinCoincidencias(criterio: { filtro: FiltroDeMovimientos; texto: string }): string {
  const texto = criterio.texto.trim();
  if (texto) return `Nada coincide con «${texto}».`;
  return criterio.filtro === "gastos"
    ? "No hay gastos en este mes."
    : criterio.filtro === "ingresos"
      ? "No hay ingresos en este mes."
      : criterio.filtro === "sin_sobre"
        ? "Todos los movimientos tienen sobre."
        : "No hay movimientos en este mes.";
}

/** Lo que pregunta la hoja antes de borrar: qué se borra y que no tiene vuelta. */
export function confirmacionDeBorrado(fila: Pick<FilaDeMovimiento, "titulo" | "monto">): string {
  return `${fila.titulo} · ${fila.monto}. No se puede deshacer.`;
}

/** ¿El renglón pasa el filtro y la búsqueda? Cada palabra buscada tiene que aparecer. */
export function pasaElFiltro(
  fila: Pick<FilaDeMovimiento, "tipo" | "sinSobre" | "busqueda" | "cifras">,
  criterio: { filtro: FiltroDeMovimientos; texto: string },
): boolean {
  if (criterio.filtro === "gastos" && fila.tipo !== "gasto") return false;
  if (criterio.filtro === "ingresos" && fila.tipo !== "ingreso") return false;
  if (criterio.filtro === "sin_sobre" && !fila.sinSobre) return false;

  for (const palabra of sinAcentos(criterio.texto).split(/\s+/).filter(Boolean)) {
    // «18.400», «₡18400» y «18,400» buscan el mismo monto: valen las cifras. Una palabra con
    // letras («uber2») no es un monto, aunque traiga un número.
    const cifras = /[a-z]/.test(palabra) ? "" : palabra.replace(/\D/g, "");
    const porMonto = cifras.length > 0 && fila.cifras.includes(cifras);
    if (!porMonto && !fila.busqueda.includes(palabra)) return false;
  }
  return true;
}

export type DiaALaVista = DiaDeMovimientos & {
  /** El neto de lo que se ve de ese día: «−₡23.700», «+₡154.300», «₡0». */
  neto: string;
};

/**
 * Los días con lo que pasa el filtro y la búsqueda, cada uno con el neto de lo que muestra (un día
 * filtrado por «Gastos» dice cuánto se gastó, no el neto de lo que quedó escondido). Un día sin
 * nada que mostrar no aparece.
 */
export function diasALaVista(
  dias: DiaDeMovimientos[],
  criterio: { filtro: FiltroDeMovimientos; texto: string },
  fmt: (n: number) => string,
): DiaALaVista[] {
  return dias.flatMap((dia) => {
    const filas = dia.filas.filter((f) => pasaElFiltro(f, criterio));
    if (filas.length === 0) return [];
    const neto = Math.round(filas.reduce((s, f) => s + f.valor, 0) * 100) / 100;
    return [
      {
        ...dia,
        filas,
        neto: neto > 0 ? `+${fmt(neto)}` : neto < 0 ? `−${fmt(-neto)}` : fmt(0),
      },
    ];
  });
}
