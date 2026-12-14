-- Quitar EXECUTE a `anon` en las funciones SECURITY DEFINER que no se usan sin sesión.
--
-- Por qué: el repo es público desde el 9-dic-2026 y el Security Advisor marca 17 funciones
-- SECURITY DEFINER ejecutables por `anon` vía /rest/v1/rpc. Las migraciones originales hacían
-- `revoke all ... from public`, pero en Supabase `anon` tiene su propio GRANT (privilegios por
-- defecto), así que el revoke a PUBLIC no lo alcanzaba.
--
-- Se quedan abiertas a `anon`, a propósito:
--   · get_invitation_by_token, invitation_email_has_account: /invitacion/aceptar se abre sin sesión.
--   · is_household_member, is_household_editor: las usan políticas RLS y, sin sesión, devuelven false.
--
-- Sin cambio de código: solo permisos. Las que dependen de auth.uid() ya fallaban sin sesión;
-- ahora el rechazo es explícito. Los triggers (handle_new_user) no necesitan EXECUTE para dispararse.

-- Requieren sesión: solo `authenticated` (y service_role).
revoke execute on function public.accept_household_invitation(uuid) from anon;
revoke execute on function public.delete_debt_payment(uuid) from anon;
revoke execute on function public.ensure_household(text) from anon;
revoke execute on function public.get_household_profile() from anon;
revoke execute on function public.list_household_members() from anon;
revoke execute on function public.reassign_removed_member_rows(uuid) from anon;
revoke execute on function public.record_debt_payment(jsonb, jsonb) from anon;
revoke execute on function public.update_debt_payment(uuid, date, numeric, numeric, text) from anon;
revoke execute on function public.backfill_owner_household() from anon;

-- Solo servidor (service_role): nadie las llama desde la app con la sesión del usuario.
--   resolve_referral_code: src/lib/referrals/service.ts usa createServiceRoleClient().
--   household_null_counts / household_audit_coverage: diagnóstico interno; con p_user_id
--   arbitrario cualquiera podía contar filas ajenas.
revoke execute on function public.resolve_referral_code(text) from anon, authenticated;
revoke execute on function public.household_null_counts(uuid) from anon, authenticated;
revoke execute on function public.household_audit_coverage() from anon, authenticated;

-- Trigger de alta: no se invoca por RPC.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
