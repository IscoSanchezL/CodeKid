-- CodeKid 2.0 · Fase 2 · Fundamentos multicuenta.
-- SOLO AÑADE: tablas y columnas nuevas, funciones nuevas y dos ayudantes de RLS redefinidos de forma compatible.
-- No cambia datos de estudiantes, progreso, monedas, inventario ni tienda. Reversión: supabase/rollbacks/0013_tenancy_foundation.down.sql

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Tenencia: cuentas (familia · docente independiente · institución) y pertenencias
-- ─────────────────────────────────────────────────────────────────────────────
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('family', 'teacher', 'institution')),
  name text not null check (char_length(name) between 2 and 80),
  country text not null default 'CO' check (char_length(country) = 2),
  timezone text not null default 'America/Bogota',
  status text not null default 'active' check (status in ('active', 'suspended', 'archived')),
  parent_account_id uuid references public.accounts (id) on delete restrict,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint accounts_parent_only_institution check (parent_account_id is null or kind = 'institution'),
  constraint accounts_not_own_parent check (parent_account_id is distinct from id)
);
create index accounts_parent_idx on public.accounts (parent_account_id);

create table public.account_members (
  account_id uuid not null references public.accounts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  member_role text not null check (member_role in ('owner', 'admin', 'guardian', 'teacher', 'billing')),
  status text not null default 'active' check (status in ('invited', 'active', 'suspended', 'removed')),
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (account_id, user_id)
);
create index account_members_user_idx on public.account_members (user_id) where status = 'active';

-- Estudiantes vinculados a una cuenta: hijos de una familia («child») o padrón de una institución («roster»).
create table public.account_students (
  account_id uuid not null references public.accounts (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  relation text not null check (relation in ('child', 'roster')),
  status text not null default 'active' check (status in ('active', 'archived')),
  since timestamptz not null default now(),
  until timestamptz,
  primary key (account_id, student_id, relation)
);
create index account_students_student_idx on public.account_students (student_id);
-- Un estudiante pertenece como máximo a UNA familia activa (decisión de privacidad de la Fase 2).
create unique index account_students_one_family on public.account_students (student_id) where relation = 'child' and status = 'active';

-- Reglas de coherencia (no se pueden expresar con CHECK porque miran otras tablas)
create or replace function public.account_members_validate() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; r text;
begin
  select kind into k from accounts where id = new.account_id;
  select role::text into r from profiles where id = new.user_id;
  if r = 'student' then raise exception 'Un estudiante no puede ser miembro adulto de una cuenta' using errcode = '22023'; end if;
  if k = 'family' and new.member_role not in ('owner', 'guardian', 'billing') then raise exception 'Rol no válido en una familia' using errcode = '22023'; end if;
  if k = 'teacher' and new.member_role not in ('owner', 'billing') then raise exception 'Rol no válido en una cuenta docente' using errcode = '22023'; end if;
  return new;
end $$;
create trigger account_members_validate before insert or update on public.account_members
  for each row execute function public.account_members_validate();

create or replace function public.account_students_validate() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; r text;
begin
  select kind into k from accounts where id = new.account_id;
  select role::text into r from profiles where id = new.student_id;
  if r is distinct from 'student' then raise exception 'Solo los estudiantes se vinculan a una cuenta' using errcode = '22023'; end if;
  if new.relation = 'child' and k <> 'family' then raise exception 'Los hijos solo se vinculan a una familia' using errcode = '22023'; end if;
  if new.relation = 'roster' and k <> 'institution' then raise exception 'El padrón es de una institución' using errcode = '22023'; end if;
  return new;
end $$;
create trigger account_students_validate before insert or update on public.account_students
  for each row execute function public.account_students_validate();

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Columnas nuevas en tablas existentes (todas opcionales o con valor por defecto)
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.profiles
  add column age_band text check (age_band in ('7-8', '9-12', '13-16')),
  add column track text check (track in ('explorers', 'creators', 'innovators')),
  add column status text not null default 'active' check (status in ('active', 'archived', 'blocked'));

alter table public.classrooms
  add column account_id uuid references public.accounts (id) on delete set null,
  add column grade text check (grade is null or char_length(grade) between 1 and 20),
  add column age_min smallint check (age_min is null or age_min between 5 and 18),
  add column age_max smallint check (age_max is null or age_max between 5 and 18),
  add column school_year smallint check (school_year is null or school_year between 2020 and 2100),
  add column archived_at timestamptz,
  add constraint classrooms_age_range check (age_min is null or age_max is null or age_min <= age_max);
create index classrooms_account_idx on public.classrooms (account_id);

alter table public.classroom_members
  add column status text not null default 'active' check (status in ('active', 'left', 'archived')),
  add column enrolled_by uuid references public.profiles (id) on delete set null,
  add column left_at timestamptz;
create index classroom_members_student_idx on public.classroom_members (student_id);

-- La bitácora de administración admite cuentas y rol del actor (se generalizará a audit_logs más adelante).
alter table public.admin_audit add column account_id uuid references public.accounts (id) on delete set null, add column actor_role text not null default '';

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Ayudantes de permisos (SECURITY DEFINER para no caer en la recursión de RLS)
-- ─────────────────────────────────────────────────────────────────────────────
-- ¿La persona con sesión es miembro activo de la cuenta (con alguno de esos roles)? Los dueños/administradores de una institución
-- «madre» lo son también de sus sedes (un nivel de herencia).
create or replace function public.is_account_member(acc uuid, roles text[] default null)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from account_members m
    where m.user_id = auth.uid() and m.status = 'active'
      and (roles is null or m.member_role = any (roles))
      and (m.account_id = acc
           or (m.member_role in ('owner', 'admin')
               and exists (select 1 from accounts a where a.id = acc and a.parent_account_id = m.account_id)))
  );
