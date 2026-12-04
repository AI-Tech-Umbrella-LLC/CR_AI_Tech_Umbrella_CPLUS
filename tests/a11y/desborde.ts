/**
 * Quién desborda. `scrollWidth − innerWidth` dice CUÁNTO se sale la página; esto dice QUIÉN la
 * ensancha, que es lo que hace falta para arreglarlo sin adivinar.
 *
 * No alcanza con mirar qué cajas son más anchas que la ventana: cuando un elemento ensancha la
 * columna, TODAS las tarjetas de esa columna quedan anchas, y el culpable se pierde entre las
 * estiradas (así falló la primera versión de este ayudante). El culpable es el que NO PUEDE ser
 * más angosto: aquel cuyo ancho mínimo intrínseco (`min-content`) no cabe. Eso es lo que se mide,
 * poniéndole un instante `width: min-content` a cada candidato.
 *
 * Se reportan los más profundos (un ancestro no cabe porque su hijo no cabe: importa el hijo) y se
 * saltan los que están fuera del flujo (`absolute`/`fixed`): esos no ensanchan a nadie.
 */
import type { Page } from "@playwright/test";

/**
 * Afirma que la página no se sale de la ventana y que `selector` termina dentro de ella. Si no,
 * el error dice quién la ensancha. El diagnóstico solo corre cuando ya falló: toca estilos en
 * línea para medir y puede dejar un `style=""` vacío en los elementos.
 */
export async function sinDesborde(page: Page, selector: string): Promise<void> {
  const m = await page.evaluate((sel) => {
    const caja = document.querySelector(sel)!.getBoundingClientRect();
    return {
      derecha: Math.round(caja.right),
      ancho: window.innerWidth,
      desborde: document.documentElement.scrollWidth - window.innerWidth,
    };
  }, selector);
  if (m.desborde > 0 || m.derecha > m.ancho) {
    throw new Error(
      `la página desborda ${m.desborde} px y «${selector}» llega a ${m.derecha} de ${m.ancho} — ` +
        (await quienDesborda(page)),
    );
  }
}

export async function quienDesborda(page: Page, max = 6): Promise<string> {
  return page.evaluate((tope) => {
    const ancho = window.innerWidth;
    // El contenido nunca dispone de la ventana entera: hay márgenes. 30 px es el mínimo del shell.
    const cabe = ancho - 30;

    const fueraDeFlujo = new WeakSet<Element>();
    const candidatos: HTMLElement[] = [];
    for (const e of document.querySelectorAll<HTMLElement>("body *")) {
      const padre = e.parentElement;
      const posicion = getComputedStyle(e).position;
      if ((padre && fueraDeFlujo.has(padre)) || posicion === "absolute" || posicion === "fixed") {
        fueraDeFlujo.add(e);
        continue;
      }
      if (e instanceof HTMLElement && e.getBoundingClientRect().width > 0) candidatos.push(e);
    }

    const minimo = new Map<Element, number>();
    for (const e of candidatos) {
      const previo = e.getAttribute("style");
      e.style.setProperty("width", "min-content", "important");
      e.style.setProperty("min-width", "0", "important");
      e.style.setProperty("max-width", "none", "important");
      e.style.setProperty("flex", "none", "important");
      minimo.set(e, e.getBoundingClientRect().width);
      if (previo === null) e.removeAttribute("style");
      else e.setAttribute("style", previo);
    }

    const noCabe = (e: Element) => (minimo.get(e) ?? 0) > cabe;
    const culpables = candidatos.filter((e) => noCabe(e) && ![...e.children].some(noCabe));
    if (culpables.length === 0) return "nadie tiene un mínimo que no quepa";

    const nombre = (e: Element) => {
      const clases =
        typeof e.className === "string" ? e.className.trim().split(/\s+/).filter(Boolean) : [];
      const marca = [...e.attributes].find((a) => a.name.startsWith("data-"))?.name;
      const texto = (e.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 32);
      return (
        e.tagName.toLowerCase() +
        (clases.length ? `.${clases.slice(0, 2).join(".")}` : "") +
        (marca ? `[${marca}]` : "") +
        (texto ? ` «${texto}»` : "")
      );
    };
    return (
      `no pueden medir menos de ${cabe} px: ` +
      culpables
        .sort((a, b) => (minimo.get(b) ?? 0) - (minimo.get(a) ?? 0))
        .slice(0, tope)
        .map((e) => `${nombre(e)} (mínimo ${Math.round(minimo.get(e) ?? 0)})`)
        .join(" · ")
    );
  }, max);
}
