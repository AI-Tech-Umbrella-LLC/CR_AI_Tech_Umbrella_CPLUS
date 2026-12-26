-- ============================================================
-- 20261226000003 · Recordar «No, son dos» y avisar si el correo del banco se queda callado
--
--  · ingest_proposals.pagos_distintos: en la fila del AVISO del banco, los pagos de Apple Pay que la
--    persona ya dijo que son otra compra. Guarda la referencia del pago (external_ref, «wallet:…») y
--    no su id: el pago cambia de id cuando pasa de «Por revisar» a gasto, y su referencia no.
--    null = no se respondió nada. Se borra con el aviso, a los 30 días de siempre.
--  · user_settings.correo_callado_cerrado: cuándo cerró la persona el aviso «Puede que el correo de
--    tu banco no esté llegando», por banco: {"BAC": "2026-12-26T18:00:00.000Z"}.
--
-- No crea tablas: las dos columnas quedan bajo la RLS que ya tienen esas tablas. Un aviso lo cambia su
-- dueño o quien edita el hogar (ip_upd); los ajustes, solo cada persona.
--
-- Sin esta migración, la pregunta vuelve al abrir la pantalla, como hoy, y el aviso del correo no
-- aparece.
--
-- Aditiva e idempotente. Se aplica a mano en el SQL Editor, ANTES del despliegue, y después
-- `supabase migration repair --status applied 20261226000003`.
-- ============================================================

alter table public.ingest_proposals
  add column if not exists pagos_distintos text[];

-- Se leen solo las filas con respuesta, que son muy pocas.
create index if not exists idx_ingest_proposals_pagos_distintos
  on public.ingest_proposals(user_id)
  where pagos_distintos is not null;

alter table public.user_settings
  add column if not exists correo_callado_cerrado jsonb not null default '{}'::jsonb;
