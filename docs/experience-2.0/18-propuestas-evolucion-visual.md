# 18 · Tres evoluciones visuales controladas (M4 · paso 13)

> CARTERA+ Experience 2.0 · PRESERVE. REFINE. ELEVATE.
> Estado: **dirección decidida por Memo el 25-dic-2026: C, sin serif, con vidrio líquido**. El 26-dic Memo aprobó en el lienzo los 33 artboards de la dirección C como la especificación visual vigente (E2-05; `docs/cartera-plus-redesign/mockups/C-*.dc.html`). Prototipos aislados con datos sintéticos (Ana Rojas, diciembre); no tocan pantallas de producción ni el canvas aprobado.

## Decisión (25-dic-2026)

Memo eligió la **opción C** con tres condiciones:

1. **Sin Newsreader.** Se mantiene la tipografía actual. Los títulos pasan a Sora 400 (40 px en móvil, 48 px en escritorio, interletrado −0,045 em) y los encabezados de sección a Sora 500 (16 px). No se agrega ninguna fuente: se evitan los ~47 KB de Newsreader, y C además retira Space Mono de cejas y ejes (~9 KB en el subconjunto latino de Google Fonts).
2. **Rendimiento intacto.** No se mide antes de decidir. La condición es no degradar el rendimiento actual; se vigila en la implementación (ver «Salvaguardas de rendimiento»).
3. **Vidrio líquido en gráficos y libro mayor:** los gráficos sin tarjeta y las filas tipo libro mayor van sobre un panel con **desenfoque de 1 px y opacidad de 15 %** en claro. En oscuro, Memo fijó el **10 %** el 26-dic, después de comparar 8, 10 y 15 %.

### Especificación del vidrio líquido

| Propiedad | Claro | Oscuro |
|---|---|---|
| Fondo | `rgba(255,255,255,.15)` | `rgba(255,255,255,.10)` |
| Desenfoque | `backdrop-filter: blur(1px)` | igual |
| Borde | 1 px `rgba(255,255,255,.55)` | 1 px `rgba(255,255,255,.12)` |
| Brillo superior | `inset 0 1px 0 rgba(255,255,255,.6)` | `inset 0 1px 0 rgba(255,255,255,.08)` |
| Radio y relleno | 22 px · 10 px 14 px | igual |
| Sin transparencia (`prefers-reduced-transparency`) | superficie opaca, sin desenfoque | igual |

- Dónde se aplica: «Ritmo del mes», «Cómo ha crecido», las tres cifras en libro mayor, «De qué está hecho», y en escritorio «Tus metas» y «Últimos movimientos».
- **Un panel por bloque:** las filas del libro mayor comparten un solo vidrio separado por reglas finas, en lugar de un vidrio por fila, para no multiplicar las capas con desenfoque.
- La cifra principal, la próxima acción y la barra inferior conservan el vidrio de C (más opaco), porque la cifra grande necesita fondo estable.
- Contraste sobre el vidrio líquido (calculado): texto 14,8 / secundario 6,1 / positivo 5,0 / negativo 5,4 en claro; texto 12,2 / secundario 6,0 / positivo 6,8 / negativo 5,6 en oscuro. Todo el texto supera AA. La línea «Ideal» (no texto) queda en 4,7 en oscuro.
- Oscuro al 10 % (decisión del 26-dic): el panel queda en ~`#272725`, con más profundidad que al 15 % (~`#333331`) y sin fundirse con el lienzo como al 8 % (~`#222220`). Láminas de la comparación: `prototipos/m4/evidencia/m4-oscuro-opacidad.jpg`.

### Salvaguardas de rendimiento (para M5)

- Presupuesto de capas con desenfoque por pantalla: hoy hay **1** (barra inferior). C llega a **3 de desenfoque alto** (barra, cifra principal, acción) y **3–4 de 1 px**. Si Lighthouse CI muestra regresión en TBT, INP o en el tiempo de cuadro, primero se cambia la cifra principal y la acción a superficie opaca. El vidrio de 1 px se mantiene.
- Sin animar el desenfoque: el vidrio entra con opacidad y desplazamiento; `backdrop-filter` no se anima.
- Fuentes: cero bytes nuevos; netas, menos (sin Space Mono en C).
- Medición: `npm run perf:lighthouse` antes y después en `/m` y en escritorio. El umbral es no empeorar frente a `main`. El prototipo estático no sirve para medir el costo de GPU, por eso la medición se hace en la app real.

