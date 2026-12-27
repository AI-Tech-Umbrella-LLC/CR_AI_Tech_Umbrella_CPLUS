-- ============================================================
-- 20261227000030 · Las llaves de una persona nunca pasan a otra
--
-- Al salir alguien de un hogar, o al borrar su cuenta, sus filas del hogar pasan a la persona titular.
-- La lista de tablas se arma sola (todas las que tienen household_id y user_id), así que también
-- incluía la llave del teléfono y la dirección de correo, que seguían activas a nombre de otra persona.
--
-- Desde acá, cuando una membresía deja de estar activa, por el camino que sea:
--   · wallet_ingest_tokens: la llave sigue siendo suya y se desliga del hogar. La ruta la busca solo por
--     su dueña, así que sus pagos entran a su cuenta y a ninguna otra.
--   · ingest_addresses: se REVOCA. Es una sola por hogar y la ven todos: si la conservara quien sale, le
--     llegarían los correos del banco de quienes se quedan; si la heredara la titular, los de quien salió.
--   · ingest_notices: se borran los de esa dirección. Traen el código y el enlace con que Gmail confirma
--     un reenvío, y recortes de correos. Igual duran 30 días.
-- Si además se borra la cuenta, lo que queda a su nombre se borra con ella (on delete cascade).
--
-- Va en un trigger de household_members, y no en cada función, para que valga también si la
-- reasignación falla o si mañana se suma otra forma de salir.
--
-- push_devices y account_deletion_otps no tienen household_id: nunca cambiaron de dueña.
--
-- Idempotente. Se aplica a mano en el SQL Editor y después
-- `supabase migration repair --status applied 20261227000030`.
-- ============================================================

begin;

-- 1) Fuera de lo que pasa a la titular. Misma definición de 20260726000001 más las tres tablas.
create or replace function public.household_reassignable_tables()
returns table (table_name text)
language sql
stable
set search_path = public
as $$
  select hbt.table_name
  from public.household_backfillable_tables() hbt
  where hbt.table_name not in (
    'personal_profiles', 'risk_profiles', 'behavior_profiles', 'knowledge_profiles',
    'user_priorities', 'financial_goals_profile', 'profile_snapshots', 'dependents',
    'user_insights',
    -- Llaves, direcciones y códigos: son de una persona (20261227000030).
    'wallet_ingest_tokens', 'ingest_addresses', 'ingest_notices'
  );
$$;

-- 2) Al disolverse el hogar, las llaves de los demás no se borran: las separa el trigger de abajo.
--    Misma definición de 20260901000001 más las dos tablas. Los avisos se siguen borrando.
create or replace function public.household_purgeable_tables()
returns table (table_name text)
language sql
stable
set search_path = public
as $$
  select hbt.table_name
  from public.household_backfillable_tables() hbt
  where hbt.table_name not in (
    'personal_profiles', 'risk_profiles', 'behavior_profiles', 'knowledge_profiles',
    'user_priorities', 'dependents', 'financial_goals_profile',
    'wallet_ingest_tokens', 'ingest_addresses'
  );
$$;

-- 3) Separar las llaves cuando una membresía deja de estar activa.
create or replace function public.separar_llaves_al_salir()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
     and new.status = 'active'
     and new.household_id = old.household_id
     and new.user_id = old.user_id then
    return null; -- sigue adentro (por ejemplo, le cambiaron el rol)
  end if;

  update public.wallet_ingest_tokens
     set household_id = null
   where user_id = old.user_id and household_id = old.household_id;

  -- Revocar y desligar juntos: el único de direcciones vivas no puede chocar con otra suya.
  update public.ingest_addresses
     set revoked_at = coalesce(revoked_at, now()), household_id = null
   where user_id = old.user_id and household_id = old.household_id;

  delete from public.ingest_notices
   where user_id = old.user_id and household_id = old.household_id;

  return null;
end;
$$;

revoke all on function public.separar_llaves_al_salir() from public, anon, authenticated;

drop trigger if exists trg_household_members_separar_llaves on public.household_members;
create trigger trg_household_members_separar_llaves
  after update of status, household_id, user_id or delete on public.household_members
  for each row execute function public.separar_llaves_al_salir();

-- 4) Lo que ya quedó mal.
-- 4a) Quien ya no está activa en el hogar y conserva llaves ligadas a él (la reasignación falló).
delete from public.ingest_notices n
 where n.household_id is not null
   and not exists (
     select 1 from public.household_members m
      where m.household_id = n.household_id and m.user_id = n.user_id and m.status = 'active');

update public.ingest_addresses a
   set revoked_at = coalesce(a.revoked_at, now()), household_id = null
 where a.household_id is not null
   and not exists (
     select 1 from public.household_members m
      where m.household_id = a.household_id and m.user_id = a.user_id and m.status = 'active');

update public.wallet_ingest_tokens t
   set household_id = null
 where t.household_id is not null
   and not exists (
     select 1 from public.household_members m
      where m.household_id = t.household_id and m.user_id = t.user_id and m.status = 'active');

-- 4b) Direcciones que ya cambiaron de dueña: las creó una persona y hoy figuran a nombre de otra.
--     (Las llaves del teléfono no guardan quién las creó: van en el diagnóstico aparte.)
update public.ingest_addresses
   set revoked_at = now()
 where revoked_at is null and created_by is not null and created_by <> user_id;

commit;
