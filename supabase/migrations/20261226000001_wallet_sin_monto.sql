-- ============================================================
-- 20261226000001 · Pagos de Apple Wallet que llegan SIN MONTO
--
-- A veces Wallet avisa del pago con el comercio pero sin el importe. Hasta ahora ese pago
-- se perdía. Ahora queda anotado en ingest_proposals con status 'sin_monto' y amount null,
-- aparte de «Por revisar» (que solo lee 'pending'), hasta que:
--   · el aviso del banco por correo le pone el monto, o
--   · la persona lo escribe.
-- En los dos casos pasa a 'pending' y sigue el camino de siempre. También se puede descartar.
--
-- Por qué un estado nuevo y no un 'pending' sin monto: todo lo que lee 'pending' (la bandeja,
-- el conciliador, el poller) da por hecho que hay un monto. El check ingest_proposals_monto_chk
-- lo garantiza en la base: solo 'sin_monto' y 'discarded' pueden no tenerlo.
-- El check de siempre (amount > 0) sigue: un null lo pasa, un cero no.
--
-- Aditiva e idempotente. Se aplica a mano en el SQL Editor, ANTES del despliegue, y después
-- `supabase migration repair --status applied 20261226000001`.
-- ============================================================

alter table public.ingest_proposals alter column amount drop not null;

alter table public.ingest_proposals drop constraint if exists ingest_proposals_status_check;
alter table public.ingest_proposals add constraint ingest_proposals_status_check
  check (status in ('pending','confirmed','discarded','merged','sin_monto'));

alter table public.ingest_proposals drop constraint if exists ingest_proposals_monto_chk;
alter table public.ingest_proposals add constraint ingest_proposals_monto_chk
  check (amount is not null or status in ('sin_monto','discarded'));
