-- ============================================================
-- 20261222000001 · my_referrals() sin anulados (D6, panel «Mis referidos»)
--
-- Misma función que 20261221000003 (que no se toca: ya está aplicada), con dos cambios:
--
--   1. No devuelve los referidos con status = 'anulado'. Un referido anulado no cuenta para
--      quien invitó, y mostrarlo en la lista sería mostrar a alguien que ya no es su referido.
--   2. `active` es true solo si la persona tiene un plan pago Y su referido está en un estado
--      vigente ('registrado' o 'activo'). Es la misma lista cerrada que `referidoVigente`
--      (src/lib/referrals/aplicar.ts): un estado nuevo o ilegible no cuenta como activo.
--
-- Todo lo demás igual: SECURITY DEFINER con search_path vacío (todo calificado), sin EXECUTE
-- para anon, solo filas de `auth.uid()`, el correo ENMASCARADO en SQL y nunca el id.
--
-- Idempotente: re-ejecutable sin efectos colaterales.
-- ============================================================

create or replace function public.my_referrals()
returns table (
  first_name text,
  email_masked text,
  referred_at timestamptz,
  plan text,
  active boolean
)
language sql
security definer
set search_path = ''
stable
as $$
  select
    nullif(split_part(btrim(coalesce(p.display_name, '')), ' ', 1), '') as first_name,
    case
      when u.email is null or position('@' in u.email) < 2 then null
      else left(u.email, 1) || '••••' || substr(u.email, position('@' in u.email))
    end as email_masked,
    r.created_at as referred_at,
    coalesce(p.plan, 'ninguno') as plan,
    (
      coalesce(p.plan, 'ninguno') <> 'ninguno'
      and r.status in ('registrado', 'activo')
    ) as active
  from public.referrals r
  left join public.profiles p on p.id = r.referred_user_id
  left join auth.users u on u.id = r.referred_user_id
  where r.referrer_user_id = auth.uid()
    and r.status <> 'anulado'
  order by r.created_at desc;
$$;

revoke all on function public.my_referrals() from public;
revoke all on function public.my_referrals() from anon;
grant execute on function public.my_referrals() to authenticated;
grant execute on function public.my_referrals() to service_role;

comment on function public.my_referrals() is
  'Referidos vigentes de quien llama (sin anulados): primer nombre, correo enmascarado, fecha, plan y si está activo (plan pago y referido vigente). Nunca el correo completo ni el id.';
