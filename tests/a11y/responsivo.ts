/**
 * Medición responsiva compartida por `responsivo-web.spec.ts` y `responsivo-movil-v2.spec.ts`.
 *
 * Mide dos cosas en la página ya cargada:
 * - desborde: cuánto más ancho que la ventana es el documento (scroll horizontal);
 * - cortes: elementos con texto propio cuyo contenido no cabe en su caja y que no lo
 *   resuelven con elipsis, con scroll propio ni con un recorte de líneas declarado.
 *
 * No juzga si el diseño se ve bien: eso sigue siendo la revisión visual.
 */
import type { Page } from "@playwright/test";

export type Medicion = { desborde: number; cortes: string[] };

export async function medirResponsivo(page: Page): Promise<Medicion> {
  return page.evaluate(() => {
    const doc = document.scrollingElement ?? document.documentElement;
    const desborde = doc.scrollWidth - window.innerWidth;
    const cortes: string[] = [];
    for (const e of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
      if (cortes.length >= 10) break;
      if (e.closest('[inert],[aria-hidden="true"],[hidden],svg,script,style,noscript,template,input,textarea,select')) continue;
      // El contenido de un <details> cerrado no se ve (solo su <summary>).
      const cerrado = e.closest("details:not([open])");
      if (cerrado && !e.closest("summary")) continue;
      const textoPropio = Array.from(e.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? "").trim());
      if (!textoPropio) continue;
      const cs = getComputedStyle(e);
      if (cs.display === "inline" || cs.display === "contents" || cs.visibility === "hidden") continue;
      if (e.clientWidth <= 1 || e.getClientRects().length === 0) continue;
      if (cs.position === "absolute" && (cs.clip !== "auto" || cs.clipPath !== "none")) continue; // solo lector de pantalla
      if (cs.textOverflow === "ellipsis") continue;
      if (cs.overflowX === "auto" || cs.overflowX === "scroll") continue;
      if ((cs as CSSStyleDeclaration & { webkitLineClamp?: string }).webkitLineClamp && (cs as CSSStyleDeclaration & { webkitLineClamp?: string }).webkitLineClamp !== "none") continue;
      if (e.scrollWidth > e.clientWidth + 1) {
        const clase = typeof e.className === "string" && e.className ? `.${e.className.split(/\s+/)[0]}` : "";
        cortes.push(`${e.tagName.toLowerCase()}${clase}: «${(e.textContent ?? "").trim().slice(0, 40)}»`);
      }
    }
    return { desborde, cortes };
  });
}
