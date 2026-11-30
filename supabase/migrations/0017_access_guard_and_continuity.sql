-- Fase 5: guardia de acceso dentro de award_progress + licencia de continuidad para las clases existentes.
-- Con platform_settings.enforce_access = false (estado actual) el guardia no hace nada.
create or replace function public.award_progress(p_student uuid, p_level integer, p_challenge integer, p_stars integer, p_blocks integer)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  prev record;
  was_first boolean;
  star_gain integer;
  earned integer := 0;
  bonus integer := 0;
  today date := (now() at time zone 'utc')::date;
  last_day date;
  streak integer;
  bal integer;
  v_acc jsonb;
begin
  if p_stars < 1 or p_stars > 3 then raise exception 'Estrellas no válidas' using errcode = '22023'; end if;

  if access_enforced() then
    v_acc := activity_access_for(p_student, p_level, p_challenge);
    if not coalesce((v_acc ->> 'allowed')::boolean, false) then
      raise exception 'ACCESS_DENIED:%', coalesce(v_acc ->> 'reason', 'unknown') using errcode = '42501';
    end if;
  end if;

  select * into prev from progress where student_id = p_student and level = p_level and challenge = p_challenge;
  was_first := not found;
  star_gain := greatest(p_stars - coalesce(prev.stars, 0), 0);
  earned := (case when was_first then 10 else 0 end) + star_gain * 5;

  insert into progress (student_id, level, challenge, stars, attempts, best_blocks, completed_at)
  values (p_student, p_level, p_challenge, p_stars, 1, p_blocks, now())
  on conflict (student_id, level, challenge) do update set
    stars = greatest(progress.stars, excluded.stars),
    attempts = progress.attempts + 1,
    best_blocks = least(coalesce(progress.best_blocks, excluded.best_blocks), excluded.best_blocks),
    completed_at = now();

  select last_play_date, streak_days into last_day, streak from profiles where id = p_student for update;
  if last_day is distinct from today then
    streak := case when last_day = today - 1 then coalesce(streak, 0) + 1 else 1 end;
    bonus := 5 + case when streak % 3 = 0 then 10 else 0 end;
    update profiles set last_play_date = today, streak_days = streak where id = p_student;
  end if;

  if earned > 0 then
    insert into coin_ledger (student_id, delta, reason) values (p_student, earned, 'reto:' || p_level || '-' || p_challenge);
  end if;
  if bonus > 0 then
    insert into coin_ledger (student_id, delta, reason) values (p_student, bonus, 'diario:racha ' || streak);
  end if;
  update profiles set coins = coins + earned + bonus where id = p_student returning coins into bal;

  return jsonb_build_object(
    'first', was_first, 'starsBefore', coalesce(prev.stars, 0), 'starsAfter', greatest(coalesce(prev.stars, 0), p_stars),
    'coins', earned, 'bonus', bonus, 'streak', coalesce(streak, 0), 'balance', bal
  );
end $$;

-- Continuidad: las clases existentes antes de los planes conservan acceso completo hasta mediados de 2027.
with lic as (
  insert into public.licenses (plan_code, source, valid_until, note)
  values ('school_standard', 'grant', '2027-06-30 23:59:59-05', 'Continuidad: clases existentes antes de activar los planes')
  returning id
)
insert into public.license_assignments (license_id, scope, target_id)
select lic.id, 'classroom', c.id from lic, public.classrooms c;
