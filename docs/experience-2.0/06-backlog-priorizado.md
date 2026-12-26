# 06 · Backlog priorizado

Orden: valor para la persona sobre riesgo de regresión, con una regla previa: **primero la red de seguridad, después los cambios visibles**. Cada ítem es un PR chico sobre `experience-2.0`. Pasa a `main` por etapa cerrada y con aprobación de Memo.

> **Mapa a la metodología M0–M9** (`07-metodologia-stage-gate.md`):
>
> | Etapa | Ítems |
> |---|---|
> | M0 · Fundación | Cerrada |
> | M1 · Gobernanza de IA | Sin ítems del backlog |
> | M2 | B-01 a B-05 |
> | M3 | B-23 y B-09 |
> | M4 | B-06, B-07, B-08 y B-26 |
> | M5 | B-11 a B-14 y B-24 |
> | M6 | B-15, más plantillas y recientes |
> | M7 | B-16 a B-20 |
> | M8 | B-10, B-21, B-22 y B-25 |
> | M9 | Lanzamiento y métricas |
>
> Los grupos A–E de abajo son las agrupaciones originales de la auditoría, con la etapa a la que va cada uno. El orden que manda es el de `07`.

## Grupo A (→ M2 y M3) · Red de seguridad y limpieza (sin cambios visibles)

| # | Ítem | Brecha | Clase | Complejidad | Riesgo | Hecho cuando |
|---|---|---|---|---|---|---|
| B-01 | Subir los 3 parches pendientes (moneda de visualización, adelantar cuotas, monitor de fondos) | Paridad | EXTEND | B | Bajo | PR en verde, en producción, y captura de Cuenta aprobada |
| B-02 | Carril de capturas y de axe con `M_SHELL_V2` + `WEB_V2`, a 390, 768 y 1280 px, claro y oscuro | E-01, E-18 | EXTEND | M | Bajo | 3 corridas verdes y la línea base aprobada |
| B-03 | Cuenta sintética vacía en el carril nuevo | E-20 | EXTEND | M | Bajo | Capturas de cada vista vacía |
| B-04 | Documentación al día: decisiones, progreso, tabla de mockups, `CLAUDE.md` | E-16 | REFINE | B | Nulo | Revisión de Memo |
| B-05 | Las 5 métricas de experiencia (definición y consulta) | E-13 | EXTEND | M | Bajo | Consulta corrida sobre la demo |

## Grupo B (→ M3 y M4) · Coherencia inmediata (cambios chicos y visibles)

