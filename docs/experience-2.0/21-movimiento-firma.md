# 21 · Movimiento firma de CARTERA+ (M5 · paso 15)

> Estado: **aprobado por Memo el 26-dic**: el plan de 4 PR, la validación sin temblor (150 ms, sin vibrar) y la háptica solo en selección, umbral y éxito. Memo prueba en iPhone y David en Android. Avance: PR 1 (tokens, #1188), PR 2 (estados de interacción, #1189), PR 3 (háptica, #1192) y PR 4 (vitrina, medición y documentación, #1196) mergeados. El 27-dic Memo aprobó el PR 5, de cierre del gate de M5: la vibración de las píldoras y las vistas, la medición con la dirección C, la región principal (`<main>`) y la hoja arrastrable pasada a M6.
> Hace evolucionar el movimiento que ya existe, con el sistema de diseño 2.0 (doc 19 y doc 20) y el marco NeuroUX (doc 08). No crea un sistema paralelo ni migra pantallas.

## En una mirada

- **Lo que ya funciona se queda:**
  - las siete animaciones del mockup;
  - la hoja con la app achicándose detrás;
  - la píldora de la vista activa;
  - la cifra que rueda;
  - el gráfico explorable con el dedo;
  - el renglón que se desliza.
- **Un solo juego de tokens de movimiento.** Hoy hay tres vocabularios de tiempo que no se hablan. Pasan a ser uno, en `tokens-semanticos`: cada interacción de la lista tiene su duración, su curva, qué pasa con «Reducir movimiento» y si vibra.
- **Lo que falta, con medida:**
  - respuesta al pasar el mouse en escritorio, que hoy no existe en v2;
  - apertura y cierre de menús, globos y diálogos;
  - contenido que se expande;
  - validación de campos;
  - transición del esqueleto al contenido;
  - háptica en más momentos con sentido. Hoy solo se usa en 2 lugares.
- **Rendimiento primero.**
  - Dos animaciones actuales mueven propiedades que recalculan el diseño (`width` y `left`): se pasan a `transform`, con el mismo aspecto.
  - Se mide en escritorio y en teléfono (Chrome con CPU limitada y WebKit), y luego en iPhone y Android reales con TestFlight.
- **Vitrina de movimiento** en `/m/dev/movimiento`: cada estado aprobado, con botón para repetirlo, cámara lenta y «Reducir movimiento».

## 1. Inventario real (corte `c0fdeb8f`)

### 1.1 Animaciones y transiciones de `/m` v2

| Pieza                                              | Qué hace hoy                                                                                                         | Duración y curva               | Estado                                                                    |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------- |
| `grow`                                             | Barras horizontales que se llenan (`.mk-bar i`, `.mk-stk i`)                                                         | 0,9 s `--ease`, anima `width`  | Se conserva el aspecto; pasa a `transform` (M-3)                          |
| `rise`                                             | Columnas que suben (`.mk-vb i`)                                                                                      | 0,8 s `--ease`, `scaleY`       | Se conserva. El doc 11 la describe mal: no es la entrada de bloques (M-6) |
| `pop`                                              | Confirmación de un valor que cambió                                                                                  | 0,5 s `--spring`               | Se conserva                                                               |
| `inA` / `inB`                                      | Cambio de vista desde su lado                                                                                        | 0,2 s `--ease`                 | Se conserva                                                               |
| `rvA` / `rvB`                                      | Trazo de líneas del ritmo                                                                                            | 1 s `--ease`                   | Se conserva                                                               |
| Hoja `.mk-sh.mk-mv` y app detrás                   | Hoja inferior; la app se achica al 93 %                                                                              | 0,55 s `--spring`              | Se conserva (excepción justificada)                                       |
| Página `.pg` (`mkv-push`)                          | Pantalla que entra empujando                                                                                         | 0,42 s `--push`                | Se conserva (excepción justificada)                                       |
| Píldora de vistas `.mk-tbi`                        | Se desplaza a la vista activa                                                                                        | 0,5 s `--spring`               | Se conserva                                                               |
| Interruptor                                        | La perilla se corre                                                                                                  | 0,3 s `--spring`, anima `left` | Se conserva el aspecto; pasa a `transform` (M-3)                          |
| Aviso `.mk-toast`                                  | Baja desde arriba                                                                                                    | 0,55 s `--spring`              | Se conserva                                                               |
| Píldoras `.mk-pl`                                  | Color al elegir                                                                                                      | 0,2 s `--ease`                 | Se conserva                                                               |
| Montos ocultos                                     | Desenfoque                                                                                                           | 0,3 s `--ease`                 | Se conserva                                                               |
| Cifra que rueda                                    | `@number-flow/react`                                                                                                 | La de la librería              | Se conserva; se mide (M-7)                                                |
| Estados 2.0 (PR 2 del paso 14)                     | Foco, presionado (escala 0,97), ocupado con giro                                                                     | Sin transición                 | Se suaviza (sección 3)                                                    |
| Popover 2.0 (`mks-asoma`) y esqueleto (`mks-late`) | Asoma y late                                                                                                         | —                              | Pasan a tokens                                                            |
| Gestos                                             | Gráfico explorable (`ritmo-explorable-v2`, `grafico-explorable-v2`) y renglón deslizable (`lista-de-movimientos-v2`) | Directo bajo el dedo           | Se conservan; se suma la háptica de umbral                                |

### 1.2 Tokens y curvas

| Vocabulario    | Dónde                                                    | Valores                                                                                                                                                    |
| -------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mockup         | `cartera.css` → `mockup-v2.css`                          | `--ease` (0.2, 0, 0, 1), `--push` (0.2, 0.9, 0.3, 1) y `--spring`, un resorte `linear()` con 8,6 % de sobrepaso. Las duraciones van escritas en cada regla |
| Semánticos 2.0 | `tokens-semanticos-v2.css`                               | `--dur-rapida` 0,15 s, `--dur-media` 0,25 s, `--dur-entrada` 0,8 s, `--curva-salida`, `--curva-resorte`                                                    |
| Web anterior   | `/dev/ui` (`--dur-micro` 120 ms … `--dur-number` 600 ms) | Solo para la web anterior                                                                                                                                  |

### 1.3 Háptica, librerías y preferencias

- **Háptica:** `vibrar()` en `src/lib/capacitor/haptica.ts`, con dos tipos: «guardado» (éxito) y «toque». Se usa en 2 lugares. Nunca ante un error (regla vigente).
- **Librerías:** `motion` 12 está instalada y no se usa en v2; `@number-flow/react` mueve la cifra.
- **Reducir movimiento:** se cumple de tres formas:
  - la media query en 6 hojas;
  - el ajuste de la app (`html[data-reducir-movimiento]`);
  - `QA_SIN_ANIMACION` para las capturas.

## 2. Hallazgos

- **M-1 · Tres vocabularios de tiempo.** Las duraciones del mockup están escritas regla por regla. Ningún token dice cuánto dura abrir un menú o confirmar una acción.
- **M-2 · En escritorio, v2 no responde al mouse.** Hay un solo `:hover` en `escritorio-v2.css`. Una fila o un botón no avisan que se pueden tocar.
- **M-3 · Dos animaciones recalculan el diseño en cada cuadro:**
  - las barras animan `width` (`grow` y la transición de 0,7 s);
  - la perilla del interruptor anima `left`.

  En un teléfono de gama media eso puede dar tirones. Con `transform` (`scaleX` y `translateX`) se ve igual y corre en la GPU.

- **M-4 · Las capas no tienen entrada ni salida:**
  - el menú y el globo aparecen de golpe;
  - la confirmación es la hoja, que sí se anima;
  - no hay transición del esqueleto al contenido.
- **M-5 · Validación sin movimiento ni criterio.** El error aparece de golpe. Se propone una aparición corta, sin temblor. El temblor castiga y distrae, y NeuroUX lo descarta.
- **M-6 · El doc 11 describe mal `rise`.** Son las columnas que suben, no la entrada de bloques. También queda pendiente medir sus 0,8 s en un teléfono real (pendiente de M8).
- **M-7 · La cifra que rueda no tiene duración ni regla propias.** Se mide y se documenta que el valor final se anuncia al instante al lector de pantalla.
- **M-8 · Háptica escasa.** Solo «guardado» y «toque». Hay momentos con sentido sin respuesta:
  - elegir en un selector o en las píldoras;
  - cruzar el umbral del deslizado;
  - el éxito de una confirmación.

## 3. Tokens de movimiento propuestos

Cada token es un par duración y curva en `tokens-semanticos`, con una forma corta para usar en `transition` y `animation`.

**Regla general:** solo `transform` y `opacity`, salvo color. Con «Reducir movimiento», ninguna duración: el estado final de una vez.

| Interacción                        | Token                   | Duración                                                                         | Curva                 | Qué se mueve                                                                                                                                                                  | Háptica (nativo)                                                     |
| ---------------------------------- | ----------------------- | -------------------------------------------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Pasar el mouse (escritorio)        | `--mov-hover`           | 120 ms                                                                           | `--ease`              | Fondo y elevación; solo con `(hover: hover)`                                                                                                                                  | —                                                                    |
| Foco                               | `--mov-foco`            | 100 ms                                                                           | `--ease`              | Opacidad del anillo. La posición del anillo es instantánea                                                                                                                    | —                                                                    |
| Presionar                          | `--mov-presion`         | 90 ms al bajar y 200 ms al subir                                                 | `--ease` / `--spring` | Escala 0,97 (token del paso 14)                                                                                                                                               | —                                                                    |
| Selección (píldora, vista, opción) | `--mov-seleccion`       | 200 ms (la píldora de vistas conserva sus 500 ms)                                | `--spring`            | Indicador que se corre                                                                                                                                                        | Selección (`selectionChanged`)                                       |
| Menú contextual                    | `--mov-menu`            | 160 ms al abrir y 110 ms al cerrar                                               | `--ease`              | Opacidad y escala 0,96 → 1 desde el disparador                                                                                                                                | —                                                                    |
| Navegación                         | `--mov-navegacion`      | 420 ms la página y 200 ms la subvista                                            | `--push` / `--ease`   | Lo actual (`.pg` y `inA`/`inB`)                                                                                                                                               | —                                                                    |
| Globo de ayuda                     | `--mov-tooltip`         | 150 ms                                                                           | `--ease`              | Opacidad. Sin espera al tocar; 300 ms de espera al pasar el mouse en escritorio                                                                                               | —                                                                    |
| Popover                            | `--mov-popover`         | 180 ms                                                                           | `--ease`              | Opacidad y desplazamiento de 4 px                                                                                                                                             | —                                                                    |
| Diálogo modal                      | `--mov-modal`           | 220 ms                                                                           | `--spring`            | Opacidad y escala 0,98 → 1; el velo (`--mov-velo`), los 300 ms de hoy                                                                                                         | —                                                                    |
| Hoja inferior                      | `--mov-hoja`            | 550 ms (actual)                                                                  | `--spring`            | Se puede interrumpir. Arrastrarla para cerrar pasa a M6 (aprobado por Memo el 27-dic): es un gesto nuevo en todas las hojas de producción y se prueba al portar cada pantalla | En M6, con el arrastre: impacto ligero al cruzar el umbral de cierre |
| Validación                         | `--mov-validacion`      | 150 ms                                                                           | `--ease`              | El mensaje aparece y el borde cambia de color. Sin temblor                                                                                                                    | Ninguna (regla: no se vibra ante un error)                           |
| Acción exitosa                     | `--mov-exito`           | 500 ms (`pop` actual)                                                            | `--spring`            | El valor confirmado                                                                                                                                                           | Éxito (`notification SUCCESS`), solo con el «ok» del servidor        |
| Cambio de una cifra                | `--mov-cifra`           | La de `number-flow`, medida y fijada                                             | La de la librería     | Dígitos que ruedan; el valor final es accesible al instante                                                                                                                   | —                                                                    |
| Progreso de una meta               | `--mov-progreso`        | 900 ms (`grow`), pasado a `scaleX`                                               | `--ease`              | La barra, solo al verse por primera vez o cuando cambia el valor                                                                                                              | —                                                                    |
| Carga                              | `--mov-carga`           | 200 ms del esqueleto al contenido; el pulso del esqueleto, 1,4 s                 | `--ease`              | Opacidad cruzada sin cambiar la altura                                                                                                                                        | —                                                                    |
| Contenido que se expande           | `--mov-expandir`        | 220 ms                                                                           | `--ease`              | `grid-template-rows` de 0fr a 1fr y la flecha que gira                                                                                                                        | —                                                                    |
| Arrastrar                          | `--mov-arrastre-suelta` | Directo bajo el dedo; al soltar, los 420 ms con `--push` que el renglón ya tenía | `--push`              | El renglón que se desliza (la hoja no se arrastra hoy)                                                                                                                        | Selección al cruzar el umbral                                        |

**Tokens que ya existían sueltos en el mockup y quedan con nombre:** `--mov-velo` (0,3 s), `--mov-aviso` (0,55 s), `--mov-boton-flotante` (0,25 s), `--mov-progreso-cambio` (0,7 s), `--mov-columnas` (0,8 s), `--mov-trazo` (1 s), `--mov-interruptor` (0,3 s), `--mov-color` (0,2 s) y `--mov-desenfoque` (0,3 s). Los `--dur-*` del paso 14 siguen, como alias de referencia.

**Excepciones justificadas, todas mayores a 250 ms:**

- la hoja, la página y la píldora de vistas: continuidad espacial; se pueden interrumpir y no frenan ninguna acción;
- la cifra, el progreso y los trazos: cuentan un cambio;
- el pulso del esqueleto: comunica un estado, no decora.

Ninguna animación bloquea una acción: todo se puede tocar mientras se mueve.

**Vidrio líquido:**

- al presionar una superficie de vidrio, su brillo superior (`--lq-h`) se intensifica 100 ms;
- el velo y el desenfoque de la hoja acompañan su apertura;
- con «Reducir transparencia» no hay desenfoque.

## 4. Lo que no se hace

- Animar todo: los textos, las listas largas y las tablas no se animan.
- Paralaje, rebote exagerado, bucles decorativos o esperar a que termine una animación.
- Vibrar al presionar cualquier botón, o ante un error.
- Migrar pantallas: las pantallas adoptan los tokens cuando se portan (M6). Este paso cambia el vocabulario y los componentes del sistema 2.0.

## 5. Medición de rendimiento

| Dónde               | Cómo                                                                                                                              | Umbral                                                                                           |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Escritorio (el Mac) | Playwright con Chrome y traza de CDP sobre la vitrina y 3 pantallas (Hoy, Flujo y Patrimonio), cada interacción repetida 10 veces | Mediana ≥ 58 cuadros por segundo; ningún _long animation frame_ > 50 ms; 0 de CLS por movimiento |
| Teléfono emulado    | Chrome con la CPU limitada ×4 y viewport de 390 px; WebKit de Playwright para el motor de iOS                                     | Mediana ≥ 50 cuadros por segundo; ningún cuadro > 100 ms; INP < 200 ms                           |
| Teléfonos reales    | iPhone y Android con el build de TestFlight y de prueba interna, con una lista de verificación manual                             | Sin tirones a la vista; háptica en los momentos de la tabla                                      |

**Guarda estática:** una prueba falla si una regla nueva anima `width`, `height`, `top` o `left`.

### 5.1 Resultados (PR 4 y PR 5, 26 y 27-dic-2026)

Script: `scripts/qa/medir-movimiento.mjs`, contra un build de producción local con la app v2 encendida (`NEXT_PUBLIC_M_SHELL_V2=1`, como en producción), sin ventana y con 10 repeticiones por escenario: Chrome del Mac para escritorio y teléfono emulado, y el WebKit 27.2 de Playwright para el motor de iOS. Once interacciones de la vitrina y su entrada. **Se midió dos veces: sin la dirección C y con ella** (`NEXT_PUBLIC_DIRECCION_C=1`, el vidrio).

**Corrección del 27-dic.** La primera medición decía incluir la entrada de Hoy, Flujo y Patrimonio. Sin sesión, Flujo y Patrimonio redirigen al login, y Hoy muestra su versión anterior (la v2 necesita datos de una sesión). Esas cifras no eran de esas pantallas y se quitaron. El script ahora se detiene si una página redirige. Las pantallas reales se miden en los teléfonos (§5.2).

Movimiento (las once interacciones):

| Perfil                           | Cuadros por segundo (mediana), sin C / con C | Peor cuadro, sin C / con C | _Long animation frames_              | CLS | INP (peor), sin C / con C |
| -------------------------------- | -------------------------------------------- | -------------------------- | ------------------------------------ | --- | ------------------------- |
| Escritorio, 1280 px              | 59,9 / 59,9                                  | 33 ms / 33 ms              | Ninguna                              | 0   | 56 ms / 64 ms             |
| Teléfono emulado, 390 px, CPU ×4 | 59,9 / 59,9                                  | 67 ms / 67 ms (la hoja)    | Solo al abrir la hoja: 83 ms / 81 ms | 0   | 96 ms / 104 ms            |
| WebKit, 390 px                   | 58,8 / 58,8                                  | 80 ms / 77 ms (la hoja)    | No las da WebKit                     | 0   | No lo da WebKit           |

Lighthouse (emulación móvil, mediana de 3 corridas):

| Página              | Rendimiento, sin C / con C | LCP   | TBT, sin C / con C | CLS, sin C / con C | Accesibilidad |
| ------------------- | -------------------------- | ----- | ------------------ | ------------------ | ------------- |
| `/m/dev/sistema`    | 92 / 92                    | 1,5 s | 325 ms / 342 ms    | 0 / 0,035          | 93            |
| `/m/dev/movimiento` | 92 / 92                    | 1,5 s | 345 ms / 340 ms    | 0 / 0              | 93            |

Lo que dicen los números:

- **El vidrio de la dirección C no cuesta rendimiento:** los mismos cuadros por segundo, el mismo puntaje y diferencias de TBT dentro del ruido. Cumple el criterio del doc 19 (§6): no empeorar.
- **Todo el movimiento corre a 60 cuadros por segundo**, también con la CPU ×4, y a 58,8 en WebKit, sin ningún cuadro de más de 100 ms. Ninguna interacción pasa de 200 ms de INP.
- **`rise` (0,8 s):** fluida en los tres perfiles. Se queda en 0,8 s; falta la sensación en el iPhone y el Android reales.
- **La hoja** es lo más exigente: un cuadro largo al abrirla con la CPU ×4 (81–83 ms). En escritorio, ninguno. Se revisa en M6, cuando se porten las hojas.
- **El CLS de 0,035 con la C** es de la vitrina del sistema, no de la app: al abrir arranca en la dirección actual y quita la C que trae el build. Solo pasa en las vistas previas, donde la C está encendida. Hacer que arranque en la C de la app volvía inestable su prueba de «Reducir transparencia»; queda como está, anotado.
- **Accesibilidad (93):** Lighthouse marca dos cosas que axe no veía, porque las pruebas revisan la pantalla y no el documento. (1) No había región principal: el PR 5 pone `<main>` en las pantallas v2. (2) El zoom con dos dedos está bloqueado dentro de la app. Es una decisión deliberada (`src/app/(mobile)/m/layout.tsx`): evita que iOS quede agrandado al cerrar el teclado, y el zoom del sistema sigue funcionando. Se mantiene, y en M8 se verifica que la app respete el tamaño de texto del teléfono.
- **La barra que cambia de valor** sigue corriendo su ancho (`.mk-bar i`, heredado del mockup; ver §9), a 60 cuadros por segundo. Es la única excepción nombrada en la prueba de la vitrina, hasta M6.

### 5.2 Lista para los teléfonos reales

Memo en iPhone (TestFlight) y David en Android (prueba interna), con el build que traiga el PR 5. Se marca cada punto con «sí» o «no» y, si no, qué pasó.

**Háptica (solo en la app):**

- [ ] Elegir una opción en un selector o en un menú da un tic corto.
- [ ] Elegir una píldora que no estaba elegida (por ejemplo, el tipo al registrar) da un tic; tocar la ya elegida no.
- [ ] Cambiar de vista (las pestañas de arriba en Flujo o Patrimonio) da un tic.
- [ ] Deslizar un movimiento en la lista da un tic al pasar el punto en que quedaría abierto, y otro si se devuelve.
- [ ] Guardar un gasto, y ajustar un sobre, vibran como éxito, solo cuando quedó guardado.
- [ ] No vibra: un botón común, un interruptor, un error ni al presionar «Cancelar».

**Movimiento:**

- [ ] La hoja inferior sube y baja sin tirones, también la primera vez.
- [ ] Las columnas que suben (`rise`, por ejemplo en Hoy y en Flujo) no se sienten lentas.
- [ ] Presionar un botón responde enseguida y sube con un resorte corto.
- [ ] Ajustes del teléfono › Accesibilidad › «Reducir movimiento»: nada se anima y no se pierde información.
- [ ] Cuenta › «Reducir movimiento» de la app: lo mismo.

**Materiales y sistema (pendientes del paso 14):**

- [ ] iPhone › «Reducir transparencia»: el vidrio pasa a superficie opaca.
- [ ] La barra de estado sigue al tema (claro y oscuro) al cambiarlo en la app.

### 5.3 Resultado en los teléfonos (Memo, 28 y 30-dic): M5 cerrado

Build 1.0.1 (3) de TestFlight, con la guía paso a paso. **Háptica: los 12 puntos en «sí»**: el tic al cambiar de tipo, al elegir un sobre, al cambiar de pestaña y al deslizar un movimiento; los dos golpecitos al guardar; y nada al cancelar, al cerrar, ante un error ni con un interruptor.

Observación de Memo: la vibración casi no se siente. Se sube un punto: «seleccion» pasa del tic de selector del sistema a un impacto suave, y «toque» de suave a medio. «Guardado» (la notificación de éxito) se queda igual. No hace falta un binario nuevo: el cambio es de la web.

**Movimiento: los 8 puntos en «sí»** (30-dic), con la guía paso a paso:

- la hoja sube y baja suave, también la primera vez;
- las barras de Hoy y Flujo crecen sin sentirse lentas;
- los botones responden al instante, con un rebote corto;
- «Reducir movimiento» del iPhone y el de la app apagan las animaciones sin perder información;
- con el build 1.0.1 (4), «Reducir transparencia» del iPhone deja la barra sólida y la fila de Cuenta dice que lo pide el iPhone;
- con el build 4, la hora y la batería siguen el tema de la app: claras en Oscuro y oscuras en Claro.

El build 4 abrió primero con «Algo salió mal»: el puente nativo devuelve el handle de `addListener` directo, no una promesa, y `.then` lanzaba dentro de `SistemaDelTelefono`. Se arregló en el #1241 (`escucharNativo`), en producción el 28-dic; la app de la tienda no estaba afectada.

**Android:** Memo da por hecha la prueba de David (28-dic).

Con esto, la lista de §5.2 queda completa y el gate de M5 cerrado en teléfonos reales.

## 6. Vitrina de movimiento

`/m/dev/movimiento` tiene la misma puerta que la vitrina del sistema (404 en producción) y muestra cada fila de la tabla 3.

Controles:

- repetir;
- cámara lenta (×0,25) para revisar curvas;
- «Reducir movimiento» de la app;
- en la app nativa, un botón de prueba por cada háptica.

Una prueba en el CI recorre los estados y verifica tres cosas:

- que con «Reducir movimiento» no queda nada a medio camino;
- que ninguna animación anima propiedades de diseño;
- que todo se puede tocar mientras se mueve.

## 7. Documentación

- **Doc 11** pasa a remitir a este documento y corrige `rise`.
- **Skill `cartera-motion`** (`SKILL.md` y `vocabulario.md`) con los tokens, la tabla de háptica y las excepciones.
- **Regla `.claude/rules/movimiento-e-interaccion.md`** al día.

## 8. Plan por PR (cada uno con su aprobación)

| PR  | Contenido                                                                                                                                                                                                                                     | Cambia producción                                                                      |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| 1   | Tokens de movimiento en `tokens-semanticos` (portador y pruebas). Las duraciones escritas del mockup pasan a tokens con los mismos valores                                                                                                    | No: mismos valores                                                                     |
| 2   | Estados de interacción en los componentes 2.0 y el shell: hover de escritorio, foco, presionar, selección, menú, globo, popover, diálogo, validación, carga, expandir y vidrio al presionar. `grow` y el interruptor pasan a `transform`      | Sí, sutil: barras e interruptor (mismo aspecto); hover en escritorio                   |
| 3   | Háptica: «selección» y «umbral» en `vibrar()`, conectadas al selector, el menú y el deslizado (#1192). Las píldoras y las vistas llegaron en el PR 5; la hoja, con su arrastre, en M6. Sin dependencias nuevas (`@capacitor/haptics` ya está) | Solo en la app nativa                                                                  |
| 4   | Vitrina `/m/dev/movimiento`, script de medición, resultados en este documento, pruebas en el CI, y la skill, la regla y el doc 11 al día                                                                                                      | No                                                                                     |
| 5   | Cierre del gate de M5: vibración al elegir una píldora o una vista, medición con la dirección C, región principal (`<main>`) en las pantallas v2, la lista para teléfonos reales y los documentos al día                                      | Sí, sutil: la región principal (sin cambio a la vista) y la vibración en la app nativa |

## 9. Riesgos

- **Barras:** en vez de `scaleX`, que deforma las puntas redondeadas, la entrada se hace con `clip-path` (solo repinta, no recalcula el diseño) y termina sin recorte. El cambio de valor con la pantalla abierta sigue siendo la transición de ancho del mockup, porque el ancho lo pone cada pantalla: se revisa al portarlas (M6).
- **Diálogo modal:** v2 no tiene diálogos centrados; la confirmación es la hoja inferior, que ya se anima. `--mov-modal` queda para cuando exista uno.
- **Globo con el mouse:** hoy se abre al tocar o hacer clic; la espera de 300 ms al pasar el mouse (`--mov-tooltip-espera`) se usa si se agrega esa apertura.
- **El diff visual** marcará las barras y el interruptor en el PR 2, aunque se vean igual. Se aprueban por captura, como siempre.
- **Medición en teléfonos reales:** depende de un build de TestFlight y de que alguien lo pruebe a mano.

## 10. Decisiones que necesito

1. ¿Apruebas el plan de 4 PR?
2. ¿Validación sin temblor (aparición de 150 ms y sin vibrar)?
3. ¿La háptica de la tabla: selección, umbral y éxito, y nada al presionar botones comunes?
4. **`rise` (0,8 s):** se mide en el PR 4 y, si en el teléfono se siente lenta, se propone acortarla.
5. ¿Quién prueba en iPhone y Android reales cuando esté el build?

Las cinco se respondieron el 26-dic: sí al plan, sí a la validación sin temblor, sí a la háptica de la tabla, `rise` medida en el PR 4 (se queda) y Memo en iPhone y David en Android. El 27-dic Memo aprobó el PR 5 de cierre del gate, con la hoja arrastrable para M6.
