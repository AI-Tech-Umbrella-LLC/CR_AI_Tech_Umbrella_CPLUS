# 22 · Arquitectura de información y navegación (M6 · paso 16) — propuesta

> Estado: **aprobado por Memo el 27-dic**: el diagnóstico, la clasificación y los PR de la sección 8, en ese orden. La búsqueda va en el escritorio y en el teléfono; la tableta, solo con ancho máximo por ahora (el iPad nativo y las dos columnas, después y con datos de uso); H-8 entra en este paso; los pasos siguientes de M6 empiezan por portar «Administrar». Memo sumó el orden de Cuenta y configuración (H-9, PR 5). Corte: `main` en `7af3cf9b` (27-dic-2026).
> Optimiza el modelo de navegación que ya funciona. No lo reemplaza ni migra pantallas; ningún cambio amplio de navegación sin aprobación.

## En una mirada

- **El modelo de cinco núcleos funciona y se preserva.** Hoy, Flujo, Planes, Patrimonio y Asesor, con sus vistas y la misma URL en el teléfono y en el escritorio. Todo se alcanza en dos toques o menos desde la barra, y la etiqueta se lee siempre (reconocer antes que recordar).
- **Siete hallazgos de navegación, ninguno estructural, y uno de derechos de plan (H-8):**
  1. **⌘K se perdió en el escritorio.** Existe solo en el armazón web anterior, y desde el 24-dic el escritorio usa el de `/m`, que no lo monta.
  2. **No hay búsqueda global.** Solo se busca dentro de Transacciones.
  3. **Las insignias no se ven.** «Acciones pendientes», «Por revisar» y «Metas en riesgo» están declaradas en la navegación pero la barra v2 no las muestra.
  4. **Volver no siempre vuelve.** Cuenta siempre «vuelve a Hoy» aunque se haya llegado desde otra pantalla.
  5. **Se pierde el contexto.** La búsqueda y el filtro de Transacciones se borran al ir a otra pantalla y volver.
  6. **No hay atajos de teclado** en el escritorio v2 (salvo Escape y las flechas en menús).
  7. **La tableta usa el diseño del teléfono estirado** entre 768 y 899 px. La app nativa es solo para iPhone y Android en vertical.
- **La deuda grande no es de navegación sino de interfaz.** Crear y editar entidades (metas, deudas, inversiones, pólizas, fuentes, reglas) sigue en el kit anterior, detrás de «Administrar» (`?administrar=1`). Se resuelve al portar esas pantallas en los pasos siguientes de M6, no en este.
- **Un hallazgo fuera de la navegación (H-8):** tres derechos de plan (escaneo de recibos, simulador avanzado, revisión de inversiones y seguros) están declarados por plan pero el código no los chequea. Se propone aparte.
- **Mejoras mínimas efectivas: 4 PR** (sección 8). La única que agrega un patrón nuevo es la paleta de comandos, que repone algo que ya existía.

## 1. El modelo actual

| Pieza               | Teléfono (< 900 px)                                                                                          | Escritorio (≥ 900 px)                                       | Archivo                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- | ----------------------------------------------------------------- |
| Núcleos             | Barra inferior de 5, con etiqueta, y una píldora que marca el activo                                         | La misma barra, como barra lateral con la marca arriba      | `barra-inferior-movil.tsx`, `escritorio-v2.css`                   |
| Vistas de un núcleo | Pestañas arriba (`.mk-seg`), enlaces con `aria-current`                                                      | Iguales                                                     | `vistas-nav-v2.tsx`, `nav-v2.ts`                                  |
| Cuenta              | Avatar en la cabecera de cada pantalla                                                                       | Además, «Cuenta y configuración» al pie de la barra lateral | `pantalla-v2.tsx`, `barra-inferior-movil.tsx`                     |
| Registrar (+)       | Botón en las pantallas de datos; abre la hoja de registrar                                                   | Igual                                                       | `home-add-launcher.tsx`                                           |
| Crear y editar      | Ediciones rápidas en hojas v2. Las altas y la edición completa, en «Administrar» (kit anterior)              | Igual                                                       | `?administrar=1` en 12 pantallas                                  |
| Volver              | Botón de la cabecera hacia el padre fijo (Sobre → Gastos, Acción → Acciones, Cuenta → Hoy); Atrás de Android | Botón de la cabecera y el del navegador                     | `accion-v2.tsx`, `flujo-sobre-v2.tsx`, `android-back-handler.tsx` |
| Búsqueda            | Solo en Transacciones (comercio, sobre o monto)                                                              | Igual. ⌘K solo en las rutas web anteriores que siguen vivas | `lista-de-movimientos-v2.tsx`, `command-palette.tsx`              |
| Ayuda               | «?» que abre una hoja al tocar y un globo con clic o foco en escritorio                                      | Igual                                                       | `ayuda-contextual-v2.tsx`                                         |
| Plan                | Las vistas que pide el plan muestran un candado y llevan a `/m/perfil/plan`                                  | Igual                                                       | `nav-v2.ts` (`requiere: "crecimiento"`)                           |

