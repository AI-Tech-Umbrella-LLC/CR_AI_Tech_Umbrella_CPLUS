# 05 · Análisis diferencial de brechas

Cada brecha trae:
- **Actual:** cómo está implementado hoy.
- **Fortaleza:** lo que hay que conservar.
- **Evidencia.**
- **Brecha.**
- **Clase.**
- **Mejora mínima eficaz (MME).**
- **Valor** para la persona.
- **Complejidad:** B baja, M media, A alta.
- **Riesgo** de regresión.
- **Validación.**

No se propone ningún REBUILD.

---

### E-01 · La red visual no mira lo que ve producción
- **Actual:** las capturas y el diff visual de CI se compilan sin `NEXT_PUBLIC_M_SHELL_V2` ni `NEXT_PUBLIC_WEB_V2`, así que fotografían el kit anterior. El job de axe tampoco lleva las banderas.
- **Fortaleza:** la cadena existe y es estricta: 4 shards, aprobación por archivo, reloj congelado y datos sintéticos.
- **Evidencia [V]:** `ci.yml`, paso «Compilar con las banderas de producción» (solo `QA_SIN_ANIMACION`); `banderas-de-produccion.ts` solo actúa con `VERCEL_ENV=production`; el manifiesto de capturas dice `"banderas": "QA_SIN_ANIMACION=1"`.
- **Brecha:** un cambio que rompa una pantalla v2 pasa el diff en verde y llega a las tiendas.
- **Clase:** EXTEND.
- **MME:** un carril de capturas con las dos banderas encendidas para las 22 vistas v2 y el armazón de escritorio, a 390 y 1280 px, en claro y oscuro. Línea base nueva aprobada una vez. Lo mismo para axe.
- **Valor:** alto (protege lo que ven todas las personas).
- **Complejidad:** M.
- **Riesgo:** bajo (solo CI).
- **Validación:** 3 corridas verdes seguidas, y un cambio de 1 px a propósito que el diff detecte.

### E-02 · Tokens en tres copias
- **Actual:** `tokens.css` (web anterior), `mobile.css` (kit anterior) y `mockup-v2.css` (v2, generado).
- **Fortaleza:** misma paleta, AA medido y validación de daltonismo.
- **Evidencia [V]:** el lienzo es `#f4f2ec` en uno y `#f1efe8` en otro; el verde positivo es `#32784a` en uno y `#2f7346` en otro; los nombres cambian (`--text-muted` contra `--muted`).
- **Brecha:** cada ajuste de color hay que hacerlo tres veces y los kits se separan.
- **Clase:** ELEVATE.
- **MME:** una fuente única (`cartera.css` del mockup → tokens generados) de la que leen los otros dos como alias. v2 no cambia; en el kit anterior se mueve un tono el lienzo.
- **Valor:** medio (consistencia y velocidad).
- **Complejidad:** M.
- **Riesgo:** medio (diff del kit anterior).
- **Validación:** diff visual aprobado y pruebas de contraste.

### E-03 · Edición y altas en el kit anterior («Administrar»)
- **Actual:** 13 pantallas `m-` con cabecera de 3 íconos, títulos que parten en dos líneas, etiquetas mono en mayúsculas, grilla de 4 KPI y párrafos explicativos.
- **Fortaleza:** son completas y funcionan (crear, editar, reglas, cuentas, plantillas, CSV) y usan las mismas acciones de servidor.
- **Evidencia [V]:** capturas de CI de `/m/metas`, `/m/gastos`, `/m/transacciones` y `/m/deudas`.
- **Brecha:** al editar, la persona cambia de producto. La carga cognitiva es alta y las acciones quedan debajo de un muro de tarjetas.
- **Clase:** ELEVATE.
- **MME:** seguir el patrón ya probado (hojas v2 sobre la misma acción). Prioridad: crear meta, crear deuda, alta de inversión, alta de póliza, fuentes de ingreso, sobres, y después reglas, cuentas y CSV. Retirar «Administrar» por núcleo cuando su edición esté completa.
- **Valor:** alto.
- **Complejidad:** A (en total), B–M por hoja.
- **Riesgo:** medio (lógica intacta, interfaz nueva).
- **Validación:** prueba de guarda de cableado y de clases por hoja, E2E del flujo crear → ver, y captura en el carril de E-01.

