-- Rendimiento (sin cambiar quién puede ver qué):
--  1) auth.uid() / is_admin() envueltos en (select …): Postgres los evalúa UNA vez por consulta, no por fila.
--  2) Una sola política de lectura por tabla (antes había una de admin aparte): menos políticas evaluadas en cada consulta.
--  3) Índices que faltaban (classrooms.teacher_id lo usan is_teacher_of y la política del docente).
--  4) Políticas solo para `authenticated` (anon nunca tuvo acceso: todas exigían auth.uid()).
--  5) ping(): consulta mínima para el aviso de actividad (un proyecto Free se pausa tras 7 días sin uso).

-- ── Índices ────────────────────────────────────────────────────────────────────────────────────────────────────────
create index if not exists classrooms_teacher_idx on public.classrooms (teacher_id);
create index if not exists guardianships_student_idx on public.guardianships (student_id);
create index if not exists inventory_item_idx on public.inventory (item_id);
create index if not exists licenses_plan_idx on public.licenses (plan_code);
create index if not exists subscriptions_plan_idx on public.subscriptions (plan_code);

-- ── profiles ───────────────────────────────────────────────────────────────────────────────────────────────────────
drop policy if exists "admin: leer perfiles" on public.profiles;
drop policy if exists "profiles: ver el propio, de mis alumnos o de mis tutelados" on public.profiles;
create policy "profiles: ver el propio, de mis alumnos o de mis tutelados" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or is_teacher_of(id) or is_guardian_of(id) or (select is_admin()));
drop policy if exists "profiles: editar el propio" on public.profiles;
create policy "profiles: editar el propio" on public.profiles for update to public
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ── classrooms (la política ALL del docente incluía SELECT: se separa para no duplicar lecturas) ─────────────────────
drop policy if exists "admin: leer aulas" on public.classrooms;
drop policy if exists "classrooms: docente dueño" on public.classrooms;
drop policy if exists "classrooms: miembros las ven" on public.classrooms;
create policy "classrooms: ver las mías, las de mi clase o todas (admin)" on public.classrooms for select to authenticated
  using (teacher_id = (select auth.uid()) or is_member_of(id) or (select is_admin()));
create policy "classrooms: docente crea" on public.classrooms for insert to authenticated with check (teacher_id = (select auth.uid()));
create policy "classrooms: docente edita" on public.classrooms for update to authenticated
  using (teacher_id = (select auth.uid())) with check (teacher_id = (select auth.uid()));
create policy "classrooms: docente borra" on public.classrooms for delete to authenticated using (teacher_id = (select auth.uid()));

-- ── classroom_members ──────────────────────────────────────────────────────────────────────────────────────────────
drop policy if exists "admin: leer miembros" on public.classroom_members;
drop policy if exists "members: ver propia pertenencia o aula propia" on public.classroom_members;
create policy "members: ver propia pertenencia o aula propia" on public.classroom_members for select to authenticated
  using (student_id = (select auth.uid()) or owns_classroom(classroom_id) or (select is_admin()));
drop policy if exists "members: salir" on public.classroom_members;
create policy "members: salir" on public.classroom_members for delete to public using (student_id = (select auth.uid()));

-- ── guardianships ──────────────────────────────────────────────────────────────────────────────────────────────────
drop policy if exists "admin: leer tutelas" on public.guardianships;
drop policy if exists "guardianships: ver propias" on public.guardianships;
create policy "guardianships: ver propias" on public.guardianships for select to authenticated
  using (guardian_id = (select auth.uid()) or student_id = (select auth.uid()) or (select is_admin()));

-- ── progress ───────────────────────────────────────────────────────────────────────────────────────────────────────
drop policy if exists "admin: leer progreso" on public.progress;
drop policy if exists "progress: ver propio, de mis alumnos o tutelados" on public.progress;
create policy "progress: ver propio, de mis alumnos o tutelados" on public.progress for select to authenticated
  using (student_id = (select auth.uid()) or is_teacher_of(student_id) or is_guardian_of(student_id) or (select is_admin()));

-- ── inventory / coin_ledger / challenge_attempts ───────────────────────────────────────────────────────────────────
drop policy if exists "inventario: ver propio o de mis alumnos" on public.inventory;
create policy "inventario: ver propio o de mis alumnos" on public.inventory for select to authenticated
  using (student_id = (select auth.uid()) or is_teacher_of(student_id) or is_guardian_of(student_id) or (select is_admin()));
drop policy if exists "monedas: ver propias o de mis alumnos" on public.coin_ledger;
create policy "monedas: ver propias o de mis alumnos" on public.coin_ledger for select to authenticated
  using (student_id = (select auth.uid()) or is_teacher_of(student_id) or is_guardian_of(student_id) or (select is_admin()));
drop policy if exists "intentos: ver propios o de mis alumnos" on public.challenge_attempts;
create policy "intentos: ver propios o de mis alumnos" on public.challenge_attempts for select to authenticated
  using (student_id = (select auth.uid()) or is_teacher_of(student_id) or is_guardian_of(student_id) or (select is_admin()));

-- ── account_members / account_students ─────────────────────────────────────────────────────────────────────────────
drop policy if exists "miembros: ver los de mis cuentas" on public.account_members;
create policy "miembros: ver los de mis cuentas" on public.account_members for select to authenticated
  using (user_id = (select auth.uid()) or is_account_member(account_id, array['owner', 'admin']) or (select is_admin()));
drop policy if exists "vinculos: ver los de mis cuentas" on public.account_students;
create policy "vinculos: ver los de mis cuentas" on public.account_students for select to authenticated
  using (student_id = (select auth.uid()) or is_account_member(account_id, array['owner', 'admin', 'guardian', 'billing']) or (select is_admin()));

-- ── ping ───────────────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.ping() returns timestamptz language sql stable security invoker set search_path = public as $$ select now(); $$;
grant execute on function public.ping() to anon, authenticated;
