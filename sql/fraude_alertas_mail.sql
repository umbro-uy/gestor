-- Pedidos sospechosos ya avisados por mail (Edge Function alerta-fraude), para avisar cada uno UNA sola vez.
-- RLS activado y SIN políticas a propósito: sólo la función (service role) la lee y escribe, no la app.
--
-- Ejecutar una sola vez en Supabase → SQL Editor.
create table if not exists public.fraude_alertas_mail (
  tienda  text not null,
  pedido  text not null,
  nivel   text,                          -- 'bloquear' (lista negra) | 'alto'
  enviado timestamptz default now(),
  primary key (tienda, pedido)
);
alter table public.fraude_alertas_mail enable row level security;

-- Remitente y destinatario de las alertas. También sin políticas: sólo la lee la función. Los mails se cargan a
-- mano (no se dejan acá porque el repositorio es público):
--   insert into public.alertas_config values ('destino', '...'), ('remitente', '...');
create table if not exists public.alertas_config (
  clave text primary key,                -- 'destino' | 'remitente' (el remitente es la casilla de Gmail desde la que sale el aviso)
  valor text not null
);
alter table public.alertas_config enable row level security;
