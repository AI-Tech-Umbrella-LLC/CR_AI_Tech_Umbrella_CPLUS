# 07 · Metodología stage-gate

> **Numeración (26-dic).** Los prompts de Memo definieron M2 = Skills & Tooling y M3 = Marco NeuroUX. Las etapas que siguen se numeran cuando lleguen sus prompts. Hasta entonces se nombran por su contenido, y las referencias «M2–M9» de los docs 05, 06, 14 y 16 usan la numeración vieja: se leen como «(antes Mx)» en esta tabla.

- Cada etapa tiene un objetivo, una entrada, un alcance y un gate de salida con su lista de verificación.
- No se pasa a la siguiente sin el gate cerrado con evidencia y la aprobación de Memo.
- La skill `exp2-gate` arma el informe.
- Una etapa se publica en `main` por PR chicos, cada uno con su rollback.

## Gate común a toda etapa con cambios visibles

Además de los puntos propios de cada etapa:

- pruebas en verde: formato, lint con 0 errores, tipos, vitest, build y peso;
- evidencia visual a 320, 390 y 1280 px, claro y oscuro, sin texto cortado;
- revisión de accesibilidad sin hallazgos críticos;
- revisión de integridad financiera: «sin riesgos» o riesgos menores aceptados;
- revisión anti-slop y de escritura sin hallazgos abiertos;
- paridad web–móvil verificada y la matriz `04` al día;
- `CHANGELOG.md`, `ESTADO.md` y las decisiones `E2-` actualizados;
- rollback probado o documentado.

## Etapas

| Etapa | Objetivo | Alcance (ítems de `06`) | Gate propio |
|---|---|---|---|
| **M0 · Fundación** | Contexto, respaldo, entorno aislado, línea base y auditoría | — | 8 puntos (cerrado 8/8 el 25-dic) |
| **M1 · Gobernanza de IA** | Reglas permanentes que toda sesión encuentra sola | — | `CLAUDE.md` actualizado; reglas anteriores válidas preservadas; directiva maestra incorporada; documentación persistente creada; prueba de memoria exitosa desde una sesión nueva |
| **M2 · Skills & Tooling** | Herramientas auditadas, cadena mínima, skills, subagentes y controles automáticos | — | Herramientas existentes auditadas; Frontend Design verificado; dependencias compatibles aprobadas; skills personalizados; subagentes; invocación probada; controles automáticos funcionando (cerrado 7/7 el 26-dic con el PR #1155) |
| **M3 · Marco NeuroUX** | El marco propio de NeuroUX: 16 principios con evidencia, el ciclo de regreso voluntario, las palancas de satisfacción y las barandas | — | Doc 08 v2; skills, agente y regla actualizados; aprobado por Memo |
| **(antes M2) Red de seguridad y medición** | Ver y medir lo que ven las personas antes de cambiarlo | B-01 a B-05 | Carril de capturas y axe v2 con 3 corridas verdes; cuenta vacía capturada; 5 métricas definidas sin datos sensibles; los 3 parches en producción |
| **(antes M3) Sistema de diseño consolidado** | Una sola fuente de tokens: color, tipografía, cifras, espacio, radio, elevación, materiales, movimiento y estados | B-23, B-09 | v2 sin diferencias en el diff; kit anterior con diferencias aprobadas; contraste medido |
| **(antes M4) Coherencia inmediata** | Nada cortado, carga sin saltos, una sola voz, mockups refinados (`E2-02`) | B-06, B-07, B-08, B-26 | 0 textos cortados en el carril; CLS < 0,05 del esqueleto a la pantalla (meta global ≤ 0,1); guarda de voseo en verde; mockups refinados aprobados y portados |
| **(antes M5) Activación y conversión** | Primeros minutos y momento de pago en v2 | B-11 a B-14, B-24 | Lado a lado con los mockups; E2E de alta, restablecer, configurar y plan; precios desde `plan.ts` |
| **(antes M6) Carga sin fricción** | Registrar e importar con el menor esfuerzo | B-15, más plantillas, recientes y lotes | Toques y tiempo medidos antes y después; ningún valor alterado sin aviso; doble envío imposible |
| **(antes M7) Edición completa en v2** | Retirar «Administrar» | B-16 a B-20 | Ninguna ruta del kit anterior alcanzable desde v2; E2E de crear y ver por entidad |
| **(antes M8) Interacción, accesibilidad y rendimiento** | Estados, ayuda contextual, escritorio, WCAG 2.2 AA y Core Web Vitals | B-10, B-21, B-22, B-25 | Estados en todos los controles; LCP ≤ 2,5 s, INP ≤ 200 ms y CLS ≤ 0,1 al p75 medidos; prueba con VoiceOver y TalkBack |
| **(antes M9) Lanzamiento y aprendizaje** | Publicar, medir y decidir lo siguiente | Métricas de `12` | Métrica norte con línea base y primera lectura por cohortes; retrospectiva |

Si una directiva posterior de Memo define las etapas de otro modo, manda la de Memo: esta tabla se actualiza y se registra en `10-decisions.md`.
