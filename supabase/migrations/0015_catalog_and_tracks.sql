-- CodeKid 2.0 · Fase 4 · Catálogo de actividades y niveles educativos.
-- SOLO AÑADE (tablas nuevas, una columna opcional en progress y un disparador) y relaja el límite de nivel de 1-20 a 1-99
-- para poder sumar mundos nuevos (21-25). La siembra la genera scripts/catalog/seed.ts desde src/catalog: no editar a mano.
-- Reversión: supabase/rollbacks/0015_catalog_and_tracks.down.sql

create table public.tracks (
  id text primary key check (id in ('explorers', 'creators', 'innovators')),
  age_min smallint not null,
  age_max smallint not null,
  age_band text not null check (age_band in ('7-8', '9-12', '13-16')),
  sort smallint not null default 0
);

create table public.worlds (
  level smallint primary key check (level between 1 and 99),
  kind text not null check (kind in ('base', 'advanced', 'quiz')),
  base_level smallint references public.worlds (level),
  skill text not null,
  primary_track text not null references public.tracks (id)
);

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  level smallint not null references public.worlds (level),
  challenge smallint not null check (challenge >= 1),
  type text not null check (type in ('robot_path', 'robot_code', 'pattern', 'classify', 'spatial', 'predict')),
  track text not null references public.tracks (id),
  tracks text[] not null,
  difficulty smallint not null check (difficulty between 1 and 5),
  minutes smallint not null check (minutes between 1 and 60),
  skill text not null,
  tier text not null check (tier in ('free', 'premium')),
  assignable boolean not null default true,
  has_assessment boolean not null default false,
  retries boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (level, challenge)
);
create index activities_track_idx on public.activities (track) where active;

alter table public.tracks enable row level security;
alter table public.worlds enable row level security;
alter table public.activities enable row level security;
create policy "catalogo: ver niveles" on public.tracks for select to authenticated using (true);
create policy "catalogo: ver mundos" on public.worlds for select to authenticated using (true);
create policy "catalogo: ver actividades" on public.activities for select to authenticated using (active);
revoke insert, update, delete on public.tracks, public.worlds, public.activities from anon, authenticated;
revoke all on public.tracks, public.worlds, public.activities from anon;

insert into public.tracks (id, age_min, age_max, age_band, sort) values
  ('explorers', 7, 8, '7-8', 1),
  ('creators', 9, 12, '9-12', 2),
  ('innovators', 13, 16, '13-16', 3)
on conflict (id) do nothing;

insert into public.worlds (level, kind, base_level, skill, primary_track) values
  (1, 'base', null, 'sequences', 'explorers'),
  (2, 'base', null, 'loops', 'creators'),
  (3, 'base', null, 'conditionals', 'creators'),
  (4, 'base', null, 'functions', 'creators'),
  (5, 'base', null, 'variables', 'creators'),
  (6, 'base', null, 'lists', 'innovators'),
  (7, 'base', null, 'logic', 'innovators'),
  (8, 'base', null, 'text_code', 'innovators'),
  (9, 'base', null, 'real_code', 'innovators'),
  (10, 'base', null, 'projects', 'innovators'),
  (11, 'advanced', 1, 'sequences', 'innovators'),
  (12, 'advanced', 2, 'loops', 'innovators'),
  (13, 'advanced', 3, 'conditionals', 'innovators'),
  (14, 'advanced', 4, 'functions', 'innovators'),
  (15, 'advanced', 5, 'variables', 'innovators'),
  (16, 'advanced', 6, 'lists', 'innovators'),
  (17, 'advanced', 7, 'logic', 'innovators'),
  (18, 'advanced', 8, 'text_code', 'innovators'),
  (19, 'advanced', 9, 'real_code', 'innovators'),
  (20, 'advanced', 10, 'projects', 'innovators'),
  (21, 'quiz', null, 'patterns', 'explorers'),
  (22, 'quiz', null, 'classification', 'explorers'),
  (23, 'quiz', null, 'spatial', 'explorers'),
  (24, 'quiz', null, 'prediction', 'creators'),
  (25, 'quiz', null, 'prediction', 'innovators')
on conflict (level) do nothing;

