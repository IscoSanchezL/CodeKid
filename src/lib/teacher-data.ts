import { CHALLENGES } from "@/engine/levels";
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

export const CATALOG: Challenge[] = CHALLENGES.map((c) => ({ level: c.level, challenge: c.challenge, title: c.title, par: c.par }));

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
    const { rows, summary } = buildReport(
      people.map((p) => ({ id: p.id, name: p.display_name })),
      raw.progress.filter((r) => ids.has(r.student_id)),
      raw.attempts.filter((a) => ids.has(a.student_id)),
      people,
      CATALOG,
      now,
    );
    rows.sort((a, b) => a.name.localeCompare(b.name, "es"));
    return { cls, rows, summary };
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
