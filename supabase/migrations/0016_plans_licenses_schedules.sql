-- CodeKid 2.0 · Fase 5 · Planes, licencias, horarios y derechos de acceso.
-- SOLO AÑADE tablas y funciones; la aplicación del acceso queda APAGADA (platform_settings.enforce_access = false), así que nada
-- cambia para los estudiantes actuales hasta que el superadmin la active. Se incluye una licencia de continuidad para las clases existentes.
-- Reversión: supabase/rollbacks/0016_plans_licenses_schedules.down.sql

-- ── Catálogo comercial (configurable: se añaden planes sin tocar código) ────────────────────────────────────────────
create table public.plans (
  code text primary key,
  audience text not null check (audience in ('family', 'teacher', 'school')),
  name text not null,
  features jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  sort smallint not null default 0
);

create table public.schedule_policies (
  code text primary key,
  name text not null,
  timezone text not null default 'America/Bogota',
  country text not null default 'CO',
  always_open boolean not null default false,
  -- [{ "days": [1,2,3,4,5], "from": "07:00", "to": "16:00" }]  (días ISO: 1 = lunes … 7 = domingo; «24:00» = medianoche)
  windows jsonb not null default '[]'::jsonb,
  holiday_mode text not null default 'closed' check (holiday_mode in ('closed', 'ignore'))
);

create table public.holidays (
  country text not null,
  day date not null,
  name text not null,
  primary key (country, day)
);

-- ── Suscripciones y licencias (la licencia es independiente del pago: becas, convenios y pruebas no pasan por una pasarela) ─
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  plan_code text not null references public.plans (code),
  status text not null check (status in ('trialing', 'active', 'past_due', 'paused', 'canceled', 'expired')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  trial_end timestamptz,
  cancel_at timestamptz,
  provider text,
  provider_customer_id text,
  provider_subscription_id text,
  created_at timestamptz not null default now()
);
create index subscriptions_account_idx on public.subscriptions (account_id);
create unique index subscriptions_provider_idx on public.subscriptions (provider, provider_subscription_id) where provider_subscription_id is not null;

create table public.licenses (
  id uuid primary key default gen_random_uuid(),
  owner_account_id uuid references public.accounts (id) on delete set null,
  subscription_id uuid references public.subscriptions (id) on delete set null,
  plan_code text not null references public.plans (code),
  source text not null check (source in ('subscription', 'grant', 'promo', 'trial', 'convenio')),
  status text not null default 'active' check (status in ('active', 'trialing', 'past_due', 'suspended', 'expired', 'canceled')),
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  max_students integer check (max_students is null or max_students >= 0),
  max_teachers integer check (max_teachers is null or max_teachers >= 0),
  max_classes integer check (max_classes is null or max_classes >= 0),
  overrides jsonb not null default '{}'::jsonb,
  note text not null default '',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint licenses_dates check (valid_until is null or valid_until > valid_from)
);
create index licenses_owner_idx on public.licenses (owner_account_id);

create table public.license_assignments (
  id uuid primary key default gen_random_uuid(),
  license_id uuid not null references public.licenses (id) on delete cascade,
  -- student: un estudiante · classroom: una clase · account_students: hijos o padrón de una cuenta · account_classes: todas las clases de una cuenta
  scope text not null check (scope in ('student', 'classroom', 'account_students', 'account_classes')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  unique (license_id, scope, target_id)
);
create index license_assignments_target_idx on public.license_assignments (scope, target_id);

-- ── Preparación de pagos (sin integración: solo el lugar donde llegarán los eventos verificados de la pasarela) ─────────
create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_event_id text not null,
  event_type text not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, provider_event_id)
);
create table public.coupons (
  code text primary key,
  plan_code text references public.plans (code),
  percent_off smallint check (percent_off between 1 and 100),
  valid_until timestamptz,
  max_redemptions integer,
  redeemed integer not null default 0,
  active boolean not null default true
);
create table public.platform_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.plans enable row level security;
alter table public.schedule_policies enable row level security;
alter table public.holidays enable row level security;
alter table public.subscriptions enable row level security;
alter table public.licenses enable row level security;
alter table public.license_assignments enable row level security;
alter table public.payment_events enable row level security;
alter table public.coupons enable row level security;
alter table public.platform_settings enable row level security;