### E-04 · Pantallas sin interfaz v2
- **Actual:** Configurar y sus asistentes, Perfil financiero, Sin plan, Mi plan, alta y restablecer siguen en el kit anterior.
- **Fortaleza:** la lógica está completa: 4 asistentes, 11 pasos con lectura de arquetipo y planes desde `plan.ts`.
- **Evidencia [V]:** capturas de `/m/configurar`, `/m/perfil` y `/m/mi-perfil-financiero`. Los mockups nuevos están en el lienzo; a Memo le gustaron el 25-dic.
- **Brecha:** son los primeros minutos de una cuenta nueva (activación) y el momento de pago (conversión).
- **Clase:** ELEVATE.
- **MME:** portar los 8 mockups nuevos con el mismo método que las 22 pantallas.
- **Valor:** alto (activación y conversión).
- **Complejidad:** M–A.
- **Riesgo:** medio (pagos y planes son zona protegida: solo interfaz).
- **Validación:** captura lado a lado con el mockup, E2E del alta por invitación y de restablecer, prueba de que precios y cuentas salen de `plan.ts`.

### E-05 · Pestañas cortadas sin indicio
- **Actual:** las vistas de Flujo (5) y de Patrimonio (5) no caben a 390 px. La última queda cortada al borde y se desliza sin aviso.
- **Fortaleza:** el deslizamiento funciona y la vista activa se marca.
- **Evidencia [V]:** la medición del lienzo detecta «Transacciones», «Recurrentes» y «Libertad» cortadas; `mockup-v2-vivo.css` agrega `overflow-x: auto`.
- **Brecha:** la persona no descubre las vistas del final. Además, Memo pidió que no quede texto cortado.
- **Clase:** REFINE.
- **MME:** un desvanecido en el borde con `mask-image`, solo cuando hay más contenido, y llevar la vista activa a la vista. Corregir también el lienzo.
- **Valor:** medio.
- **Complejidad:** B.
- **Riesgo:** bajo.
- **Validación:** capturas a 320 y 390 px, teclado (Tab) y lector de pantalla.

### E-06 · Esqueleto de carga del kit anterior
- **Actual:** un solo `loading.tsx` para todo `/m/(app)`, con `MobileHeader` anterior y tres bloques grises.
- **Fortaleza:** usa `aria-busy` y texto para lectores de pantalla.
- **Evidencia [V]:** `src/app/(mobile)/m/(app)/loading.tsx`; ningún componente v2 tiene esqueleto.
- **Brecha:** la pantalla salta de forma al cargar y rompe la sensación de calidad.
- **Clase:** REFINE.
- **MME:** un esqueleto v2 por núcleo (cabecera `mk-hd`, pestañas, cifra principal, dos tarjetas) con los mismos tamaños de la pantalla final.
- **Valor:** medio–alto (calidad percibida).
- **Complejidad:** B–M.
- **Riesgo:** bajo.
- **Validación:** medir el desplazamiento de diseño entre esqueleto y pantalla (CLS menor a 0,05) y su captura.

### E-07 · Hoy es la pantalla más pesada
- **Actual:** JS de arranque `/m` 599 kB gzip (tope 606), `/m/perfil` 588, `/m/mis-acciones` 569, `/m/inversiones` 558. En cambio `/m/transacciones` pesa 362 y `/m/asesor` 354.
- **Fortaleza:** el presupuesto de peso por ruta en CI es un trinquete que funciona.
- **Evidencia [V]:** `scripts/ci/presupuesto-peso.mjs` en la línea base del 25-dic.
- **Brecha:** la pantalla que más se abre es la más lenta en un WebView Android de gama media [S].
- **Clase:** REFINE.
- **MME:** auditar con el analizador de bundles. Cargar con `dynamic()` los gráficos explorables y las hojas que no se ven al abrir, y revisar importaciones desde barrels (lección ya documentada).
- **Valor:** alto.
- **Complejidad:** M.
- **Riesgo:** bajo–medio.
- **Validación:** bajar los topes medidos y comparar LCP e INP en un dispositivo.

### E-08 · Voseo inconsistente
- **Actual:** en `/m` y en los módulos hay 52 formas de «tú» con mayúscula inicial (Tienes, Puedes, Eres, Cuéntanos, Crea tu) contra 24 de voseo.
- **Fortaleza:** v2, la landing y el plan ya hablan con «vos».
- **Evidencia [V]:** grep sobre `src/app/(mobile)/m` y `src/modules`; capturas de Perfil financiero («Eres Guardián Familiar») y de Configurar («Puedes entrar…»).
- **Brecha:** la voz cambia de pantalla a pantalla. Va contra la regla de `CLAUDE.md`.
- **Clase:** REFINE.
- **MME:** cambiar solo el texto, más una prueba de guarda que falle con «tú» en archivos de interfaz (como la guarda de clases).
- **Valor:** medio (confianza y marca).
- **Complejidad:** B.
- **Riesgo:** bajo. Ojo con las pruebas que buscan textos exactos.
- **Validación:** la guarda nueva más E2E por texto.

