-- ============================================================
-- 20261226000002 · Los avisos del banco entran solos cuando ya se conoce el comercio
--
-- Hasta ahora todo aviso del banco por correo espera en «Por revisar». Con el interruptor de
-- Configuración encendido, la compra con tarjeta de un comercio que ya tiene sobre se registra
-- sola. Se puede deshacer: el gasto se borra y el aviso vuelve a «Por revisar».
--
--  · user_settings.email_auto_confirm: el interruptor. Preferencia de cada persona, APAGADA
--    por defecto. La lee el poller para la persona dueña del correo.
--  · ingest_proposals.registrado_solo_at: cuándo entró sola. null = la confirmó la persona, o
--    ya se deshizo. El gasto que creó queda en merged_into, que ya existía (20260905000002).
--
-- Sin esta migración el correo sigue entrando a «Por revisar», como siempre.
--
-- Aditiva e idempotente. Se aplica a mano en el SQL Editor, ANTES del despliegue, y después
-- `supabase migration repair --status applied 20261226000002`.
-- ============================================================

alter table public.user_settings
  add column if not exists email_auto_confirm boolean not null default false;

alter table public.ingest_proposals
  add column if not exists registrado_solo_at timestamptz;

-- «Entraron solos» lista los de los últimos días; casi todas las filas tienen null.
create index if not exists idx_ingest_proposals_registrado_solo
  on public.ingest_proposals(registrado_solo_at desc)
  where registrado_solo_at is not null;
