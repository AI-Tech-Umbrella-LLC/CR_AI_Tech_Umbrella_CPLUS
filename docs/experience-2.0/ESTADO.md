# Estado de CARTERA+ Experience 2.0

Documento vivo. Lo actualiza quien cierra una sesión de trabajo del programa. Es lo primero que lee una sesión nueva (skill `exp2-recuperar-contexto`).

**Última actualización:** 25-dic-2026 · Elsa (Claude) con Memo.

## Dónde estamos

| | |
|---|---|
| Etapa | **M1 · Gobernanza de IA**: 4/5 verificado y 1 parcial (prueba en el Mac pendiente). M0 cerrado 8/8. |
| Siguiente etapa | M2 · Red de seguridad y medición, cuando Memo la apruebe. |
| Rama de trabajo | `experience-2.0` en el worktree `~/ca-elsa/experience-2.0` (Mac de Memo), rebasada sobre `main`. No tiene seguimiento remoto y no está subida. |
| Producción | `dpl_66sGfBMmvJ7sCfGwGjygKSUwThmi` (`4281c47e`). Línea base para rollback: `dpl_4qbhaRNFz1Lp31RSoZaBwKZRPAVj` (`21a9fb8c`). |
| Respaldo | `~/ca-respaldos/2026-12-25-pre-experience-2.0/` (bundles verificados, `LEEME.txt`). |

## Gate M0 · Fundación del proyecto (cerrado 8/8)

| # | Punto | Estado |
|---|---|---|
| 1 | Historia del proyecto recuperada | ✅ `00-contexto-producto.md` |
| 2 | Rediseños anteriores identificados | ✅ `00`, sección «Historia del diseño» |
| 3 | Código original protegido | ✅ Respaldo verificado y el árbol de Memo intacto |
| 4 | Entorno Experience 2.0 independiente | ✅ Worktree y rama aislados |
| 5 | Pruebas de referencia ejecutadas | ✅ Formato, lint, tipos, 7.985 pruebas, build y peso en verde |
| 6 | Inventario funcional documentado | ✅ `02`, `03` y `04` |
| 7 | Matriz PRESERVE / REFINE / ELEVATE / REBUILD / EXTEND | ✅ `05` (20 brechas, ningún REBUILD) |
| 8 | Oportunidades priorizadas | ✅ `06` |

## Gate M1 · Gobernanza de IA

| # | Punto | Estado |
|---|---|---|
| 1 | `CLAUDE.md` actualizado | ✅ Sección «Experience 2.0» (5 pasos) y correcciones de hechos (Next 16, ESLint CLI, ~150 migraciones). Commit `0cbb0343` más ajustes |
| 2 | Reglas anteriores válidas preservadas | ✅ Solo se quitaron 4 líneas de hechos desactualizados. Todas las secciones previas (marca, CSS de marketing, voseo, seguridad, IA, hogar, adquisición) siguen. `10-decisions.md` sin filas tocadas |
| 3 | Directiva maestra incorporada | ✅ El texto original y el mapa sección por sección están en `13-directiva-maestra.md` |
| 4 | Documentación persistente creada | ✅ `docs/experience-2.0/` del `00` al `13`, `ESTADO.md` y `CHANGELOG.md`; 7 reglas, 3 skills y 4 agentes |
| 5 | Prueba de memoria exitosa desde una sesión nueva | ⚠️ Parcial. Una sesión nueva de Claude Code (en la nube, sin conversación previa) recuperó todo desde el repo: etapa, rama, filosofía, reglas y aprobaciones. En ese entorno, `CLAUDE.md` y las reglas no se cargan solos (es una restricción de la nube, no del repo). Falta repetirla en el Mac, donde la CLI pide volver a iniciar sesión |

## Decisiones del 25-dic

- `E2-01`: gobernanza aprobada.
- `E2-02`: refinar los mockups. Primero en el lienzo, después se portan (ítem B-26, etapa M4).
- `E2-03`: metodología M0–M9, con M1 como gobernanza de IA.

## Esperando a Memo

1. Subir los 3 parches pendientes (moneda de visualización, adelantar cuotas, monitor de fondos) por su propio PR.
2. Verificar en el panel de Supabase que los respaldos de la base estén activos.
3. Aprobar el paso a M2.

## Bloqueos y riesgos vivos

- `/m` de producción es lo que ven las apps de las tiendas. Todo cambio llega a iOS y Android al instante.
- CI no captura ni audita con axe la interfaz v2 (brecha E-01). Hasta cerrarla, la revisión visual es manual.
- Las vistas previas de Vercel usan la base de producción.
- Al Mac le quedan unos 29 GB libres.
