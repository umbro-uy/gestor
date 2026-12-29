-- Creación de cuentas CERRADA: "Crear cuenta" sólo funciona para un mail habilitado antes por acá. Hace falta
-- porque la app es pública y todas las tablas se pueden leer con sólo estar logueado.
-- El control está en el trigger de auth.users (on_auth_user_created), así que no se puede esquivar desde afuera.
-- Las cuentas que ya existen no se tocan.
--
-- Para habilitar a alguien (sirve UNA vez; si se borra su cuenta y la rehace, hay que habilitarlo de nuevo):
--   insert into public.cuentas_permitidas (email) values ('...');
create table if not exists public.cuentas_permitidas (
  email  text primary key,
  creado timestamptz default now()
);
-- Sin políticas a propósito: no se lee ni se escribe desde la app.
alter table public.cuentas_permitidas enable row level security;

create or replace function public.handle_new_user()
  returns trigger
  language plpgsql
  security definer
  set search_path to 'public'
as $function$
begin
  delete from public.cuentas_permitidas where lower(email) = lower(new.email);
  if not found then
    raise exception 'cuentas nuevas cerradas';   -- aborta el alta completa
  end if;
  insert into public.profiles (id, nombre)
  values (new.id, coalesce(new.raw_user_meta_data->>'nombre', split_part(new.email, '@', 1)));
  return new;
end;
$function$;
