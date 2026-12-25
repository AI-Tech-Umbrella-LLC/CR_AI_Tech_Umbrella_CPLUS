# Estado de CARTERA+ Experience 2.0

Documento vivo. Lo actualiza quien cierra una sesión de trabajo del programa. Es lo primero que lee una sesión nueva (skill `exp2-recuperar-contexto`).

**Última actualización:** 25-dic-2026 · Elsa (Claude) con Memo.

## Dónde estamos

| | |
|---|---|
| Etapa | **M1 · Gobernanza de IA**: gobernanza aprobada por Memo el 25-dic, y su gate se está verificando. M0 cerrado 8/8. |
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
| 1 | `CLAUDE.md` actualizado | Se está verificando |
| 2 | Reglas anteriores válidas preservadas | Se está verificando |
| 3 | Directiva maestra incorporada | Se está verificando |
| 4 | Documentación persistente creada | Se está verificando |
| 5 | Prueba de memoria exitosa desde una sesión nueva | Se está verificando |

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
