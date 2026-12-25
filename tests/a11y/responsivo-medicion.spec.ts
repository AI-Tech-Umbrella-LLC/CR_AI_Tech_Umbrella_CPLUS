/**
 * La medición responsiva, probada sobre HTML armado a propósito: que detecte lo que tiene que
 * detectar y que no marque lo legítimo. Sin servidor ni sesión.
 */
import { expect, test } from "@playwright/test";

import { medirResponsivo } from "./responsivo";

test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 320, height: 600 } });

const pagina = (cuerpo: string) => `<!doctype html><html><body style="margin:0;font:16px sans-serif">${cuerpo}</body></html>`;

test("detecta scroll horizontal", async ({ page }) => {
  await page.setContent(pagina('<div style="width:600px">ancho</div>'));
  expect((await medirResponsivo(page)).desborde).toBeGreaterThan(1);
});

test("detecta texto cortado sin elipsis", async ({ page }) => {
  await page.setContent(
    pagina('<p style="width:120px;white-space:nowrap;overflow:hidden">Libre para gastar este mes completo</p>'),
  );
  expect((await medirResponsivo(page)).cortes).toHaveLength(1);
});

test("detecta texto que se sale de su caja", async ({ page }) => {
  await page.setContent(pagina('<p style="width:120px">from:notificaciones@banco-de-ejemplo.example</p>'));
  expect((await medirResponsivo(page)).cortes).toHaveLength(1);
});

test("no marca lo legítimo", async ({ page }) => {
  await page.setContent(
    pagina(
      [
        '<p style="width:120px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Libre para gastar este mes</p>',
        '<div style="width:120px;overflow-x:auto;white-space:nowrap"><span style="display:inline-block">Píldora uno</span> <span style="display:inline-block">Píldora dos</span> <span style="display:inline-block">Píldora tres</span></div>',
        '<details><summary>Pregunta</summary><p style="width:120px">from:notificaciones@banco-de-ejemplo.example</p></details>',
        '<span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap">Solo para lector de pantalla con texto largo</span>',
        '<p style="width:120px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">Un texto largo recortado a dos líneas a propósito</p>',
        "<p>Texto normal que cabe y se acomoda en varias líneas sin problema.</p>",
        '<style>.pl{position:relative;display:inline-flex;height:40px;padding:0 14px;white-space:nowrap}.pl::after{content:"";position:absolute;inset:-2px}</style><a class="pl" href="#">Administrar sobres</a>',
        '<div style="width:200px;overflow:hidden;position:relative"><span style="position:absolute;right:-20px;width:10px;height:10px"></span>Etiqueta corta</div>',
      ].join(""),
    ),
  );
  const m = await medirResponsivo(page);
  expect(m.desborde).toBeLessThanOrEqual(1);
  expect(m.cortes).toEqual([]);
});
