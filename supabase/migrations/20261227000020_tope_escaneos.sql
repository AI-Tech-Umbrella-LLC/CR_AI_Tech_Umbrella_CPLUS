-- Tope mensual de escaneos de recibos por HOGAR (planes nuevos).
--
-- El cupo es de quien paga: una fila por titular y mes. Cada persona del hogar suma en la fila del
-- dueño del plan que está usando, la misma regla que `effective_plan`.
--
-- Se RESERVA antes de llamar a la IA y se CIERRA con lo que pasó. Reservar es una sola sentencia,
-- así que dos personas del hogar escaneando a la vez no pueden pasar las dos con el último cupo.
--
-- Aditiva. Mientras no esté aplicada, la app escanea con el cupo de IA de cada persona, como antes.
-- El tope lo manda la app (`PLAN_SCAN_LIMITS`): acá no se repite.

create table if not exists public.escaneos_del_mes (
  titular_id uuid not null references auth.users(id) on delete cascade,
  periodo date not null,
  -- Los que se leyeron, más los que están en curso.
  usados int not null default 0 check (usados >= 0),
  -- Fotos que la IA no pudo leer: no gastan cupo, pero cuestan, así que tienen el mismo tope.
  ilegibles int not null default 0 check (ilegibles >= 0),
  tokens bigint not null default 0 check (tokens >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (titular_id, periodo)
);

-- Sin políticas a propósito: solo el servidor la lee y la escribe.
alter table public.escaneos_del_mes enable row level security;
alter table public.escaneos_del_mes force row level security;
revoke all on public.escaneos_del_mes from anon, authenticated;
grant select, insert, update, delete on public.escaneos_del_mes to service_role;

drop trigger if exists trg_escaneos_del_mes_updated on public.escaneos_del_mes;
create trigger trg_escaneos_del_mes_updated before update on public.escaneos_del_mes
  for each row execute function public.set_updated_at();

create or replace function public.reservar_escaneo(p_user uuid, p_periodo date, p_tope int)
returns table (titular uuid, usados int, estado text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_titular uuid;
  v_usados int;
  v_ilegibles int;
begin
  -- De quién es el plan que está usando: el suyo o el del dueño de su hogar, el más alto.
  select c.id into v_titular
  from (
    select p.id, p.plan, 0 as orden from public.profiles p where p.id = p_user
    union all
    select o.id, o.plan, 1
    from public.household_members me
    join public.households h on h.id = me.household_id and h.owner_id <> me.user_id
    join public.profiles o on o.id = h.owner_id
    where me.user_id = p_user and me.status = 'active'
  ) c
  where c.plan in ('ess', 'essplus', 'progrupo', 'wealth')
  order by array_position(array['wealth', 'progrupo', 'essplus', 'ess'], c.plan::text), c.orden, c.id
  limit 1;

  if v_titular is null then
    return query select p_user, 0, 'sin_plan'::text;
    return;
  end if;

  insert into public.escaneos_del_mes (titular_id, periodo) values (v_titular, p_periodo)
  on conflict (titular_id, periodo) do nothing;

  update public.escaneos_del_mes e set usados = e.usados + 1
  where e.titular_id = v_titular and e.periodo = p_periodo
    and e.usados < p_tope and e.ilegibles < p_tope
  returning e.usados into v_usados;

  if found then
    return query select v_titular, v_usados, 'ok'::text;
    return;
  end if;

  select e.usados, e.ilegibles into v_usados, v_ilegibles
  from public.escaneos_del_mes e
  where e.titular_id = v_titular and e.periodo = p_periodo;
  return query select v_titular, v_usados,
    case when v_usados >= p_tope then 'tope' else 'ilegibles' end;
end;
$$;

-- p_resultado: 'leido' deja el cupo gastado; 'ilegible' y 'fallo' (la IA no respondió) lo devuelven.
create or replace function public.cerrar_escaneo(
  p_titular uuid, p_periodo date, p_resultado text, p_tokens bigint default 0
)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.escaneos_del_mes e set
    usados = case when p_resultado = 'leido' then e.usados else greatest(e.usados - 1, 0) end,
    ilegibles = e.ilegibles + case when p_resultado = 'ilegible' then 1 else 0 end,
    tokens = e.tokens + greatest(p_tokens, 0)
  where e.titular_id = p_titular and e.periodo = p_periodo;
$$;

revoke all on function public.reservar_escaneo(uuid, date, int) from public, anon, authenticated;
revoke all on function public.cerrar_escaneo(uuid, date, text, bigint) from public, anon, authenticated;
grant execute on function public.reservar_escaneo(uuid, date, int) to service_role;
grant execute on function public.cerrar_escaneo(uuid, date, text, bigint) to service_role;
