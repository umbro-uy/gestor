-- Sólo una administradora puede dar o quitar el permiso de admin (profiles.es_admin). Cubre también los caminos
-- indirectos: rehacer el propio perfil como admin, cambiar el id de un perfil o borrar el de una admin.
-- Las ediciones comunes de Equipo (nombre, rol, licencia) siguen abiertas a todo el equipo.
create or replace function public.proteger_admin()
  returns trigger
  language plpgsql
  security definer
  set search_path to 'public'
as $function$
begin
  if auth.uid() is not null and not public.is_admin() and (
       (tg_op = 'INSERT' and coalesce(new.es_admin, false))
    or (tg_op = 'UPDATE' and (new.es_admin is distinct from old.es_admin or new.id is distinct from old.id))
    or (tg_op = 'DELETE' and coalesce(old.es_admin, false))
  ) then
    raise exception 'No autorizado a cambiar permisos de administrador';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

create or replace trigger tg_proteger_admin
  before insert or update or delete on public.profiles
  for each row execute function public.proteger_admin();
