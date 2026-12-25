---
name: exp2-pantalla-v2
description: Cómo portar o refinar una pantalla, vista u hoja de edición de /m con el kit v2 (clases mk-/mkv-, HojaV2, motor puro, guardas). Usala al llevar una pantalla del kit anterior a v2, al agregar una hoja de edición o al refinar una pantalla del mockup.
---

# Pantalla u hoja v2 en `/m`

Patrón probado en las tandas 1 y 2 (#1137–#1145). Se respeta tal cual.

## Piezas

1. **Motor puro** en `src/app/(mobile)/m/lib/<tema>.ts`.
   - Recibe datos y devuelve textos y cifras ya decididos.
   - Para montos usa `parseMonto` de `@/lib/parse-monto`.
   - No importa nada de servidor si también lo usa el navegador.
   - Con su prueba unitaria.
2. **Componente cliente** en `src/app/(mobile)/m/components/v2/<tema>-v2.tsx`.
   - Usa `HojaV2` y `useAvisoV2` de `./hoja-v2`.
   - Llama a la **acción de servidor que ya existe**, con el monto en la moneda nativa de la entidad.
   - Solo clases `mk-` (portadas del mockup) o `mkv-` (diferencias vivas en `mockup-v2-vivo.css`).
3. **Datos** desde el cargador de la pantalla. Se importa el servicio directo, nunca desde un barrel con gráficos (el peso lo atrapa).

## Guardas obligatorias en la prueba

```ts
expect(src).not.toMatch(/className="(?!mkv?-)/);
expect(src).not.toMatch(/className=\{[^}]*"(?!mkv?-)[a-z]/);
```

- Más una prueba de cableado: la acción, la moneda y el reflejo tras guardar.
- Si el archivo nombra una acción de Crecimiento, va en `PERMITIDOS` de `tests/unit/crecimiento-puertas.test.ts` con su motivo.
- Una ruta nueva en `m/(app)` necesita:
  - su fila en `RUTAS_MOVILES_APP` y en `ESPEJO_MOVIL` (`src/lib/revalidation/rutas-espejo.ts`);
  - su tope en `qa/presupuesto-peso.json`.
- Los specs v2 van en `tests/a11y/barra-inferior-movil.spec.ts`. La lista del job `E2E nav-v2` es explícita: un archivo nuevo exige tocar `ci.yml`.

## Revisión visual local

```bash
# una página temporal en src/app/(mobile)/m/qa-<tema>/page.tsx que monte el componente con datos sintéticos
NEXT_PUBLIC_M_SHELL_V2=1 NEXT_PUBLIC_WEB_V2=1 npx next dev -p 3100
# Playwright a 320, 390 y 1280 px, claro y oscuro; mirar las capturas
```

Después: matar el servidor de desarrollo, borrar `qa-<tema>/` y `.next/dev`, y `git checkout AGENTS.md`, que `next dev` modifica.

## Antes de pedir aprobación

- `npm run format:check && npm run lint && npm run typecheck && npx vitest run`.
- Sin texto cortado (ver `.claude/rules/diseno-y-anti-slop.md`).
- Correr los agentes `revisor-anti-slop`, `revisor-accesibilidad` y `revisor-integridad-financiera` sobre el diff.
- Informe con la skill `exp2-gate`.