Las 17 rutas web anteriores redirigen a su pantalla de `/m` con sesión (`destinoWebV2`). Un enlace viejo de un correo o un favorito sigue funcionando: es continuidad entre dispositivos por construcción.

## 2. Mapa de navegación

Profundidad: 0 es la barra; cada nivel es un toque más.

```
/m ─ Hoy (0)
│   ├─ Panel /m ........................ libre para gastar, ritmo, próxima acción
│   ├─ Acciones /m/mis-acciones (1) ─── Acción (2): hecho, posponer, descartar
│   ├─ Progreso /m/mis-acciones?tab=progreso (1)
│   └─ Indicadores /m/indicadores (1) .. dólar, tasas, IPC (solo lectura)
├─ Flujo /m/mi-base-financiera (0)
│   ├─ Resumen (0) ..................... hoja: liquidez · Administrar (1): conciliación
│   ├─ Ingresos /m/ingresos (1) ........ hoja: fuente · Administrar (2): altas de fuentes
│   ├─ Gastos y sobres /m/gastos (1) ─── Sobre /m/gastos/sobre/[id] (2): ajustar, balancear
│   │                                    Administrar (2): sobres, categorías, copiar mes
│   ├─ Transacciones /m/transacciones (1) buscar, filtrar, deslizar, hoja del movimiento,
│   │                                    «Por revisar», «Entraron solos» · Administrar (2):
│   │                                    dividir, cuentas, reglas, plantillas, importar CSV
│   └─ Recurrentes /m/recurrentes (1)
├─ Planes /m/metas (0)
│   ├─ Metas (0) ....................... hoja: aportar, retirar · Administrar (1): crear meta
│   ├─ Deudas /m/deudas (1) ............ hoja: pago · Administrar (2): crear, estrategia
│   └─ Fondos /m/fondos (1) ............ Administrar → /m/proteccion?administrar=1#fondos
├─ Patrimonio /m/patrimonio (0) ........ [crecimiento]
│   ├─ Resumen (0) ..................... hoja: valor de un activo · Administrar (1)
│   ├─ Inversiones /m/inversiones (1) .. hoja: aporte · Administrar (2): alta, venta,
│   │                                    dividendos, monitor de fondos, adelantar cuotas
│   ├─ Protección /m/proteccion (1) .... hoja: prima · Administrar (2): pólizas
│   └─ Libertad /m/libertad (1) ........ hoja: estilo de vida
└─ Asesor /m/asesor (0) ................ chat, tarjetas editables, escaneo de recibos

Cuenta /m/perfil (avatar, 1) ── Plan /m/perfil/plan (2) · Configurar /m/configurar (2)
                                  ─ asistente /m/configurar/[wizard] (3)
                                · Perfil financiero /m/mi-perfil-financiero (2)
                                · ajustes: moneda, avisos, apariencia, movimiento,
                                  transparencia, montos, correo de ingesta, Wallet,
                                  hogar, seguridad, exportar, borrar cuenta
Fuera de la app: /m/login, /m/signup, /m/reset-password, /m/sin-plan,
                 /suscripcion, /empezar, /invitacion/*, /privacidad, /terminos
Internas (404 en producción): /m/dev/sistema, /m/dev/movimiento
```

**Lo más profundo es 3** (un asistente de Configurar). Lo de uso diario (registrar, ver el libre para gastar, buscar un movimiento, anotar un pago) está a 0 o 1 toque.

## 3. Inventario de funciones, acciones y derechos por plan

### 3.1 Funciones y acciones

El inventario completo por pantalla sigue en el doc 03. Lo que cambia desde su corte (`21a9fb8c`):

