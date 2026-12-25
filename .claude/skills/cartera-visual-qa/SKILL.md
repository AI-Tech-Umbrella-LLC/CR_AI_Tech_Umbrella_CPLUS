---
name: cartera-visual-qa
description: Produce la evidencia visual de un cambio de CARTERA+ (capturas a 320, 390 y 1280 px, claro y oscuro, texto al 130 %, lado a lado con el mockup, detección de texto cortado y de saltos de diseño) con datos sintéticos. Usala para cerrar cualquier implementación visible o gate.
---

# CARTERA+ · QA visual

## Propósito

Que ningún cambio visible llegue a producción sin evidencia: que se vea como el mockup aprobado, sin texto cortado ni saltos, en todos los anchos y temas.

## Cuándo usarla

- Después de implementar cualquier cambio de interfaz y antes de pedir aprobación.
- Para la evidencia de un gate.
- Al refinar mockups (`E2-02`): la medición del lienzo.

## Entradas necesarias

1. Las rutas o componentes afectados.
2. El mockup de referencia, si existe.
3. Datos sintéticos: un arnés `m/qa-<tema>`, la cuenta demo de CI o el lienzo.

## Estándares de referencia

- La skill `exp2-pantalla-v2`, sección «Revisión visual local».
- `scripts.md`, en esta carpeta: los scripts de Playwright para capturar y detectar cortes.
- `scripts/qa/` (diff de CI) y `qa/visual-aprobado.json`.

## Principios

- Evidencia antes que opinión.
- Solo datos sintéticos.
- Lo que no se capturó no está verificado.

## Flujo de trabajo

1. **Levantar el entorno:** arnés temporal y `NEXT_PUBLIC_M_SHELL_V2=1 NEXT_PUBLIC_WEB_V2=1 npx next dev -p 3100`, o el build congelado de `scripts/qa`.
2. **Capturar** a 320, 390 y 1280 px, en claro y en oscuro, más una a 390 con la fuente al 130 %.
3. **Detectar el texto cortado** con el script de `scripts.md`: elementos con `scrollWidth > clientWidth` y sin `text-overflow` permitido.
4. **Comparar lado a lado con el mockup.** Si hay `.dc.html`, medir las cajas.
5. **Medir el CLS** del esqueleto a la pantalla con Lighthouse o Playwright.
6. **Revisar los estados vacío, de carga y de error.**
7. **Limpiar:**
   - matar el servidor;
   - borrar `m/qa-*` y `.next/dev`;
   - `git checkout AGENTS.md`;
   - `git status` muestra solo lo esperado.
8. **Pedir el informe del agente `qa-visual`.**

## Patrones prohibidos

- Capturar contra producción o con cuentas reales.
- Subir capturas al repo (van a `_qa/` u otra carpeta ignorada).
- Dar por bueno un cambio sin capturarlo.
- Aprobar un diff visual sin mirarlo.

## Criterios de aceptación

- 0 textos cortados en los anchos y temas.
- Igual al mockup, o con las diferencias aprobadas.
- CLS menor a 0,05 en la carga.
- Los estados capturados.

## Validación requerida

- El informe con tabla y rutas de las capturas.
- El diff visual de CI en verde y aprobado en `qa/visual-aprobado.json`.

## Ejemplo

> **Cambio:** pestañas con desvanecido al borde (B-06).
>
> **Capturas:** Flujo y Patrimonio a 320 y 390 px, claro y oscuro.
>
> **Script de cortes:** 0 elementos.
>
> **Teclado:** la vista activa queda visible al pasar con Tab.

## Entregable

- Una tabla con pantalla, ancho, tema, estado y ruta de la captura.
- La lista de diferencias contra el mockup.
- El resultado del script de cortes.
