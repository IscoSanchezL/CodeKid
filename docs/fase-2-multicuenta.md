# CodeKid 2.0 · Fase 2 — Fundamentos multicuenta (estado)

**Aplicado en producción** (proyecto Supabase `fomdxwpxydxtqkbjtozl`): migraciones `0012`, `0013` y `0014`.
Copia previa de las tablas: esquema interno `backup_pre_phase2` (59 perfiles, 57 inscripciones, 17 progresos, 57 credenciales).
Reversión: `supabase/rollbacks/0013_tenancy_foundation.down.sql` (restaura `is_teacher_of`/`is_guardian_of` originales).

## Qué hay
- `accounts` (family · teacher · institution, con sedes por `parent_account_id`), `account_members` (owner/admin/guardian/teacher/billing),
  `account_students` (child/roster). Solo se leen por RLS; se escriben desde funciones o el servidor.
- Columnas nuevas (opcionales): `profiles.age_band/track/status`, `classrooms.account_id/grade/age_min/age_max/school_year/archived_at`,
  `classroom_members.status/enrolled_by/left_at`, `admin_audit.account_id/actor_role`.
- Funciones: `is_account_member`, `my_accounts`, `create_family`, `set_student_profile`, `unenroll_student` (desvincula **sin borrar** progreso),
  `archive_classroom`. `is_teacher_of`/`is_guardian_of` ahora incluyen las nuevas relaciones (misma firma: las políticas existentes siguen igual).
- Cada docente tiene una cuenta `teacher` (creada en la migración) y las clases nuevas la reciben solas (disparador `classrooms_account_guard`).

## Verificación
- Datos de estudiantes, progreso, monedas e inventario idénticos a la copia previa.
- `supabase/tests/fase2_aislamiento.sql`: 35 comprobaciones de aislamiento (docentes, familias, colegios, estudiantes, superadmin) — todas OK.
- Reasignar una clase (admin-api) mueve la clase a la cuenta del nuevo docente.

## Pendiente (no se hizo a propósito)
- Edge Function de **perfiles infantiles** y **acceso familiar**: requiere crear usuarios de Auth; no se puede probar desde el entorno de desarrollo
  (sin acceso de red a Supabase). Se escribe y prueba junto con la interfaz familiar de la Fase 3.
- Endurecer `class-access` (clave antes de listar alumnos; ignorar inscripciones `left`) y cambiar «borrar alumno/clase» por «desvincular/archivar» en la interfaz: Fase 3.
- Aún no hay interfaz para cuentas, familias ni instituciones.
