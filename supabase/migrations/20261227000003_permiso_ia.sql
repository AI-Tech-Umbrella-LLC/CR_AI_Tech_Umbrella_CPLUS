-- ============================================================
-- 20261227000003 · Permiso para usar la IA de Google (Gemini)
--
-- La app manda datos de la persona a la IA de Google. Antes del primer envío hay que decirlo y
-- pedir permiso (App Store 5.1.2(i)), y ese permiso se puede retirar. Acá queda la constancia.
--
-- Por qué una tabla y no una columna en `profiles` o `user_settings`: hacen falta la versión del
-- texto, la fecha Y el retiro. Con columnas, volver a permitir pisa la fecha del retiro anterior.
-- Acá cada decisión es una fila y vale la última:
--   · permitido  — leyó el texto de `version` y tocó «Permitir».
--   · rechazado  — tocó «Ahora no». Se guarda para no volver a preguntarle solo.
--   · retirado   — lo había permitido y lo apagó en Configuración.
-- Sin filas = todavía no decidió, y para la app es un no. Por eso NO se rellena nada para las
-- cuentas que ya existen: afirmar un permiso que nadie dio es lo que este registro evita.
--
-- `version` es PERMISO_IA_VERSION (src/lib/ai/permiso/version.ts), que no es la de los Términos.
--
-- Es PERSONAL, no del hogar: no lleva `household_id` a propósito, como `user_memory`. Que una
-- persona permita la IA no dice nada de otra de su mismo hogar.
--
-- SOLO CRECE: su dueño la lee y agrega filas; nadie las edita ni las borra (no hay política ni
-- permiso de update/delete). El insert de la persona va por columnas: la fecha la pone la base.
-- El service-role la lee en los procesos sin sesión (el cron que aprende de la conversación) y
-- agrega filas solo en las siembras de prueba, que necesitan una fecha fija.
--
-- Al borrar la cuenta se va con ella (cascade). Aditiva e idempotente. Se aplica a mano en el SQL
-- Editor, ANTES del despliegue, y después
-- `supabase migration repair --status applied 20261227000003`.
-- Si el código llega antes que la tabla, la app anda y la IA queda apagada para todos.
-- ============================================================

create table if not exists public.ai_consents (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  decision   text not null,
  version    text not null,
  created_at timestamptz not null default now(),
  constraint ai_consents_decision_valida check (decision in ('permitido', 'rechazado', 'retirado')),
  constraint ai_consents_version_fecha   check (version ~ '^\d{4}-\d{2}-\d{2}$')
);

-- La única lectura es «la última decisión de esta persona».
create index if not exists idx_ai_consents_user_ultima
  on public.ai_consents (user_id, id desc);

alter table public.ai_consents enable row level security;
alter table public.ai_consents force row level security;

drop policy if exists ai_consents_select_own on public.ai_consents;
create policy ai_consents_select_own on public.ai_consents
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists ai_consents_insert_own on public.ai_consents;
create policy ai_consents_insert_own on public.ai_consents
  for insert to authenticated with check (user_id = (select auth.uid()));

revoke all on table public.ai_consents from anon, authenticated, service_role;
grant select on table public.ai_consents to authenticated, service_role;
grant insert (user_id, decision, version) on table public.ai_consents to authenticated;
grant insert on table public.ai_consents to service_role;

comment on table public.ai_consents is
  'Decisiones de cada persona sobre mandar sus datos a la IA de Google. Solo crece; vale la última.';
comment on column public.ai_consents.version is
  'PERMISO_IA_VERSION: qué texto tenía a la vista al decidir.';
