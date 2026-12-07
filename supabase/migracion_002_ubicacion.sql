-- Ubicación por equipo (reemplaza la nota) y fotos sin descripción obligatoria
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='tickets' and column_name='nota') then
    alter table public.tickets rename column nota to ubicacion;
  end if;
end $$;
alter table public.fotos alter column descripcion drop not null;
alter table public.fotos drop constraint if exists fotos_descripcion_check;

drop function if exists public.crear_ticket(bigint, text, text, text, jsonb);
create or replace function public.crear_ticket(p_cliente bigint, p_orden text, p_equipo text, p_ubicacion text, p_fotos jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint; f jsonb;
begin
  if not es_activo() then raise exception 'Tu usuario no está activo.'; end if;
  if coalesce(length(trim(p_ubicacion)),0) < 2 then raise exception 'Escribe la ubicación del equipo.'; end if;
  if jsonb_array_length(coalesce(p_fotos,'[]')) = 0 then raise exception 'Agrega al menos una foto.'; end if;
  insert into tickets (cliente_id, orden, equipo, ubicacion) values (p_cliente, upper(trim(p_orden)), trim(p_equipo), trim(p_ubicacion))
  returning id into v_id;
  for f in select * from jsonb_array_elements(p_fotos) loop
    if split_part(f->>'path','/',1) <> auth.uid()::text then raise exception 'Archivo no válido.'; end if;
    insert into fotos (ticket_id, path, descripcion) values (v_id, f->>'path', nullif(trim(f->>'descripcion'),''));
  end loop;
  return v_id;
end $$;
grant execute on function public.crear_ticket(bigint, text, text, text, jsonb) to authenticated;
revoke execute on function public.crear_ticket(bigint, text, text, text, jsonb) from anon, public;
