# 00 · Contexto del producto e historia del diseño

## Producto

- CARTERA+ es una app de finanzas personales con asesor de IA, pensada para Costa Rica: colones y dólares, voseo y bancos locales.
- La promesa es no registrar el pasado sino ayudarte a decidir mejor lo que sigue, con criterio, claridad y estrategia.
- **Stack:** Next.js 16.5, React 19, TypeScript, Tailwind v4, Supabase y Vercel.
- **Apps:** iOS y Android son un shell Capacitor que abre `/m` de producción.
- **Planes:** Essential, Essential+, Pro y Max (por dentro, `wealth`). Los cuatro se venden desde la apertura. «Max+» es el plan anterior. Crecimiento (inversiones, protección, patrimonio) va desde Pro.

## Historia (git, desde el 2-jun-2026, 1.552 commits)

| Período | Hitos |
|---|---|
| Junio | Módulos base (presupuesto, frascos y sobres, transacciones, control, patrimonio) y asesor. |
| Julio | Rebrand a CARTERA+ con tokens v2 y Sora, Manrope y Space Mono (#223). Kit móvil «Cristal Cálido» (#369). Login premium. |
| Septiembre | Blueprint de rediseño (16-sep): 5 núcleos, «Libre para gastar», gráficos. Landing v3 y FAQ. |
| Octubre | Seguridad y Dependabot. |
| Diciembre | Los 22 mockups como especificación (#1017, decisión 20). `/m` v2 completo y en producción (15-dic). Apple aprueba iOS (14-dic). Tiers nuevos bajo su bandera. Web v2 encendida (24-dic). Edición en hojas v2 (#1137–#1145). |

## Historia del diseño: cinco generaciones que conviven

1. **Web «Design System v2.0»** (`styles/tokens.css`). Hoy sus rutas redirigen a `/m`.
2. **Kit móvil «Cristal Cálido»** (`mobile.css`, clases `m-`). Vive en «Administrar», Configurar, perfil, plan, alta y restablecer.
3. **Mockups v2** (`mockup-v2.css` generado desde `cartera.css`, clases `mk-`). Es la dirección vigente.
4. **Marketing v3** (`.lp`). Tiene un lenguaje editorial propio, aprobado.
5. **Auth anterior** (`BrandMark` «C» negra). Queda en las rutas web que ya no son la entrada.

## Decisiones que gobiernan

En `docs/cartera-plus-redesign/10-decisions.md`:

- 1–4: arquitectura de 5 núcleos, «Libre para gastar» y Acciones como único lugar de las recomendaciones.
- 4b: Recharts y calendario propio, sin ECharts.
- 15: barra lateral y ⌘K.
- 20: los mockups mandan.
- 21: `/m` v2 en producción desde el código.

La numeración de los documentos del proyecto (decisiones 57–70) no coincide con la del repo. La «decisión 70» y la 20 son la misma. Las decisiones del programa llevan el prefijo `E2-`.

## Evaluación inicial y auditoría

- La evaluación completa (14 secciones) está en el proyecto de Claude: `claude/experiencia-2-0-evaluacion-inicial.md`.
- La auditoría diferencial está en este directorio, del `01` al `06`.