create policy "planes: ver" on public.plans for select to authenticated using (active);
create policy "horarios: ver" on public.schedule_policies for select to authenticated using (true);
create policy "festivos: ver" on public.holidays for select to authenticated using (true);
create policy "ajustes: ver" on public.platform_settings for select to authenticated using (true);
create policy "suscripciones: ver las de mis cuentas" on public.subscriptions for select to authenticated
  using (public.is_account_member(account_id, array['owner', 'admin', 'billing']) or public.is_admin());
create policy "licencias: ver las de mis cuentas" on public.licenses for select to authenticated
  using ((owner_account_id is not null and public.is_account_member(owner_account_id, array['owner', 'admin', 'billing'])) or public.is_admin());
create policy "asignaciones: ver las de mis licencias" on public.license_assignments for select to authenticated
  using (exists (select 1 from public.licenses l where l.id = license_id
                 and ((l.owner_account_id is not null and public.is_account_member(l.owner_account_id, array['owner', 'admin', 'billing'])) or public.is_admin())));
-- payment_events y coupons: sin políticas (solo el servidor).
revoke insert, update, delete on public.plans, public.schedule_policies, public.holidays, public.subscriptions, public.licenses,
  public.license_assignments, public.payment_events, public.coupons, public.platform_settings from anon, authenticated;
revoke all on public.plans, public.schedule_policies, public.holidays, public.subscriptions, public.licenses, public.license_assignments,
  public.payment_events, public.coupons, public.platform_settings from anon;
revoke all on public.payment_events, public.coupons from authenticated;

-- ── Siembra: planes sin precio, horarios y festivos de Colombia (calculados con la Ley 51 de 1983; verificar cada año) ────
insert into public.plans (code, audience, name, features, sort) values
  ('family_free', 'family', 'Family Free', '{"tiers": ["free"], "schedule": "free_school_hours", "reports": "basic", "limits": {"children": 5}}', 1),
  ('family_premium', 'family', 'Family Premium', '{"tiers": ["free", "premium"], "schedule": "always", "reports": "extended", "limits": {"children": 3}}', 2),
  ('teacher_free', 'teacher', 'Teacher Free', '{"tiers": ["free"], "schedule": "free_school_hours", "reports": "basic", "limits": {"classes": 6, "students_per_class": 40}}', 3),
  ('teacher_pro', 'teacher', 'Teacher Pro', '{"tiers": ["free", "premium"], "schedule": "always", "reports": "advanced", "home_access": true}', 4),
  ('school_standard', 'school', 'School', '{"tiers": ["free", "premium"], "schedule": "always", "reports": "advanced", "home_access": true}', 5);

insert into public.schedule_policies (code, name, always_open, windows, holiday_mode) values
  ('always', 'Sin restricción (24/7)', true, '[]', 'ignore'),
  ('free_school_hours', 'Gratis: lunes a viernes de 7:00 a 16:00 (Colombia)', false, '[{"days": [1, 2, 3, 4, 5], "from": "07:00", "to": "16:00"}]', 'closed'),
  ('school_hours', 'Colegio: lunes a viernes de 6:00 a 18:00 (Colombia)', false, '[{"days": [1, 2, 3, 4, 5], "from": "06:00", "to": "18:00"}]', 'closed');

