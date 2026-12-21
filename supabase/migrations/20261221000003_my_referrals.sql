-- ============================================================
-- 20261221000003 · my_referrals() — los referidos de quien pregunta (M5)
--
-- El panel de referidos (David) necesita la lista, no solo el contador. `referrals` deja ver
-- las propias filas, pero el nombre y el plan viven en `profiles` y el correo en `auth.users`,
-- que el referidor no puede leer. Esta función devuelve, por cada persona que trajo quien
-- llama: el primer nombre, el correo ENMASCARADO (d••••@gmail.com), la fecha, el plan y si
-- está activa. Nunca el correo completo ni el id.
--
-- El enmascarado se hace en SQL a propósito: si la función devolviera el correo y la app lo
-- tapara, cualquiera con sesión lo leería llamando a la RPC directo.
--
-- SECURITY DEFINER con search_path vacío (todo calificado), sin EXECUTE para anon, y solo
-- filas de `auth.uid()`: sin sesión no devuelve nada.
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
    coalesce(p.plan, 'ninguno') <> 'ninguno' as active
  from public.referrals r
  left join public.profiles p on p.id = r.referred_user_id
  left join auth.users u on u.id = r.referred_user_id
  where r.referrer_user_id = auth.uid()
  order by r.created_at desc;
$$;

revoke all on function public.my_referrals() from public;
revoke all on function public.my_referrals() from anon;
grant execute on function public.my_referrals() to authenticated;
grant execute on function public.my_referrals() to service_role;

comment on function public.my_referrals() is
  'Referidos de quien llama: primer nombre, correo enmascarado, fecha, plan y si está activo. Nunca el correo completo ni el id.';