- **Subidos:** el monitor de fondos, adelantar cuotas y la moneda de visualización (los tres «L» del doc 03).
- **Nuevos en Transacciones:** «Entraron solos» con «Deshacer», «Cómo llegó», el aviso de correo callado y la pregunta «¿Es el mismo pago?» (Apple Pay contra el aviso del banco).
- **Nuevos en Cuenta:** «Reducir transparencia» y el último aviso de cada banco.
- **Háptica:** al elegir, al cruzar el umbral del deslizado y en el éxito confirmado (doc 21).

### 3.2 Derechos por plan (`src/lib/plan.ts`)

Se venden Essential, Essential+ y Pro (con `TIERS_V2`); Esencial+, Pro+ y Max+ siguen activos para quien ya los tiene. Wealth está definido y todavía no se vende.

| Derecho                           | Dónde se aplica en el código                              | Esencial+    | Pro+ | Max+ | Essential | Essential+ | Pro | Wealth |
| --------------------------------- | --------------------------------------------------------- | ------------ | ---- | ---- | --------- | ---------- | --- | ------ |
| Asesor (`ai_chat`)                | Presupuesto de tokens por plan (`lib/ai/usage`)           | ✔ con límite | ✔    | ✔    | ✔         | ✔          | ✔   | ✔      |
| Escaneo de recibos                | **No encontré el chequeo** (H-8)                          | —            | ✔    | ✔    | ✔         | ✔          | ✔   | ✔      |
| Lectura del correo                | Ingesta por correo y Wallet (`can(plan, "email_ingest")`) | —            | ✔    | ✔    | ✔         | ✔          | ✔   | ✔      |
| Crecimiento (Patrimonio)          | Candados de la barra, páginas y 7 rutas de API            | ✔            | ✔    | ✔    | candado   | candado    | ✔   | ✔      |
| Simulador avanzado                | **No encontré el chequeo** (H-8)                          | —            | ✔    | ✔    | —         | —          | ✔   | ✔      |
| Revisión de inversiones y seguros | **No encontré el chequeo** (H-8)                          | —            | ✔    | ✔    | —         | —          | ✔   | ✔      |
| Hogar                             | Límite de miembros por plan (servicio de hogar)           | —            | —    | ✔    | ✔         | ✔          | ✔   | ✔      |
| Revisión experta, marketplace     | Sin pantalla todavía                                      | —            | —    | ✔    | —         | —          | —   | ✔      |

Sin plan, el muro (`/m/sin-plan`) reemplaza la app y oculta la barra. Ese es el único lugar donde la navegación desaparece, y es a propósito.

## 4. Matriz de descubribilidad

Cómo se encuentra cada función hoy. **Visible**: en la barra o en la pantalla sin tocar nada. **1** o **2**: toques desde la barra. **Oculta**: solo si se sabe dónde está.

| Función                                                      | Teléfono                        | Escritorio                     | Pista                                               | Riesgo                                    |
| ------------------------------------------------------------ | ------------------------------- | ------------------------------ | --------------------------------------------------- | ----------------------------------------- |
| Libre para gastar, ritmo, próxima acción                     | Visible (Hoy)                   | Visible                        | —                                                   | —                                         |
| Registrar un gasto o ingreso                                 | Visible (+)                     | Visible (+)                    | Botón con texto                                     | —                                         |
| Buscar un movimiento                                         | 1 (Transacciones)               | 1                              | Campo con texto                                     | No hay búsqueda desde otra pantalla (H-2) |
| Ir a cualquier pantalla por nombre                           | —                               | — (⌘K perdido)                 | —                                                   | Alto en escritorio (H-1)                  |
| Acciones pendientes                                          | 1 (Hoy · Acciones)              | 1                              | Próxima acción en Hoy                               | Sin insignia en la barra (H-3)            |
| Por revisar (Transacciones)                                  | 1, más «Por revisar · N»        | 1                              | Contador en la pantalla                             | Sin insignia en la barra (H-3)            |
| Metas en riesgo                                              | 1                               | 1                              | En la pantalla                                      | Sin insignia en la barra (H-3)            |
| Editar rápido (monto, sobre, pago, aporte)                   | 1 + hoja                        | 1 + hoja                       | Tocar el renglón                                    | —                                         |
| Deslizar un movimiento                                       | Gesto                           | Arrastre con el mouse          | La hoja del movimiento ofrece lo mismo con un toque | Bajo: hay equivalente sin gesto           |
| Crear meta, deuda, póliza, inversión o fuente                | 2 (Administrar)                 | 2                              | Enlace «Administrar»                                | Medio: otra interfaz (E-03)               |
| Reglas, cuentas, plantillas, importar CSV                    | 2 (Transacciones · Administrar) | 2                              | Enlace «Administrar»                                | Medio: poco visible                       |
| Indicadores económicos                                       | 1 (Hoy · Indicadores)           | 1                              | Pestaña                                             | —                                         |
| Plan y cambio de plan                                        | 2 (avatar · Plan)               | 2                              | Candado en lo bloqueado                             | —                                         |
| Correo de ingesta y atajo de Wallet                          | 1 (Cuenta)                      | 1                              | En Cuenta                                           | Bajo                                      |
| Ajustes de accesibilidad (movimiento, transparencia, montos) | 1 (Cuenta)                      | 1                              | En Cuenta                                           | —                                         |
| Ayuda de un concepto                                         | Visible («?»)                   | Visible («?», con foco o clic) | Ícono                                               | —                                         |
| Atajos de teclado                                            | —                               | —                              | —                                                   | No existen (H-6)                          |

