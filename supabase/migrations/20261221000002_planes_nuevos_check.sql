-- Los planes nuevos (Essential, Essential+, Pro y Wealth) en los checks de `profiles`.
--
-- `profiles_plan_check` y `profiles_plan_pending_check` (20260902120000) solo aceptaban
-- ninguno, esencial, pro y max: un `ess` en `plan` o en `plan_pending` se rechazaba. Ahora
-- aceptan además 'ess', 'essplus', 'progrupo' y 'wealth'. Los valores anteriores siguen
-- válidos: nadie cambia de plan con esta migración.
--
-- Los nombres son los de `Plan` en src/lib/plan.ts. `protect_profile_plan` no enumera planes
-- y no se toca.

alter table public.profiles drop constraint if exists profiles_plan_check;
alter table public.profiles
  add constraint profiles_plan_check
    check (plan in ('ninguno', 'esencial', 'pro', 'max', 'ess', 'essplus', 'progrupo', 'wealth'));

alter table public.profiles drop constraint if exists profiles_plan_pending_check;
alter table public.profiles
  add constraint profiles_plan_pending_check
    check (plan_pending is null or plan_pending in
      ('ninguno', 'esencial', 'pro', 'max', 'ess', 'essplus', 'progrupo', 'wealth'));
