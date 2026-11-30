import { createClient } from "@/lib/supabase/client";

/** Respuesta de `resolve_access`/`activity_access` (Fase 5). El servidor decide; el cliente solo lo muestra. */
export type Access = {
  allowed: boolean;
  reason: string;
  enforced: boolean;
  tiers?: string[];
  tier?: string;
  closes_at?: string | null;
  next_window_at?: string | null;
  expires_at?: string | null;
};

export type Denial = { kind: "outside_hours"; nextAt: Date | null } | { kind: "premium_required" };

/** Solo bloquea cuando el superadmin activó la aplicación y el motivo es de horario o plan; ante cualquier otra cosa deja pasar
 *  (el servidor vuelve a comprobar al guardar, así que fallar abierto en pantalla no regala monedas). */
export function denialOf(a: Access | null | undefined): Denial | null {
  if (!a || !a.enforced || a.allowed) return null;
  if (a.reason === "outside_hours") {
    const d = a.next_window_at ? new Date(a.next_window_at) : null;
    return { kind: "outside_hours", nextAt: d && !Number.isNaN(d.getTime()) ? d : null };
  }
  if (a.reason === "premium_required") return { kind: "premium_required" };
  return null;
}

/** Texto «miércoles 7:00 a. m.» en la hora de Colombia, que es la del horario gratuito. */
export function formatWindow(d: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: "long", hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" }).format(d);
}

export async function loadActivityAccess(level: number, challenge: number): Promise<Access | null> {
  try {
    const { data, error } = await createClient().rpc("activity_access", { p_level: level, p_challenge: challenge });
    return error ? null : ((data as Access | null) ?? null);
  } catch {
    return null;
  }
}

/** Acceso de un hijo (acudiente), de un alumno (docente) o propio. */
export async function loadStudentAccess(studentId: string): Promise<Access | null> {
  try {
    const { data, error } = await createClient().rpc("student_access", { p_student: studentId });
    return error ? null : ((data as Access | null) ?? null);
  } catch {
    return null;
  }
}