### E-09 · Explicaciones en línea en lugar de tooltips
- **Actual:** el kit anterior explica con párrafos («Sube y baja con los movimientos de abajo», «Simula un préstamo antes de pedirlo…»).
- **Fortaleza:** v2 ya usa «?» con tooltip (`ayuda-v2`, `help-tip`).
- **Evidencia [V]:** capturas de Transacciones y Deudas del kit anterior.
- **Brecha:** más carga cognitiva. Va contra la regla del proyecto.
- **Clase:** REFINE (se resuelve con E-03).
- **MME:** al portar cada pantalla, el párrafo pasa a «?».
- **Valor:** medio.
- **Complejidad:** B.
- **Riesgo:** bajo.
- **Validación:** axe (nombre accesible del «?») y captura.

### E-10 · Borrar sin deshacer
- **Actual:** borrar un movimiento pide confirmación y no ofrece deshacer. El balanceo y los cargos repetidos sí tienen deshacer.
- **Fortaleza:** hay confirmación y avisos de error.
- **Evidencia [V]:** `lista-de-movimientos-v2.tsx` (`confirmacionDeBorrado`).
- **Brecha:** un borrado por error es irreversible. Además, la confirmación es fricción en cada borrado.
- **Clase:** REFINE.
- **MME:** aviso con «Deshacer» durante unos segundos [S: depende de la acción del servidor, que sería borrado diferido o restaurar con los mismos datos]. Primero hay que evaluar el diseño en la lógica, que es zona protegida.
- **Valor:** medio.
- **Complejidad:** M.
- **Riesgo:** medio (transacción vinculada y orquestador).
- **Validación:** prueba de borrar y deshacer con movimiento vinculado (deuda o meta), y RLS.

### E-11 · Gráficos en escritorio
- **Actual:** los gráficos v2 se diseñaron para el dedo (arrastrar). En escritorio se ven en columnas.
- **Fortaleza:** tooltip de datos accesible (`chart-tooltip`, `accesible.ts`).
- **Evidencia [S]:** Memo pidió hover con datos en los gráficos (memoria del rediseño). [F] No hay E2E de escritorio.
- **Brecha:** el hover y el foco con teclado sobre los puntos no están verificados en escritorio.
- **Clase:** REFINE.
- **MME:** hover y foco con teclado en `ritmo-explorable-v2` y `grafico-explorable-v2` cuando el puntero es fino.
- **Valor:** medio.
- **Complejidad:** M.
- **Riesgo:** bajo.
- **Validación:** E2E de escritorio (E-01) y axe.

### E-12 · Altas cerradas
- **Actual:** altas y pagos cerrados hasta lanzar los tiers.
- **Fortaleza:** el flujo `/empezar` → Stripe → `/bienvenida` está completo y probado.
- **Evidencia [V]:** `PRIORIDADES.md`.
- **Brecha:** no entra nadie nuevo, así que no hay datos de activación.
- **Clase:** fuera del alcance de la 2.0 (decisión de lanzamiento de Memo y David).
- **MME:** —.
- **Valor:** —.
- **Complejidad:** —.
- **Riesgo:** —.
- **Validación:** —.

### E-13 · Sin métricas de experiencia
- **Actual:** existe `docs/metricas-de-producto.md` y el evento `push_abierto`. [F] No hay un tablero de activación ni de retención.
- **Fortaleza:** la infraestructura de eventos existe.
- **Evidencia:** —.
- **Brecha:** la 2.0 no puede medir si mejora algo.
- **Clase:** EXTEND.
- **MME:** definir 5 métricas: tiempo al primer «Libre para gastar» real, asistentes completos en 7 días, registros por semana, uso de las hojas de edición y retorno a 7 y 30 días. Leerlas de lo que ya se guarda, sin datos personales.
- **Valor:** alto (decide prioridades).
- **Complejidad:** M.
- **Riesgo:** bajo (solo lectura).
- **Validación:** contraste con la cuenta demo.

### E-14 · Fricción en la primera carga de datos
- **Actual:** registrar a mano con teclado, el Asesor, el escaneo, la ingesta por correo (requiere configurar el reenvío), Wallet (solo iOS) y CSV (en el kit anterior).
- **Fortaleza:** varias vías, una tarjeta editable única y la guarda de duplicados.
- **Evidencia [V]:** inventario 03.
- **Brecha:** la vía con menos fricción para el histórico (CSV o estado de cuenta) está escondida en «Administrar».
- **Clase:** ELEVATE.
- **MME:** llevar «Importar estado de cuenta» (ya existe `statement-*` en `src/lib/ai`) al arranque de Hoy y a la hoja de Registrar.
- **Valor:** alto (activación).
- **Complejidad:** M.
- **Riesgo:** medio (zona protegida de ingesta: solo puerta de interfaz).
- **Validación:** E2E con un archivo sintético.

