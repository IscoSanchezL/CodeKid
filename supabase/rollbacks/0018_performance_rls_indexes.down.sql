-- Revierte 0018: vuelve a las políticas originales (por fila y con la política de admin aparte) y quita índices y ping().
drop function if exists public.ping();
drop index if exists public.classrooms_teacher_idx, public.guardianships_student_idx, public.inventory_item_idx, public.licenses_plan_idx, public.subscriptions_plan_idx;

drop policy if exists "profiles: ver el propio, de mis alumnos o de mis tutelados" on public.profiles;
create policy "profiles: ver el propio, de mis alumnos o de mis tutelados" on public.profiles for select to public using ((id = auth.uid()) or is_teacher_of(id) or is_guardian_of(id));
create policy "admin: leer perfiles" on public.profiles for select to public using (is_admin());
drop policy if exists "profiles: editar el propio" on public.profiles;
create policy "profiles: editar el propio" on public.profiles for update to public using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "classrooms: ver las mías, las de mi clase o todas (admin)" on public.classrooms;
drop policy if exists "classrooms: docente crea" on public.classrooms;
drop policy if exists "classrooms: docente edita" on public.classrooms;
drop policy if exists "classrooms: docente borra" on public.classrooms;
create policy "classrooms: docente dueño" on public.classrooms for all to public using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());
create policy "admin: leer aulas" on public.classrooms for select to public using (is_admin());
create policy "classrooms: miembros las ven" on public.classrooms for select to public using (is_member_of(id));

drop policy if exists "members: ver propia pertenencia o aula propia" on public.classroom_members;
create policy "members: ver propia pertenencia o aula propia" on public.classroom_members for select to public using ((student_id = auth.uid()) or owns_classroom(classroom_id));
create policy "admin: leer miembros" on public.classroom_members for select to public using (is_admin());
drop policy if exists "members: salir" on public.classroom_members;
create policy "members: salir" on public.classroom_members for delete to public using (student_id = auth.uid());

drop policy if exists "guardianships: ver propias" on public.guardianships;
create policy "guardianships: ver propias" on public.guardianships for select to public using ((guardian_id = auth.uid()) or (student_id = auth.uid()));
create policy "admin: leer tutelas" on public.guardianships for select to public using (is_admin());

drop policy if exists "progress: ver propio, de mis alumnos o tutelados" on public.progress;
create policy "progress: ver propio, de mis alumnos o tutelados" on public.progress for select to public using ((student_id = auth.uid()) or is_teacher_of(student_id) or is_guardian_of(student_id));
create policy "admin: leer progreso" on public.progress for select to public using (is_admin());

drop policy if exists "inventario: ver propio o de mis alumnos" on public.inventory;
create policy "inventario: ver propio o de mis alumnos" on public.inventory for select to public using ((student_id = auth.uid()) or is_teacher_of(student_id) or is_guardian_of(student_id) or is_admin());
drop policy if exists "monedas: ver propias o de mis alumnos" on public.coin_ledger;
create policy "monedas: ver propias o de mis alumnos" on public.coin_ledger for select to public using ((student_id = auth.uid()) or is_teacher_of(student_id) or is_guardian_of(student_id) or is_admin());
drop policy if exists "intentos: ver propios o de mis alumnos" on public.challenge_attempts;
create policy "intentos: ver propios o de mis alumnos" on public.challenge_attempts for select to public using ((student_id = auth.uid()) or is_teacher_of(student_id) or is_guardian_of(student_id) or is_admin());

drop policy if exists "miembros: ver los de mis cuentas" on public.account_members;
create policy "miembros: ver los de mis cuentas" on public.account_members for select to authenticated using ((user_id = auth.uid()) or is_account_member(account_id, array['owner', 'admin']) or is_admin());
drop policy if exists "vinculos: ver los de mis cuentas" on public.account_students;
create policy "vinculos: ver los de mis cuentas" on public.account_students for select to authenticated using ((student_id = auth.uid()) or is_account_member(account_id, array['owner', 'admin', 'guardian', 'billing']) or is_admin());
