# Mockups aprobados — la especificación visual de CARTERA+

> **Vigente desde el 26-dic-2026 (E2-05): la dirección C.** Memo aprobó en el lienzo los 33 artboards `C-*.dc.html`
> con la capa `direccion-c.css` (decisión E2-04 y doc `docs/experience-2.0/18-propuestas-evolucion-visual.md`).
> Desde ahora **la regla de la decisión 70 se aplica a los `C-*`**: la app tiene que quedar tal cual esos artboards.
> Los archivos sin prefijo quedan como **histórico** de lo aprobado el 3-dic; no se portan.

## Dirección C (vigente)

| Archivo | Qué es |
| --- | --- |
| `C-*.dc.html` | Las 33 pantallas: Hoy (3), Flujo (6), Planes (3), Patrimonio (5), Asesor, Registrar, Cuenta, Acceso, configuración (2), perfil financiero, mi plan, paywall, crear cuenta, restablecer, primera vez (2), el prototipo en movimiento y las dos de escritorio. |
| `direccion-c.css` | La capa de la dirección C sobre `cartera.css` (y `escritorio.css` y `escritorio-app.css` en escritorio). Se activa con la clase `dirc` en `.ph`. |
| `canvas.json` | El lienzo: la página «Vigente · dirección C» y la página «Anterior · decisión 20 (histórico)». |

Qué cambia frente al histórico, en una línea cada cosa:

- **Tipografía:** la misma (Sora y Manrope, sin fuentes nuevas). Los títulos van en Sora 400 y sin Space Mono en cejas, etiquetas ni ejes.
- **Material:** la cifra principal y lo que se toca van sobre vidrio. Los gráficos, las filas y el libro mayor van sobre vidrio líquido de 1 px de desenfoque y 15 % de opacidad en claro, 10 % en oscuro. Con «Reducir transparencia», las superficies son opacas.
- **Navegación:** pestañas de texto con subrayado verde. Con más de tres vistas, «prioridad+» deja visibles las dos primeras y la activa; el resto va en «Más».
- **Escritura (E2-02):** sin cadenas con «·» ni cejas en mayúsculas.
- **Defectos corregidos:**
  - el contenido ya no queda debajo de la barra inferior;
  - las sugerencias del Asesor ya no se cortan;
  - el isotipo ya no va junto al nombre escrito en Crear cuenta ni en el acceso de escritorio.

Los cambios de la app copian los `C-*`; la evidencia de cada PR de pantalla es el lado a lado con su `C-*` a 390 px.

## Histórico (aprobado el 3-dic, decisión 20)

**Decisión 70 (Memo, 4-dic-2026): la aplicación tiene que quedar tal cual estos mockups, con su
movimiento.** No son una referencia ni un punto de partida: son el diseño. Una pantalla está
terminada cuando, puesta al lado de su mockup a 390 px, es la misma — mismos bloques, en el mismo
orden, con el mismo texto y el mismo movimiento. Lo que el mockup no trae, no va; lo que trae y la
app todavía no sabe (una fecha, un dato), se consigue — no se omite.

Son los 22 artboards de 390 × 844 que Memo aprobó el 3-dic y que se compartieron con David.
Lienzo completo, con el prototipo en movimiento: https://claude.ai/artifact/3HG4XS8NKrPvxwrvGRGqEL

## Qué hay acá

| Archivo | Qué es |
| --- | --- |
| `*.dc.html` | Un archivo por pantalla: el marcado exacto, con las clases de `cartera.css`. Los `{{…}}` son los valores que el prototipo anima. |
| `cartera.css` | Los estilos de TODAS las pantallas: tokens, tipografía, tarjetas, filas, chips, barra inferior y las siete animaciones (`rise`, `grow`, `pop`, `inA`, `inB`, `rvA`, `rvB`). |
| `Movimiento.dc.html` | El prototipo en movimiento: la cifra que rueda, el trazo del ritmo que se dibuja, arrastrar sobre el gráfico, la píldora de la barra que se desliza, la hoja de acción que sube. |
| `canvas.json` | El orden de los artboards en el lienzo. |

Los datos son de ejemplo (Ana Rojas, diciembre): ninguno es de una cuenta real.

## Cómo se usa

1. **Se copia, no se reinterpreta.** El marcado y las clases de la pantalla salen de su `.dc.html`;
   los estilos, de `cartera.css`. Lo único que cambia es de dónde viene cada número: de los motores
   de la app (`libre para gastar`, `ingresos leídos`, `recurrentes`, `árbol de gasto`, …).