$$;

-- Compatibles con las políticas ya existentes: mismas firmas, mismo significado, más relaciones.
create or replace function public.is_teacher_of(student uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from classroom_members m join classrooms c on c.id = m.classroom_id
    where m.student_id = student and m.status = 'active'
      and (c.teacher_id = auth.uid() or (c.account_id is not null and public.is_account_member(c.account_id, array['owner', 'admin'])))
  ) or exists (
    select 1 from account_students s
    where s.student_id = student and s.relation = 'roster' and s.status = 'active'
      and public.is_account_member(s.account_id, array['owner', 'admin'])
  );
$$;

create or replace function public.is_guardian_of(student uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from guardianships g where g.student_id = student and g.guardian_id = auth.uid())
      or exists (
        select 1 from account_students s
        where s.student_id = student and s.relation = 'child' and s.status = 'active'
          and public.is_account_member(s.account_id, array['owner', 'guardian'])
      );
$$;

revoke execute on function public.is_account_member(uuid, text[]) from public, anon;
grant execute on function public.is_account_member(uuid, text[]) to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Cuenta docente automática (para que el panel actual siga creando clases igual que antes)
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.ensure_teacher_account(uid uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare acc uuid; nm text;
begin
  select a.id into acc from accounts a join account_members m on m.account_id = a.id
   where a.kind = 'teacher' and m.user_id = uid and m.member_role = 'owner' limit 1;
  if acc is not null then return acc; end if;
  select display_name into nm from profiles where id = uid;
  if nm is null then raise exception 'Perfil no encontrado' using errcode = 'P0002'; end if;
  insert into accounts (kind, name, created_by) values ('teacher', nm, uid) returning id into acc;
  insert into account_members (account_id, user_id, member_role) values (acc, uid, 'owner');
  return acc;
end $$;
revoke execute on function public.ensure_teacher_account(uuid) from public, anon, authenticated;

-- Al crear/mover una clase: si no trae cuenta, la del docente; y el docente debe pertenecer a la cuenta elegida.
create or replace function public.classrooms_account_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.teacher_id is distinct from old.teacher_id and new.account_id is not distinct from old.account_id
     and exists (select 1 from accounts a where a.id = new.account_id and a.kind = 'teacher') then
    new.account_id := null; -- la clase cambia de docente (p. ej. reasignación del superadmin): pasa a su cuenta
  end if;
  if new.account_id is null then
    new.account_id := public.ensure_teacher_account(new.teacher_id);
  end if;
  -- Quien llega con sesión de usuario (no el servidor) solo puede poner la clase en una cuenta a la que el docente pertenece.
  if auth.uid() is not null and not exists (
    select 1 from account_members m join accounts a on a.id = m.account_id
    where m.account_id = new.account_id and m.user_id = new.teacher_id and m.status = 'active'
      and m.member_role in ('owner', 'admin', 'teacher') and a.kind in ('teacher', 'institution') and a.status = 'active'
  ) and not public.is_admin() then
    raise exception 'El docente no pertenece a esa cuenta' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger classrooms_account_guard before insert or update of account_id, teacher_id on public.classrooms
  for each row execute function public.classrooms_account_guard();

-- Alta de las cuentas docentes de los docentes actuales (y de quien ya tenga clases) + vínculo de sus clases.
do $$
declare r record;
begin
  for r in select distinct p.id from profiles p
           where p.role = 'teacher' or exists (select 1 from classrooms c where c.teacher_id = p.id)
  loop
    perform public.ensure_teacher_account(r.id);
  end loop;
  update classrooms c set account_id = (
    select a.id from accounts a join account_members m on m.account_id = a.id
    where a.kind = 'teacher' and m.user_id = c.teacher_id and m.member_role = 'owner' limit 1)
  where c.account_id is null;
end $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. RLS de las tablas nuevas (denegar por defecto; las escrituras pasan por funciones)
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.accounts enable row level security;
alter table public.account_members enable row level security;
alter table public.account_students enable row level security;

create policy "cuentas: ver las propias" on public.accounts for select to authenticated
  using (public.is_account_member(id) or public.is_admin());
create policy "miembros: ver los de mis cuentas" on public.account_members for select to authenticated
  using (user_id = auth.uid() or public.is_account_member(account_id, array['owner', 'admin']) or public.is_admin());
create policy "vinculos: ver los de mis cuentas" on public.account_students for select to authenticated
  using (student_id = auth.uid()
         or public.is_account_member(account_id, array['owner', 'admin', 'guardian', 'billing'])
         or public.is_admin());
-- Sin políticas de INSERT/UPDATE/DELETE: el cliente no escribe en estas tablas.
revoke insert, update, delete on public.accounts, public.account_members, public.account_students from anon, authenticated;
revoke all on public.accounts, public.account_members, public.account_students from anon;

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Funciones para el cliente (comprueban permisos por dentro)
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.my_accounts()
returns table (account_id uuid, kind text, name text, member_role text, parent_account_id uuid)
language sql stable security definer set search_path = public as $$
  select a.id, a.kind, a.name, m.member_role, a.parent_account_id
  from account_members m join accounts a on a.id = m.account_id
  where m.user_id = auth.uid() and m.status = 'active' and a.status = 'active'
  order by a.kind, a.name;
$$;

-- Un adulto (acudiente o docente que también es padre) abre su cuenta familiar. Es idempotente.
create or replace function public.create_family(p_name text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r text; nm text; acc uuid;
begin
  if uid is null then raise exception 'Inicia sesión' using errcode = '28000'; end if;
  select role::text, display_name into r, nm from profiles where id = uid;
  if r is null or r = 'student' then raise exception 'Solo un adulto puede abrir una cuenta familiar' using errcode = '42501'; end if;
  select a.id into acc from accounts a join account_members m on m.account_id = a.id
   where a.kind = 'family' and m.user_id = uid and m.member_role = 'owner' and m.status = 'active' limit 1;
  if acc is not null then return acc; end if;
  insert into accounts (kind, name, created_by)
  values ('family', coalesce(nullif(btrim(p_name), ''), 'Familia ' || nm), uid) returning id into acc;
  insert into account_members (account_id, user_id, member_role) values (acc, uid, 'owner');
  return acc;
end $$;

-- Perfil de aprendizaje de un estudiante: lo ajusta él mismo, su acudiente o su docente (nivel y franja de edad).
create or replace function public.set_student_profile(p_student uuid, p_age_band text default null, p_track text default null)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Inicia sesión' using errcode = '28000'; end if;
  if p_age_band is not null and p_age_band not in ('7-8', '9-12', '13-16') then raise exception 'Franja de edad no válida' using errcode = '22023'; end if;
  if p_track is not null and p_track not in ('explorers', 'creators', 'innovators') then raise exception 'Nivel no válido' using errcode = '22023'; end if;
  if not (p_student = uid or public.is_guardian_of(p_student) or public.is_teacher_of(p_student)) then
    raise exception 'No tienes permiso sobre este estudiante' using errcode = '42501';
  end if;
  update profiles set age_band = coalesce(p_age_band, age_band), track = coalesce(p_track, track)
   where id = p_student and role = 'student';
end $$;

-- Desvincular a un alumno de una clase SIN borrar su cuenta ni su progreso (sustituye al borrado para el docente).
create or replace function public.unenroll_student(p_classroom uuid, p_student uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (public.owns_classroom(p_classroom) or public.is_admin()) then
    raise exception 'Solo el docente de la clase puede hacerlo' using errcode = '42501';
  end if;
  update classroom_members set status = 'left', left_at = now()
   where classroom_id = p_classroom and student_id = p_student and status = 'active';
end $$;

create or replace function public.archive_classroom(p_classroom uuid, p_archive boolean default true)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (public.owns_classroom(p_classroom) or public.is_admin()) then
    raise exception 'Solo el docente de la clase puede hacerlo' using errcode = '42501';
  end if;
  update classrooms set archived_at = case when p_archive then now() else null end where id = p_classroom;
end $$;

revoke execute on function public.my_accounts() from public, anon;
revoke execute on function public.create_family(text) from public, anon;
revoke execute on function public.set_student_profile(uuid, text, text) from public, anon;
revoke execute on function public.unenroll_student(uuid, uuid) from public, anon;
revoke execute on function public.archive_classroom(uuid, boolean) from public, anon;
grant execute on function public.my_accounts() to authenticated;
grant execute on function public.create_family(text) to authenticated;
grant execute on function public.set_student_profile(uuid, text, text) to authenticated;
grant execute on function public.unenroll_student(uuid, uuid) to authenticated;
grant execute on function public.archive_classroom(uuid, boolean) to authenticated;
