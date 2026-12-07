-- =====================================================================
--  Equipos Metromedics · registro fotográfico de equipos por cliente
--  Ejecutar completo en el SQL Editor del proyecto equipos-metromedics
-- =====================================================================

-- ---------- Usuarios ----------
create table if not exists public.perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null,
  email text,
  rol text not null default 'usuario' check (rol in ('usuario','metrologo','admin')),  -- metrologo: revisa y da check
  activo boolean not null default false,
  created_at timestamptz not null default now()
);

-- Al registrarse se crea el perfil; el primer usuario de todos queda como administrador activo
create or replace function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
declare primero boolean;
begin
  select not exists (select 1 from perfiles) into primero;
  insert into perfiles (id, nombre, email, rol, activo)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data->>'nombre'),''), split_part(new.email,'@',1)), new.email,
          case when primero then 'admin' else 'usuario' end, primero)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists crear_perfil on auth.users;
create trigger crear_perfil after insert on auth.users for each row execute function public.crear_perfil();

create or replace function public.es_activo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and activo)
$$;
create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and activo and rol = 'admin')
$$;
create or replace function public.es_revisor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and activo and rol in ('metrologo','admin'))
$$;

-- ---------- Clientes ----------
create table if not exists public.clientes (
  id bigint generated always as identity primary key,
  nombre text not null check (length(trim(nombre)) > 1),
  ciudad text,
  creado_por uuid not null references public.perfiles(id) default auth.uid(),
  created_at timestamptz not null default now()
);
create unique index if not exists clientes_nombre_unico on public.clientes (lower(trim(nombre)));

-- ---------- Tickets (un equipo) y sus fotos ----------
create table if not exists public.tickets (
  id bigint generated always as identity primary key,
  cliente_id bigint not null references public.clientes(id) on delete restrict,
  orden text not null check (length(trim(orden)) > 0),
  equipo text not null check (length(trim(equipo)) > 1),
  nota text,
  creado_por uuid not null references public.perfiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Revisión del metrólogo: al dar check se borran las fotos y queda solo este registro
  revisado_at timestamptz,
  revisado_por uuid references public.perfiles(id),
  obs_revision text,
  n_fotos int not null default 0
);
create index if not exists tickets_cliente on public.tickets(cliente_id, created_at desc);

