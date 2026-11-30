import { activitiesOfTrack, allActivities } from "@/catalog/activities";
import { isTrack } from "@/catalog/tracks";
import { CHALLENGES, getChallenge } from "@/engine/levels";
import { getQuiz } from "@/engine/quiz";
import {
  buildReport,
  type AttemptRow,
  type Challenge,
  type ClassSummary,
  type ProfileRow,
  type ProgressRow,
  type StudentReport,
} from "@/lib/report";
import { createClient } from "@/lib/supabase/client";

const robot: Challenge[] = CHALLENGES.map((c) => ({ level: c.level, challenge: c.challenge, title: c.title, par: c.par }));
const challengeOf = (a: { level: number; challenge: number }): Challenge => {
  const r = getChallenge(a.level, a.challenge);
  return r ? { level: r.level, challenge: r.challenge, title: r.title, par: r.par } : { level: a.level, challenge: a.challenge, title: getQuiz(a.level, a.challenge)?.title ?? "", par: 0 };
};
/** Todas las actividades (columnas del CSV). */
export const CATALOG: Challenge[] = allActivities().map(challengeOf);
/**
 * Actividades sobre las que se mide el avance de un estudiante: las de su nivel educativo; si aún no tiene nivel, los 100 retos
 * de robot de siempre (así los informes existentes no cambian).
 */
export const catalogFor = (track: string | null): Challenge[] => (isTrack(track) ? activitiesOfTrack(track).map(challengeOf) : robot);

export type ClassRow = { id: string; name: string; join_code: string };
export type MemberRow = { classroom_id: string; student_id: string };
export type PersonRow = ProfileRow & { display_name: string; age_band: string | null; track: string | null };
export type TeacherRaw = {
  classes: ClassRow[];
  members: MemberRow[];
  people: PersonRow[];
  progress: ProgressRow[];
  attempts: AttemptRow[];
};

export type ClassView = { cls: ClassRow; rows: StudentReport[]; summary: ClassSummary };
export type TeacherView = {
  classes: ClassView[];
  /** Todos los estudiantes (cada uno con su primera clase) para la lista general. */
  students: (StudentReport & { classId: string; className: string })[];
  totals: { classes: number; students: number; activeWeek: number; needHelp: number };
};

/** Une las filas leídas de la base en un informe por clase y uno general. Función pura (se prueba sin red). */
export function buildTeacherView(raw: TeacherRaw, now: Date = new Date()): TeacherView {
  const classes: ClassView[] = raw.classes.map((cls) => {
    const ids = new Set(raw.members.filter((m) => m.classroom_id === cls.id).map((m) => m.student_id));
    const people = raw.people.filter((p) => ids.has(p.id));
    // Cada estudiante se mide con el catálogo de su nivel; se agrupan para calcular cada grupo con su catálogo.
    const groups = new Map<string, PersonRow[]>();
    for (const p of people) {
      const k = isTrack(p.track) ? p.track : "";
      groups.set(k, [...(groups.get(k) ?? []), p]);
    }
    const rows: StudentReport[] = [];
    for (const [k, members] of groups) {
      const memberIds = new Set(members.map((m) => m.id));
      rows.push(
        ...buildReport(
          members.map((p) => ({ id: p.id, name: p.display_name })),
          raw.progress.filter((r) => memberIds.has(r.student_id)),
          raw.attempts.filter((a) => memberIds.has(a.student_id)),
          members,
          catalogFor(k || null),
          now,
        ).rows,
      );
    }
    rows.sort((a, b) => a.name.localeCompare(b.name, "es"));
    return { cls, rows, summary: summarizeRows(rows, now) };
  });
  const seen = new Set<string>();
  const students = classes.flatMap((c) =>
    c.rows.filter((r) => !seen.has(r.id) && (seen.add(r.id), true)).map((r) => ({ ...r, classId: c.cls.id, className: c.cls.name })),
  );
  return {
    classes,
    students,
    totals: {
      classes: classes.length,
      students: students.length,
      activeWeek: students.filter((s) => s.lastActivity && now.getTime() - s.lastActivity.getTime() <= 7 * 86_400_000).length,
      needHelp: students.filter((s) => s.help).length,
    },
  };
}

/** Resumen de un grupo a partir de sus filas (cada una con su propio catálogo). */
export function summarizeRows(rows: StudentReport[], now: Date): ClassSummary {
  const week = now.getTime() - 7 * 86_400_000;
  return {
    students: rows.length,
    totalStars: rows.reduce((n, r) => n + r.stars, 0),
    maxStars: rows.reduce((n, r) => n + r.maxStars, 0),
    avgPct: rows.length ? Math.round(rows.reduce((n, r) => n + r.pct, 0) / rows.length) : 0,
    activeWeek: rows.filter((r) => r.lastActivity && r.lastActivity.getTime() >= week).length,
    completedChallenges: rows.reduce((n, r) => n + r.completed, 0),
    needHelp: rows.filter((r) => r.help).length,
    notStarted: rows.filter((r) => !r.started).length,
  };
}

/** Lee (con las reglas de acceso de la base) las clases del docente y todo lo necesario para sus informes. */
export async function loadTeacherRaw(teacherId: string): Promise<TeacherRaw> {
  const supabase = createClient();
  const { data: cls, error } = await supabase
    .from("classrooms")
    .select("id, name, join_code")
    .eq("teacher_id", teacherId)
    .is("archived_at", null)
    .order("created_at", { ascending: false });
  if (error) throw error;
  const classes = (cls ?? []) as ClassRow[];
  if (!classes.length) return { classes, members: [], people: [], progress: [], attempts: [] };

  const { data: mem, error: e2 } = await supabase
    .from("classroom_members")
    .select("classroom_id, student_id")
    .in("classroom_id", classes.map((c) => c.id))
    .eq("status", "active");
  if (e2) throw e2;
  const members = (mem ?? []) as MemberRow[];
  const ids = [...new Set(members.map((m) => m.student_id))];
  if (!ids.length) return { classes, members, people: [], progress: [], attempts: [] };

  const [p, a, pr] = await Promise.all([
    supabase.from("progress").select("student_id, level, challenge, stars, attempts, best_blocks, completed_at").in("student_id", ids),
    supabase.from("challenge_attempts").select("student_id, level, challenge, failures, last_attempt_at").in("student_id", ids),
    supabase.from("profiles").select("id, display_name, coins, streak_days, last_play_date, age_band, track").in("id", ids),
  ]);
  if (p.error || a.error || pr.error) throw p.error ?? a.error ?? pr.error;
  return {
    classes,
    members,
    people: (pr.data ?? []) as PersonRow[],
    progress: (p.data ?? []) as ProgressRow[],
    attempts: (a.data ?? []) as AttemptRow[],
  };
}
