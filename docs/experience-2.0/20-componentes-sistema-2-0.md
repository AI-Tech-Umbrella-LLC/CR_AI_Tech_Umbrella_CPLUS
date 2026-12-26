# 20 · Componentes del sistema de diseño 2.0 (M5 · paso 14)

> Estado: **PR 4 del plan del doc 19.** Es la referencia de uso de los tokens semánticos y de los diez componentes nuevos. La vitrina `/m/dev/sistema` los muestra en vivo.
> Ninguna pantalla los usa todavía: se adoptan al portar cada pantalla (M6). Producción no cambia.

## En una mirada

- **Vitrina:** `/m/dev/sistema`.
  - Muestra cada token y cada componente, con sus variantes y estados.
  - Se ve en la dirección actual o en la C, en claro u oscuro. La URL elige el punto de partida: `?direccion=c&apariencia=dark`. El cambio no se guarda.
  - Devuelve 404 en producción, como `/dev/ui`, y no pide sesión porque no muestra datos de nadie.
  - Las cifras son de ejemplo (`vitrina-datos.ts`).
- **Dónde vive cada cosa:**
  - los tokens, en `tokens-semanticos-v2.css`, generado desde `docs/cartera-plus-redesign/mockups/tokens-semanticos.css`;
  - los estados (foco, presionado, deshabilitado y ocupado), en `estados-v2.css`;
  - los componentes, en `src/app/(mobile)/m/components/sistema/`, con `sistema-v2.css`.
- **Regla de oro:** un valor que ya tiene token se escribe con el token. Nunca con el número ni con el color.

## 1. Tokens

Cada familia tiene su valor de hoy. La dirección C cambia solo lo que figura en la columna «En C».

| Familia | Tokens | En C | Regla |
|---|---|---|---|
| Color | `--color-fondo`, `--color-superficie` (y `-2`, `-3`), `--color-acento`, `--texto`, `--texto-secundario`, `--texto-tenue` | Lienzo más cálido y superficies con vidrio | El rol, no el valor |
| Estado | `--estado-positivo`, `--estado-negativo`, `--estado-aviso`, `--estado-info` | Igual | Rojo para lo que resta y verde para lo que suma. Nunca para decorar |
| Series | `--serie-1` a `--serie-6`, `--serie-real`, `--serie-ideal`, `--serie-proyeccion` | Igual | El orden es fijo: el mismo dato lleva el mismo color en toda la app |
| Tipografía | `--titulo-1`, `--titulo-2`, `--cuerpo`, `--etiqueta`, `--nota` | Título más grande y liviano | Sora para títulos y cifras; Manrope para texto. Sin fuentes nuevas |
| Cifras | `--cifra-principal`, `--cifra-media`, `--cifra-fila`, `--cifra-tabla`, `--cifra-numeros` | La principal pasa de 46 a 54 px | Toda cifra con números tabulares |
| Espacio | `--esp-1` a `--esp-7` (4 a 24 px) | Igual | La separación sale de la escala |
| Radios | `--radio-campo`, `--radio-boton`, `--radio-tarjeta`, `--radio-vidrio`, `--radio-hoja`, `--radio-pildora` | Igual | Cada pieza tiene el suyo |
| Elevación | `--elev-0`, `--elev-1`, `--elev-3` | Igual | En oscuro la da el borde más que la sombra |
| Materiales | `--material-opaco`, `--material-vidrio`, `--material-liquido` | El vidrio y el vidrio líquido existen solo en C | Ver la sección 2 |
| Transparencia y desenfoque | `--alfa-vidrio`, `--alfa-liquido`, `--blur-vidrio`, `--blur-liquido`, `--blur-barra` | Líquido: 15 % en claro y 10 % en oscuro, con 1 px de desenfoque | — |
| Movimiento | `--dur-rapida`, `--dur-media`, `--dur-entrada`, `--curva-salida`, `--curva-resorte` | Igual | Con «Reducir movimiento» no hay animación |
| Iconos | `--icono-s`, `--icono-m`, `--icono-trazo` | Igual | Trazo, sin relleno, `viewBox` 24 |
| Estados | `--foco-color`, `--foco-ancho`, `--foco-separacion`, `--presionado-escala`, `--deshabilitado-opacidad` | Igual | El foco del teclado siempre se ve |
| Cortes | `--bp-minimo` (320), `--bp-telefono` (390), `--bp-escritorio` (900), `--bp-ancho` (1180) | Igual | Se prueba en 320, 390 y 1280 |

