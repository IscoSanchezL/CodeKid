-- Pruebas de aislamiento de la Fase 2 (ver README.md). No deja datos: termina con un error que deshace la transacción.
create temp table if not exists t_res (name text, ok boolean, info text);
grant all on t_res to public;
create or replace function pg_temp.as_user(uid uuid) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', uid::text, true);
  execute 'set local role authenticated';
end $f$;
create or replace function pg_temp.back() returns void language plpgsql as $f$ begin execute 'reset role'; end $f$;
create or replace function pg_temp.chk(n text, c boolean, i text default '') returns void language plpgsql as $f$
begin insert into t_res values (n, coalesce(c,false), i); end $f$;

do $$
declare
  tA uuid := gen_random_uuid(); tB uuid := gen_random_uuid(); g uuid := gen_random_uuid(); outsider uuid := gen_random_uuid();
  sA uuid := gen_random_uuid(); sB uuid := gen_random_uuid(); sF uuid := gen_random_uuid(); sI uuid := gen_random_uuid(); sIB uuid := gen_random_uuid();
  ia uuid := gen_random_uuid(); ib uuid := gen_random_uuid(); adm uuid := gen_random_uuid();
  accA uuid; accB uuid; fam uuid; fam2 uuid; instA uuid; instB uuid; clsA uuid; clsB uuid; clsI uuid; newc uuid;
  n int; n2 int; ok boolean; v uuid; v_txt text;