Láminas de la decisión: `prototipos/m4/evidencia/m4-direccion-c-movil.jpg` y `prototipos/m4/evidencia/m4-direccion-c-escritorio.jpg`.

## En una mirada

| | A · Refinamiento conservador | B · Evolución premium equilibrada | C · Elevación ambiciosa |
|---|---|---|---|
| Idea | El mockup aprobado, corregido y pulido | La misma app con más contención y jerarquía | Composición editorial con vidrio y una serif de lectura |
| Qué cambia a simple vista | Fechas y etiquetas legibles, sombras más suaves | Cifras más grandes, pestañas de texto, cifras agrupadas | Títulos serif, cifra principal sobre vidrio, gráficos sin caja, libro mayor |
| Complejidad | Baja · ~3–5 días | Media · ~2–3 semanas | Alta · ~5–7 semanas |
| Riesgo de regresión | Bajo | Medio | Alto |
| Valor esperado | Cierra deuda visual (E2-02, F-12) sin reaprendizaje | Sensación premium clara, misma memoria espacial | Mayor diferenciación; exige validar lectura y rendimiento |

Evidencia visual (lado a lado, claro y oscuro):

- `prototipos/m4/evidencia/m4-hoy-movil.jpg` · Hoy en el teléfono (390 × 844)
- `prototipos/m4/evidencia/m4-patrimonio-movil.jpg` · Patrimonio en el teléfono
- `prototipos/m4/evidencia/m4-hoy-escritorio.jpg` · Hoy en escritorio (1280 × 800)
- Comparador interactivo privado: https://claude.ai/artifact/TVkEfE5FJabT1mz4q924kS (filtros por pantalla y tema; `?solo=<id>` muestra un marco a tamaño real)

## Lo que se preserva en las tres

- Paleta de la marca: verde `#378451` (oscuro `#4a9d66`), lienzo cálido, semánticos `pos/neg/warn/info` y colores de gráfico `c1–c6`. Ninguna opción introduce neón, gradientes de color ni brillos verdes.
- Arquitectura y orden de bloques aprobados (Decisión 70): Hoy = cabecera · vistas · «Libre para gastar» · ritmo del mes · tres cifras · próxima mejor acción. Patrimonio = cifra neta · crecimiento · composición.
- Barra inferior de cinco destinos con etiquetas y el «+» de 62 px a la derecha (Fitts, reconocimiento). Ícono «C+» del Asesor.
- Sora para cifras (tabular), Manrope para texto. Glifo ₡ y formato «₡1,85 M».
- Íconos de trazo propios (24 px, trazo 1,75). Sin librería nueva.
- Ayudas en ícono «?» (regla del proyecto: tooltips, no texto inline).
- Marca: el wordmark CARTERA+ nunca en cursiva ni junto al isotipo.
- Movimiento base (`--spring`, `--ease`, `--push`) y respeto a `prefers-reduced-motion`.

## Correcciones comunes (A, B y C)

Se aplican en las tres porque corrigen defectos registrados, no por estilo:

- **E2-02:** fuera las cejas en mayúsculas monoespaciadas y las cadenas con «·». La fecha se escribe completa («Jueves 18 de diciembre») y las etiquetas van en oración.
- **F-12:** el contenido termina antes de la barra inferior; el «+» ya no tapa texto.
- **Pestañas cortadas en Patrimonio** (el mockup actual corta «Libertad» y oculta «Indicadores»): navegación «prioridad+». Se muestran completas las pestañas que caben y el resto pasa a «Más ›». La medición automática confirma cero textos cortados en A, B y C; solo el mockup actual los mantiene.

## Comparación por aspecto

### 1. Elementos existentes preservados
- **A:** todo, incluidos tokens, radios, tarjetas, píldoras de vistas, chip de veredicto y KPI en tres tarjetas.
- **B:** tokens de marca, orden y componentes. Se reinterpretan la superficie y la jerarquía.
- **C:** tokens de marca, orden, barra inferior, «+» e íconos. La composición de las tarjetas se replantea.