insert into public.activities (slug, level, challenge, type, track, tracks, difficulty, minutes, skill, tier, assignable, has_assessment, retries) values
  ('w01-c1', 1, 1, 'robot_path', 'explorers', array['explorers', 'creators'], 1, 4, 'sequences', 'free', true, false, true),
  ('w01-c2', 1, 2, 'robot_path', 'explorers', array['explorers', 'creators'], 1, 6, 'sequences', 'free', true, false, true),
  ('w01-c3', 1, 3, 'robot_path', 'explorers', array['explorers', 'creators'], 1, 6, 'sequences', 'free', true, false, true),
  ('w01-c4', 1, 4, 'robot_path', 'explorers', array['explorers', 'creators'], 2, 8, 'sequences', 'free', true, false, true),
  ('w01-c5', 1, 5, 'robot_path', 'explorers', array['explorers', 'creators'], 2, 9, 'sequences', 'free', true, false, true),
  ('w02-c1', 2, 1, 'robot_path', 'creators', array['creators', 'explorers', 'innovators'], 1, 4, 'loops', 'free', true, false, true),
  ('w02-c2', 2, 2, 'robot_path', 'creators', array['creators', 'explorers', 'innovators'], 1, 7, 'loops', 'free', true, false, true),
  ('w02-c3', 2, 3, 'robot_path', 'creators', array['creators', 'explorers', 'innovators'], 1, 6, 'loops', 'free', true, false, true),
  ('w02-c4', 2, 4, 'robot_path', 'creators', array['creators', 'explorers', 'innovators'], 2, 6, 'loops', 'free', true, false, true),
  ('w02-c5', 2, 5, 'robot_path', 'creators', array['creators', 'explorers', 'innovators'], 2, 7, 'loops', 'free', true, false, true),
  ('w03-c1', 3, 1, 'robot_path', 'creators', array['creators', 'innovators'], 2, 6, 'conditionals', 'free', true, false, true),
  ('w03-c2', 3, 2, 'robot_path', 'creators', array['creators', 'innovators'], 2, 6, 'conditionals', 'free', true, false, true),
  ('w03-c3', 3, 3, 'robot_path', 'creators', array['creators', 'innovators'], 2, 6, 'conditionals', 'free', true, false, true),
  ('w03-c4', 3, 4, 'robot_path', 'creators', array['creators', 'innovators'], 3, 7, 'conditionals', 'free', true, false, true),
  ('w03-c5', 3, 5, 'robot_path', 'creators', array['creators', 'innovators'], 3, 7, 'conditionals', 'free', true, false, true),
  ('w04-c1', 4, 1, 'robot_path', 'creators', array['creators', 'innovators'], 2, 9, 'functions', 'premium', true, false, true),
  ('w04-c2', 4, 2, 'robot_path', 'creators', array['creators', 'innovators'], 2, 9, 'functions', 'premium', true, false, true),
  ('w04-c3', 4, 3, 'robot_path', 'creators', array['creators', 'innovators'], 2, 10, 'functions', 'premium', true, false, true),
  ('w04-c4', 4, 4, 'robot_path', 'creators', array['creators', 'innovators'], 3, 10, 'functions', 'premium', true, false, true),
  ('w04-c5', 4, 5, 'robot_path', 'creators', array['creators', 'innovators'], 3, 11, 'functions', 'premium', true, false, true),
  ('w05-c1', 5, 1, 'robot_path', 'creators', array['creators', 'innovators'], 3, 7, 'variables', 'premium', true, false, true),
  ('w05-c2', 5, 2, 'robot_path', 'creators', array['creators', 'innovators'], 3, 7, 'variables', 'premium', true, false, true),
  ('w05-c3', 5, 3, 'robot_path', 'creators', array['creators', 'innovators'], 3, 7, 'variables', 'premium', true, false, true),
  ('w05-c4', 5, 4, 'robot_path', 'innovators', array['innovators', 'creators'], 4, 7, 'variables', 'premium', true, false, true),
  ('w05-c5', 5, 5, 'robot_path', 'innovators', array['innovators', 'creators'], 4, 7, 'variables', 'premium', true, false, true),
  ('w06-c1', 6, 1, 'robot_path', 'innovators', array['innovators', 'creators'], 3, 6, 'lists', 'premium', true, false, true),
  ('w06-c2', 6, 2, 'robot_path', 'innovators', array['innovators', 'creators'], 3, 6, 'lists', 'premium', true, false, true),
  ('w06-c3', 6, 3, 'robot_path', 'innovators', array['innovators', 'creators'], 3, 7, 'lists', 'premium', true, false, true),
  ('w06-c4', 6, 4, 'robot_path', 'innovators', array['innovators', 'creators'], 4, 7, 'lists', 'premium', true, false, true),
  ('w06-c5', 6, 5, 'robot_path', 'innovators', array['innovators', 'creators'], 4, 7, 'lists', 'premium', true, false, true),
  ('w07-c1', 7, 1, 'robot_path', 'innovators', array['innovators', 'creators'], 3, 5, 'logic', 'premium', true, false, true),
  ('w07-c2', 7, 2, 'robot_path', 'innovators', array['innovators', 'creators'], 3, 6, 'logic', 'premium', true, false, true),
  ('w07-c3', 7, 3, 'robot_path', 'innovators', array['innovators', 'creators'], 3, 6, 'logic', 'premium', true, false, true),
  ('w07-c4', 7, 4, 'robot_path', 'innovators', array['innovators', 'creators'], 4, 9, 'logic', 'premium', true, false, true),
  ('w07-c5', 7, 5, 'robot_path', 'innovators', array['innovators', 'creators'], 4, 9, 'logic', 'premium', true, false, true),
  ('w08-c1', 8, 1, 'robot_code', 'innovators', array['innovators'], 4, 7, 'text_code', 'premium', true, false, true),
  ('w08-c2', 8, 2, 'robot_code', 'innovators', array['innovators'], 4, 6, 'text_code', 'premium', true, false, true),
  ('w08-c3', 8, 3, 'robot_code', 'innovators', array['innovators'], 4, 7, 'text_code', 'premium', true, false, true),
  ('w08-c4', 8, 4, 'robot_code', 'innovators', array['innovators'], 5, 10, 'text_code', 'premium', true, false, true),
  ('w08-c5', 8, 5, 'robot_code', 'innovators', array['innovators'], 5, 7, 'text_code', 'premium', true, false, true),
  ('w09-c1', 9, 1, 'robot_code', 'innovators', array['innovators'], 4, 6, 'real_code', 'premium', true, false, true),
  ('w09-c2', 9, 2, 'robot_code', 'innovators', array['innovators'], 4, 7, 'real_code', 'premium', true, false, true),
  ('w09-c3', 9, 3, 'robot_code', 'innovators', array['innovators'], 4, 7, 'real_code', 'premium', true, false, true),
  ('w09-c4', 9, 4, 'robot_code', 'innovators', array['innovators'], 5, 9, 'real_code', 'premium', true, false, true),
  ('w09-c5', 9, 5, 'robot_code', 'innovators', array['innovators'], 5, 8, 'real_code', 'premium', true, false, true),
  ('w10-c1', 10, 1, 'robot_code', 'innovators', array['innovators', 'creators'], 5, 9, 'projects', 'premium', true, false, true),
  ('w10-c2', 10, 2, 'robot_code', 'innovators', array['innovators', 'creators'], 5, 8, 'projects', 'premium', true, false, true),
  ('w10-c3', 10, 3, 'robot_code', 'innovators', array['innovators', 'creators'], 5, 7, 'projects', 'premium', true, false, true),
  ('w10-c4', 10, 4, 'robot_code', 'innovators', array['innovators', 'creators'], 5, 8, 'projects', 'premium', true, false, true),
  ('w10-c5', 10, 5, 'robot_code', 'innovators', array['innovators', 'creators'], 5, 9, 'projects', 'premium', true, false, true),
  ('adv01-c1', 11, 1, 'robot_path', 'innovators', array['innovators', 'creators'], 2, 12, 'sequences', 'premium', true, false, true),
  ('adv01-c2', 11, 2, 'robot_path', 'innovators', array['innovators', 'creators'], 2, 15, 'sequences', 'premium', true, false, true),
  ('adv01-c3', 11, 3, 'robot_path', 'innovators', array['innovators', 'creators'], 2, 15, 'sequences', 'premium', true, false, true),
  ('adv01-c4', 11, 4, 'robot_path', 'innovators', array['innovators', 'creators'], 3, 15, 'sequences', 'premium', true, false, true),
  ('adv01-c5', 11, 5, 'robot_path', 'innovators', array['innovators', 'creators'], 3, 15, 'sequences', 'premium', true, false, true),
  ('adv02-c1', 12, 1, 'robot_path', 'innovators', array['innovators', 'creators'], 2, 10, 'loops', 'premium', true, false, true),
  ('adv02-c2', 12, 2, 'robot_path', 'innovators', array['innovators', 'creators'], 2, 7, 'loops', 'premium', true, false, true),
  ('adv02-c3', 12, 3, 'robot_path', 'innovators', array['innovators', 'creators'], 2, 7, 'loops', 'premium', true, false, true),
  ('adv02-c4', 12, 4, 'robot_path', 'innovators', array['innovators', 'creators'], 3, 12, 'loops', 'premium', true, false, true),
  ('adv02-c5', 12, 5, 'robot_path', 'innovators', array['innovators', 'creators'], 3, 10, 'loops', 'premium', true, false, true),
  ('adv03-c1', 13, 1, 'robot_path', 'innovators', array['innovators', 'creators'], 3, 7, 'conditionals', 'premium', true, false, true),
  ('adv03-c2', 13, 2, 'robot_path', 'innovators', array['innovators', 'creators'], 3, 7, 'conditionals', 'premium', true, false, true),
  ('adv03-c3', 13, 3, 'robot_path', 'innovators', array['innovators', 'creators'], 3, 9, 'conditionals', 'premium', true, false, true),
  ('adv03-c4', 13, 4, 'robot_path', 'innovators', array['innovators', 'creators'], 4, 10, 'conditionals', 'premium', true, false, true),
  ('adv03-c5', 13, 5, 'robot_path', 'innovators', array['innovators', 'creators'], 4, 10, 'conditionals', 'premium', true, false, true),
  ('adv04-c1', 14, 1, 'robot_path', 'innovators', array['innovators', 'creators'], 3, 10, 'functions', 'premium', true, false, true),
  ('adv04-c2', 14, 2, 'robot_path', 'innovators', array['innovators', 'creators'], 3, 11, 'functions', 'premium', true, false, true),
  ('adv04-c3', 14, 3, 'robot_path', 'innovators', array['innovators', 'creators'], 3, 11, 'functions', 'premium', true, false, true),
  ('adv04-c4', 14, 4, 'robot_path', 'innovators', array['innovators', 'creators'], 4, 12, 'functions', 'premium', true, false, true),
  ('adv04-c5', 14, 5, 'robot_path', 'innovators', array['innovators', 'creators'], 4, 12, 'functions', 'premium', true, false, true),
  ('adv05-c1', 15, 1, 'robot_path', 'innovators', array['innovators'], 4, 7, 'variables', 'premium', true, false, true),
  ('adv05-c2', 15, 2, 'robot_path', 'innovators', array['innovators'], 4, 7, 'variables', 'premium', true, false, true),
  ('adv05-c3', 15, 3, 'robot_path', 'innovators', array['innovators'], 4, 7, 'variables', 'premium', true, false, true),
  ('adv05-c4', 15, 4, 'robot_path', 'innovators', array['innovators'], 5, 9, 'variables', 'premium', true, false, true),
  ('adv05-c5', 15, 5, 'robot_path', 'innovators', array['innovators'], 5, 10, 'variables', 'premium', true, false, true),
  ('adv06-c1', 16, 1, 'robot_path', 'innovators', array['innovators'], 4, 7, 'lists', 'premium', true, false, true),
  ('adv06-c2', 16, 2, 'robot_path', 'innovators', array['innovators'], 4, 7, 'lists', 'premium', true, false, true),
  ('adv06-c3', 16, 3, 'robot_path', 'innovators', array['innovators'], 4, 8, 'lists', 'premium', true, false, true),
  ('adv06-c4', 16, 4, 'robot_path', 'innovators', array['innovators'], 5, 9, 'lists', 'premium', true, false, true),
  ('adv06-c5', 16, 5, 'robot_path', 'innovators', array['innovators'], 5, 8, 'lists', 'premium', true, false, true),
  ('adv07-c1', 17, 1, 'robot_path', 'innovators', array['innovators'], 4, 7, 'logic', 'premium', true, false, true),
  ('adv07-c2', 17, 2, 'robot_path', 'innovators', array['innovators'], 4, 7, 'logic', 'premium', true, false, true),
  ('adv07-c3', 17, 3, 'robot_path', 'innovators', array['innovators'], 4, 9, 'logic', 'premium', true, false, true),
  ('adv07-c4', 17, 4, 'robot_path', 'innovators', array['innovators'], 5, 9, 'logic', 'premium', true, false, true),
  ('adv07-c5', 17, 5, 'robot_path', 'innovators', array['innovators'], 5, 9, 'logic', 'premium', true, false, true),
  ('adv08-c1', 18, 1, 'robot_code', 'innovators', array['innovators'], 5, 7, 'text_code', 'premium', true, false, true),
  ('adv08-c2', 18, 2, 'robot_code', 'innovators', array['innovators'], 5, 7, 'text_code', 'premium', true, false, true),
  ('adv08-c3', 18, 3, 'robot_code', 'innovators', array['innovators'], 5, 9, 'text_code', 'premium', true, false, true),
  ('adv08-c4', 18, 4, 'robot_code', 'innovators', array['innovators'], 5, 9, 'text_code', 'premium', true, false, true),
  ('adv08-c5', 18, 5, 'robot_code', 'innovators', array['innovators'], 5, 8, 'text_code', 'premium', true, false, true),
  ('adv09-c1', 19, 1, 'robot_code', 'innovators', array['innovators'], 5, 7, 'real_code', 'premium', true, false, true),
  ('adv09-c2', 19, 2, 'robot_code', 'innovators', array['innovators'], 5, 7, 'real_code', 'premium', true, false, true),
  ('adv09-c3', 19, 3, 'robot_code', 'innovators', array['innovators'], 5, 9, 'real_code', 'premium', true, false, true),
  ('adv09-c4', 19, 4, 'robot_code', 'innovators', array['innovators'], 5, 8, 'real_code', 'premium', true, false, true),
  ('adv09-c5', 19, 5, 'robot_code', 'innovators', array['innovators'], 5, 8, 'real_code', 'premium', true, false, true),
  ('adv10-c1', 20, 1, 'robot_code', 'innovators', array['innovators'], 5, 9, 'projects', 'premium', true, false, true),
  ('adv10-c2', 20, 2, 'robot_code', 'innovators', array['innovators'], 5, 8, 'projects', 'premium', true, false, true),
  ('adv10-c3', 20, 3, 'robot_code', 'innovators', array['innovators'], 5, 9, 'projects', 'premium', true, false, true),
  ('adv10-c4', 20, 4, 'robot_code', 'innovators', array['innovators'], 5, 9, 'projects', 'premium', true, false, true),
  ('adv10-c5', 20, 5, 'robot_code', 'innovators', array['innovators'], 5, 9, 'projects', 'premium', true, false, true),
  ('q21-c1', 21, 1, 'pattern', 'explorers', array['explorers'], 1, 3, 'patterns', 'free', true, false, true),
  ('q21-c2', 21, 2, 'pattern', 'explorers', array['explorers'], 1, 3, 'patterns', 'free', true, false, true),
  ('q21-c3', 21, 3, 'pattern', 'explorers', array['explorers'], 1, 3, 'patterns', 'free', true, false, true),
  ('q21-c4', 21, 4, 'pattern', 'explorers', array['explorers'], 2, 3, 'patterns', 'free', true, false, true),
  ('q21-c5', 21, 5, 'pattern', 'explorers', array['explorers'], 2, 3, 'patterns', 'free', true, false, true),
  ('q22-c1', 22, 1, 'classify', 'explorers', array['explorers'], 1, 3, 'classification', 'free', true, false, true),
  ('q22-c2', 22, 2, 'classify', 'explorers', array['explorers'], 1, 3, 'classification', 'free', true, false, true),
  ('q22-c3', 22, 3, 'classify', 'explorers', array['explorers'], 1, 3, 'classification', 'free', true, false, true),
  ('q22-c4', 22, 4, 'classify', 'explorers', array['explorers'], 2, 3, 'classification', 'free', true, false, true),
  ('q22-c5', 22, 5, 'classify', 'explorers', array['explorers'], 2, 3, 'classification', 'free', true, false, true),
  ('q23-c1', 23, 1, 'spatial', 'explorers', array['explorers', 'creators'], 2, 3, 'spatial', 'free', true, false, true),
  ('q23-c2', 23, 2, 'spatial', 'explorers', array['explorers', 'creators'], 2, 3, 'spatial', 'free', true, false, true),
  ('q23-c3', 23, 3, 'spatial', 'explorers', array['explorers', 'creators'], 2, 3, 'spatial', 'free', true, false, true),
  ('q23-c4', 23, 4, 'spatial', 'explorers', array['explorers', 'creators'], 3, 4, 'spatial', 'free', true, false, true),
  ('q23-c5', 23, 5, 'spatial', 'explorers', array['explorers', 'creators'], 3, 4, 'spatial', 'free', true, false, true),
  ('q24-c1', 24, 1, 'predict', 'creators', array['creators', 'innovators'], 2, 5, 'prediction', 'free', true, false, true),
  ('q24-c2', 24, 2, 'predict', 'creators', array['creators', 'innovators'], 2, 5, 'prediction', 'free', true, false, true),
  ('q24-c3', 24, 3, 'predict', 'creators', array['creators', 'innovators'], 2, 5, 'prediction', 'free', true, false, true),
  ('q24-c4', 24, 4, 'predict', 'creators', array['creators', 'innovators'], 3, 6, 'prediction', 'free', true, false, true),
  ('q24-c5', 24, 5, 'predict', 'creators', array['creators', 'innovators'], 4, 7, 'prediction', 'free', true, false, true),
  ('q25-c1', 25, 1, 'predict', 'innovators', array['innovators'], 3, 6, 'prediction', 'premium', true, false, true),
  ('q25-c2', 25, 2, 'predict', 'innovators', array['innovators'], 3, 6, 'prediction', 'premium', true, false, true),
  ('q25-c3', 25, 3, 'predict', 'innovators', array['innovators'], 3, 6, 'prediction', 'premium', true, false, true),
  ('q25-c4', 25, 4, 'predict', 'innovators', array['innovators'], 4, 7, 'prediction', 'premium', true, false, true),
  ('q25-c5', 25, 5, 'predict', 'innovators', array['innovators'], 5, 8, 'prediction', 'premium', true, false, true)