begin
  insert into auth.users (id, email, raw_user_meta_data) values
    (tA,'ta@test.invalid','{"role":"teacher","display_name":"Docente A"}'), (tB,'tb@test.invalid','{"role":"teacher","display_name":"Docente B"}'),
    (g,'g@test.invalid','{"role":"guardian","display_name":"Acudiente"}'), (outsider,'o@test.invalid','{"role":"guardian","display_name":"Externo"}'),
    (ia,'ia@test.invalid','{"role":"teacher","display_name":"Admin Cole A"}'), (ib,'ib@test.invalid','{"role":"teacher","display_name":"Admin Cole B"}'),
    (adm,'adm@test.invalid','{"role":"teacher","display_name":"Super"}'),
    (sA,'sa@test.invalid','{"role":"student","display_name":"Alumno A"}'), (sB,'sb@test.invalid','{"role":"student","display_name":"Alumno B"}'),
    (sF,'sf@test.invalid','{"role":"student","display_name":"Hijo F"}'), (sI,'si@test.invalid','{"role":"student","display_name":"Alumno I"}'),
    (sIB,'sib@test.invalid','{"role":"student","display_name":"Alumno IB"}');
  update profiles set role = 'admin' where id = adm;

  insert into classrooms (teacher_id, name) values (tA, 'Clase A') returning id, account_id into clsA, accA;
  insert into classrooms (teacher_id, name) values (tB, 'Clase B') returning id, account_id into clsB, accB;
  insert into classroom_members (classroom_id, student_id) values (clsA, sA), (clsB, sB);
  insert into progress (student_id, level, challenge, stars, attempts) values (sA,1,1,3,1),(sA,1,2,2,1),(sB,1,1,1,1);

  insert into accounts (kind, name) values ('family','Familia G') returning id into fam;
  insert into account_members (account_id, user_id, member_role) values (fam, g, 'owner');
  insert into account_students (account_id, student_id, relation) values (fam, sF, 'child');
  insert into accounts (kind, name) values ('institution','Colegio A') returning id into instA;
  insert into accounts (kind, name) values ('institution','Colegio B') returning id into instB;
  insert into account_members (account_id, user_id, member_role) values (instA, ia, 'owner'), (instB, ib, 'owner'), (instA, tA, 'teacher');
  insert into account_students (account_id, student_id, relation) values (instA, sI, 'roster'), (instB, sIB, 'roster');
  insert into classrooms (teacher_id, name, account_id) values (tA, 'Clase del colegio A', instA) returning id into clsI;
  insert into classroom_members (classroom_id, student_id) values (clsI, sI);

  perform pg_temp.as_user(tA);
  select count(*) into n from profiles where id = sA; select count(*) into n2 from profiles where id = sB;
  perform pg_temp.chk('docente A ve a su alumno y no al de B', n = 1 and n2 = 0, n||'/'||n2);
  select count(*) into n from progress where student_id = sA; select count(*) into n2 from progress where student_id = sB;
  perform pg_temp.chk('docente A ve el progreso de su alumno y no el del otro', n = 2 and n2 = 0, n||'/'||n2);
  select count(*) into n from accounts where id in (accB, fam, instB);
  perform pg_temp.chk('docente A no ve cuentas ajenas', n = 0, n::text);
  select count(*) into n from accounts where id in (accA, instA);
  perform pg_temp.chk('docente A ve su cuenta y el colegio al que pertenece', n = 2, n::text);
  select count(*) into n from profiles where id = sI;
  perform pg_temp.chk('docente A ve al alumno de su clase del colegio', n = 1, n::text);
  perform pg_temp.back();

  perform pg_temp.as_user(g);
  select count(*) into n from profiles where id = sF; select count(*) into n2 from profiles where id in (sA, sB, sI);
  perform pg_temp.chk('acudiente ve a su hijo y a nadie más', n = 1 and n2 = 0, n||'/'||n2);
  select count(*) into n from accounts where id <> fam;
  perform pg_temp.chk('acudiente solo ve su familia', n = 0, n::text);
  perform pg_temp.back();

  perform pg_temp.as_user(ia);
  select count(*) into n from profiles where id in (sI); select count(*) into n2 from profiles where id in (sIB, sA, sB, sF);
  perform pg_temp.chk('admin colegio A ve su padrón/clases y no a otros', n = 1 and n2 = 0, n||'/'||n2);
  select count(*) into n from accounts where id = instB;
  perform pg_temp.chk('admin colegio A no ve el colegio B', n = 0, n::text);
  perform pg_temp.back();
  perform pg_temp.as_user(ib);
  select count(*) into n from profiles where id in (sI);
  perform pg_temp.chk('admin colegio B no ve alumnos del A', n = 0, n::text);
  perform pg_temp.back();

  perform pg_temp.as_user(sA);
  select count(*) into n from profiles where role = 'student';
  perform pg_temp.chk('estudiante solo ve su propio perfil', n = 1, n::text);
  select count(*) into n from progress; perform pg_temp.chk('estudiante solo ve su progreso', n = 2, n::text);
  select count(*) into n from accounts; select count(*) into n2 from account_members;
  perform pg_temp.chk('estudiante no ve cuentas ni miembros', n = 0 and n2 = 0, n||'/'||n2);
  begin insert into progress (student_id, level, challenge, stars) values (sA, 5, 1, 3); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('estudiante no puede escribir progreso', ok);
  begin perform public.create_family('X'); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('estudiante no puede abrir cuenta familiar', ok);
  perform public.set_student_profile(sA, '9-12', 'creators');
  perform pg_temp.back();
  select count(*) into n from profiles where id = sA and track = 'creators' and age_band = '9-12';
  perform pg_temp.chk('estudiante fija su propio nivel', n = 1, n::text);

  perform pg_temp.as_user(outsider);
  select count(*) into n from accounts; select count(*) into n2 from account_members;
  perform pg_temp.chk('adulto sin cuentas no ve cuentas', n = 0 and n2 = 0, n||'/'||n2);
  select public.create_family('Mi familia') into fam2; select public.create_family('Otra') into v;
  perform pg_temp.chk('create_family es idempotente', fam2 is not null and fam2 = v);
  select count(*) into n from accounts; perform pg_temp.chk('tras crear la familia ve solo la suya', n = 1, n::text);
  begin perform public.set_student_profile(sA, null, 'explorers'); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('externo no puede tocar el perfil de un alumno ajeno', ok);
  perform pg_temp.back();

  perform pg_temp.as_user(g);
  begin insert into accounts (kind, name) values ('family','Falsa'); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('el cliente no inserta en accounts', ok);
  begin insert into account_members (account_id, user_id, member_role) values (instA, g, 'admin'); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('el cliente no se auto-asigna a una institución', ok);
  begin insert into account_students (account_id, student_id, relation) values (fam, sA, 'child'); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('el cliente no vincula alumnos ajenos a su familia', ok);
  perform public.set_student_profile(sF, '7-8', 'explorers');
  begin perform public.set_student_profile(sA, '7-8', 'explorers'); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('acudiente fija el nivel de su hijo pero no el de otro', ok);
  perform pg_temp.back();

  perform pg_temp.as_user(tB);
  begin insert into classrooms (teacher_id, name, account_id) values (tB, 'Robo', accA); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('docente B no crea clases en la cuenta de A', ok);
  begin insert into classrooms (teacher_id, name, account_id) values (tB, 'Colegio ajeno', instA); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('docente B no crea clases en un colegio al que no pertenece', ok);
  insert into classrooms (teacher_id, name) values (tB, 'Otra de B') returning account_id into newc;
  perform pg_temp.chk('clase sin cuenta recibe la cuenta del docente', newc = accB);
  begin perform public.unenroll_student(clsA, sA); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('docente B no desvincula alumnos de A', ok);
  perform pg_temp.back();

  perform pg_temp.as_user(tA);
  perform public.unenroll_student(clsA, sA);
  select count(*) into n from profiles where id = sA;
  perform pg_temp.chk('tras desvincular, el docente ya no ve al alumno', n = 0, n::text);
  perform pg_temp.back();
  select count(*) into n from progress where student_id = sA; select count(*) into n2 from profiles where id = sA;
  perform pg_temp.chk('desvincular conserva cuenta y progreso', n = 2 and n2 = 1, n||'/'||n2);

  begin insert into account_students (account_id, student_id, relation) values (instA, sF, 'child'); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('un hijo no se vincula a una institución', ok);
  begin insert into account_members (account_id, user_id, member_role) values (accA, g, 'guardian'); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('rol guardian no vale en cuenta docente', ok);
  begin insert into account_members (account_id, user_id, member_role) values (fam, sA, 'guardian'); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('un estudiante no es miembro adulto', ok);
  begin insert into account_students (account_id, student_id, relation) values (fam2, sF, 'child'); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('un hijo no puede estar en dos familias activas', ok);

  perform pg_temp.as_user(adm);
  select count(*) into n from accounts; select count(*) into n2 from profiles where id in (sA, sB, sF, sI, sIB);
  perform pg_temp.chk('superadmin ve todas las cuentas y alumnos', n >= 6 and n2 = 5, n||'/'||n2);
  perform pg_temp.back();

  select string_agg((case when r.ok then 'OK    ' else 'FALLA ' end) || r.name || coalesce(' [' || nullif(r.info,'') || ']',''), E'\n' order by r.ok, r.name) into v_txt from t_res r;
  raise exception E'RESULTADOS\n%', v_txt;
end $$;
