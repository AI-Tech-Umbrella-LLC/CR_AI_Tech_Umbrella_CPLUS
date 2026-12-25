# Scripts de QA visual

## Capturas y detección de texto cortado (Playwright)

Se corre con `node` desde una carpeta fuera del repo.

```js
const { chromium } = require("playwright");
const RUTAS = ["/m/qa-tema"];
const ANCHOS = [320, 390, 1280];
(async () => {
  const b = await chromium.launch();
  for (const tema of ["light", "dark"]) for (const w of ANCHOS) {
    const p = await b.newPage({ viewport: { width: w, height: 900 }, colorScheme: tema });
    for (const r of RUTAS) {
      await p.goto("http://localhost:3100" + r, { waitUntil: "networkidle" });
      const cortes = await p.evaluate(() => [...document.querySelectorAll("body *")]
        .filter(e => e.children.length === 0 && e.textContent.trim() && e.scrollWidth > e.clientWidth + 1
          && getComputedStyle(e).textOverflow !== "ellipsis")
        .map(e => e.textContent.trim().slice(0, 40)));
      await p.screenshot({ path: `${tema}-${w}-${r.replace(/\W+/g, "_")}.png`, fullPage: true });
      console.log(tema, w, r, cortes.length ? "CORTES: " + cortes.join(" | ") : "sin cortes");
    }
    await p.close();
  }
  await b.close();
})();
```

## Fuente al 130 %

Antes de capturar:

```js
await p.addStyleTag({ content: "html{font-size:130%}" });
```

## CLS de la carga

```bash
npm run perf:lighthouse   # informes en .lighthouseci/ (solo en local)
```

## Limpieza

```bash
pkill -f "next dev"; rm -rf "src/app/(mobile)/m/qa-"* .next/dev; git checkout AGENTS.md; git status
```
