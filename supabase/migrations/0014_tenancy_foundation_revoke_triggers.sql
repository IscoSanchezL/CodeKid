-- Las funciones de disparador de 0013 no deben poder llamarse por la API (las ejecuta solo el motor de disparadores).
revoke execute on function public.account_members_validate() from public, anon, authenticated;
revoke execute on function public.account_students_validate() from public, anon, authenticated;
revoke execute on function public.classrooms_account_guard() from public, anon, authenticated;