create table if not exists public.fotos (
  id bigint generated always as identity primary key,
  ticket_id bigint not null references public.tickets(id) on delete cascade,
  path text not null,
  descripcion text not null check (length(trim(descripcion)) > 0),
  creado_por uuid not null references public.perfiles(id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists fotos_ticket on public.fotos(ticket_id, id);

-- Crear un ticket con sus fotos en un solo paso
create or replace function public.crear_ticket(p_cliente bigint, p_orden text, p_equipo text, p_nota text, p_fotos jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint; f jsonb;
begin
  if not es_activo() then raise exception 'Tu usuario no está activo.'; end if;
  if jsonb_array_length(coalesce(p_fotos,'[]')) = 0 then raise exception 'Agrega al menos una foto.'; end if;
  insert into tickets (cliente_id, orden, equipo, nota) values (p_cliente, upper(trim(p_orden)), trim(p_equipo), nullif(trim(p_nota),''))
  returning id into v_id;
  for f in select * from jsonb_array_elements(p_fotos) loop
    if split_part(f->>'path','/',1) <> auth.uid()::text then raise exception 'Archivo no válido.'; end if;
    if coalesce(trim(f->>'descripcion'),'') = '' then raise exception 'Cada foto necesita una descripción.'; end if;
    insert into fotos (ticket_id, path, descripcion) values (v_id, f->>'path', trim(f->>'descripcion'));
  end loop;
  return v_id;
end $$;

-- El metrólogo da check: se borran las fotos (la app elimina los archivos con las rutas devueltas)
create or replace function public.revisar_ticket(p_id bigint, p_obs text) returns text[]
language plpgsql security definer set search_path = public as $$
declare t tickets; v_paths text[];
begin
  if not es_revisor() then raise exception 'Solo un metrólogo o administrador puede revisar equipos.'; end if;
  select * into t from tickets where id = p_id for update;
  if not found then raise exception 'Equipo no encontrado.'; end if;
  if t.revisado_at is not null then raise exception 'Este equipo ya fue revisado.'; end if;
  select coalesce(array_agg(path), '{}') into v_paths from fotos where ticket_id = p_id;
  delete from fotos where ticket_id = p_id;
  update tickets set revisado_at = now(), revisado_por = auth.uid(), obs_revision = nullif(trim(p_obs),''),
         n_fotos = cardinality(v_paths) where id = p_id;
  return v_paths;
end $$;
grant execute on function public.revisar_ticket(bigint, text) to authenticated;
revoke execute on function public.revisar_ticket(bigint, text) from anon, public;

-- Al agregar fotos se actualiza la fecha del ticket
create or replace function public.tocar_ticket() returns trigger
language plpgsql security definer set search_path = public as $$
begin update tickets set updated_at = now() where id = new.ticket_id; return new; end $$;
drop trigger if exists tocar_ticket on public.fotos;
create trigger tocar_ticket after insert on public.fotos for each row execute function public.tocar_ticket();

-- ---------- Seguridad ----------
alter table public.perfiles enable row level security;
alter table public.clientes enable row level security;
alter table public.tickets enable row level security;
alter table public.fotos enable row level security;

drop policy if exists "ver perfiles" on public.perfiles;
create policy "ver perfiles" on public.perfiles for select to authenticated using (id = auth.uid() or es_activo());
drop policy if exists "admin edita perfiles" on public.perfiles;
create policy "admin edita perfiles" on public.perfiles for update to authenticated using (es_admin()) with check (es_admin());

drop policy if exists "ver clientes" on public.clientes;
create policy "ver clientes" on public.clientes for select to authenticated using (es_activo());
drop policy if exists "crear clientes" on public.clientes;
create policy "crear clientes" on public.clientes for insert to authenticated with check (es_activo() and creado_por = auth.uid());
drop policy if exists "admin edita clientes" on public.clientes;
create policy "admin edita clientes" on public.clientes for update to authenticated using (es_admin()) with check (es_admin());
drop policy if exists "admin borra clientes" on public.clientes;
create policy "admin borra clientes" on public.clientes for delete to authenticated using (es_admin());

drop policy if exists "ver tickets" on public.tickets;
create policy "ver tickets" on public.tickets for select to authenticated using (es_activo());
drop policy if exists "editar tickets" on public.tickets;
create policy "editar tickets" on public.tickets for update to authenticated
  using (es_admin() or creado_por = auth.uid()) with check (es_admin() or creado_por = auth.uid());
drop policy if exists "borrar tickets" on public.tickets;
create policy "borrar tickets" on public.tickets for delete to authenticated using (es_admin() or creado_por = auth.uid());

drop policy if exists "ver fotos" on public.fotos;
create policy "ver fotos" on public.fotos for select to authenticated using (es_activo());
drop policy if exists "agregar fotos" on public.fotos;
create policy "agregar fotos" on public.fotos for insert to authenticated
  with check (es_activo() and creado_por = auth.uid() and split_part(path,'/',1) = auth.uid()::text
              and exists (select 1 from tickets t where t.id = ticket_id and t.revisado_at is null));
drop policy if exists "editar fotos" on public.fotos;
create policy "editar fotos" on public.fotos for update to authenticated
  using (es_admin() or creado_por = auth.uid()) with check (es_admin() or creado_por = auth.uid());
drop policy if exists "borrar fotos" on public.fotos;
create policy "borrar fotos" on public.fotos for delete to authenticated using (es_admin() or creado_por = auth.uid());

grant select, update on public.perfiles to authenticated;
grant select, insert, update, delete on public.clientes, public.tickets, public.fotos to authenticated;
grant execute on function public.crear_ticket(bigint, text, text, text, jsonb) to authenticated;
revoke execute on function public.crear_ticket(bigint, text, text, text, jsonb) from anon, public;

-- ---------- Almacenamiento de fotos (privado) ----------
insert into storage.buckets (id, name, public) values ('fotos', 'fotos', false) on conflict (id) do nothing;
drop policy if exists "subir fotos" on storage.objects;
create policy "subir fotos" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text and public.es_activo());
drop policy if exists "ver fotos" on storage.objects;
create policy "ver fotos" on storage.objects for select to authenticated using (bucket_id = 'fotos' and public.es_activo());
drop policy if exists "borrar fotos" on storage.objects;
create policy "borrar fotos" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and ((storage.foldername(name))[1] = auth.uid()::text or public.es_revisor()));

-- ---------- Tiempo real ----------
do $$ begin alter publication supabase_realtime add table public.tickets; exception when others then null; end $$;
do $$ begin alter publication supabase_realtime add table public.fotos; exception when others then null; end $$;
do $$ begin alter publication supabase_realtime add table public.clientes; exception when others then null; end $$;
do $$ begin alter publication supabase_realtime add table public.perfiles; exception when others then null; end $$;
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
