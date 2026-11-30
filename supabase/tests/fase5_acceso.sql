-- Pruebas de planes, licencias y horarios (Fase 5). No deja datos: termina con un error que deshace la transacción.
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
  tch uuid := gen_random_uuid(); par uuid := gen_random_uuid(); par2 uuid := gen_random_uuid(); adm uuid := gen_random_uuid(); ia uuid := gen_random_uuid();
  sCls uuid := gen_random_uuid(); sFam uuid := gen_random_uuid(); sBoth uuid := gen_random_uuid(); sPrem uuid := gen_random_uuid(); sSch uuid := gen_random_uuid();
  sExp uuid := gen_random_uuid(); sPast uuid := gen_random_uuid(); sPro uuid := gen_random_uuid(); sArch uuid := gen_random_uuid(); sSusp uuid := gen_random_uuid(); sOther uuid := gen_random_uuid(); lv int; ch int;
  fam uuid; fam2 uuid; famP uuid; inst uuid; accT uuid; cls uuid; clsPro uuid; l uuid; r jsonb; ok boolean; n int;
  tue10 timestamptz := '2026-12-01 15:00+00'; tue18 timestamptz := '2026-12-01 23:00+00'; fri18 timestamptz := '2026-12-04 23:00+00';
  sat10 timestamptz := '2026-12-05 15:00+00'; sun22 timestamptz := '2026-12-07 03:00+00'; hol10 timestamptz := '2026-12-08 15:00+00';
  mon7 timestamptz := '2026-12-07 12:00+00'; mon659 timestamptz := '2026-12-07 11:59+00'; tue16 timestamptz := '2026-12-01 21:00+00'; tue1559 timestamptz := '2026-12-01 20:59+00';
  tue17 timestamptz := '2026-12-01 22:00+00'; v_txt text;
