-- ============================================================
-- 20261224000001 · Dispositivos para avisos push
--
-- A qué teléfonos se le puede entregar un aviso a cada persona. Una fila por teléfono, con el
-- token que da el sistema operativo: APNs en iOS, FCM en Android.
--
-- UN TOKEN ES UN TELÉFONO, no una persona: por eso el índice único es sobre (token) y no sobre
-- (user_id, token). Si otra cuenta inicia sesión en ese teléfono, la fila CAMBIA DE DUEÑO en vez de
-- duplicarse; si no, los avisos de la cuenta anterior seguirían llegando a un teléfono ajeno.
--
-- PRIVACIDAD: RLS habilitado y forzado, SIN ninguna política, ni siquiera de lectura. El token es una
-- dirección de entrega: con él y la llave del proveedor se le escribe a ese teléfono. La persona no
-- necesita leerlo (el suyo ya lo tiene su teléfono), así que no sale por la API. Lee y escribe solo
-- el backend con service-role (omite RLS): `src/lib/push/devices.ts`.
--
-- `last_seen_at` = última vez que la app registró ese token. Es lo que decide cuál se borra cuando
-- una persona pasa el tope de dispositivos (en código, no acá).
--
-- El tope de 2048 del token deja lugar para el índice único: Postgres no indexa valores de más de
-- unos 2700 bytes. Los tokens reales miden unos cientos de caracteres.
--
-- Al borrar la cuenta se va con ella (cascade). Aditiva e idempotente.
-- ============================================================

create table if not exists public.push_devices (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users(id) on delete cascade,
  platform     text not null,
  token        text not null,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  constraint push_devices_platform_valida check (platform in ('ios', 'android')),
  constraint push_devices_token_largo check (char_length(token) between 32 and 2048)
);

-- Un token = un teléfono = una fila. Es también el candado del upsert de `registrarDispositivo`.
create unique index if not exists uq_push_devices_token
  on public.push_devices(token);
create index if not exists idx_push_devices_user
  on public.push_devices(user_id);

alter table public.push_devices enable row level security;
alter table public.push_devices force row level security;
-- (sin políticas: 'anon' y 'authenticated' no leen ni escriben; solo service-role)