**Asistencia de mouse, foco y toque:** el «?» abre con un toque, un clic o el foco, nunca solo pasando el mouse. Los gráficos explorables responden al dedo y al mouse. El hover de escritorio (paso 15) solo realza; **ninguna función depende del hover**. Se mantiene como regla.

## 5. Paridad web–móvil

Actualizada en el doc 04 (corte `7af3cf9b`). En resumen: **la paridad funcional es por construcción** (las mismas rutas en todas las superficies). Las brechas son:

- **⌘K:** perdido en el escritorio v2 y nunca hubo en el teléfono.
- **Las altas del kit anterior:** iguales en todas las superficies, pero en otra interfaz.
- **Lo propio de cada plataforma:** biometría, push y Wallet en el teléfono; Stripe en la web.

## 6. Hallazgos

| #   | Hallazgo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Evidencia                                                             | Principio (doc 08)                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------- |
| H-1 | ⌘K («Buscar o ir a…») se perdió en el escritorio: vive en `app-shell.tsx` (armazón web anterior), y con `WEB_V2` el escritorio usa el armazón de `/m`, que no lo monta                                                                                                                                                                                                                                                                                                                            | `command-palette.tsx`, `use-command-palette.ts` sin uso en `(mobile)` | Ley de Jakob, respuesta inmediata            |
| H-2 | Sin búsqueda global: solo se busca en Transacciones. Para llegar a «Seguro del carro» hay que saber que está en Patrimonio · Protección                                                                                                                                                                                                                                                                                                                                                           | `lista-de-movimientos-v2.tsx`                                         | Reconocer antes que recordar                 |
| H-3 | Las insignias de los núcleos (`badgeKey`: acciones, porRevisar, metasRiesgo) están declaradas pero la barra v2 no las pinta. Solo las usa la barra web anterior                                                                                                                                                                                                                                                                                                                                   | `nav-v2.ts`, `sidebar-v2-items.ts`                                    | Visibilidad del estado                       |
| H-4 | Volver va a un padre fijo. En Cuenta siempre vuelve a Hoy, aunque se haya entrado desde Gastos                                                                                                                                                                                                                                                                                                                                                                                                    | `cuenta-v2.tsx` (`href="/m"`)                                         | Navegación predecible, contexto              |
| H-5 | La búsqueda y el filtro de Transacciones viven en el estado de React: se pierden al abrir otra pantalla y volver                                                                                                                                                                                                                                                                                                                                                                                  | `useState` en `lista-de-movimientos-v2.tsx`                           | Preservación del contexto                    |
| H-6 | No hay atajos de teclado en el escritorio v2, ni una ayuda que los liste                                                                                                                                                                                                                                                                                                                                                                                                                          | —                                                                     | Eficiencia para expertos                     |
| H-8 | **Derechos de plan declarados que el código no aplica.** El escaneo de recibos, el simulador avanzado y la revisión de inversiones y seguros figuran por plan en `PLAN_FEATURES`, pero no encontré dónde se chequean: la ruta de escaneo solo controla sesión, origen y tokens, y el cupo de escaneos por plan está definido «sin que nadie lo aplique» (`lib/ai/limits.ts`). Un plan que no lo incluye (Esencial+) puede escanear. No es de navegación, pero es parte del inventario de derechos | `scan-receipt/route.ts`, `lib/ai/limits.ts`                           | Integridad (lo que se vende es lo que se da) |
| H-9 | **Cuenta y configuración está desordenada** (reportado por Memo): todo en una sola hoja, más un «Más configuración» que abre muchas hojas del kit anterior. No se entiende qué se configura ni dónde                                                                                                                                                                                                                                                                                              | `/m/perfil` y su `?administrar=1`                                     | Agrupación (Gestalt), divulgación progresiva |
| H-7 | Tableta: de 768 a 899 px es el diseño del teléfono a todo el ancho. La app de iOS es solo para iPhone (`TARGETED_DEVICE_FAMILY = 1`) y la de Android, vertical                                                                                                                                                                                                                                                                                                                                    | `escritorio-v2.css`, `project.pbxproj`, `AndroidManifest.xml`         | Uso del espacio                              |

