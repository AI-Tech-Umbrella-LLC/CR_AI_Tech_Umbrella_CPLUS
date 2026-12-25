---
name: cartera-cross-platform
description: Verifica y asegura la paridad funcional de CARTERA+ entre web de escritorio, iOS y Android (mismo camino, mismos datos, adaptado a puntero o toque, áreas seguras, teclado, WebView). Usala en cualquier función nueva o cambiada, y antes de cerrar un gate.
---

# CARTERA+ · Multiplataforma

## Propósito

Que toda función tenga un camino usable y fácil de encontrar en web, iOS y Android, y que se sienta propia de cada uno: puntero y teclado en el escritorio, toque y una mano en el teléfono.

## Cuándo usarla

- Cualquier función nueva o modificada.
- Cambios en `/m`: es lo que ven las apps de las tiendas y la web de escritorio (`WEB_V2`).
- Antes de cerrar un gate con cambios visibles.

## Entradas necesarias

1. La función y su ruta en `/m`.
2. La fila de la matriz `docs/experience-2.0/04-matriz-paridad-web-movil.md`.
3. Si usa capacidades nativas: háptica, biometría, push, compras o Wallet.

## Estándares de referencia

- `.claude/rules/accesibilidad-rendimiento-paridad.md`, sección «Paridad».
- `matriz-verificacion.md`, en esta carpeta.
- Apple HIG y Material: objetivos táctiles, áreas seguras, botón atrás de Android.

## Principios

- Lo responsive no alcanza: el camino tiene que existir y encontrarse.
- Adaptar sin esconder lo esencial.
- Las preferencias y los datos son los mismos en todos los dispositivos.

## Flujo de trabajo

1. **Ubicar la función en la matriz `04`** y anotar su camino en cada plataforma.
2. **Verificar en escritorio** (1280 y 1440 px):
   - el armazón de escritorio;
   - hover y foco;
   - teclado;
   - las columnas;
   - tooltips accesibles.
3. **Verificar en móvil** (320 y 390 px):
   - toque de 44 px o más;
   - áreas seguras;
   - teclado virtual;
   - deslizar y botón atrás de Android (`android-back-handler`);
   - uso con una mano.
4. **Capacidades nativas:**
   - con guardas para la web (QR o alternativa);
   - con el permiso pedido en el momento justo.
5. **Datos:**
   - mismo resultado en las dos;
   - `revalidatePath` y `ESPEJO_MOVIL` si hay una ruta nueva.
6. **Actualizar la matriz `04`.** Si hay una excepción, se anota con la aprobación de Memo.
7. **Pedir la verificación del agente `qa-visual`.**

## Patrones prohibidos

- Una función escondida o ausente en el móvil.
- Un camino que solo existe en el kit anterior sin anotarlo.
- Hover como única forma de llegar a algo.
- Pedir un permiso nativo al abrir la app sin contexto.

## Criterios de aceptación

- La matriz `04` queda al día, con el camino en las 3 plataformas o con su excepción aprobada.
- Las capturas de móvil y de escritorio están sin hallazgos.

## Validación requerida

- E2E nav-v2.
- Capturas a 390 y 1280 px.
- Una prueba en el simulador de iOS o Android cuando toque algo nativo.
- El agente `qa-visual`.

## Ejemplo

> **Función:** «Monitor de fondos».
>
> - **Web:** la píldora en Inversiones, en columna, con hover en las filas.
> - **iOS y Android:** la misma hoja inferior, con deslizar para dejar de seguir.
> - **Matriz:** pasa de «L (local)» a ✔ en las tres.

## Entregable

- La fila de la matriz `04` actualizada.
- Las capturas por plataforma.
- La lista de excepciones, si las hay.
