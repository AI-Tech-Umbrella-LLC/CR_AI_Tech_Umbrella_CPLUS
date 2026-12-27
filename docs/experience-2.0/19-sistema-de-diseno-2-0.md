# 19 · Sistema de diseño 2.0 (M5 · paso 14)

> Estado: **aprobado por Memo el 26-dic** («sí a todo»): el plan de 5 PR, la bandera `NEXT_PUBLIC_DIRECCION_C`, el puente iOS de «Reducir transparencia» y `@capacitor/status-bar`. **Cerrado el 26-dic:** PR 1 (#1163), PR 2 (#1166), PR 3 (#1168), PR 4 (#1180) y PR 5 (#1182) mergeados, y la vitrina en el diff visual (#1181). La validación de rendimiento del §6 se hizo el 27-dic con la dirección C encendida: no empeora frente a la dirección actual (doc 21, §5.1). Queda probar en el iPhone el puente de «Reducir transparencia» y la barra de estado (doc 21, §5.2).
> Evoluciona el sistema que ya existe con el ADN aprobado (dirección C, E2-04 y E2-05). No crea un sistema paralelo.

## En una mirada

- **Una sola fuente.** Hoy la paleta vive en tres copias: `tokens.css` (web anterior), `mobile.css` (kit anterior) y `mockup-v2.css` (v2). La fuente pasa a ser la carpeta de mockups:
  - `cartera.css` y `direccion-c.css`, más una capa nueva de tokens semánticos con los valores de hoy;
  - el portador `scripts/design/portar-mockup.mjs` genera lo que usa la app, como ya hace;
  - las otras dos copias quedan como alias.
- **La dirección C entra apagada.** Se activa con la clase `mk-dirc` detrás de una bandera nueva, `NEXT_PUBLIC_DIRECCION_C`, que en producción queda apagada. Producción no cambia hasta que se porte cada pantalla, porque M5 no migra pantallas.
- **Componentes.** Se refinan los que existen y se agregan solo los que faltan:
  - tooltip, popover, menú contextual, diálogo de confirmación, selector, fecha, tabla financiera, esqueleto de carga y estados vacío, de error y de confirmación;
  - el campo de moneda se unifica, y de paso se corrige F-2.
- **Una vitrina nueva para v2**, `/m/dev/sistema`, interna y con datos sintéticos. La vitrina actual, `/dev/ui`, muestra el sistema web anterior y queda como está.
- **Accesibilidad.** Hay dos huecos reales que se cierran:
  - `/m` no tiene ningún estilo `:focus-visible`;
  - en el iPhone no hay forma de reducir la transparencia.

## 1. Inventario real (corte `2ead41c0`)

### 1.1 Tokens

| Familia | Hoy | Dónde | Problema |
|---|---|---|---|
| Color claro y oscuro | `--canvas`, `--surface`, `--s2`, `--s3`, `--text`, `--muted`, `--dim`, `--accent`, `--pos`, `--neg`, `--warn`, `--info`, `--c1..c6` | `cartera.css` → `mockup-v2.css`; copias en `tokens.css` y `mobile.css` | Tres copias; el lienzo de fondo difiere (`#f4f2ec` frente a `#f1efe8`) |
| Materiales | `--glass`, `--glass-b`, `--line`; en C, `--vidrio`, `--lq` | `cartera.css`, `direccion-c.css` | C todavía no está en la app |
| Elevación y sombra | `--e1`, `--e3` | `cartera.css` | Sin escala con nombre |
| Movimiento | `--ease`, `--push`, `--spring` y 7 animaciones | `cartera.css` | Bien; falta nombrar las duraciones |
| Tipografía | Sora, Manrope y Space Mono por `next/font` | `tokens.css` | Tamaños sueltos: 11 a 46 px escritos en cada regla |
| Espacio, radio y estados | Valores sueltos (14, 16 y 20 px; radios de 999, 22, 16, 14 y 34) | En cada regla | Sin escala; foco, presionado y deshabilitado se resuelven en cada componente |
| Puntos de quiebre | `min-width: 900px` (escritorio) y dos `max-width` sueltos | `escritorio-v2.css` | Sin nombre |

### 1.2 Componentes (lo que existe y su estado)

| Pedido | Existe hoy | Dónde | Propuesta |
|---|---|---|---|
| Botones | `mk-btn` (primario, `sec`, `ink`), `mk-ib`, `mk-pl` | v2 | **Refinar**: variantes con nombre, estados (foco, presionado, deshabilitado, cargando) y tamaño ≥ 44 px |
| Campos | Campos de `form-kit` (kit anterior); campos sueltos en v2 | Kit anterior y v2 | **Refinar**: un `CampoV2` con etiqueta, ayuda, error y foco |
| Campo de moneda | `MoneyField` (kit anterior), teclado de `registrar-v2`, `inputMode` en 11 archivos v2 | Kit anterior y v2 | **Unificar** en `MontoV2` y corregir F-2 (`parseMonto("2 mil")` devuelve 2) |
| Selectores | `mk-seg` (vistas), `mk-pl` (chips), elegir sobre | v2 | **Refinar**: `SelectorV2` con `role="listbox"` para listas largas; chips para pocas opciones |
| Fecha | Ningún selector v2 | — | **Agregar**: `FechaV2` sobre `<input type="date">`, que abre el selector nativo de iOS y Android, con formato de fecha en español |
| Navegación | `mk-tb` (barra), `vistas-nav-v2`, «prioridad+» en el lienzo | v2 y lienzo | **Refinar**: llevar «prioridad+» al código (brecha E-05) |
| Barra lateral | `escritorio-v2.css` | v2 escritorio | **Preservar** y aplicarle el material C |
| Menú contextual | Solo en la web anterior (`role="menu"`, 1 archivo) | Web | **Agregar** `MenuV2` (fila con «⋯» y pulsación larga en el teléfono) |
| Tooltip | `ayuda-v2` (ícono «?» que abre una hoja); `help-tip` y `tooltip-layer` en la web | v2 y web | **Refinar**: `AyudaV2` muestra un globo en escritorio y la hoja en el teléfono, siguiendo la regla «tooltips, no texto inline» |
| Popover | No existe | — | **Agregar** `PopoverV2`: base del tooltip, del menú y del selector en escritorio |
| Diálogo | `confirm-dialog` (kit anterior); 1 diálogo en v2 | Kit anterior y v2 | **Agregar** `ConfirmarV2` (hoja en el teléfono, diálogo en escritorio) |
| Hoja inferior | `HojaV2` (`inert`, foco y `aria-hidden`) | v2 | **Preservar**; aplicarle el vidrio C |
| Búsqueda | `type="search"` en Transacciones; `command-palette` en la web | v2 y web | **Refinar**: `BuscarV2` (campo y resultados con teclado) |
| Tabla financiera | No hay en v2; 1 `<table>` en la web | — | **Agregar** `TablaFinancieraV2`: cifras tabulares alineadas a la derecha, signo «−» real, totales y modo apilado a 320 px |
| Gráficos | `grafico-explorable-v2`, `ritmo-explorable-v2`, Recharts en `charts/core` | v2 y web | **Preservar**; vidrio líquido y descripción accesible obligatoria |
| Progreso | `mk-bar` y `mk-ring`, sin `role="progressbar"` | v2 | **Refinar**: rol y valores ARIA |
| Carga | No hay esqueleto v2 (los 2 del kit anterior y 7 de la web son del sistema viejo) | — | **Agregar** `EsqueletoV2` sin parpadeo (CLS < 0,05) |
| Estados vacío, error y confirmación | Resueltos pantalla por pantalla (8 archivos v2 con texto de «vacío») | v2 | **Agregar** `EstadoV2` con tres variantes, siguiendo la regla de escritura |

### 1.3 Otros hallazgos

- **H-1 · Sin foco visible en `/m`.** Hay 0 reglas `:focus-visible` en las hojas de `/m`. Teclado y Switch Control dependen del contorno del navegador, que se pierde sobre el vidrio. Se agrega un anillo de foco con token.
- **H-2 · «Reducir transparencia» no llega en iPhone.** WebKit no soporta `prefers-reduced-transparency` en Safari ni en iOS. Chrome sí lo soporta desde la versión 118 o 119, según la fuente. Por eso la media query no alcanza. Propuesta:
  - un ajuste en la app, «Reducir transparencia», con el mismo patrón que ya tiene «Reducir movimiento»;
  - un puente nativo en iOS que lea `UIAccessibility.isReduceTransparencyEnabled`. Este requiere actualizar la app en la tienda.
- **H-3 · La vitrina `/dev/ui` es del sistema anterior.** Muestra las primitivas web, no el kit v2 de `/m`.
- **H-4 · No hay materiales nativos.** La app es un WebView de Capacitor y no hay `UIVisualEffectView` en el proyecto iOS. El `backdrop-filter` de CSS ya lo compone el motor de WebKit, así que el vidrio web es la forma correcta aquí.

## 2. Arquitectura propuesta

1. **Tokens semánticos** en `docs/cartera-plus-redesign/mockups/tokens-semanticos.css`, con los mismos valores que hoy:

| Familia | Tokens (ejemplos) | Valor |
|---|---|---|
| Color | `--color-fondo`, `--color-superficie`, `--texto`, `--texto-secundario`, `--estado-positivo` | Alias de `--canvas`, `--surface`, `--text`, `--muted`, `--pos` |
| Cifras | `--cifra-principal` 54 / 600, `--cifra-media` 44, `--cifra-fila` 17, `--cifra-tabla` 14; siempre `tabular-nums` | Los de C |
| Texto | `--titulo-1` Sora 400 40 px, `--titulo-2` Sora 500 16 px, `--cuerpo` Manrope 500 13–14 px, `--etiqueta` Manrope 600 12 px | Los de C |
| Espacio | `--esp-1` 4 px · `--esp-2` 8 · `--esp-3` 10 · `--esp-4` 14 · `--esp-5` 16 · `--esp-6` 20 · `--esp-7` 24 | Los de hoy |
| Radio | `--radio-campo` 14 · `--radio-tarjeta` 22 · `--radio-vidrio` 26 · `--radio-hoja` 34 · `--radio-pildora` 999 | Los de hoy |
| Elevación y sombra | `--elev-0` (plano) · `--elev-1` (tarjeta) · `--elev-3` (hoja) | `--e1` y `--e3` |
| Transparencia | `--alfa-liquido` .15 en claro, .10 en oscuro · `--alfa-vidrio` .62 | E-04 |
| Desenfoque | `--blur-liquido` 1 px · `--blur-vidrio` 22 px · `--blur-barra` 32 px | E-04 |
| Material | `--material-opaco`, `--material-vidrio`, `--material-liquido` | Combinan los de arriba |
| Movimiento | `--dur-rapida` 150 ms · `--dur-media` 250 ms · `--dur-entrada` 800 ms; `--ease`, `--spring` | `11-movimiento` |
| Estados | `--foco-anillo` (2 px `--accent` y 2 px de separación), `--presionado` (escala .97), `--deshabilitado` (opacidad .45) | Nuevos |
| Puntos de quiebre | `--bp-movil` 320 · `--bp-telefono` 390 · `--bp-escritorio` 900 · `--bp-ancho` 1180 | Los que ya usa el código |
| Visualización | `--c1..c6`, `--serie-ideal` (`--dim`), `--serie-real` (`--accent`), `--serie-proyeccion` | Los de hoy |
| Iconos | Trazo 1,75; tamaños 16, 20 y 24 | Los de hoy |

2. **El portador genera la capa C.** `portar-mockup.mjs` también genera `src/app/(mobile)/m/direccion-c-v2.css` y los tokens con prefijo `mk-`. La prueba `mockup-v2-css.test.ts` se extiende para exigir que esos archivos sean exactamente lo que el portador produce.
3. **`tokens.css` y `mobile.css`** pasan a leer los semánticos como alias (E-02), sin cambiar ningún valor.
4. **La bandera `NEXT_PUBLIC_DIRECCION_C`** pone `mk-dirc` en el shell. Queda encendida en la vitrina y en previews, y apagada en producción.

## 3. Reglas de materiales (vidrio inspirado en Liquid Glass, selectivo)

| Material | Dónde | Dónde nunca |
|---|---|---|
| **Opaco** | Campos, botones secundarios, contenido largo y todo lo que tenga mucho texto | — |
| **Vidrio** (22 px, .62) | Cifra principal, próxima acción, barra inferior, hojas y diálogos | Sobre fotos o gráficos con texto fino debajo |
| **Vidrio líquido** (1 px; 15 % en claro, 10 % en oscuro) | Gráficos, filas, libro mayor, KPI y tablas | Fondos de campos o de botones |

- **Presupuesto por pantalla:** hasta 3 capas de vidrio y 4 de vidrio líquido. El desenfoque nunca se anima.
- **Con «Reducir transparencia»** (el ajuste de la app, el puente iOS o la media query en Android y escritorio), las tres capas pasan a ser opacas.
- **Contraste:** se verifica sobre el resultado compuesto, no sobre el token aislado. Mínimo AA para todo el texto y 3:1 para lo que no es texto.

## 4. Nativo (dónde sí hay materiales de Apple)

- **Selectores del sistema:** `<input type="date">` y los teclados `inputmode` abren el selector y el teclado nativos de iOS y Android. Es el uso de materiales nativos que permite la arquitectura actual sin tocar el proyecto iOS.
- **Háptica:** el puente que ya existe (`fb794c91`), solo cuando el servidor confirma.
- **Accesibilidad:** el puente de «Reducir transparencia» (H-2) y, si lo apruebas, la barra de estado con el color del tema. Esta segunda necesita `@capacitor/status-bar`, una dependencia nueva que requiere tu aprobación.
- **No se reconstruye UI nativa:** nada de barras de pestañas ni hojas nativas. Sería una reconstrucción (REBUILD) y saldría del alcance.

## 5. Vitrina y documentación

- **Ruta `/m/dev/sistema`**, con la misma doble puerta que `/dev/ui`: 404 en producción y sesión exigida. Muestra los componentes v2 reales con datos sintéticos, en claro, oscuro y sin transparencia, con todos sus estados: normal, foco, presionado, deshabilitado, cargando, vacío y error.
- **Documentación** en `docs/experience-2.0/20-componentes-v2.md`: por componente, sus variantes, sus estados, cuándo usarlo y cuándo no, su accesibilidad y su comportamiento en teléfono y escritorio.

## 6. Validación

| Qué | Cómo |
|---|---|
| Visual | Captura de la vitrina (claro, oscuro y sin transparencia) en el diff visual del CI |
| Funcional | Pruebas unitarias de cada componente nuevo; pruebas doradas del campo de moneda (F-2, «2 mil», «₡1.250,50», negativos, el límite superior) |
| Accesibilidad | axe `wcag22aa` sobre la vitrina; foco visible; navegación con teclado; lector de pantalla en las hojas y diálogos |
| Responsivo | Specs de 320, 390 y 1280 px sobre la vitrina (sin texto cortado ni desborde) |
| Rendimiento | `npm run perf:lighthouse` antes y después en la vitrina y en `/m`. El umbral es no empeorar frente a `main` |
| Integridad financiera | Ningún cambio en cálculos ni en motores: los componentes solo muestran. El formato de moneda sale de `src/lib/format` |

## 7. Plan por PR (cada uno con su aprobación)

| PR | Contenido | Cambia producción |
|---|---|---|
| 1 | Tokens semánticos, portador y pruebas | No: mismos valores |
| 2 | Estados con token (foco, presionado, deshabilitado y cargando) en botones, campos y navegación | Sí: suma el anillo de foco (H-1) |
| 3 | Componentes nuevos: `MontoV2` con F-2, `FechaV2`, `SelectorV2`, `PopoverV2`, `AyudaV2`, `MenuV2`, `ConfirmarV2`, `TablaFinancieraV2`, `EsqueletoV2` y `EstadoV2` | No: solo la vitrina los usa |
| 4 | Vitrina `/m/dev/sistema`, doc 20 y pruebas de CI | No |
| 5 | «Reducir transparencia»: ajuste en la app y puente iOS | Sí, cuando se publique la nueva versión de la app |

## 8. Riesgos

- **Unificar el campo de moneda toca pantallas vivas** que usan `MoneyField`. Mitigación: el componente nuevo convive con el viejo, y el reemplazo se hace pantalla por pantalla en M6.
- **Puente nativo:** requiere una versión nueva en las tiendas y su revisión.
- **Vidrio en Android de gama baja:** se mide con Lighthouse. La salida es pasar a material opaco por la bandera de reducir transparencia.
