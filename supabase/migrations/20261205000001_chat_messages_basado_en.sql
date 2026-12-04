-- ------------------------------------------------------------
-- chat_messages.basado_en: de qué partes de la app salió una respuesta del asesor.
--
-- El Asesor de `/m` (mockup `Asesor.dc.html`) dice debajo de cada respuesta «Basado en · Hoy ·
-- Sobres». Se calcula al responder (`src/lib/ai/basado-en.ts`) y se guarda con el mensaje para
-- que siga ahí al recargar el hilo.
--
-- Opcional y sin valor por defecto: los mensajes que ya existen y los del usuario quedan con
-- null. El código lee y escribe la columna de forma tolerante (si falta, el hilo sigue igual).
--
-- Se deshace con: alter table public.chat_messages drop column basado_en;
-- ------------------------------------------------------------
alter table public.chat_messages
  add column if not exists basado_en text[] null;

comment on column public.chat_messages.basado_en is
  'Partes de la app de las que salió una respuesta del asesor («Basado en»); null en mensajes del usuario y anteriores.';
