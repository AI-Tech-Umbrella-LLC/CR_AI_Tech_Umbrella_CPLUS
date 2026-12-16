-- Pagos de Apple Wallet, fase 1 (atajo de iOS → POST /api/ingest/wallet).
-- NO aplicar sin aprobación de Memo: se aplica a mano en el SQL Editor y después
-- `supabase migration repair --status applied 20261215000001`.

-- 1) Preferencias por usuario. Las dos arrancan apagadas.
alter table public.user_settings
  add column if not exists wallet_import_enabled boolean not null default false,
  add column if not exists wallet_auto_confirm   boolean not null default false;

-- 2) Tokens del atajo. Se guarda SOLO el sha256 del token: el token en claro se
--    le muestra una vez a la persona y no queda en ningún lado.
create table if not exists public.wallet_ingest_tokens (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  household_id uuid references public.households(id) on delete set null,
  token_hash   text not null unique,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at   timestamptz
);

create index if not exists idx_wallet_ingest_tokens_user
  on public.wallet_ingest_tokens(user_id);

alter table public.wallet_ingest_tokens enable row level security;
alter table public.wallet_ingest_tokens force row level security;

-- El dueño ve y borra las suyas. Sin policy de insert/update: el alta, la
-- revocación y last_used_at los escribe el servidor con service-role.
drop policy if exists wit_sel on public.wallet_ingest_tokens;
create policy wit_sel on public.wallet_ingest_tokens
  for select using (user_id = auth.uid());
drop policy if exists wit_del on public.wallet_ingest_tokens;
create policy wit_del on public.wallet_ingest_tokens
  for delete using (user_id = auth.uid());

-- 3) Propuestas: nombre de la tarjeta tal como lo manda Wallet.
alter table public.ingest_proposals
  add column if not exists wallet_card text;

-- 4) Origen y canal de la transacción que entra por el atajo.
alter table public.transactions drop constraint if exists transactions_origin_chk;
alter table public.transactions
  add constraint transactions_origin_chk
  check (origin in ('manual','scanned','imported','recurring','ai_assisted','apple_wallet'));

alter table public.transactions drop constraint if exists transactions_source_check;
alter table public.transactions
  add constraint transactions_source_check
  check (source in ('manual','chat','receipt','recurring','email','apple_wallet'));
