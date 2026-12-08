-- ------------------------------------------------------------
-- recurring_items.category_id: a qué sobre va un gasto que se repite.
--
-- Flujo · Recurrentes detecta un cargo que se repite en los movimientos («Un cargo se repite»)
-- y ofrece sumarlo a lo comprometido. Para sumarlo hace falta recordar DE QUÉ SOBRE es ese
-- cargo: sin eso la plantilla no sabe contra qué movimientos reconocerse pagada, y el mismo
-- cargo se volvería a ofrecer al mes siguiente.
--
-- Opcional y sin valor por defecto: las plantillas que ya existen (ingresos y gastos cargados a
-- mano) quedan como estaban, con null. Si el sobre se borra, la plantilla queda sin sobre.
--
-- Se deshace con: alter table public.recurring_items drop column category_id;
-- ------------------------------------------------------------
alter table public.recurring_items
  add column if not exists category_id uuid null
    references public.expense_categories(id) on delete set null;

comment on column public.recurring_items.category_id is
  'Sobre al que va un gasto recurrente; null en ingresos y en plantillas sin sobre.';