2. **El teléfono es la medida.** Los mockups son de 390 px. En `/m` (el shell móvil) la pantalla es
   el mockup. En la web, a 390 px también; en escritorio, los mismos bloques con el mismo texto,
   acomodados en columnas.
3. **La evidencia de cada PR de pantalla es el lado a lado**: captura a 390 px junto a su mockup.
   Si difieren, el PR no está listo.
4. Mientras Apple revisaba la versión 1.0, lo que cambiaba `/m` entraba detrás de
   `NEXT_PUBLIC_M_SHELL_V2`. Apple la aprobó el 14-dic-2026 y desde el 15-dic el build de
   producción la enciende solo (`src/lib/banderas-de-produccion.ts`); un `0` en Vercel la apaga.

## Dónde está cada pantalla (4-dic-2026)

«Datos» = el motor que la alimenta ya está en `main`. «Pantalla» = qué tan cerca está del mockup.

| # | Mockup | Datos | Pantalla hoy |
| --- | --- | --- | --- |
| 1 | `Main` · Hoy · Panel | ✔ libre para gastar, ritmo | **Parcial.** Titular y ritmo como el mockup (web y `/m` con la bandera). Faltan las tres cifras (Ingreso · Gastado · Compromisos) y la acción con el texto del mockup. |
| 2 | `Hoy-Acciones` | parcial (motor de acciones) | No empezada. |
| 3 | `Hoy-Progreso` | parcial (histórico) | No empezada. |
| 4 | `Flujo-Resumen` | ✔ resumen del mes | **Parcial** (#1014). Faltan las fechas de los compromisos, «Ver los N» y el texto exacto. |
| 5 | `Flujo-Gastos` | ✔ árbol de gasto, ritmo, anomalías | **Parcial.** Hay treemap y trayectoria. Falta la cabecera «Gastado · de ₡ presupuestados» y «Sobres que piden atención · Ver los N». |
| 6 | `Flujo-Sobre` | ✔ comercios, anomalías | No empezada. |
| 7 | `Flujo-Ingresos` | ✔ ingresos leídos | **Parcial** (#1013). Faltan las fechas («Recibido el 1 dic», «Se espera el 30 dic»), fijo/variable y el texto exacto; sobran dos datos que el mockup no trae. |
| 8 | `Flujo-Transacciones` | ✔ | No empezada. |
| 9 | `Flujo-Recurrentes` | ✔ recurrentes del mes, cargos repetidos | No empezada. |
| 10 | `Planes-Metas` | ✔ (`control`) | No empezada. |
| 11 | `Planes-Deudas` | ✔ (`control`); falta la serie de saldo | No empezada. |
| 12 | `Planes-Fondos` | ✔ (`control`) | No empezada. |
| 13 | `Patrimonio-Resumen` | ✔ snapshots | No empezada. |
| 14 | `Patrimonio-Inversiones` | ✔ portafolio | No empezada. |
| 15 | `Patrimonio-Proteccion` | ✔ pólizas | No empezada. |
| 16 | `Patrimonio-Libertad` | ✔ rich-life | No empezada. |
| 17 | `Patrimonio-Indicadores` | ✔ BCCR | No empezada. |
| 18 | `Asesor` | ✔ | No empezada. |
| 19 | `Registrar` | ✔ | No empezada. |
| 20 | `Cuenta` | ✔ | No empezada. |
| 21 | `Acceso` | ✔ | No empezada. |
| 22 | `Movimiento` | — | **Parcial** en `/m` (bandera): píldora que se desliza y trazo del ritmo. Faltan la cifra que rueda, arrastrar sobre el gráfico y la hoja de acción. |

Ninguna de las 22 es todavía idéntica a su mockup. Lo construido hasta acá son los datos y parte de
la forma; lo que sigue es copiar la forma.

## Fechas que el mockup muestra y la app no guarda

Resumen, Ingresos y Recurrentes muestran el día de cada pago o cobro («Sáb 20 dic», «Se espera el
30 dic»). La app solo lo guarda para las deudas (`debts.pay_day`). Para el resto se toma **el día
en que suele llegar** —la mediana del día de cobro de los meses anteriores, que ya calcula
`engine/cargos-repetidos.ts`—. Es exactamente lo que el mockup dice: «se espera».