begin
  insert into auth.users (id, email, raw_user_meta_data) values
    (tch,'t@t.invalid','{"role":"teacher","display_name":"Docente"}'), (par,'p@t.invalid','{"role":"guardian","display_name":"Padre"}'),
    (par2,'p2@t.invalid','{"role":"guardian","display_name":"Otro padre"}'), (adm,'a@t.invalid','{"role":"teacher","display_name":"Super"}'),
    (ia,'i@t.invalid','{"role":"teacher","display_name":"Admin cole"}'),
    (sCls,'1@t.invalid','{"role":"student","display_name":"En clase"}'), (sFam,'2@t.invalid','{"role":"student","display_name":"Hijo"}'),
    (sBoth,'3@t.invalid','{"role":"student","display_name":"Clase y familia"}'), (sPrem,'4@t.invalid','{"role":"student","display_name":"Hijo premium"}'),
    (sSch,'5@t.invalid','{"role":"student","display_name":"Del colegio"}'), (sExp,'6@t.invalid','{"role":"student","display_name":"Vencida"}'),
    (sPast,'7@t.invalid','{"role":"student","display_name":"En mora"}'), (sPro,'8@t.invalid','{"role":"student","display_name":"Clase pro"}'),
    (sArch,'9@t.invalid','{"role":"student","display_name":"Archivado"}'), (sSusp,'a1@t.invalid','{"role":"student","display_name":"Suspendida"}'),
    (sOther,'a2@t.invalid','{"role":"student","display_name":"Ajeno"}');
  update profiles set role = 'admin' where id = adm;
  update profiles set status = 'archived' where id = sArch;

  insert into classrooms (teacher_id, name) values (tch, 'Clase') returning id, account_id into cls, accT;
  insert into classrooms (teacher_id, name) values (tch, 'Clase pro') returning id into clsPro;
  insert into classroom_members (classroom_id, student_id) values (cls, sCls), (cls, sBoth), (cls, sExp), (cls, sPast), (cls, sSusp), (clsPro, sPro);
  insert into accounts (kind, name) values ('family', 'Fam gratis') returning id into fam;
  insert into accounts (kind, name) values ('family', 'Fam premium') returning id into famP;
  insert into accounts (kind, name) values ('family', 'Otra fam') returning id into fam2;
  insert into account_members (account_id, user_id, member_role) values (fam, par, 'owner'), (famP, par2, 'owner');
  insert into account_students (account_id, student_id, relation) values (fam, sFam, 'child'), (fam, sBoth, 'child'), (famP, sPrem, 'child'), (fam2, sOther, 'child');
  insert into accounts (kind, name) values ('institution', 'Colegio') returning id into inst;
  insert into account_members (account_id, user_id, member_role) values (inst, ia, 'owner');
  insert into account_students (account_id, student_id, relation) values (inst, sSch, 'roster');

  -- licencias
  insert into licenses (owner_account_id, plan_code, source) values (famP, 'family_premium', 'subscription') returning id into l;
  insert into license_assignments (license_id, scope, target_id) values (l, 'account_students', famP);
  insert into licenses (owner_account_id, plan_code, source, overrides) values (inst, 'school_standard', 'convenio', '{"schedule": "school_hours"}') returning id into l;
  insert into license_assignments (license_id, scope, target_id) values (l, 'account_students', inst);
  insert into licenses (plan_code, source, valid_from, valid_until) values ('family_premium', 'promo', '2026-01-01', '2026-11-01') returning id into l;
  insert into license_assignments (license_id, scope, target_id) values (l, 'student', sExp);
  insert into licenses (plan_code, source, status, valid_from, valid_until) values ('family_premium', 'subscription', 'past_due', '2026-01-01', '2026-11-28') returning id into l;
  insert into license_assignments (license_id, scope, target_id) values (l, 'student', sPast);
  insert into licenses (owner_account_id, plan_code, source) values (accT, 'teacher_pro', 'subscription') returning id into l;
  insert into license_assignments (license_id, scope, target_id) values (l, 'classroom', clsPro);
  insert into licenses (plan_code, source, status) values ('family_premium', 'grant', 'suspended') returning id into l;
  insert into license_assignments (license_id, scope, target_id) values (l, 'student', sSusp);
  insert into licenses (plan_code, source) values ('family_premium', 'grant') returning id into l;
  insert into license_assignments (license_id, scope, target_id) values (l, 'student', sArch);

  -- 1. horario gratuito (familia)
  r := resolve_access(sFam, tue10);  perform pg_temp.chk('gratis, martes 10:00: entra con contenido gratuito', (r->>'allowed')::boolean and r->'tiers' = '["free"]'::jsonb, r->>'reason');
  r := resolve_access(sFam, tue18);  perform pg_temp.chk('gratis, martes 18:00: fuera de horario y dice cuándo vuelve (miércoles 7:00)', not (r->>'allowed')::boolean and r->>'reason' = 'outside_hours' and (r->>'next_window_at')::timestamptz = '2026-12-02 12:00+00', r->>'next_window_at');
  r := resolve_access(sFam, fri18);  perform pg_temp.chk('gratis, viernes 18:00: vuelve el lunes a las 7:00', (r->>'next_window_at')::timestamptz = '2026-12-07 12:00+00', r->>'next_window_at');
  r := resolve_access(sFam, sat10);  perform pg_temp.chk('gratis, sábado: cerrado', not (r->>'allowed')::boolean);
  r := resolve_access(sFam, hol10);  perform pg_temp.chk('gratis, festivo (8 dic): cerrado y vuelve el miércoles', not (r->>'allowed')::boolean and (r->>'next_window_at')::timestamptz = '2026-12-09 12:00+00', r->>'next_window_at');
  perform pg_temp.chk('límites del horario: 7:00 abre, 6:59 no, 15:59 sí, 16:00 no',
    (resolve_access(sFam, mon7)->>'allowed')::boolean and not (resolve_access(sFam, mon659)->>'allowed')::boolean
    and (resolve_access(sFam, tue1559)->>'allowed')::boolean and not (resolve_access(sFam, tue16)->>'allowed')::boolean);
  r := resolve_access(sCls, tue18);  perform pg_temp.chk('alumno de clase con Teacher Free: mismo horario gratuito', not (r->>'allowed')::boolean);
  r := resolve_access(sCls, tue10);  perform pg_temp.chk('alumno de clase: dentro de horario entra', (r->>'allowed')::boolean);

  -- 2. familia premium y unión de fuentes
  r := resolve_access(sPrem, sun22); perform pg_temp.chk('familia premium, domingo 22:00: entra con todo', (r->>'allowed')::boolean and r->'tiers' = '["free", "premium"]'::jsonb, r::text);
  r := resolve_access(sFam, sun22);  perform pg_temp.chk('familia gratuita, domingo 22:00: no', not (r->>'allowed')::boolean);
  r := resolve_access(sBoth, tue18); perform pg_temp.chk('clase gratuita + familia gratuita, 18:00: no (no se suman horarios que no existen)', not (r->>'allowed')::boolean);

  -- 3. colegio con su propio horario (override)
  r := resolve_access(sSch, tue17);  perform pg_temp.chk('colegio con horario 6-18: martes 17:00 entra aunque el gratuito ya cerró', (r->>'allowed')::boolean and r->'tiers' = '["free", "premium"]'::jsonb, r::text);
  r := resolve_access(sSch, sat10);  perform pg_temp.chk('colegio sin acceso desde el hogar: sábado cerrado', not (r->>'allowed')::boolean);

  -- 4. vigencia
  r := resolve_access(sExp, tue10);  perform pg_temp.chk('licencia vencida se ignora (queda la base gratuita)', (r->'tiers') = '["free"]'::jsonb, r->>'tiers');
  r := resolve_access(sPast, '2026-12-01 15:00+00'); perform pg_temp.chk('en mora, 3 días después del vencimiento: sigue (gracia de 7 días)', r->'tiers' = '["free", "premium"]'::jsonb, r->>'tiers');
  r := resolve_access(sPast, '2026-12-10 15:00+00'); perform pg_temp.chk('en mora, 12 días después: ya no', r->'tiers' = '["free"]'::jsonb, r->>'tiers');
  r := resolve_access(sSusp, tue10); perform pg_temp.chk('licencia suspendida se ignora', r->'tiers' = '["free"]'::jsonb);
  r := resolve_access(sArch, tue10); perform pg_temp.chk('perfil archivado: negación dura aunque tenga licencia', not (r->>'allowed')::boolean and r->>'reason' = 'profile_archived', r->>'reason');

  -- 5. Teacher Pro por clase
  r := resolve_access(sPro, sun22);  perform pg_temp.chk('Teacher Pro en su clase: 24/7 con premium', (r->>'allowed')::boolean and r->'tiers' = '["free", "premium"]'::jsonb);
  r := resolve_access(sCls, sun22);  perform pg_temp.chk('la otra clase del mismo docente no hereda Pro', not (r->>'allowed')::boolean);

  -- 6. actividades por plan
  r := activity_access_for(sFam, 4, 1, tue10);  perform pg_temp.chk('actividad premium con plan gratuito: premium_required', not (r->>'allowed')::boolean and r->>'reason' = 'premium_required', r->>'reason');
  r := activity_access_for(sFam, 1, 1, tue18);  perform pg_temp.chk('actividad gratuita fuera de horario: outside_hours', not (r->>'allowed')::boolean and r->>'reason' = 'outside_hours', r->>'reason');
  r := activity_access_for(sFam, 1, 1, tue10);  perform pg_temp.chk('actividad gratuita en horario: entra', (r->>'allowed')::boolean);
  r := activity_access_for(sPrem, 4, 1, sun22); perform pg_temp.chk('actividad premium con Family Premium: entra', (r->>'allowed')::boolean);
  r := activity_access_for(sFam, 99, 1, tue10); perform pg_temp.chk('actividad que no existe', r->>'reason' = 'unknown_activity');
  r := activity_access_for(sFam, 21, 1, tue10); perform pg_temp.chk('actividades de Exploradores (mundo 21) son gratuitas', (r->>'allowed')::boolean);
  r := activity_access_for(sFam, 25, 1, tue10); perform pg_temp.chk('lee el código (mundo 25) es premium', r->>'reason' = 'premium_required');

  -- 7. permisos de las funciones
  perform pg_temp.as_user(sFam);
  begin perform resolve_access(sPrem); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('un estudiante no puede llamar al resolvedor interno', ok);
  r := my_access(); perform pg_temp.chk('my_access: el estudiante ve su propio acceso', r ? 'allowed');
  begin perform student_access(sPrem); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('un estudiante no ve el acceso de otro', ok);
  begin perform admin_grant_license('family_premium', 'student', sFam); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('un estudiante no concede licencias', ok);
  begin perform admin_set_enforcement(true); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('un estudiante no activa la aplicación del acceso', ok);
  perform pg_temp.back();

  perform pg_temp.as_user(par);
  r := student_access(sFam); perform pg_temp.chk('un acudiente ve el acceso de su hijo', r ? 'allowed');
  begin perform student_access(sPrem); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('un acudiente no ve el acceso del hijo de otra familia', ok);
  select count(*) into n from licenses; perform pg_temp.chk('un acudiente solo ve las licencias de su propia cuenta (0 de la familia gratuita)', n = 0, n::text);
  perform pg_temp.back();
  perform pg_temp.as_user(par2);
  select count(*) into n from licenses; perform pg_temp.chk('el titular de la familia premium ve su licencia', n = 1, n::text);
  begin perform 1 from payment_events limit 1; ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('nadie lee payment_events desde el cliente', ok);
  perform pg_temp.back();
  perform pg_temp.as_user(tch);
  r := student_access(sCls); perform pg_temp.chk('el docente ve el acceso de su alumno', r ? 'allowed');
  begin perform student_access(sFam); ok := false; exception when others then ok := true; end;
  perform pg_temp.chk('el docente no ve el de un alumno ajeno', ok);
  perform pg_temp.back();

  -- 8. superadmin
  perform pg_temp.as_user(adm);
  l := admin_grant_license('family_premium', 'student', sFam, now() + interval '30 days', 'beca de prueba', 'grant');
  perform pg_temp.chk('el superadmin concede una licencia', l is not null);
  r := student_access(sFam); perform pg_temp.chk('la beca abre el acceso completo', r->'tiers' = '["free", "premium"]'::jsonb or (r->'tiers_any') ? 'premium', r->>'tiers');
  select count(*) into n from admin_audit where action = 'grant-license' and target = l::text; perform pg_temp.chk('queda registrada en la bitácora', n = 1);
  perform admin_set_enforcement(true);
  perform pg_temp.chk('el superadmin activa la aplicación', access_enforced());
  perform pg_temp.back();

  -- 9. guardia dentro de award_progress (la aplicación sigue activada por el paso anterior)
  begin
    select level, challenge into lv, ch from activities where tier = 'premium' order by level, challenge limit 1;
    perform pg_temp.chk('hay una actividad premium en el catálogo', lv is not null);
    begin perform award_progress(sCls, lv, ch, 3, 5); ok := false; exception when sqlstate '42501' then ok := true; end;
    perform pg_temp.chk('sin plan premium no se otorgan monedas en una actividad premium', ok);
    select count(*) into n from progress where student_id = sCls and level = lv and challenge = ch;
    perform pg_temp.chk('y no queda progreso escrito', n = 0, n::text);
    r := award_progress(sPrem, lv, ch, 3, 5);
    perform pg_temp.chk('con Premium sí se otorga (24/7)', (r->>'first')::boolean, r::text);
    begin perform award_progress(sArch, 1, 1, 3, 5); ok := false; exception when sqlstate '42501' then ok := true; end;
    perform pg_temp.chk('un perfil archivado no recibe recompensas', ok);
    update platform_settings set value = 'false'::jsonb where key = 'enforce_access';
  end;
  perform pg_temp.chk('con la aplicación apagada el guardia no estorba', (award_progress(sFam, lv, ch, 3, 5)->>'first')::boolean);

  select string_agg((case when r2.ok then 'OK    ' else 'FALLA ' end) || r2.name || coalesce(' [' || nullif(r2.info,'') || ']',''), E'\n' order by r2.ok, r2.name) into v_txt from t_res r2;
  raise exception E'RESULTADOS\n%', v_txt;
end $$;
