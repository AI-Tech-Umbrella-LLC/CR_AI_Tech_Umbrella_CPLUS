# Eventos y métricas

## Plantilla de evento (`product_events`)

```
nombre:          snake_case, en español (p. ej. accion_de_plan)
cuándo se escribe: el momento exacto y quién lo escribe (la persona o un cron)
cuenta como actividad de la persona: sí / no
props:           solo identificadores de catálogo (tipo, superficie, aviso, respuesta)
nunca:           montos, saldos, comercios, descripciones, nombres de sobres o metas, correos
dedupe:          una vez por persona y día (o por aviso y día)
```

## Consultas tipo

Son esquemas. Las reales están en `docs/metricas-de-producto.md`.

```sql
-- Retención por cohorte semanal: % de personas con día activo en la semana N desde su alta
-- Activación: personas con su primer «Libre para gastar» calculado con datos reales en 7 días
-- Embudo de Configurar: asistentes completos de 4 (Presupuesto, Control, Defensa, Crecimiento)
```

## Privacidad

- Todo se calcula en la base propia, con RLS, y se lee en agregados.
- Un servicio externo requiere:
  - la aprobación de Memo;
  - una revisión de privacidad;
  - la política y las etiquetas de App Store y Play actualizadas;
  - sin grabación de sesiones ni captura automática.
