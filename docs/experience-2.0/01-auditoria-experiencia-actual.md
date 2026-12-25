# 01 · Auditoría de la experiencia actual

Corte `21a9fb8c`, 25-dic-2026. Marcas: [V] verificado · [S] supuesto · [F] falta evidencia.

## Qué ve hoy cada persona

| Superficie | Interfaz | Evidencia |
|---|---|---|
| iOS y Android | WebView de `/m` de producción con el shell v2: las 22 pantallas del mockup, barra inferior de 5 y botón «+». | [V] `banderas-de-produccion.ts`; aprobación de Apple el 14-dic. |
| Web de escritorio | Las mismas rutas de `/m` en el armazón de escritorio (barra lateral de 5, ⌘K, columnas). | [V] `NEXT_PUBLIC_WEB_V2=1` en producción desde el 24-dic; `ruta-web-a-movil.ts` redirige 17 rutas web a `/m`. |
| Detrás de «Administrar», más Configurar, Perfil, Sin plan, Mi plan, alta y restablecer | Kit móvil anterior «Cristal Cálido» (clases `m-`). En escritorio va en una columna de 820 px. | [V] Capturas de CI de `/m/metas`, `/m/gastos`, `/m/transacciones`, `/m/deudas`, `/m/perfil`, `/m/configurar` y `/m/mi-perfil-financiero`. |
| Marketing | Landing v3, FAQ y `/empezar`, con un lenguaje propio (prefijo `.lp`). | [V] |

Una persona recorre **dos lenguajes visuales** en la misma sesión: el v2 en las pantallas de lectura y el anterior en buena parte de la edición y la configuración. Es la brecha de experiencia más grande, y en la mayoría de los casos no es de calidad sino de consistencia.

## Evaluación por dimensión

### Calidad visual y apariencia artesanal
- **v2 [V]:** alto nivel, con una sola familia de tarjetas, jerarquía clara (cifra principal, veredicto en píldora, detalle) y color semántico medido. No usa gradientes decorativos ni emojis. Las cifras van en Sora con números tabulares y el movimiento tiene propósito.
- **Kit anterior [V] (capturas de CI):**
  - La cabecera tiene tres íconos (chat, campana, menú) más el botón de volver, y los títulos parten en dos líneas («Deudas y Préstamos», «Mi Perfil Financiero»).
  - Abusa de etiquetas en Space Mono en mayúsculas («TU AHORRO EN NÚMEROS», «TU PERIODO EN NÚMEROS»).
  - Las cifras en monoespaciada y en rojo compiten con el titular.
  - Las tarjetas «en números» se repiten en cada pantalla.
- **Patrones de diseño genérico [V]:** en el kit anterior, la grilla de cuatro KPI con el mismo peso en cada pantalla y las tarjetas de acción idénticas («Reglas», «Cuentas», «Plantillas», «Importar CSV»), una debajo de otra, antes de la lista de movimientos. En v2 no aparecen.

### Tipografía
- [V] Tres familias con roles claros: Sora para titulares y cifras, Manrope para el cuerpo y Space Mono para etiquetas.
- v2 usa la mono con moderación; el kit anterior la usa también en cifras y montos de filas, y baja la legibilidad.
- [V] La cifra grande se achica para no cortarse a 320 px (`CifraGrandeV2`).

### Espaciado
- [V] v2 usa un ritmo de 14 px entre bloques, 16 px de padding en las tarjetas y 20 px de margen lateral.
- El kit anterior es más denso: en «Gastos» se ven filas de ₡0 una tras otra (Servicios, Alquiler…) y la pantalla resulta muy larga.

### Color
- [V] La paleta es la misma en los tres kits: acento `#378451`, texto `#1e1c16` y secundario `#625e57`.
- Hay diferencias en el fondo (`#f4f2ec` en la web anterior, `#f1efe8` en `/m`) y en el verde positivo (`#2f7346` contra `#32784a`).
- El contraste AA está documentado en los tokens y la paleta de gráficos se validó para daltonismo (`05b`).

