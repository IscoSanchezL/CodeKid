// Genera el SQL de siembra del catálogo (tracks, worlds, activities) a partir de src/catalog.
//   npx vite-node scripts/catalog/write.ts          -> escribe supabase/migrations/0015_catalog_and_tracks.sql
import { writeFileSync } from "node:fs";
import { allActivities, BASE_SKILL, type ActivityMeta } from "../../src/catalog/activities";
import { TRACK_IDS, TRACKS } from "../../src/catalog/tracks";
import { QUIZ_LEVELS } from "../../src/engine/quiz";

const q = (v: string) => `'${v.replace(/'/g, "''")}'`;

export function worldRows(acts: ActivityMeta[]) {
  const levels = [...new Set(acts.map((a) => a.level))].sort((a, b) => a - b);
  return levels.map((level) => {
    const mine = acts.filter((a) => a.level === level);
    const counts = new Map<string, number>();
    for (const a of mine) counts.set(a.track, (counts.get(a.track) ?? 0) + 1);
    const track = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const kind = level <= 10 ? "base" : level <= 20 ? "advanced" : "quiz";
    return { level, kind, skill: mine[0].skill, track, base: kind === "advanced" ? level - 10 : null };
  });
}

export function seedSql(): string {
  const acts = allActivities();
  const tracks = TRACK_IDS.map((id, i) => `  (${q(id)}, ${TRACKS[id].ageMin}, ${TRACKS[id].ageMax}, ${q(TRACKS[id].band)}, ${i + 1})`).join(",\n");
  const worlds = worldRows(acts)
    .map((w) => `  (${w.level}, ${q(w.kind)}, ${w.base ?? "null"}, ${q(w.skill)}, ${q(w.track)})`)
    .join(",\n");
  const rows = acts
    .map(
      (a) =>
        `  (${q(a.slug)}, ${a.level}, ${a.challenge}, ${q(a.type)}, ${q(a.track)}, array[${a.tracks.map(q).join(", ")}], ${a.difficulty}, ${a.minutes}, ${q(a.skill)}, ${q(a.tier)}, ${a.assignable}, ${a.hasAssessment}, ${a.retries})`,
    )
    .join(",\n");
  return `insert into public.tracks (id, age_min, age_max, age_band, sort) values\n${tracks}\non conflict (id) do nothing;\n\ninsert into public.worlds (level, kind, base_level, skill, primary_track) values\n${worlds}\non conflict (level) do nothing;\n\ninsert into public.activities (slug, level, challenge, type, track, tracks, difficulty, minutes, skill, tier, assignable, has_assessment, retries) values\n${rows}\non conflict (slug) do nothing;\n`;
}


const COLS = "slug, level, challenge, type, track, tracks, difficulty, minutes, skill, tier, assignable, has_assessment, retries";
const SET = "type = excluded.type, track = excluded.track, tracks = excluded.tracks, difficulty = excluded.difficulty, minutes = excluded.minutes, skill = excluded.skill, tier = excluded.tier";

/** Filas de `activities` como valores SQL (una por actividad). */
export const activityValues = (acts: ActivityMeta[]) =>
  acts
    .map(
      (a) =>
        `  (${q(a.slug)}, ${a.level}, ${a.challenge}, ${q(a.type)}, ${q(a.track)}, array[${a.tracks.map(q).join(", ")}], ${a.difficulty}, ${a.minutes}, ${q(a.skill)}, ${q(a.tier)}, ${a.assignable}, ${a.hasAssessment}, ${a.retries})`,
    )
    .join(",\n");

/** Migración 0019: pone al día la tabla `activities` con el catálogo actual (retos renovados por grado). Solo actualiza filas. */
export function refreshSql(acts: ActivityMeta[] = allActivities()): string {
  return `-- CodeKid · Retos renovados por grado (mundos 1, 3, 4, 5 y 23-24) y práctica de Creadores acotada a su edad.
-- SOLO ACTUALIZA filas de public.activities (nivel educativo, dificultad, duración). La genera scripts/catalog/seed.ts (refreshSql): no editar a mano.
-- Reversión: supabase/rollbacks/0019_catalog_refresh.down.sql

insert into public.activities (${COLS}) values
${activityValues(acts)}
on conflict (slug) do update set ${SET};
`;
}
export const REFRESH_FILE = "supabase/migrations/0019_catalog_refresh.sql";

const HEAD = `-- CodeKid 2.0 · Fase 4 · Catálogo de actividades y niveles educativos.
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

`;
const TAIL = `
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
`;

export const FILE = "supabase/migrations/0015_catalog_and_tracks.sql";
export const build = () => HEAD + seedSql() + TAIL;

void BASE_SKILL;
void QUIZ_LEVELS;
void writeFileSync;
