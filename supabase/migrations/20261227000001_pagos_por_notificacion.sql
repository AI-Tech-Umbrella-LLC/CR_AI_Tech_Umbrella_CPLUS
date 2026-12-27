-- ============================================================
-- 20261227000001 · Un pago que llega desde una notificación del teléfono
--
-- Hasta ahora el teléfono avisaba de un pago por un solo camino: el toque de Apple Pay. Ahora
-- también puede llegar el texto de la notificación (de Wallet, de la app del banco o un SMS), casi
-- a la vez que el toque. La compra es una y tiene que quedar una sola vez.
--
--  · ingest_proposals.llego_por: los caminos por los que llegó esa compra: 'toque',
--    'notificacion:wallet', 'notificacion:app', 'notificacion:sms'. null = solo el toque (lo de antes).
--  · ingest_proposals.refs_telefono: la referencia de cada aviso que se sumó a la fila, para
--    reconocer un aviso repetido.
--  · transactions.llego_por: lo mismo, en el gasto. La fila de la cola se borra a los 30 días.
--  · guardar_pago_del_telefono(): la única puerta para guardar esos pagos. Atiende de a uno por
--    persona (advisory lock). Quien llama dice qué pagos recientes vio al decidir; si hay uno que no
--    vio, no guarda nada y contesta 'cambio' para que se decida de nuevo. Así, dos avisos simultáneos
--    de la misma compra nunca quedan como dos.
--
-- El texto de la notificación no se guarda en ninguna columna.
--
-- Sin esta migración, el atajo de Apple Pay sigue funcionando como hoy y las notificaciones no se
-- guardan.
--
-- Aditiva e idempotente. Se aplica a mano en el SQL Editor, ANTES del despliegue, y después
-- `supabase migration repair --status applied 20261227000001`.
-- ============================================================

alter table public.ingest_proposals
  add column if not exists llego_por text[],
  add column if not exists refs_telefono text[];

alter table public.transactions
  add column if not exists llego_por text[];

create or replace function public.guardar_pago_del_telefono(
  p_pago     jsonb,
  p_canal    text,
  p_vistos   uuid[] default '{}',
  p_unir_a   uuid default null
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user   uuid    := (p_pago->>'user_id')::uuid;
  v_ref    text    := p_pago->>'external_ref';
  v_monto  numeric := (p_pago->>'amount')::numeric;
  v_moneda text    := p_pago->>'currency';
  v_fila   public.ingest_proposals%rowtype;
  v_id     uuid;
  v_completa boolean;
begin
  if v_user is null or v_ref is null or v_moneda is null or p_canal is null then
    raise exception 'faltan datos del pago' using errcode = '22023';
  end if;

  -- De a uno por persona, hasta el final de la transacción.
  perform pg_advisory_xact_lock(hashtextextended('pago-del-telefono:' || v_user::text, 0));

  -- 1) El mismo aviso otra vez.
  select p.id into v_id
    from public.ingest_proposals p
   where p.user_id = v_user
     and (p.external_ref = v_ref or v_ref = any (p.refs_telefono))
   limit 1;
  if v_id is not null then
    return jsonb_build_object('resultado', 'repetido', 'id', v_id);
  end if;
  if exists (
    select 1 from public.transactions t where t.user_id = v_user and t.external_ref = v_ref
  ) then
    return jsonb_build_object('resultado', 'repetido');
  end if;

  -- 2) Entró otro pago mientras se decidía. Los 10 minutos son los de MINUTOS_ENTRE_CANALES
  --    (src/lib/ingestion/telefono/un-solo-gasto.ts).
  if exists (
    select 1
      from public.ingest_proposals p
     where p.user_id = v_user
       and p.source_kind = 'apple_wallet'
       and p.created_at > clock_timestamp() - interval '10 minutes'
       and p.id <> all (coalesce(p_vistos, '{}'))
  ) then
    return jsonb_build_object('resultado', 'cambio');
  end if;

  -- 3) Es una compra que ya había llegado por otro camino.
  if p_unir_a is not null then
    select * into v_fila
      from public.ingest_proposals p
     where p.id = p_unir_a and p.user_id = v_user and p.source_kind = 'apple_wallet'
       for update;
    if not found
       or p_canal = any (coalesce(v_fila.llego_por, array['toque']))
       or (v_fila.amount is not null and v_monto is not null
           and (v_fila.amount <> v_monto or v_fila.currency <> v_moneda))
    then
      return jsonb_build_object('resultado', 'cambio');
    end if;
    v_completa := v_fila.status = 'sin_monto' and v_monto is not null;
    update public.ingest_proposals p
       set llego_por     = coalesce(p.llego_por, array['toque']) || p_canal,
           refs_telefono = coalesce(p.refs_telefono, '{}') || v_ref,
           card_last4    = coalesce(p.card_last4, p_pago->>'card_last4'),
           wallet_card   = coalesce(p.wallet_card, p_pago->>'wallet_card'),
           amount        = case when v_completa then v_monto else p.amount end,
           currency      = case when v_completa then v_moneda else p.currency end,
           confidence    = case when v_completa then (p_pago->>'confidence')::numeric else p.confidence end,
           status        = case when v_completa then 'pending' else p.status end
     where p.id = p_unir_a;
    return jsonb_build_object('resultado', case when v_completa then 'completado' else 'unido' end,
                              'id', p_unir_a);
  end if;

  -- 4) Una compra nueva.
  insert into public.ingest_proposals (
    user_id, household_id, kind, amount, currency, occurred_on, merchant, description,
    bank_code, external_ref, source_kind, confidence, status, card_last4, wallet_card, raw_text,
    llego_por
  ) values (
    v_user, (p_pago->>'household_id')::uuid, 'gasto', v_monto, v_moneda,
    (p_pago->>'occurred_on')::date, p_pago->>'merchant', coalesce(p_pago->>'description', ''),
    null, v_ref, 'apple_wallet', coalesce((p_pago->>'confidence')::numeric, 0),
    case when v_monto is null then 'sin_monto' else 'pending' end,
    p_pago->>'card_last4', p_pago->>'wallet_card', p_pago->>'raw_text', array[p_canal]
  )
  on conflict do nothing
  returning id into v_id;
  return jsonb_build_object('resultado', case when v_id is null then 'repetido' else 'creado' end,
                            'id', v_id);
end;
$$;

-- Solo el servidor: la llave del atajo se comprueba antes, en /api/ingest/wallet.
revoke all on function public.guardar_pago_del_telefono(jsonb, text, uuid[], uuid)
  from public, anon, authenticated;
grant execute on function public.guardar_pago_del_telefono(jsonb, text, uuid[], uuid)
  to service_role;

-- «Cómo llegó» pasa de la cola al gasto cuando el pago se confirma (a mano o solo), y también si otro
-- aviso se suma cuando el gasto ya existe. Corre con los permisos de quien confirma (RLS).
create or replace function public.copiar_llego_por() returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.transactions t
     set llego_por = new.llego_por
   where t.id = new.merged_into and t.llego_por is distinct from new.llego_por;
  return null;
end;
$$;

revoke all on function public.copiar_llego_por() from public, anon, authenticated;

drop trigger if exists trg_ingest_proposals_llego_por on public.ingest_proposals;
create trigger trg_ingest_proposals_llego_por
  after update of merged_into, llego_por on public.ingest_proposals
  for each row
  when (new.status = 'confirmed' and new.merged_into is not null and new.llego_por is not null)
  execute function public.copiar_llego_por();
