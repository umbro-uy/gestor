-- Pestaña "Contexto": conocimiento del negocio, separado en DATOS (lo ve todo el equipo) y DIAGNÓSTICO
-- (lo ve y edita solo un admin). Así todos saben cómo venimos, pero el "qué cambiar / cómo / por qué" queda
-- reservado. El control es REAL a nivel de base (RLS): un usuario no-admin ni siquiera puede leer el diagnóstico.
--
-- Ejecutar una sola vez en Supabase → SQL Editor.

create table if not exists public.contexto (
  clave       text primary key,          -- 'datos' | 'diagnostico'
  contenido   text default '',           -- markdown
  actualizado timestamptz default now()
);

-- ¿El usuario actual es admin? (security definer: lee profiles sin toparse con su RLS)
create or replace function public.es_admin()
  returns boolean
  language sql
  security definer
  set search_path = public
  stable
as $$
  select coalesce((select es_admin from public.profiles where id = auth.uid()), false);
$$;

alter table public.contexto enable row level security;

-- Lectura: 'datos' lo lee cualquier autenticado; 'diagnostico' solo un admin.
drop policy if exists "contexto_select" on public.contexto;
create policy "contexto_select" on public.contexto
  for select to authenticated
  using (clave = 'datos' or public.es_admin());

-- Escritura (insert/update/delete): solo un admin, para cualquier fila.
drop policy if exists "contexto_modify" on public.contexto;
create policy "contexto_modify" on public.contexto
  for all to authenticated
  using (public.es_admin())
  with check (public.es_admin());

insert into public.contexto (clave, contenido) values ('datos', '') on conflict (clave) do nothing;
insert into public.contexto (clave, contenido) values ('diagnostico', '') on conflict (clave) do nothing;
