-- ============================================================
-- 20261215000002 · Ingesta por correo: el aviso del banco se une al pago de Apple Wallet
--
-- El atajo de Wallet (20261215000001) deja el pago pendiente en «Por revisar»; cuando
-- después llega el aviso del banco por correo, el poller lo guarda con status 'merged'
-- apuntando a esa propuesta, en vez de dejar dos pendientes del mismo gasto.
--
-- `merged_into` ya existe pero apunta a transactions(id) (conciliador, 20260905000002):
-- no puede guardar el id de una propuesta. Va una columna aparte, con su FK.
--
-- Aditiva e idempotente. Se aplica a mano en el SQL Editor, ANTES del despliegue.
-- ============================================================

alter table public.ingest_proposals
  add column if not exists merged_into_proposal uuid
    references public.ingest_proposals(id) on delete set null;

-- El poller pregunta qué propuestas de Wallet ya recibieron su aviso.
create index if not exists idx_ingest_proposals_merged_into_proposal
  on public.ingest_proposals(merged_into_proposal)
  where merged_into_proposal is not null;
