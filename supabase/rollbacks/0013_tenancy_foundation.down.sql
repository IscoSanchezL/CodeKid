-- Reversión de 0013 (Fase 2). Restaura los ayudantes de RLS originales y elimina todo lo añadido.
-- Los datos de estudiantes, progreso, monedas e inventario NO se tocan en ninguna dirección.
drop function if exists public.archive_classroom(uuid, boolean);
drop function if exists public.unenroll_student(uuid, uuid);
drop function if exists public.set_student_profile(uuid, text, text);
drop function if exists public.create_family(text);
drop function if exists public.my_accounts();
drop trigger if exists classrooms_account_guard on public.classrooms;
drop function if exists public.classrooms_account_guard();

create or replace function public.is_teacher_of(student uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from classroom_members m
    join classrooms c on c.id = m.classroom_id
    where m.student_id = student and c.teacher_id = auth.uid()
  );
$$;
create or replace function public.is_guardian_of(student uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from guardianships g where g.student_id = student and g.guardian_id = auth.uid()
  );
$$;

drop policy if exists "vinculos: ver los de mis cuentas" on public.account_students;
drop policy if exists "miembros: ver los de mis cuentas" on public.account_members;
drop policy if exists "cuentas: ver las propias" on public.accounts;

alter table public.admin_audit drop column if exists actor_role, drop column if exists account_id;
alter table public.classroom_members drop column if exists left_at, drop column if exists enrolled_by, drop column if exists status;
alter table public.classrooms drop constraint if exists classrooms_age_range;
alter table public.classrooms drop column if exists archived_at, drop column if exists school_year, drop column if exists age_max,
  drop column if exists age_min, drop column if exists grade, drop column if exists account_id;
alter table public.profiles drop column if exists status, drop column if exists track, drop column if exists age_band;

drop trigger if exists account_students_validate on public.account_students;
drop trigger if exists account_members_validate on public.account_members;
drop function if exists public.account_students_validate();
drop function if exists public.account_members_validate();
drop table if exists public.account_students;
drop table if exists public.account_members;
drop table if exists public.accounts;
drop function if exists public.ensure_teacher_account(uuid);
drop function if exists public.is_account_member(uuid, text[]);