### 2. Cambios propuestos
- **A:** fecha y etiquetas legibles; radio 20; sombra de dos capas más suave; separación uniforme; prioridad+.
- **B:** bordes de pelo en lugar de sombras; título 34/600; cifra 52/600 con ₡ reducido y elevado; pestañas de texto subrayadas; veredicto como texto con ícono (sin chip); las tres cifras en una sola superficie dividida; radio 24.
- **C:** títulos en Newsreader (serif de lectura); cifra principal 54 sobre un panel de vidrio; gráficos y composición sin caja; cifras como libro mayor (filas con regla fina); acción en vidrio; barra inferior flotante de vidrio con punto de estado; una sola luz ambiental muy tenue arriba del lienzo.

### 3. Sistema de color
- **A:** sin cambios de tokens.
- **B:** lienzo `#f4f2ec` / superficie `#fffefa`; oscuro `#121110` / `#1b1a16`; secundario `#5f5b53` (oscuro `#aaa59a`); líneas `rgba(30,28,22,.08)`.
- **C:** lienzo `#efece4` / superficie `#fffdf8`; oscuro `#0f0f0d` / `#1a1915`; vidrio `rgba(255,253,248,.62)` (oscuro `rgba(30,29,24,.62)`); luz ambiental radial del mismo tono del lienzo.

### 4. Tipografía
- **A:** Sora + Manrope; se retira Space Mono de las cejas.
- **B:** Sora + Manrope con escala más contrastada (34 / 52 / 16); pesos 600 en lugar de 700 para mayor calma.
- **C:** Newsreader para títulos (40 móvil, 52 escritorio) y encabezados de sección; Sora para cifras; Manrope para texto. Las cifras nunca van en serif.

### 5. Jerarquía de materiales
- **A:** lienzo → tarjeta (sombra suave) → píldora. Igual que hoy, con menos peso.
- **B:** lienzo → superficie con borde de pelo → divisiones internas. La sombra solo separa planos.
- **C:** lienzo con luz → **vidrio** (solo la cifra principal, la acción y la barra) → contenido plano sobre el lienzo. El vidrio marca lo que importa ahora.

### 6. Navegación
- **A:** píldoras actuales; barra inferior igual.
- **B:** pestañas de texto con subrayado del color del texto; barra inferior con más desenfoque y una sombra más definida.
- **C:** pestañas con subrayado verde; barra flotante de vidrio; destino activo con un punto verde en lugar de fondo.
- Escritorio (las tres): barra lateral con los cinco destinos y «Registrar» fijo abajo.

### 7. Iconografía
- Las tres conservan el set propio. B y C acompañan el veredicto con ícono en lugar de chip. C agrega un borde de luz al «+».

### 8. Personalidad del movimiento
- **A:** la de hoy (subida, crecimiento de gráfico, aparición).
- **B:** más corta y contenida: transiciones de 180–240 ms, sin rebote en datos; el rebote queda para confirmar el guardado.
- **C:** el vidrio entra con un desplazamiento leve y un enfoque de 8 → 0 px; la cifra cuenta hasta su valor una sola vez por sesión. Siempre proporcional al logro (doc 08, palancas 1 y 5) y desactivado con movimiento reducido.

### 9. Visualización financiera
- **A:** gráficos actuales en tarjeta; etiquetas de eje en Space Mono → Manrope.
- **B:** línea de 2,2 px, área al 9 %; cifras agrupadas para comparar de un vistazo.
- **C:** gráficos a todo el ancho sin caja; libro mayor alineado a la derecha con cifras tabulares; composición con reglas finas. Es la opción más legible para comparar montos, pero la menos «tarjeta».

### 10. Apariencia clara y oscura
- Las tres se probaron en ambos temas (láminas). B y C bajan el negro del lienzo oscuro para dar profundidad sin parecer «modo hacker»; el vidrio oscuro conserva la calidez del lienzo.

### 11. Ejemplos de escritorio y móvil
- Móvil: Hoy y Patrimonio (390 × 844). Escritorio: Hoy (1280 × 800) con barra lateral, cifra principal, ritmo, «Tus metas», tres cifras, próxima acción y últimos movimientos. Ver láminas.

### 12. Accesibilidad (contraste medido sobre los tokens calculados)

