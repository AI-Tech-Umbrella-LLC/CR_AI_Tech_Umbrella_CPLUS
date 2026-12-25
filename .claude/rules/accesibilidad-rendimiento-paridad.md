# Accesibilidad, rendimiento y paridad web–móvil

## Accesibilidad (meta: WCAG 2.2 AA en web)

- Contraste AA medido: los tokens ya lo documentan; no se aclaran sin volver a medir.
- Nombres accesibles, foco visible, navegación completa por teclado y lector de pantalla.
- Objetivos de toque de 44 px o más (2.5.8 pide 24 como mínimo; la casa usa 44).
- Alternativas para movimiento reducido.
- Una hoja cerrada lleva `inert` y `aria-hidden`. Un control no va dentro de otro.
- axe en CI más la revisión del agente `revisor-accesibilidad`. Hoy el job de axe audita el kit anterior: cubrir v2 es un ítem del roadmap.

## Rendimiento (meta: Core Web Vitals al percentil 75)

| Métrica | Meta |
|---|---|
| LCP | 2,5 s o menos |
| INP | 200 ms o menos |
| CLS | 0,1 o menos |

- **Se mide, no se supone:** presupuesto de peso por ruta (`scripts/ci/presupuesto-peso.mjs`, `qa/presupuesto-peso.json`) y la medición en un dispositivo cuando se toque una pantalla pesada.
- **Peso de Hoy:** hoy pesa unos 600 kB de JS de arranque. Toda suma ahí se justifica.
- **Importaciones:** un cargador de servidor no importa desde un barrel que reexporta componentes con gráficos.
- **Errores de red:** carga elegante y recuperación ante fallas de red (`error.tsx` con «Reintentar» y avisos en las hojas).

## Paridad web–móvil

- Lo responsive no alcanza. Toda función soportada tiene un camino usable y fácil de encontrar en web, iOS y Android, salvo una excepción aprobada y anotada en `docs/experience-2.0/04-matriz-paridad-web-movil.md`.
- La web de escritorio renderiza las rutas `/m` en su armazón (`NEXT_PUBLIC_WEB_V2`). Una función nueva en `/m` existe en las dos, pero hay que verificarla a 390 y a 1280 px.
- **Móvil:** toque, áreas seguras, teclado virtual, pantallas chicas y uso con una mano. No se esconde lo esencial.
- **Ojo:** `/m` de producción es lo que ven las apps de las tiendas. Todo cambio llega a iOS y Android sin build nuevo.
