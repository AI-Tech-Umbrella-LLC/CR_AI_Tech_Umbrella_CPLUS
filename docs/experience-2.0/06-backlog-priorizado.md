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
| B-09 | Quitar `@tabler/icons-react` (sin uso; Lucide queda como librería de íconos y Motion se conserva por el catálogo del paso 9) | E-15 | REFINE | B | Bajo | Build y peso |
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

## Reglas del backlog

- Ningún ítem toca zonas protegidas (lógica financiera, base, auth, planes, pagos, IA, integraciones, `mobile-shell`) salvo para conectar la interfaz a lo que ya existe. Cuando haga falta más, se presenta aparte.
- Lo que cambia `/m` llega a iOS y Android al instante: cada etapa se publica sola, con su rollback (`docs/experience-2.0` y el doc de M0 en el proyecto).
- Ningún REBUILD.