## 7. Preservar, refinar, elevar, reconstruir o extender

| Elemento                                     | Clase                               | Por qué                                                                          |
| -------------------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------- |
| Los cinco núcleos y sus nombres              | **Preservar**                       | Funcionan, son memorables y son los mismos en todas las superficies              |
| Barra inferior con etiqueta y píldora        | **Preservar**                       | Pulgar, Fitts y etiqueta siempre visible                                         |
| Barra lateral en escritorio (la misma barra) | **Preservar**                       | Un solo modelo espacial en todas las superficies                                 |
| Vistas como enlaces con `aria-current`       | **Preservar**                       | Son rutas: el atrás del navegador y del teléfono funciona                        |
| Avatar → Cuenta en cada pantalla             | **Preservar**                       | Patrón conocido                                                                  |
| Registrar (+)                                | **Preservar**                       | La acción más frecuente, a un toque                                              |
| Hojas para editar rápido                     | **Preservar**                       | No sacan de contexto                                                             |
| «?» con toque, clic y foco                   | **Preservar**                       | Cumple «nunca solo hover»                                                        |
| Redirecciones de las rutas web viejas        | **Preservar**                       | Continuidad de enlaces y favoritos                                               |
| Candado de plan en las vistas                | **Refinar**                         | Decir qué se desbloquea y con qué plan, en el «?» del candado                    |
| Volver (H-4)                                 | **Refinar**                         | Volver al origen si se llegó desde la app; si no, al padre                       |
| Transacciones: búsqueda y filtro (H-5)       | **Refinar**                         | Llevarlos a la URL (`?q=`, `?filtro=`)                                           |
| Insignias de los núcleos (H-3)               | **Elevar**                          | Pintarlas en la barra con texto accesible («Hoy, 3 acciones pendientes»)         |
| ⌘K en el escritorio (H-1)                    | **Reconstruir**                     | Reponerlo en el armazón v2, sobre `nav-v2.ts` (una sola fuente de rutas)         |
| Búsqueda global (H-2)                        | **Extender**                        | La misma paleta: ir a pantallas y acciones, y buscar movimientos                 |
| Atajos de teclado (H-6)                      | **Extender**                        | Pocos y anunciados: ⌘K, «N» registrar, «?» lista de atajos                       |
| Tableta 768–899 (H-7)                        | **Refinar**                         | Mínimo: contenido centrado con ancho máximo. Dos columnas: después, con medición |
| «Administrar» (kit anterior)                 | **Reconstruir, fuera de este paso** | Se porta pantalla por pantalla en los pasos siguientes de M6 (E-03)              |

## 8. Mejoras mínimas efectivas (cada PR con su aprobación)

| PR  | Qué                                                                                                                                                                                                                                                                                                                                                                                  | Superficie            | Cambia producción             | Esfuerzo | Riesgo                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------- | ----------------------------- | -------- | --------------------------------------------------------------------------------------------- |
| 1   | **Paleta de comandos v2** (⌘K / Ctrl+K y un botón «Buscar» visible en la barra lateral). Ir a las 22 pantallas y a sus vistas, las acciones frecuentes (registrar, anotar un pago, aportar a una meta) y buscar movimientos. Fuente única: `nav-v2.ts`, respetando los candados del plan. En el teléfono, la misma paleta como hoja desde un ícono de búsqueda en la cabecera de Hoy | Escritorio y teléfono | Sí: un botón nuevo y un atajo | M        | Medio: foco, lector de pantalla y teclado (se reutiliza `use-command-palette.ts`, ya probado) |
| 2   | **Insignias en la barra** (acciones pendientes, por revisar, metas en riesgo), con número accesible y tope «9+»                                                                                                                                                                                                                                                                      | Todas                 | Sí, sutil                     | S        | Bajo: los datos ya existen                                                                    |
| 3   | **Volver con contexto y Transacciones en la URL**: volver al origen cuando se llegó desde la app y, si no, al padre; la búsqueda y el filtro de Transacciones en la URL                                                                                                                                                                                                              | Todas                 | Sí, sutil                     | S        | Bajo                                                                                          |
| 4   | **Atajos y tableta**: «N» registrar y «?» lista de atajos (con `aria-keyshortcuts` y la pista en el foco); contenido centrado con ancho máximo entre 600 y 899 px                                                                                                                                                                                                                    | Escritorio y tableta  | Sí, sutil                     | S        | Bajo                                                                                          |