insert into public.holidays (country, day, name) values
  ('CO', '2026-01-01', 'Año Nuevo'),
  ('CO', '2026-01-12', 'Reyes Magos'),
  ('CO', '2026-03-23', 'San José'),
  ('CO', '2026-04-02', 'Jueves Santo'),
  ('CO', '2026-04-03', 'Viernes Santo'),
  ('CO', '2026-05-01', 'Día del Trabajo'),
  ('CO', '2026-05-18', 'Ascensión del Señor'),
  ('CO', '2026-06-08', 'Corpus Christi'),
  ('CO', '2026-06-15', 'Sagrado Corazón'),
  ('CO', '2026-06-29', 'San Pedro y San Pablo'),
  ('CO', '2026-07-20', 'Independencia de Colombia'),
  ('CO', '2026-08-07', 'Batalla de Boyacá'),
  ('CO', '2026-08-17', 'Asunción de la Virgen'),
  ('CO', '2026-10-12', 'Día de la Raza'),
  ('CO', '2026-11-02', 'Todos los Santos'),
  ('CO', '2026-11-16', 'Independencia de Cartagena'),
  ('CO', '2026-12-08', 'Inmaculada Concepción'),
  ('CO', '2026-12-25', 'Navidad'),
  ('CO', '2027-01-01', 'Año Nuevo'),
  ('CO', '2027-01-11', 'Reyes Magos'),
  ('CO', '2027-03-22', 'San José'),
  ('CO', '2027-03-25', 'Jueves Santo'),
  ('CO', '2027-03-26', 'Viernes Santo'),
  ('CO', '2027-05-01', 'Día del Trabajo'),
  ('CO', '2027-05-10', 'Ascensión del Señor'),
  ('CO', '2027-05-31', 'Corpus Christi'),
  ('CO', '2027-06-07', 'Sagrado Corazón'),
  ('CO', '2027-07-05', 'San Pedro y San Pablo'),
  ('CO', '2027-07-20', 'Independencia de Colombia'),
  ('CO', '2027-08-07', 'Batalla de Boyacá'),
  ('CO', '2027-08-16', 'Asunción de la Virgen'),
  ('CO', '2027-10-18', 'Día de la Raza'),
  ('CO', '2027-11-01', 'Todos los Santos'),
  ('CO', '2027-11-15', 'Independencia de Cartagena'),
  ('CO', '2027-12-08', 'Inmaculada Concepción'),
  ('CO', '2027-12-25', 'Navidad'),
  ('CO', '2028-01-01', 'Año Nuevo'),
  ('CO', '2028-01-10', 'Reyes Magos'),
  ('CO', '2028-03-20', 'San José'),
  ('CO', '2028-04-13', 'Jueves Santo'),
  ('CO', '2028-04-14', 'Viernes Santo'),
  ('CO', '2028-05-01', 'Día del Trabajo'),
  ('CO', '2028-05-29', 'Ascensión del Señor'),
  ('CO', '2028-06-19', 'Corpus Christi'),
  ('CO', '2028-06-26', 'Sagrado Corazón'),
  ('CO', '2028-07-03', 'San Pedro y San Pablo'),
  ('CO', '2028-07-20', 'Independencia de Colombia'),
  ('CO', '2028-08-07', 'Batalla de Boyacá'),
  ('CO', '2028-08-21', 'Asunción de la Virgen'),
  ('CO', '2028-10-16', 'Día de la Raza'),
  ('CO', '2028-11-06', 'Todos los Santos'),
  ('CO', '2028-11-13', 'Independencia de Cartagena'),
  ('CO', '2028-12-08', 'Inmaculada Concepción'),
  ('CO', '2028-12-25', 'Navidad')
on conflict do nothing;

insert into public.platform_settings (key, value) values ('enforce_access', 'false'::jsonb);

-- ── Horarios: una sola fuente de verdad ──────────────────────────────────────────────────────────────────────────────
-- Devuelve {open, closes_at, next_open} de una política en un instante.
create or replace function public.schedule_state(p_code text, p_at timestamptz default now())
returns jsonb language plpgsql stable set search_path = public as $$
declare
  pol schedule_policies%rowtype;
  d date; i integer; w jsonb; dow integer; s timestamptz; e timestamptz; local_day date;
  next_open timestamptz;