## 2. Materiales

| Material | Dónde va | Dónde no va | Con «Reducir transparencia» (ajuste de la app, puente iOS o media query) |
|---|---|---|---|
| Opaco | Por defecto: tarjetas, hojas, campos, popovers y menús | — | Igual |
| Vidrio | La cifra principal y la acción más importante, en C | Debajo de texto largo | Superficie opaca |
| Vidrio líquido | Gráficos, filas del libro y la barra, en C | Debajo de una cifra que haya que leer | Superficie opaca, sin desenfoque |

«Reducir transparencia» llega por tres caminos: el ajuste de la app (Cuenta › Preferencias, `data-reducir-transparencia`), el puente iOS que lee Ajustes › Accesibilidad (`data-sistema-sin-transparencia`, desde la versión de la app que lo trae) y la media query `prefers-reduced-transparency` en Chrome y Android. Cada regla de la media query existe también colgada de las dos marcas del `<html>`; `tests/unit/transparencia-v2.test.ts` falla si falta una.

Las capas de las hojas son fijas, del tamaño de la ventana, y **nunca llevan fondo**. Ver el hallazgo H-5 en la sección 5.

## 3. Componentes

| Componente | Variantes | Estados | Reglas de uso | Accesibilidad |
|---|---|---|---|---|
| Botón (`.mk-btn`) | Principal, secundario (`mk-sec`), tinta (`mk-ink`), peligro (`mks-peligro`) | Foco, presionado, deshabilitado, ocupado (`aria-busy`) | Uno principal por pantalla. El texto lleva el verbo y el objeto: «Guardar el gasto». Rojo solo para lo que no se deshace | Anillo de foco de 2 px. Mientras está ocupado no recibe toques |
| Píldora y botón de icono (`.mk-pl`, `.mk-ib`) | Encendida (`mk-on`) o apagada | Foco, presionado | Píldoras para 2 o 3 opciones que se cambian seguido | `aria-pressed` en las píldoras; `aria-label` en el icono |
| `MontoV2` | Colones (sin céntimos) o dólares (2 decimales) | Vacío, válido (con la lectura «Se guarda como ₡2.000») y error | «2 mil» y «1,5 millones» se entienden. Cualquier otra palabra es un error con nombre, nunca otro número (corrige F-2) | Etiqueta visible, `inputMode="decimal"`, error con `role="alert"` y `aria-invalid` |
| `FechaV2` | Con o sin mínimo y máximo | Válido, error | Es el selector de fecha del teléfono: no se reemplaza | Etiqueta visible; el error dice cómo arreglarlo |
| `SelectorV2` | — | Foco | Para elegir uno entre pocos (hasta unos 10) | `select` de verdad: el lector de pantalla lo anuncia como tal |
| `PopoverV2` | Rol `dialog`, `menu` o `tooltip`; lado inicio o fin | Abierto o cerrado | No es modal. Se cierra con Escape, tocando afuera o volviendo a tocar el botón. Es opaco: lleva texto que hay que leer | `aria-expanded` y `aria-controls` en el botón; el foco vuelve al cerrar |
| `MenuV2` | — | Abierto o cerrado; acción de peligro | Las acciones de una fila o tarjeta, detrás de «⋯». Borrar va última y en rojo, y pide `ConfirmarV2` | Flechas en círculo, Inicio, Fin y Escape |
| `AyudaContextualV2` | Hoja en el teléfono, globo desde 900 px | Abierta o cerrada | La regla del proyecto: las explicaciones van en el «?», no en párrafos | El nombre del botón es la pregunta |
| `ConfirmarV2` | De peligro o neutra | Abierta, confirmando (`aria-busy`) | Solo para lo que no se deshace. Una frase de consecuencia. El botón nombra la acción («Borrar la meta», nunca «Aceptar») | Diálogo modal: foco atrapado, Escape, `inert` atrás |
| `TablaFinancieraV2` | Columnas de texto, monto o porcentaje | Negativos; fila de total | Solo muestra: el total llega hecho por el motor y la tabla nunca suma | `caption`, `scope="col"`. Por debajo de 520 px cada fila se apila con el nombre de su columna |
| `EsqueletoV2` | Formas: línea, cifra, tarjeta y fila | Cargando | Ocupa el mismo alto que lo que llega: la cifra sale de `--cifra-principal` y la fila sigue a `.mk-row` | `role="status"` y un solo «Cargando…» para el lector de pantalla |
| `EstadoV2` | Vacío, error y confirmación | — | Una frase de qué pasa y una sola acción. El error tranquiliza («tus datos están a salvo») | El error usa `role="alert"`; los otros, `status`, sin robar el foco |