### Jerarquía de materiales
- [V] v2 tiene tres planos claros: lienzo, tarjeta con sombra suave y hoja inferior con la app atrás. Usa vidrio solo en la barra.
- El kit anterior suma vidrio, gradientes de fondo y bordes, y el orden de los planos se pierde (por ejemplo, el carrusel del Hoy anterior queda cortado al borde).

### Navegación
- [V] Hay cinco núcleos con pestañas, barra inferior en el móvil y barra lateral con ⌘K en escritorio.
- [V] **Pestañas cortadas:** en Flujo y en Patrimonio las vistas no caben a 390 px; la última («Transacciones», «Libertad») queda cortada en el borde. En la app se desliza (`mockup-v2-vivo.css`), pero nada indica que hay más.
- [V] «Administrar» es una puerta a otra interfaz; el regreso y la ubicación cambian de patrón.

### Fricción al cargar datos
- [V] Registrar v2 tiene tipo, monto con teclado, sobre, fecha y medio de pago en una sola hoja. El Asesor registra en lenguaje natural con tarjeta editable. Hay escaneo de recibos, ingesta por correo y atajo de Apple Wallet.
- [V] La edición en hojas v2 ya cubre movimientos, sobres, metas, deudas, aportes, activos, primas, ingresos, liquidez y estilo de vida.
- [V] Siguen en el kit anterior las altas de entidades (crear meta, deuda, inversión, póliza), las reglas, las cuentas, las plantillas y la importación CSV.

### Carga cognitiva
- [V] v2 tiene una pregunta por pantalla, con su número principal («Libre para gastar») y una sola recomendación.
- [V] El kit anterior acumula KPI, estrategias y calculadora en la misma pantalla (Deudas: 4 KPI, estrategia, próximo pago, lista y calculadora).

### Microinteracciones
- [V] v2 tiene la cifra que rueda, el trazo del ritmo, arrastrar sobre los gráficos, la píldora que se desliza, el aviso y la hoja con la app atrás. Respeta `prefers-reduced-motion` (9 reglas) y en las capturas de QA se congela.
- [F] No hay medición en un dispositivo real (cuadros por segundo en Android de gama media).

### Ayuda contextual
- [V] v2 tiene íconos «?» con tooltip (34 archivos) y «Basado en» debajo de cada respuesta del Asesor.
- [V] El kit anterior explica con párrafos en línea («Sube y baja con los movimientos de abajo», «Simula un préstamo antes de pedirlo…»), en contra de la regla del proyecto: tooltips, no texto en línea.

### Claridad financiera
- [V] «Libre para gastar» va con su veredicto contra el ritmo ideal. Cada meta muestra cuándo llega y cada deuda cuándo queda libre. El patrimonio está separado por tipo y las proyecciones se marcan como tales.
- [V] En el kit anterior hay cifras abreviadas que compiten (₡2,8 M, ₡115,2 mil, ₡9 M) y señales mezcladas, como un rojo para un flujo operativo negativo y un rojo para una deuda.

### Accesibilidad
- [V] Hay 27 specs de axe y teclado, objetivos de 44 px y las hojas cerradas llevan `inert` + `aria-hidden`. Hay regiones `aria-live` en 8 componentes v2.
- [V] **El job de axe de CI se compila sin las banderas v2:** audita el kit anterior. La interfaz v2 se cubre solo en los specs de `nav-v2`, y el armazón de escritorio (`WEB_V2`) no tiene E2E propio.

### Responsive
- [V] El kit anterior se captura a 390, 768 y 1280 px. La web v2 en escritorio usa columnas y su CSS (`escritorio-v2.css`).
- [F] No hay capturas automáticas de v2 a 768 px (tableta) ni de escritorio v2 a 1280 o 1440 px.

### Paridad funcional
- [V] Web y móvil comparten las rutas `/m`, así que la paridad es casi total. Las 4 funciones que solo tenía la web: 3 hechas en local (sin subir) y 1 ya cubierta. Ver la matriz `04`.

