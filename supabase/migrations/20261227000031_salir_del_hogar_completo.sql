-- ============================================================
-- 20261227000031 · Salir de un hogar termina siempre
--
-- Al salir alguien, sus filas del hogar pasan a la persona titular. Varias tablas admiten una sola fila
-- por persona y mes, día o nombre: si la titular ya tenía la suya, el cambio chocaba y se deshacía entero.
--   · Borrar la cuenta: fallaba, y quien es miembro no podía irse.
--   · Quitar a alguien: la app decía que sí, pero los movimientos seguían a nombre de quien salió.
--
-- Desde acá, una fila repetida no frena a las demás. Con cada repetida:
--   · Presupuesto: pasa igual, con « (2)» en el nombre. Los montos no cambian ni se suman.
--   · Resúmenes calculados (patrimonio, inversiones, mes, Rich Life): queda el de la titular para esa
--     fecha y el repetido se borra.
--   · Cualquier otra: se queda con su dueña, desligada del hogar.
-- Los avisos enviados y el estado de las Acciones son de cada persona: ya no pasan a nadie.
--
-- remove_household_member quita a la persona y pasa sus filas en un solo paso: o todo, o nada.
--
-- Va DESPUÉS de 20261227000030 y ANTES de desplegar el código que llama a remove_household_member.
-- Idempotente. Se aplica a mano en el SQL Editor y después
-- `supabase migration repair --status applied 20261227000031`.
-- ============================================================

begin;

-- 1) Misma definición de 20261227000030 más las dos tablas personales.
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
    'wallet_ingest_tokens', 'ingest_addresses', 'ingest_notices',
    -- Avisos ya enviados y Acciones pospuestas: son de una persona (20261227000031).
    'notification_log', 'user_action_states'
  );
$$;

-- 2) El paso compartido por las dos rutas. Interno: valida quien lo llama.
create or replace function public.mover_filas_del_hogar(p_de uuid, p_a uuid, p_hogar uuid)
returns table (op text, affected bigint)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  calculadas constant text[] := array[
    'monthly_snapshots', 'net_worth_snapshots', 'portfolio_snapshots',
    'rich_life_scores', 'rich_life_snapshots'
  ];
  t text;
  fila uuid;
  movidas bigint;
  renombradas bigint;
  repetidas bigint;
  listo boolean;
begin
  for t in select hrt.table_name from public.household_reassignable_tables() hrt loop
    movidas := 0; renombradas := 0; repetidas := 0;
    begin
      execute format('update public.%I set user_id = $1 where user_id = $2 and household_id = $3', t)
        using p_a, p_de, p_hogar;
      get diagnostics movidas = row_count;
    exception when unique_violation then
      -- Alguna choca: de a una, para que las demás pasen.
      for fila in execute format(
        'select id from public.%I where user_id = $1 and household_id = $2 order by id', t
      ) using p_de, p_hogar loop
        begin
          execute format('update public.%I set user_id = $1 where id = $2', t) using p_a, fila;
          movidas := movidas + 1;
          continue;
        exception when unique_violation then
          null;
        end;

        listo := false;
        if t = 'budget_items' then
          for i in 2..50 loop
            begin
              update public.budget_items
                 set user_id = p_a, name = name || ' (' || i || ')'
               where id = fila;
              listo := true;
              exit;
            exception when unique_violation then
              null;
            end;
          end loop;
        end if;

        if listo then
          renombradas := renombradas + 1;
        elsif t = any (calculadas) then
          execute format('delete from public.%I where id = $1', t) using fila;
          repetidas := repetidas + 1;
        else
          begin
            execute format('update public.%I set household_id = null where id = $1', t) using fila;
          exception when unique_violation then
            null; -- ya tiene la suya fuera del hogar: esta queda como está
          end;
          repetidas := repetidas + 1;
        end if;
      end loop;
    end;

    if movidas > 0 then
      op := t; affected := movidas; return next;
    end if;
    if renombradas > 0 then
      op := t || ' (renombradas)'; affected := renombradas; return next;
    end if;
    if repetidas > 0 then
      op := t || ' (repetidas, no pasaron)'; affected := repetidas; return next;
    end if;
  end loop;
end;
$$;

revoke all on function public.mover_filas_del_hogar(uuid, uuid, uuid) from public, anon, authenticated;

-- 3) Quitar a alguien: la membresía y las filas, juntas.
create or replace function public.remove_household_member(p_member uuid)
returns table (op text, affected bigint)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  hid uuid;
begin
  select hm.household_id into hid
  from public.household_members hm
  where hm.user_id = auth.uid() and hm.status = 'active' and hm.role = 'owner'
  limit 1;
  if hid is null then
    raise exception 'Solo el titular del hogar puede quitar miembros.';
  end if;

  update public.household_members hm
     set status = 'removed'
   where hm.household_id = hid and hm.user_id = p_member
     and hm.status = 'active' and hm.role <> 'owner';
  if not found then
    raise exception 'Ese miembro no está en tu hogar.';
  end if;

  return query select m.op, m.affected from public.mover_filas_del_hogar(p_member, auth.uid(), hid) m;
end;
$$;

revoke all on function public.remove_household_member(uuid) from public, anon;
grant execute on function public.remove_household_member(uuid) to authenticated;

-- 4) Las dos rutas de siempre, con las mismas validaciones, sobre el paso compartido.
--    reassign_removed_member_rows la sigue usando la app hasta que se despliegue el código nuevo.
create or replace function public.reassign_removed_member_rows(p_removed_user uuid)
returns table (table_name text, moved_rows bigint)
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid;
begin
  if auth.uid() is null or p_removed_user is null then
    return;
  end if;

  select hm.household_id into hid
  from public.household_members hm
  where hm.user_id = auth.uid() and hm.status = 'active' and hm.role = 'owner'
  limit 1;
  if hid is null then
    raise exception 'Solo el titular del hogar puede reasignar filas de un miembro.';
  end if;

  if not exists (
    select 1 from public.household_members hm
    where hm.household_id = hid and hm.user_id = p_removed_user and hm.status = 'removed'
  ) then
    raise exception 'Ese usuario no está removido de tu hogar; no hay nada que reasignar.';
  end if;

  return query select m.op, m.affected from public.mover_filas_del_hogar(p_removed_user, auth.uid(), hid) m;
end;
$$;

create or replace function public.reassign_member_rows(p_member uuid, p_owner uuid)
returns table (op text, affected bigint)
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid;
begin
  if p_member is null or p_owner is null or p_member = p_owner then
    return;
  end if;

  select hm.household_id into hid
  from public.household_members hm
  where hm.user_id = p_owner and hm.status = 'active' and hm.role = 'owner'
  limit 1;
  if hid is null then
    raise exception 'reassign_member_rows: p_owner no es dueño activo de un hogar';
  end if;

  if not exists (
    select 1 from public.household_members hm
    where hm.household_id = hid and hm.user_id = p_member
      and hm.status = 'active' and hm.role <> 'owner'
  ) then
    raise exception 'reassign_member_rows: p_member no es miembro activo (no-dueño) del hogar';
  end if;

  return query select m.op, m.affected from public.mover_filas_del_hogar(p_member, p_owner, hid) m;

  delete from public.household_members hm where hm.household_id = hid and hm.user_id = p_member;
  op := 'household_members (removed)';
  affected := 1;
  return next;
end;
$$;

commit;