| # | Ítem | Brecha | Clase | Complejidad | Riesgo | Hecho cuando |
|---|---|---|---|---|---|---|
| B-06 | Pestañas con desvanecido en el borde y la vista activa visible | E-05 | REFINE | B | Bajo | Capturas a 320 y 390 px sin cortes y teclado OK |
| B-07 | Esqueletos v2 por núcleo | E-06 | REFINE | B–M | Bajo | CLS < 0,05 y captura |
| B-08 | Voseo en toda la interfaz, con su guarda | E-08 | REFINE | B | Bajo | La guarda en verde |
| B-26 | Refinar en el lienzo los «·» y las cejas en mayúsculas de los 22 mockups (`E2-02`), aprobar y portar | E2-02 | REFINE | M | Medio (diff de las 22 pantallas) | Mockups aprobados, captura lado a lado y anti-slop sin hallazgos |
| B-09 ✅ | Quitar `@tabler/icons-react` (hecho en el PR #1155) (sin uso; Lucide queda como librería de íconos y Motion se conserva por el catálogo del paso 9) | E-15 | REFINE | B | Bajo | Build y peso |
| B-10 | Peso de Hoy, Perfil, Acciones e Inversiones (importaciones diferidas) | E-07 | REFINE | M | Bajo–medio | Topes bajados un 15 % o más |

## Grupo C (→ M5 y M6) · Activación y conversión (pantallas con mockup nuevo)

| # | Ítem | Brecha | Clase | Complejidad | Riesgo | Hecho cuando |
|---|---|---|---|---|---|---|
| B-11 | Configurar y asistente de Presupuesto en v2 | E-04 | ELEVATE | M | Medio | Lado a lado con el mockup y E2E |
| B-12 | Perfil financiero v2 (los 11 pasos con el patrón del mockup, más su lectura) | E-04, E-08 | ELEVATE | M–A | Medio | Ídem |
| B-13 | Mi plan y paywall de Crecimiento v2 | E-04 | ELEVATE | M | Medio (planes, solo interfaz) | Precios desde `plan.ts` y E2E |
| B-14 | Alta por invitación y restablecer en v2 (móvil y escritorio) | E-04 | ELEVATE | M | Medio (auth, solo interfaz) | E2E de los dos caminos |
| B-15 | «Importar estado de cuenta» desde el arranque y desde Registrar | E-14 | ELEVATE | M | Medio | E2E con un archivo sintético |

## Grupo D (→ M7) · Edición completa en v2 (retirar «Administrar»)

| # | Ítem | Brecha | Clase | Complejidad | Riesgo | Hecho cuando |
|---|---|---|---|---|---|---|
| B-16 | Altas en hoja: meta, deuda, fuente de ingreso, sobre | E-03, E-09 | ELEVATE | M | Medio | Crear → ver en E2E |
| B-17 | Altas en hoja: inversión, póliza, activo y pasivo | E-03 | ELEVATE | M–A | Medio | Ídem |
| B-18 | Transacciones: reglas, cuentas, plantillas, dividir y CSV en v2 | E-03 | ELEVATE | A | Medio | Ídem |
| B-19 | Cuenta: hogar, ingesta, Wallet, bloqueo, memoria, contraseña y borrar, en v2 | E-03 | ELEVATE | M–A | Medio (auth y planes) | Ídem |
| B-20 | Retirar «Administrar» por núcleo cuando su edición esté completa | E-03 | REFINE | B por núcleo | Medio | Ninguna ruta del kit anterior alcanzable desde v2 |

## Grupo E (→ M3 y M8) · Pulido premium

| # | Ítem | Brecha | Clase | Complejidad | Riesgo |
|---|---|---|---|---|---|
| B-21 | Hover y foco con teclado en los gráficos de escritorio | E-11 | REFINE | M | Bajo |
| B-22 | Deshacer al borrar un movimiento (con diseño de lógica aprobado) | E-10 | REFINE | M | Medio |
| B-23 | Tokens en una sola fuente | E-02 | ELEVATE | M | Medio |
| B-24 | `/bienvenida` y el puente landing → app en v2 | E-17 | REFINE | M | Medio |
| B-25 | Guion de accesibilidad en un dispositivo real y texto grande | E-19 | EXTEND | B | Nulo |

## Grupo F (paso 12) · Experiencia emocional

Salen de los mapas de viaje (doc 17) y del Marco NeuroUX (doc 08, oportunidades N-1 a N-9). Las etapas se nombran por su contenido mientras llegan los prompts que las numeran (doc 07).

| # | Ítem | Mapa | Clase | Complejidad | Riesgo | Etapa |
|---|---|---|---|---|---|---|
| B-27 | Hoy sin datos con un solo «siguiente paso», y el primer asistente lleva al primer «Libre para gastar» real | 1 | REFINE | M | Bajo | Activación |
| B-28 | Sugerencias destacadas en Registrar (sobres y medios probables), elegidas con un toque y sin preselección (N-2) | 3 | REFINE | M | Medio (no debe repetir el error que se corrigió en `f37f9851`) | Entrada sin fricción |
| B-29 | El aviso al guardar dice el efecto («te quedan ₡42.000») y trae deshacer; se suma a B-22 | 3 | REFINE | B | Bajo | Coherencia |
| B-30 | Corregir `parseMonto("2 mil")` (F-2, N-1): o se lee bien o se avisa, y nunca se guarda otro valor | 3 | REFINE | B | Medio (lógica financiera: requiere aprobación) | Entrada sin fricción |
| B-31 | La fórmula de toda cifra principal a un toque («?») | 4, 7 | REFINE | B | Bajo | Coherencia |
| B-32 | Tono de los estados negativos (sobre pasado, atraso, neto negativo): qué pasó y la acción al lado, sin culpa | 4, 7 | REFINE | B | Bajo | Coherencia |
| B-33 | El costo anual de cada cargo que se repite, y «pagado» al llegar el movimiento | 5 | REFINE | M | Bajo | Activación |
| B-34 | Vista previa de cuánto adelanta un aporte o un pago (N-3), hitos reales en las metas y retirar sin culpa | 6, 9 | REFINE | M | Bajo | Activación |
| B-35 | Ritual de cierre de mes en 3 pantallas | 10 | EXTEND | M–A | Medio | Activación |
| B-36 | Resumen anual con avances reales y sin comparaciones | 10 | EXTEND | M | Bajo | Pulido (diciembre) |
| B-37 | Momentos distintivos, con un componente sobrio común y una vez por logro: primer «Libre para gastar» real, meta cumplida, deuda saldada, neto positivo, primer dividendo, suscripción olvidada, año de libertad que se adelanta | Todos | EXTEND | M | Bajo | Activación |
| B-38 | Patrimonio: F-12 (el «+» no tapa contenido y voseo), la tendencia del neto en palabras y lo estimado rotulado | 7 | REFINE | B | Bajo | Coherencia |
| B-39 | Inversiones: el período que importa primero, y el precio con su fecha y fuente | 8 | REFINE | B | Bajo | Coherencia |
| B-40 | Asesor: las consultas restantes visibles con anticipación, y sugerencias de pregunta según el momento | 11 | REFINE | B–M | Bajo | Activación |
| B-41 | Mi plan: lo usado y la próxima fecha de cobro, y cancelar o bajar igual de fácil que subir (con B-13) | 12 | REFINE | M | Medio (planes: solo interfaz) | Activación |
| B-42 | Textos cortados a 320 px (F-9, F-10 y F-11): sacarlos de la lista de defectos conocidos | 3, 4, 7 | REFINE | B | Bajo | Coherencia |
| B-43 | Eventos del catálogo para medir las hipótesis (`registro_guardado`, `aporte_guardado`, `deshacer`), sin datos sensibles (N-9) | Todos | EXTEND | M | Medio (requiere aprobación) | Red de seguridad y medición |
| B-44 | Primera ronda de prueba moderada (5 personas) sobre los mapas 1, 3, 4 y 9, para confirmar emociones y fricciones antes de construir | 1, 3, 4, 9 | EXTEND | B | Nulo | Antes de la próxima etapa visible |

**Orden sugerido dentro del grupo:**
1. B-44 y B-43, para medir antes.
2. B-30 y B-29, para prevenir errores y dar respuesta inmediata.
3. B-31, B-32, B-38, B-39 y B-42, que son coherencia y van con M4 de antes.
4. B-27, B-28, B-33, B-34, B-37, B-40 y B-41, de activación.
5. B-35 y B-36.

## Reglas del backlog

- Ningún ítem toca zonas protegidas (lógica financiera, base, auth, planes, pagos, IA, integraciones, `mobile-shell`) salvo para conectar la interfaz a lo que ya existe. Cuando haga falta más, se presenta aparte.
- Lo que cambia `/m` llega a iOS y Android al instante: cada etapa se publica sola, con su rollback (`docs/experience-2.0` y el doc de M0 en el proyecto).
- Ningún REBUILD.
