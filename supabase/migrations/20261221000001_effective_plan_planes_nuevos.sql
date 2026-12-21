-- Plan EFECTIVO con los planes nuevos (Essential, Essential+, Pro y Wealth).
--
-- Misma función que 20261026000001_effective_plan.sql, con dos cambios y nada más:
--  · Planes con hogar: max, ess, essplus, progrupo y wealth. Es el espejo de
--    `PLAN_FEATURES[p].household` en src/lib/plan.ts; un guard test compara las dos listas.
--  · El orden de planes es el PLAN_RANK nuevo de src/lib/plan.ts (ninguno 0 · ess 1 ·
--    essplus 2 · esencial 3 · pro 4 · max 5 · progrupo 6 · wealth 7). Los planes anteriores
--    conservan su orden relativo.
--
-- Las reglas, la guardia de sesión, SECURITY DEFINER, el search_path vacío y los permisos no
-- cambian (ver la migración original). La facturación NO cambia: `profiles.plan` sigue siendo
-- lo que paga cada uno.

create or replace function public.effective_plan(p_user uuid default auth.uid())
returns text
language sql
stable
security definer
set search_path = ''
as $$
  with candidatos as (
    select p.plan
    from public.profiles p
    where p.id = p_user
    union all
    select o.plan
    from public.household_members me
    join public.households h
      on h.id = me.household_id and h.owner_id <> me.user_id
    join public.profiles o
      on o.id = h.owner_id
    where me.user_id = p_user
      and me.status = 'active'
      and o.plan in ('max','ess','essplus','progrupo','wealth')
  )
  select c.plan
  from candidatos c
  where auth.uid() is null or p_user = auth.uid()
  order by case c.plan
    when 'wealth' then 7
    when 'progrupo' then 6
    when 'max' then 5
    when 'pro' then 4
    when 'esencial' then 3
    when 'essplus' then 2
    when 'ess' then 1
    else 0
  end desc
  limit 1;
$$;

-- anon/authenticated tienen EXECUTE por default privileges, así que no basta con revocar a
-- public (ver increment_ai_usage).
revoke all on function public.effective_plan(uuid) from public;
revoke all on function public.effective_plan(uuid) from anon;
grant execute on function public.effective_plan(uuid) to authenticated;
grant execute on function public.effective_plan(uuid) to service_role;
