/**
 * Los destinos de la paleta «Buscar o ir a…» del shell v2 (`/m`, en el teléfono y en el escritorio).
 * Experience 2.0, M6 · paso 16 · PR 1 (doc 22, H-1 y H-2).
 *
 * La paleta de la web anterior (`items.ts`) apunta a las rutas web. Desde que el escritorio usa
 * el armazón de `/m` (`WEB_V2`), esas rutas redirigen y la paleta no se monta: acá van las mismas
 * fuentes (`nav-v2.ts`) con las rutas de `/m`. Nada se escribe a mano dos veces: un núcleo o una
 * vista nueva en `nav-v2.ts` aparece sola en la paleta.
 */
import { CONFIGURACION, NUCLEOS, bloqueadaSegunPlan, type Pestana } from "@/lib/constants/nav-v2";
import { RUTA_SOLO_V2 } from "@/app/(mobile)/m/lib/rutas-solo-v2";
import { SINONIMOS, type ItemPaleta } from "@/lib/command-palette/items";

/** La ruta especial que abre la hoja de registrar en vez de navegar. */
export const RUTA_REGISTRAR = "#registrar";

/** La ruta especial que abre la lista de atajos de teclado (doc 22, PR 4). */
export const RUTA_ATAJOS = "#atajos";

/** Más palabras para lo que solo existe en `/m`. */
const SINONIMOS_V2: Record<string, string[]> = {
  ...SINONIMOS,
  recurrentes: ["suscripciones", "cobros fijos", "pagos fijos", "mensualidades"],
  libertad: ["independencia", "retiro", "jubilacion", "libertad financiera"],
  plan: ["suscripcion", "pago", "cambiar de plan", "restaurar compras"],
  cuenta: ["ajustes", "configuracion", "preferencias", "perfil", "seguridad"],
};

/** La ruta `/m` de una vista: la propia del shell v2 si la tiene (Fondos, Asesor), si no `hrefM`. */
function rutaM(nucleoId: string, p: Pestana): string | null {
  return RUTA_SOLO_V2[`${nucleoId}:${p.id}`] ?? p.hrefM ?? null;
}

/**
 * «Administrar»: la pantalla anterior de cada vista, donde están las altas y la edición completa
 * (E-03). Hasta que se porten (pasos siguientes de M6), la paleta las deja a la vista por nombre.
 */
const ADMINISTRAR: Array<{
  id: string;
  etiqueta: string;
  ruta: string;
  palabras: string[];
  requiere?: "crecimiento";
}> = [
  {
    id: "metas",
    etiqueta: "Crear o editar metas",
    ruta: "/m/metas?administrar=1",
    palabras: ["nueva meta", "objetivo", "ahorro"],
  },
  {
    id: "deudas",
    etiqueta: "Crear o editar deudas",
    ruta: "/m/deudas?administrar=1",
    palabras: ["nueva deuda", "prestamo", "tarjeta", "estrategia"],
  },
  {
    id: "sobres",
    etiqueta: "Sobres y categorías",
    ruta: "/m/gastos?administrar=1",
    palabras: ["nuevo sobre", "categoria", "presupuesto", "copiar mes"],
  },
  {
    id: "fuentes",
    etiqueta: "Fuentes de ingreso",
    ruta: "/m/ingresos?administrar=1",
    palabras: ["nueva fuente", "salario", "sueldo"],
  },
  {
    id: "movimientos",
    etiqueta: "Reglas, cuentas, plantillas e importar",
    ruta: "/m/transacciones?administrar=1",
    palabras: ["importar csv", "cuentas bancarias", "reglas", "plantillas", "dividir"],
  },
  {
    id: "inversiones",
    etiqueta: "Crear o editar inversiones",
    ruta: "/m/inversiones?administrar=1",
    palabras: ["nueva inversion", "vender", "dividendos", "monitor de fondos"],
    requiere: "crecimiento",
  },
  {
    id: "polizas",
    etiqueta: "Agregar una póliza",
    ruta: "/m/proteccion?administrar=1&nueva=1",
    palabras: ["nueva poliza", "seguro", "cobertura"],
    requiere: "crecimiento",
  },
];

/**
 * Todos los destinos, en el orden en que se muestran sin consulta: acciones, los núcleos con sus
 * vistas, Administrar y Cuenta. Lo que pide Crecimiento lleva candado (igual que la barra) y
 * sigue a la vista: esconderlo sería no poder descubrirlo.
 */
export function construirItemsV2(conCrecimiento = true): ItemPaleta[] {
  const items: ItemPaleta[] = [
    {
      id: "accion-registrar",
      grupo: "Acciones",
      etiqueta: "Registrar un movimiento",
      ruta: RUTA_REGISTRAR,
      icono: "plus",
      palabras: ["gasto", "ingreso", "anotar", "traslado", "compra", "nuevo movimiento"],
    },
    {
      id: "accion-atajos",
      grupo: "Acciones",
      etiqueta: "Ver los atajos de teclado",
      ruta: RUTA_ATAJOS,
      icono: "info",
      palabras: ["teclado", "atajos", "teclas", "shortcuts", "ayuda"],
    },
  ];
  for (const nucleo of NUCLEOS) {
    for (const p of nucleo.tabs) {
      const ruta = rutaM(nucleo.id, p);
      // Las vistas con ancla (Fondos sin ruta propia) no tienen pantalla a la que ir.
      if (!ruta || ruta.includes("#")) continue;
      items.push({
        id: `${nucleo.id}-${p.id}`,
        grupo: nucleo.name,
        etiqueta: p.name,
        ruta,
        icono: nucleo.icon,
        palabras: [...(SINONIMOS_V2[p.id] ?? []), nucleo.name.toLowerCase()],
        bloqueada: bloqueadaSegunPlan(p, conCrecimiento),
      });
    }
  }
  for (const a of ADMINISTRAR) {
    items.push({
      id: `administrar-${a.id}`,
      grupo: "Administrar",
      etiqueta: a.etiqueta,
      ruta: a.ruta,
      icono: "gear",
      palabras: [...a.palabras, "administrar", "crear", "editar"],
      bloqueada: bloqueadaSegunPlan(a, conCrecimiento),
    });
  }
  for (const c of CONFIGURACION) {
    if (!c.hrefM) continue;
    items.push({
      id: `config-${c.id}`,
      grupo: "Cuenta",
      etiqueta: c.name,
      ruta: c.hrefM,
      icono: "gear",
      palabras: SINONIMOS_V2[c.id] ?? [],
    });
  }
  items.push({
    id: "config-plan",
    grupo: "Cuenta",
    etiqueta: "Mi plan",
    ruta: "/m/perfil/plan",
    icono: "gear",
    palabras: SINONIMOS_V2.plan ?? [],
  });
  return items;
}

/** El destino que busca la consulta en los movimientos (Transacciones abre con ella escrita). */
export function itemBuscarMovimientos(consulta: string): ItemPaleta | null {
  const q = consulta.trim();
  if (q.length < 2) return null;
  return {
    id: "buscar-movimientos",
    grupo: "Movimientos",
    etiqueta: `Buscar «${q}» en los movimientos`,
    ruta: `/m/transacciones?q=${encodeURIComponent(q)}`,
    icono: "search",
    palabras: [],
  };
}