## 4. Validación

| Qué | Cómo | Dónde |
|---|---|---|
| Accesibilidad | axe WCAG 2.2 AA sobre la vitrina en las cuatro combinaciones. También con el menú, el popover y la confirmación abiertos | `tests/a11y/vitrina-sistema.spec.ts` (job E2E a11y) |
| Teclado | El menú: flechas, Fin, Escape y el foco de vuelta en el botón | El mismo spec |
| Responsivo | 320, 390 y 1280 px: sin scroll horizontal y sin texto cortado | El mismo spec |
| Sin saltos | El esqueleto mide lo mismo que la cifra y la fila reales, también en C | El mismo spec |
| Menos transparencia | Con la preferencia del sistema, el vidrio líquido es opaco y sin desenfoque | El mismo spec, emulado por CDP |
| Capas | Ninguna capa de hoja tiene fondo; en escritorio, el globo de ayuda queda encima de la tarjeta siguiente | El mismo spec |
| Estilos | Solo tokens, todo dentro del shell, salida para menos movimiento y menos transparencia | `tests/unit/sistema-v2.test.tsx` |
| Visual | Capturas de las cuatro combinaciones para revisión de Memo | En el PR |

**Pendiente para después del merge:** sumar `/m/dev/sistema` a `scripts/qa/routes.json`. Si entra en este PR, el diff visual reprueba por «solo en la rama», porque `main` todavía no tiene la ruta. Lighthouse sigue en `npm run perf:lighthouse`. La vitrina no suma JavaScript a ninguna otra ruta, y el presupuesto de peso del CI lo vigila.

## 5. Hallazgos al armar la vitrina

| # | Hallazgo | Estado |
|---|---|---|
| H-5 | **En la dirección C oscura, toda pantalla con una hoja montada quedaba tapada.** La capa fija de cada hoja (`.mk-ph.mkv-capa`), cerrada o abierta, tomaba el fondo opaco del marco. La regla de C empata en especificidad con la de la capa y gana por orden. Afectaba solo a previews con la bandera encendida | Corregido en este PR (`mockup-v2-vivo.css`), con su prueba |
| H-6 | **El esqueleto de la cifra medía 46 px y en C la cifra mide 54:** la pantalla saltaba 8 px al llegar el dato. La fila medía 46 px y la del libro mide 58 (46 en C) | Corregido: el alto sale del token y de la fila real |
| H-7 | **El esqueleto casi no se veía sobre el vidrio de C oscuro** | Corregido: el hueso es el texto al 9 % |
| H-8 | **En C, el popover y el globo de ayuda abiertos quedaban debajo de la tarjeta siguiente**, y a través del vidrio se leía el texto de abajo. Dentro de una tarjeta de vidrio, el desenfoque solo ve hasta la tarjeta | Corregido: la tarjeta que tiene un popover abierto sube, y el popover es opaco. Con prueba |
| H-9 | **A 320 px, una cifra principal de más de siete caracteres no cabe en una tarjeta en C** (54 px). En la vitrina se usan cifras cortas | Abierto: se resuelve al portar cada pantalla (M6), junto con F-11 |