| 5 | **Cuenta y configuración por secciones** (H-9, pedido por Memo el 27-dic): una pantalla de entrada con secciones a la vista en lugar de una sola hoja larga y un «Más configuración» que abre muchas hojas. Propuesta de secciones, a confirmar contra el inventario real de `/m/perfil`: **General** (moneda, avisos, idioma y región); **Correo y Wallet** (dirección de ingesta, registrar solas las compras, último aviso por banco, atajo de Apple Wallet); **Apariencia y accesibilidad** (tema, reducir movimiento, reducir transparencia, ocultar montos); **Seguridad y privacidad** (Face ID y bloqueo, contraseña, exportar, borrar cuenta); **Plan y hogar** (plan, miembros, referidos); **Mi perfil financiero y asistentes**. En el teléfono, cada sección es una pantalla con «Volver» a Cuenta; en el escritorio, pestañas a la izquierda y el contenido a la derecha. Cada ajuste existente conserva su lugar en una sola sección y nada se pierde | Todas | Sí: reorganiza Cuenta | M | Medio: muchos ajustes y pruebas que los buscan |
| 6 | **Derechos de plan aplicados** (H-8, Memo lo incluyó el 27-dic): el escaneo de recibos chequea el plan y el cupo mensual del hogar; el simulador avanzado y la revisión de inversiones y seguros, donde existan, respetan su plan, con el candado y el «?» que dicen qué plan lo incluye. Toca `src/lib/ai/**` y el cobro: se le avisa a David antes de mergear, y nadie que hoy pague pierde algo sin aviso | Servidor y todas | Sí | M | Medio: afecta a quien hoy usa algo que su plan no incluye |

**Lo que no se hace en este paso:**

- cambiar los núcleos, sus nombres o su orden;
- menús anidados o un «Más»;
- portar las pantallas de «Administrar» (son los pasos siguientes de M6);
- layout de tableta a dos columnas o iPad nativo (decisión 4).

**Cómo se valida:**

- E2E: ⌘K abre y cierra, el foco vuelve a su lugar, Escape, flechas y Enter; cada destino de la paleta existe (prueba contra `nav-v2.ts`);
- axe WCAG 2.2 AA con la paleta abierta, en claro y oscuro;
- capturas nuevas con la aprobación escrita de Memo;
- las insignias con texto accesible;
- volver: E2E desde Gastos → Cuenta → Volver vuelve a Gastos;
- medición: la paleta abre en menos de 100 ms (doc 21).

## 9. Riesgos

- **Atajos de una letra:** pueden chocar con los lectores de pantalla y con los campos de texto. Solo actúan fuera de los campos, y se pueden apagar en Cuenta si hiciera falta.
- **Insignias:** un número que no baja genera ansiedad (doc 12, retención ética). Solo se cuenta lo que pide una acción, y se ofrece apagarlas.
- **La paleta en el teléfono:** es un patrón menos conocido allí. Por eso entra como una búsqueda con ícono, no como un atajo.
- **Volver al origen:** sin historial (enlace externo o pestaña nueva) tiene que caer al padre, nunca fuera de la app.

## 10. Decisiones (27-dic)

1. Diagnóstico, clasificación y PR de la sección 8, en ese orden: **sí**.
2. Búsqueda: **en el escritorio y en el teléfono**.
3. Tableta: **ancho máximo ahora**; el iPad nativo y las dos columnas, después y con datos de uso.
4. Los pasos siguientes de M6 **empiezan por portar «Administrar»**.
5. H-8: **entra en este paso** (PR 6).
6. Cuenta y configuración por secciones (H-9): **entra en este paso** (PR 5), pedido por Memo.
7. Subir el doc 22 y la matriz en un PR de documentación: **sí**.

Pendiente antes del PR 5: confirmar las secciones contra el inventario real de `/m/perfil` y presentárselas a Memo. Pendiente antes del PR 6: decidir qué pasa con quien hoy usa algo que su plan no incluye (por ejemplo, avisar y dar un plazo).