| Par | Actual / A claro | B claro | C claro | Actual / A oscuro | B oscuro | C oscuro |
|---|---|---|---|---|---|---|
| Texto / lienzo | 14,8 | 15,2 | 14,4 | 15,1 | 15,4 | 15,7 |
| Secundario / superficie | 6,5 | 6,7 | 6,9 | 6,6 | 7,1 | 7,1 |
| Secundario / lienzo | 5,6 | 6,0 | 5,9 | 7,3 | 7,7 | 7,7 |
| Positivo / lienzo | 5,0 | 5,1 | 4,9 | 8,3 | 8,5 | 8,7 |
| Negativo / superficie | 6,2 | 6,2 | 6,1 | 6,2 | 6,5 | 6,6 |
| Acento como no-texto / lienzo | 4,0 | 4,1 | 3,9 | 5,5 | 5,7 | 5,8 |
| Texto sobre verde (claro blanco, oscuro `#0f140f`) | 4,6 | 4,6 | 4,6 | 5,6 | 5,6 | 5,6 |

- Todo el texto supera AA (4,5:1); los no-textos superan 3:1. B y C mejoran el secundario.
- Sin texto cortado: verificado por medición en los 24 marcos (solo el mockup actual corta pestañas).
- Objetivos táctiles ≥ 44 px se mantienen. Cada gráfico conserva su descripción accesible.
- **Riesgo específico de C:** el vidrio depende del fondo; con «Reducir transparencia» del sistema debe volverse superficie opaca (`prefers-reduced-transparency`). Hay que validarlo con axe y lectores de pantalla.

### 13. Rendimiento
- **A:** neutro. Retira una fuente (Space Mono) del primer render.
- **B:** neutro. `backdrop-filter` ya existe en la barra; sube el desenfoque de 24 a 30 px.
- **C:** +~47 KB de fuente (Newsreader 400 y 500, latín, medido) y tres capas con `backdrop-filter` por pantalla. En Android de gama baja (WebView de Capacitor) es el punto a medir con Lighthouse CI antes de decidir.

### 14. Complejidad de desarrollo
- **A:** baja. Cambios en `globals.css` y tres componentes; prioridad+ en la navegación de vistas.
- **B:** media. Tokens nuevos, variante de tarjeta agrupada, pestañas de texto y revisión de todas las pantallas que usan `.vd` y KPI.
- **C:** alta. Capa de vidrio con alternativa opaca, nueva fuente, patrón de libro mayor, gráficos sin tarjeta y nueva barra flotante. Requiere tocar casi todas las pantallas.

### 15. Riesgo de regresión
- **A:** bajo. Diff visual acotado; los specs responsivos deberían mejorar (F-12).
- **B:** medio. Diff visual en todas las pantallas; reaprobación por lotes.
- **C:** alto. Cambia la lectura de todas las pantallas; riesgo de contraste sobre vidrio y de rendimiento en WebView.

### 16. Valor esperado para el usuario
- **A:** menos ruido y cero texto cortado. La app se siente cuidada, no distinta.
- **B:** la cifra principal se entiende antes (fluidez cognitiva); la calma visual refuerza confianza. Misma memoria espacial, sin reaprendizaje.
- **C:** la sensación más «Intelligent Quiet Luxury» y la mejor comparación de montos (libro mayor). El costo es una curva de adaptación y más validación.

## Preguntas que guiaron la decisión

Se plantearon antes de elegir (registro):

1. ¿Cuánta diferencia visual quiere percibir el usuario actual en la primera semana?
2. ¿El presupuesto de M5–M6 admite revisar todas las pantallas (B y C) o solo la base (A)?
3. ¿El vidrio de C rinde bien en el Android más bajo que soportamos? Se puede medir antes de decidir.

Combinaciones posibles: A como base inmediata y B por etapas; o B con dos piezas de C (libro mayor y serif solo en títulos), sin vidrio.

## Archivos del prototipo

En `docs/experience-2.0/prototipos/m4/`:

- `gen.py` genera `index.html` (el comparador) desde `opt-a.css`, `opt-b.css`, `opt-c.css` (C ya con la decisión), `escritorio.css`, `comparador.css` y `comparador.js`. Las bases se leen del mockup aprobado (`docs/cartera-plus-redesign/mockups/cartera.css`).
- `shots.py` toma las capturas a DSF 2 y mide el texto cortado. `boards.py` arma las láminas A/B/C y `decision.py` las de la decisión.
- `opt-c-v1.css` guarda la opción C tal como se presentó (con Newsreader), como registro.
- En `evidencia/` están las láminas JPG con datos sintéticos.

Para regenerar: `python3 gen.py && python3 shots.py && python3 boards.py && python3 decision.py` (requiere Playwright y Pillow).