### Rendimiento
- [V] JS de arranque en gzip:

  | Ruta | Peso | Tope |
  |---|---|---|
  | `/m` (Hoy) | 599 kB | 606 kB |
  | `/m/perfil` | 588 kB | 592 kB |
  | `/m/mis-acciones` | 569 kB | — |
  | `/m/inversiones` | 558 kB | — |
  | `/m/transacciones` | 362 kB | — |
  | `/m/asesor` | 354 kB | — |

  Hoy, la pantalla que más se abre, es la más pesada y está a 7 kB de su tope.
- [V] El presupuesto de peso por ruta en CI es un trinquete que funciona.

### Prevención de errores
- [V] Montos con `parseMonto`, guarda de duplicados en el Asesor, confirmación antes de borrar un movimiento, ventana de presupuesto con tres casillas y las acciones del Asesor que nunca se ejecutan solas.
- [V] El control de fechas en palabras usa la zona horaria del perfil y no reemplaza en silencio una fecha que no entiende.

### Recuperación de errores
- [V] `error.tsx` en `/m` con «Reintentar». Avisos de error en las hojas (`useAvisoV2`). Deshacer en el balanceo de sobres y en «cargos que se repiten».
- [V] Borrar un movimiento pide confirmación pero no ofrece deshacer después.
- [F] Sin pruebas sin conexión de las hojas v2 (el shell tiene la pantalla «Sin conexión»).

### Estados de carga
- [V] Hay **un solo** `loading.tsx` para todo `/m/(app)`. Dibuja la cabecera del kit anterior y tres bloques grises: al llegar, la pantalla v2 cambia de forma (cabecera, cifra, tarjetas) y se ve un salto. Ningún componente v2 tiene esqueleto propio.

### Estados vacíos
- [V] Las cuentas sin datos ven Hoy v2 en modo arranque (`hoy-arranque-v2`) y el centro de Configurar. 15 archivos v2 o de lógica tratan los casos vacíos.
- [S] Los vacíos dentro de las vistas (sin metas, sin pólizas) están en el código, pero no hay captura que los muestre.

### Barreras de retención
- [V] Altas y pagos cerrados hasta lanzar los tiers. Es temporal, pero hoy no entran personas nuevas.
- [V] Cargar datos depende de registrar a mano o de configurar el reenvío de correos. Wallet es solo para iOS y la importación CSV queda en el kit anterior.
- [V] Existen push, el recordatorio diario del ritmo y celebraciones sobrias. [F] No hay métricas de retención a la vista.
- [V] Romper el lenguaje visual al editar da una sensación de dos productos (ver «Qué ve hoy cada persona»).

### Componentes reutilizables y consistencia del sistema
- [V] v2 tiene 63 componentes y 72 motores puros, con una guarda de clases (`mk-`/`mkv-`) en cada prueba.
- [V] Los tokens están en tres copias. Hay dos dependencias de íconos instaladas sin uso (`lucide-react`, `@tabler/icons-react`), más `motion`.
- [V] **Voseo inconsistente:** en `/m` y en los módulos hay 52 formas de «tú» en mayúscula inicial («Tienes», «Puedes», «Eres», «Cuéntanos», «Crea tu»…) contra 24 de voseo. Las capturas lo confirman («Eres Guardián Familiar», «Estás protegiendo»).

## Fortalezas de los rediseños anteriores, para conservar

1. Arquitectura de 5 núcleos y «Libre para gastar» (decisiones 1–4).
2. Los mockups v2 portados a máquina (`portar-mockup.mjs`), con un motor puro por pantalla.
3. Edición en hojas v2 sobre las mismas acciones de servidor: no hay lógica duplicada.
4. La cadena de calidad: diff visual, axe, peso, pruebas de guarda y motores con pruebas de mutación.
5. Paleta medida para AA y para daltonismo.
6. La gobernanza del Asesor: propuestas editables que nunca se ejecutan solas.

## Límites de esta auditoría

- [F] La interfaz v2 viva no se capturó con datos sintéticos. CI no la compila con sus banderas, y levantar el stack local de Supabase en el Mac no era seguro por disco (29 GB libres). Se evaluó con los mockups, que la app copia 1:1 (decisión 20/70), y con su código. Cerrar esta brecha es el primer punto del backlog (E-01).
- [F] Sin pruebas en un dispositivo real (VoiceOver, TalkBack, rendimiento en Android de gama media).