on conflict (slug) do nothing;

-- Los nuevos mundos (21-25) necesitan niveles por encima de 20.
alter table public.progress drop constraint if exists progress_level_check;
alter table public.progress add constraint progress_level_check check (level between 1 and 99);
alter table public.challenge_attempts drop constraint if exists challenge_attempts_level_check;
alter table public.challenge_attempts add constraint challenge_attempts_level_check check (level between 1 and 99);

-- El progreso conoce su actividad (opcional: se rellena solo y también para las filas existentes).
alter table public.progress add column activity_id uuid references public.activities (id) on delete set null;
create index progress_activity_idx on public.progress (activity_id);
create or replace function public.progress_fill_activity() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select id into new.activity_id from activities where level = new.level and challenge = new.challenge;
  return new;
end $$;
revoke execute on function public.progress_fill_activity() from public, anon, authenticated;
create trigger progress_fill_activity before insert or update of level, challenge on public.progress
  for each row execute function public.progress_fill_activity();
update public.progress p set activity_id = a.id from public.activities a where a.level = p.level and a.challenge = p.challenge and p.activity_id is null;

-- log_attempt acepta los mundos nuevos.
create or replace function public.log_attempt(p_level integer, p_challenge integer)
returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or p_level not between 1 and 99 or p_challenge < 1 then return; end if;
  if not exists (select 1 from profiles where id = uid and role = 'student') then return; end if;
  insert into challenge_attempts (student_id, level, challenge, failures, last_attempt_at)
  values (uid, p_level, p_challenge, 1, now())
  on conflict (student_id, level, challenge) do update
    set failures = challenge_attempts.failures + 1, last_attempt_at = now();
end $$;
