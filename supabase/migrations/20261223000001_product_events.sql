-- ============================================================
-- 20261223000001 · Eventos de producto (hábito: días activos y avisos)
--
-- Dos preguntas que hoy no tienen respuesta con datos propios: QUÉ DÍAS usa la app cada persona
-- y QUÉ HACE con cada aviso del ritmo (lo sigue, lo descarta, lo cierra o lo ignora). Las altas de
-- movimientos, presupuesto y metas ya se leen de sus tablas; esto cubre lo que no deja fila.
--
-- PRIVACIDAD: acá NO entra contenido. Ni montos, ni descripciones, ni comercios, ni nombres de
-- sobres o metas, ni nada que la persona haya escrito. Solo identificadores de un catálogo cerrado
-- (en código, `src/lib/product-events`), banderas y el día. `props` es un objeto chico con esos
-- mismos identificadores.
--
-- `name` NO tiene check a propósito: el catálogo cerrado vive en el tipo de TypeScript, y agregar
-- un evento no debe pedir otra migración. `local_day` es el día en la zona del USUARIO, resuelto
-- por quien llama (el reloj del servidor es UTC: para Costa Rica, las 19:00 ya son "mañana").
--
-- `once_key` no nulo = a lo sumo UNA fila por persona, evento y día (índice único parcial). El
-- backend inserta y el 23505 es el camino esperado, igual que notification_log.
--
-- ESCRITURA: service-role (omite RLS), como ai_events. La persona solo LEE lo suyo — sin políticas
-- de insert/update/delete para 'authenticated'. Al borrar la cuenta se va con ella (cascade).
-- Aditiva e idempotente.
-- ============================================================

create table if not exists public.product_events (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  name       text not null,
  props      jsonb not null default '{}'::jsonb,
  local_day  date not null,
  once_key   text,
  created_at timestamptz not null default now(),
  -- Un objeto, y chico: identificadores del catálogo, no un lugar para guardar texto.
  constraint product_events_props_objeto_chico
    check (jsonb_typeof(props) = 'object' and length(props::text) <= 512)
);

create index if not exists idx_product_events_user_day
  on public.product_events(user_id, local_day desc);
create index if not exists idx_product_events_name_day
  on public.product_events(name, local_day desc);
-- El candado de "una vez por día": lo que hace que recargar la página no infle la cuenta.
create unique index if not exists uq_product_events_once
  on public.product_events(user_id, name, local_day, once_key)
  where once_key is not null;

alter table public.product_events enable row level security;
alter table public.product_events force row level security;

-- SOLO LECTURA para el dueño (idempotente: drop antes de crear). La escritura es del backend.
drop policy if exists product_events_select_own on public.product_events;
create policy product_events_select_own on public.product_events
  for select using (user_id = auth.uid());
-- (sin políticas de insert/update/delete para 'authenticated')