begin
  select * into pol from schedule_policies where code = p_code;
  if not found or pol.always_open then return jsonb_build_object('open', true, 'closes_at', null, 'next_open', null); end if;
  local_day := (p_at at time zone pol.timezone)::date;
  for i in 0..9 loop
    d := local_day + i;
    if pol.holiday_mode = 'closed' and exists (select 1 from holidays h where h.country = pol.country and h.day = d) then continue; end if;
    dow := extract(isodow from d)::int;
    for w in select * from jsonb_array_elements(pol.windows) loop
      if exists (select 1 from jsonb_array_elements_text(w -> 'days') x where x::int = dow) then
        s := (d + (w ->> 'from')::time) at time zone pol.timezone;
        e := case when w ->> 'to' = '24:00' then (d + 1)::timestamp at time zone pol.timezone else (d + (w ->> 'to')::time) at time zone pol.timezone end;
        if p_at >= s and p_at < e then return jsonb_build_object('open', true, 'closes_at', e, 'next_open', null); end if;
        if s > p_at and (next_open is null or s < next_open) then next_open := s; end if;
      end if;
    end loop;
    if next_open is not null then exit; end if;
  end loop;
  return jsonb_build_object('open', false, 'closes_at', null, 'next_open', next_open);
end $$;

create or replace function public.access_enforced() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (value)::text = 'true' from platform_settings where key = 'enforce_access'), false);
$$;

-- ── Resolvedor central de derechos de acceso ────────────────────────────────────────────────────────────────────────
-- Reglas: (0) un perfil no activo no entra; (1) se recogen las licencias vigentes que cubren al estudiante y las bases gratuitas
-- que le corresponden; (2) cada fuente aplica su horario; (3) se fusiona por unión: entra si ALGUNA fuente está abierta ahora, con los
-- niveles de contenido de las fuentes abiertas. Una licencia en mora (past_due) sigue 7 días. Nunca se pierde historial.
create or replace function public.resolve_access(p_student uuid, p_at timestamptz default now())
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  st text; r record; feats jsonb; sched jsonb; src jsonb := '[]'::jsonb;
  tiers_open text[] := '{}'; tiers_any text[] := '{}'; any_open boolean := false; next_win timestamptz; closes timestamptz; expiry timestamptz;
  has_family boolean; has_class boolean; t text; base_code text;
