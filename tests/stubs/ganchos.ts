/**
 * React de mentira para probar un componente de cliente sin navegador: guarda el estado entre
 * pasadas y corre los efectos cuando cambian sus dependencias. `dibujar` llama al componente como
 * función y devuelve su árbol, sin expandir a los hijos; `buscar` recorre ese árbol.
 */
type Nodo = { type: unknown; props: Record<string, unknown> };
type Efecto = { deps?: unknown[]; limpiar?: void | (() => void) };

let casillas: unknown[] = [];
let i = 0;
let pendientes: (() => void)[] = [];
const iguales = (a?: unknown[], b?: unknown[]) =>
  !!a && !!b && a.length === b.length && a.every((v, k) => Object.is(v, b[k]));

export function reiniciar() {
  casillas = [];
}

export const ganchos = {
  useState(inicial: unknown) {
    const k = i++;
    if (!(k in casillas)) casillas[k] = typeof inicial === "function" ? inicial() : inicial;
    const poner = (v: unknown) => void (casillas[k] = typeof v === "function" ? v(casillas[k]) : v);
    return [casillas[k], poner];
  },
  useRef(inicial: unknown) {
    const k = i++;
    return (casillas[k] ??= { current: inicial });
  },
  useCallback(f: unknown, deps?: unknown[]) {
    const k = i++;
    const previo = casillas[k] as { f: unknown; deps?: unknown[] } | undefined;
    if (previo && iguales(previo.deps, deps)) return previo.f;
    casillas[k] = { f, deps };
    return f;
  },
  useMemo: (f: () => unknown) => f(),
  useTransition: () => [false, (f: () => void) => void f()],
  useEffect(correr: () => void | (() => void), deps?: unknown[]) {
    const k = i++;
    const previo = casillas[k] as Efecto | undefined;
    if (previo && iguales(previo.deps, deps)) return;
    pendientes.push(() => {
      previo?.limpiar?.();
      casillas[k] = { deps, limpiar: correr() } satisfies Efecto;
    });
  },
};

export function dibujar<P>(componente: (props: P) => unknown, props: P): unknown {
  i = 0;
  pendientes = [];
  const arbol = componente(props);
  for (const correr of pendientes) correr();
  return arbol;
}

/** Todos los elementos del árbol que cumplen. */
export function buscar(arbol: unknown, cumple: (n: Nodo) => boolean): Nodo[] {
  if (Array.isArray(arbol)) return arbol.flatMap((n) => buscar(n, cumple));
  if (!arbol || typeof arbol !== "object" || !("props" in arbol)) return [];
  const n = arbol as Nodo;
  return [...(cumple(n) ? [n] : []), ...buscar(n.props.children, cumple)];
}