### E-15 · Dependencias de íconos sin uso
- **Actual:** `lucide-react`, `@tabler/icons-react` y `motion` están instaladas y no se importan.
- **Fortaleza:** los íconos son SVG de trazo propio, coherentes entre sí.
- **Evidencia [V]:** 0 importaciones en `src`.
- **Brecha:** peso en `node_modules` y riesgo de que alguien las use y mezcle dos estilos de ícono.
- **Clase:** REFINE.
- **MME:** quitar solo `@tabler/icons-react`. `lucide-react` queda como librería de íconos y `motion` para gestos, por el catálogo del paso 9 (ver `14`). Con aprobación.
- **Valor:** bajo.
- **Complejidad:** B.
- **Riesgo:** bajo.
- **Validación:** build y peso.

### E-16 · Documentación desactualizada
- **Actual:** `10-decisions.md` llega a la 21 mientras los commits citan la 57 a la 66 y el proyecto la 70. `12-progress.md` está en septiembre. La tabla de `mockups/README.md` dice «No empezada» en pantallas que ya están en producción. `CLAUDE.md` dice Next 15.
- **Fortaleza:** la regla «una decisión no se vuelve a discutir» y el registro existen.
- **Evidencia [V]:** los mismos archivos.
- **Brecha:** una sesión nueva parte de información falsa.
- **Clase:** REFINE.
- **MME:** unificar la numeración, actualizar el estado y la tabla, y sumar en `10-decisions.md` las decisiones del programa 2.0.
- **Valor:** medio.
- **Complejidad:** B.
- **Riesgo:** nulo.
- **Validación:** revisión de Memo.

### E-17 · El paso landing → app
- **Actual:** la landing v3 tiene un lenguaje editorial (serif e itálicas verdes); `/empezar` y `/bienvenida` son de otra generación.
- **Fortaleza:** el copy y el arco narrativo están aprobados.
- **Evidencia [V]:** capturas de `/empezar` (CI) y estado de `/bienvenida`.
- **Brecha:** el salto visual se produce justo en el pago y la bienvenida.
- **Clase:** REFINE.
- **MME:** `/bienvenida` con la interfaz v2 (mockup nuevo de Mi plan como base) y el puente de marca (wordmark e isotipo según la regla).
- **Valor:** medio.
- **Complejidad:** M.
- **Riesgo:** medio (zona de pagos: solo interfaz).
- **Validación:** E2E de checkout en el sandbox de Stripe.

### E-18 · Escritorio, tableta y oscuro
- **Actual:** v2 se diseñó a 390 px; escritorio se resuelve con columnas. [F] No hay capturas v2 a 768 px ni de escritorio en oscuro.
- **Fortaleza:** `escritorio-v2.css` y el armazón funcionan (revisado el 24-dic).
- **Evidencia:** —.
- **Brecha:** la tableta (iPad con la app de iOS) no está verificada.
- **Clase:** REFINE.
- **MME:** sumar 768 px al carril de E-01 y corregir lo que aparezca.
- **Valor:** medio.
- **Complejidad:** B–M.
- **Riesgo:** bajo.
- **Validación:** las capturas.

### E-19 · Accesibilidad en un dispositivo real
- **Actual:** axe y teclado en CI.
- **Fortaleza:** 27 specs y tokens AA.
- **Evidencia:** [F] Sin pruebas con VoiceOver ni TalkBack, ni con texto grande del sistema (Dynamic Type).
- **Brecha:** el WebView respeta el tamaño de texto del sistema [S] y las cifras grandes podrían cortarse.
- **Clase:** EXTEND.
- **MME:** un guion de prueba manual de 15 minutos por núcleo, más una captura con fuente al 130 %.
- **Valor:** medio–alto.
- **Complejidad:** B.
- **Riesgo:** nulo.
- **Validación:** el registro de la prueba.

### E-20 · Estados vacíos y de error dentro de las vistas
- **Actual:** hay vacíos en 15 archivos v2 y de lógica, y `error.tsx` con «Reintentar».
- **Fortaleza:** el arranque de Hoy y los mensajes de error humanos en las hojas.
- **Evidencia:** [F] Ninguna captura muestra un vacío v2 (la demo tiene datos).
- **Brecha:** no está verificado que cada vista tenga un vacío útil, con su próxima acción y no un hueco.
- **Clase:** REFINE.
- **MME:** una cuenta sintética vacía en el carril de E-01 y la corrección de cada vacío sin acción.
- **Valor:** alto para cuentas nuevas.
- **Complejidad:** M.
- **Riesgo:** bajo.
- **Validación:** capturas de la cuenta vacía.

---

## Lo que se conserva sin cambios (PRESERVE)

- Arquitectura de 5 núcleos.
- Las 22 pantallas v2 en su marcado y movimiento.
- Las hojas v2.
- Registrar.
- La gobernanza del Asesor.
- Paleta y tipografía.
- Marketing v3.
- La cadena de calidad.
- Las integraciones nativas.
- La lógica financiera, los planes y los pagos.