begin
  select status into st from profiles where id = p_student and role = 'student';
  if not found then return jsonb_build_object('allowed', false, 'reason', 'not_student', 'tiers', '[]'::jsonb, 'sources', '[]'::jsonb, 'enforced', access_enforced()); end if;
  if st <> 'active' then return jsonb_build_object('allowed', false, 'reason', 'profile_' || st, 'tiers', '[]'::jsonb, 'sources', '[]'::jsonb, 'enforced', access_enforced()); end if;

  -- licencias vigentes que lo cubren
  for r in
    select l.id, l.plan_code, l.status, l.valid_until, p.name as plan_name, p.features || coalesce(l.overrides, '{}'::jsonb) as feats
    from licenses l join plans p on p.code = l.plan_code
    where l.status in ('active', 'trialing', 'past_due')
      and l.valid_from <= p_at
      and (l.valid_until is null or p_at < l.valid_until + (case when l.status = 'past_due' then interval '7 days' else interval '0 days' end))
      and exists (
        select 1 from license_assignments a where a.license_id = l.id and (
          (a.scope = 'student' and a.target_id = p_student)
          or (a.scope = 'classroom' and exists (select 1 from classroom_members m where m.classroom_id = a.target_id and m.student_id = p_student and m.status = 'active'))
          or (a.scope = 'account_students' and exists (select 1 from account_students s where s.account_id = a.target_id and s.student_id = p_student and s.status = 'active'))
          or (a.scope = 'account_classes' and exists (select 1 from classroom_members m join classrooms c on c.id = m.classroom_id
                                                      where c.account_id = a.target_id and m.student_id = p_student and m.status = 'active' and c.archived_at is null))))
  loop
    sched := schedule_state(coalesce(r.feats ->> 'schedule', 'always'), p_at);
    src := src || jsonb_build_array(jsonb_build_object('kind', 'license', 'license_id', r.id, 'plan', r.plan_code, 'name', r.plan_name, 'status', r.status,
             'open', (sched ->> 'open')::boolean, 'tiers', r.feats -> 'tiers', 'valid_until', r.valid_until, 'closes_at', sched -> 'closes_at', 'next_open', sched -> 'next_open'));
  end loop;

  -- bases gratuitas según el contexto
  select exists (select 1 from account_students where student_id = p_student and relation = 'child' and status = 'active') into has_family;
  select exists (select 1 from classroom_members m join classrooms c on c.id = m.classroom_id where m.student_id = p_student and m.status = 'active' and c.archived_at is null) into has_class;
  for base_code in select unnest(
      array[]::text[] || (case when has_class then array['teacher_free'] else array[]::text[] end) || (case when has_family or not has_class then array['family_free'] else array[]::text[] end)) loop
    select p.name, p.features into r from plans p where p.code = base_code;
    sched := schedule_state(coalesce(r.features ->> 'schedule', 'always'), p_at);
    src := src || jsonb_build_array(jsonb_build_object('kind', 'baseline', 'plan', base_code, 'name', r.name, 'status', 'active',
             'open', (sched ->> 'open')::boolean, 'tiers', r.features -> 'tiers', 'closes_at', sched -> 'closes_at', 'next_open', sched -> 'next_open'));
  end loop;

  -- fusión: unión de niveles; abierto si alguna fuente lo está
  for r in select * from jsonb_array_elements(src) as e(v) loop
    for t in select jsonb_array_elements_text(r.v -> 'tiers') loop
      tiers_any := array_append(tiers_any, t);
      if (r.v ->> 'open')::boolean then tiers_open := array_append(tiers_open, t); end if;
    end loop;
    if (r.v ->> 'open')::boolean then
      any_open := true;
      if closes is null or (r.v ->> 'closes_at') is not null and (r.v ->> 'closes_at')::timestamptz > closes then closes := (r.v ->> 'closes_at')::timestamptz; end if;
    elsif (r.v ->> 'next_open') is not null then
      if next_win is null or (r.v ->> 'next_open')::timestamptz < next_win then next_win := (r.v ->> 'next_open')::timestamptz; end if;
    end if;
    if r.v ->> 'kind' = 'license' and (r.v ->> 'valid_until') is not null and (expiry is null or (r.v ->> 'valid_until')::timestamptz < expiry) then expiry := (r.v ->> 'valid_until')::timestamptz; end if;
  end loop;

  return jsonb_build_object(
    'allowed', any_open,
    'reason', case when any_open then 'ok' else 'outside_hours' end,
    'tiers', to_jsonb(array(select distinct x from unnest(tiers_open) x order by x)),
    'tiers_any', to_jsonb(array(select distinct x from unnest(tiers_any) x order by x)),
    'closes_at', case when any_open then closes end,
    'next_window_at', case when any_open then null else next_win end,
    'expires_at', expiry,
    'sources', src,
    'enforced', access_enforced());
end $$;

-- ¿Puede este estudiante hacer esta actividad ahora? (el nivel gratuito/premium viene del catálogo)
create or replace function public.activity_access_for(p_student uuid, p_level integer, p_challenge integer, p_at timestamptz default now())
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare acc jsonb; tier text;
begin
  select a.tier into tier from activities a where a.level = p_level and a.challenge = p_challenge and a.active;
  if tier is null then return jsonb_build_object('allowed', false, 'reason', 'unknown_activity', 'enforced', access_enforced()); end if;
  acc := resolve_access(p_student, p_at);
  if (acc ->> 'reason') in ('not_student') or (acc ->> 'reason') like 'profile_%' then return acc || jsonb_build_object('tier', tier); end if;
  if (acc -> 'tiers') ? tier then return acc || jsonb_build_object('allowed', true, 'reason', 'ok', 'tier', tier); end if;
  return acc || jsonb_build_object('allowed', false, 'tier', tier,
    'reason', case when (acc -> 'tiers_any') ? tier then 'outside_hours' else 'premium_required' end);
end $$;

-- ── Funciones para el cliente (cada una comprueba permisos) ─────────────────────────────────────────────────────────
create or replace function public.my_access() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Inicia sesión' using errcode = '28000'; end if;
  return resolve_access(auth.uid());
end $$;

create or replace function public.activity_access(p_level integer, p_challenge integer) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Inicia sesión' using errcode = '28000'; end if;
  return activity_access_for(auth.uid(), p_level, p_challenge);
end $$;

-- Un acudiente, su docente o el superadmin consultan el acceso de un estudiante.
create or replace function public.student_access(p_student uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Inicia sesión' using errcode = '28000'; end if;
  if not (p_student = auth.uid() or is_guardian_of(p_student) or is_teacher_of(p_student) or is_admin()) then
    raise exception 'No tienes permiso sobre este estudiante' using errcode = '42501';
  end if;
  return resolve_access(p_student);
end $$;

-- Superadmin: conceder una licencia (beca, convenio, prueba, continuidad) y activar o apagar la aplicación del acceso.
create or replace function public.admin_grant_license(p_plan text, p_scope text, p_target uuid, p_valid_until timestamptz default null,
  p_note text default '', p_source text default 'grant', p_overrides jsonb default '{}'::jsonb, p_owner uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare lid uuid; nm text;
begin
  if not is_admin() then raise exception 'Solo el superadministrador' using errcode = '42501'; end if;
  if not exists (select 1 from plans where code = p_plan) then raise exception 'Plan no válido' using errcode = '22023'; end if;
  insert into licenses (owner_account_id, plan_code, source, valid_until, overrides, note, created_by)
  values (p_owner, p_plan, p_source, p_valid_until, coalesce(p_overrides, '{}'::jsonb), coalesce(p_note, ''), auth.uid()) returning id into lid;
  insert into license_assignments (license_id, scope, target_id) values (lid, p_scope, p_target);
  select display_name into nm from profiles where id = auth.uid();
  insert into admin_audit (actor_id, actor_name, action, target, detail, actor_role)
  values (auth.uid(), coalesce(nm, ''), 'grant-license', lid::text, p_plan || ' → ' || p_scope || ':' || p_target, 'admin');
  return lid;
end $$;

create or replace function public.admin_set_enforcement(p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  if not is_admin() then raise exception 'Solo el superadministrador' using errcode = '42501'; end if;
  update platform_settings set value = to_jsonb(p_on), updated_at = now() where key = 'enforce_access';
  select display_name into nm from profiles where id = auth.uid();
  insert into admin_audit (actor_id, actor_name, action, target, detail, actor_role)
  values (auth.uid(), coalesce(nm, ''), 'set-enforcement', 'enforce_access', p_on::text, 'admin');
end $$;

revoke execute on function public.schedule_state(text, timestamptz) from public, anon, authenticated;
revoke execute on function public.access_enforced() from public, anon;
revoke execute on function public.resolve_access(uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.activity_access_for(uuid, integer, integer, timestamptz) from public, anon, authenticated;
revoke execute on function public.my_access() from public, anon;
revoke execute on function public.activity_access(integer, integer) from public, anon;
revoke execute on function public.student_access(uuid) from public, anon;
revoke execute on function public.admin_grant_license(text, text, uuid, timestamptz, text, text, jsonb, uuid) from public, anon;
revoke execute on function public.admin_set_enforcement(boolean) from public, anon;
grant execute on function public.access_enforced() to authenticated;
grant execute on function public.my_access() to authenticated;
grant execute on function public.activity_access(integer, integer) to authenticated;
grant execute on function public.student_access(uuid) to authenticated;
grant execute on function public.admin_grant_license(text, text, uuid, timestamptz, text, text, jsonb, uuid) to authenticated;
grant execute on function public.admin_set_enforcement(boolean) to authenticated;
grant execute on function public.resolve_access(uuid, timestamptz) to service_role;
grant execute on function public.activity_access_for(uuid, integer, integer, timestamptz) to service_role;
grant execute on function public.schedule_state(text, timestamptz) to service_role;
