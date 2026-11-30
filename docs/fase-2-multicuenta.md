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

---
# Fase 3 — Paneles docente y familiar (estado)

- **Edge Function `family-api`** (desplegada, v1, `verify_jwt` activo): crear/editar/archivar perfiles infantiles, PIN y sesión del hijo.
  La lógica (`handler.ts`) tiene 10 pruebas de autorización, límites (5 perfiles activos), PIN y bloqueo. La conexión a Supabase (`index.ts`)
  **no se ha ejecutado contra la base real** (el entorno de desarrollo no llega a Supabase): la primera prueba real es crear un hijo desde `/familia`.
- **`/familia`**: perfiles de hijos, nivel, progreso traducido a aprendizajes por mundo, PIN, archivar/reactivar y «Jugar» (sesión del niño en el dispositivo).
- **Espacio docente** (`/docente/*`): Inicio (resumen y quién necesita apoyo), Mis clases (el panel de siempre, intacto), Estudiantes, Informes (por habilidad, CSV, imprimir) y Configuración.
  Actividades, Asignaciones, Biblioteca y Recursos aparecen como «Pronto».
- Tras iniciar sesión: docente/admin → `/docente`, acudiente → `/familia`, estudiante → `/mapa`.
- Comprobado con una base simulada (Playwright) en escritorio y móvil; pruebas: 427 en verde.

---
# Fase 4 — Experiencia multinivel (estado)

- **Niveles educativos** (`src/catalog/tracks.ts`): Exploradores 7-8, Creadores 9-12, Innovadores 13-16. Cada uno tiene icono propio (lupa tecnológica, engranaje, chip) y color.
- **Catálogo**: `src/catalog/activities.ts` clasifica las 100 actividades de robot (nivel principal y de repaso, dificultad, minutos estimados, habilidad, plan gratuito/premium)
  y las 25 nuevas. La base tiene `tracks`, `worlds` y `activities` (migración 0015, aplicada y verificada: 125 actividades); una prueba comprueba que coinciden.
  Regenerar: `npx vite-node scripts/catalog/write.ts`.
- **Progreso**: `progress.activity_id` (se rellena solo con un disparador; las 17 filas existentes quedaron enlazadas y sin cambios). El límite de nivel pasó de 1-20 a 1-99.
- **Actividades nuevas (mundos 21-25, 25 retos)**: Patrones, Clasificar y Orientación (Exploradores), «¿Dónde termina?» con bloques (Creadores) y leyendo código (Innovadores).
  El servidor (`submit-answer`, desplegada) comprueba la respuesta, cuenta los fallos y decide las estrellas (3 a la primera, 2 con hasta dos fallos, 1 después).
- **Interfaz**: el mapa pide el nivel la primera vez (sugerido por la edad del perfil), muestra «Tu nivel» y las misiones propias del nivel; los mundos del camino del nivel llevan su icono.
  El panel familiar y los informes del docente miden con las actividades del nivel de cada estudiante (sin nivel: los 100 retos de siempre).
- Pendiente: mapas 3D propios por nivel (hoy un mismo archipiélago con «tu camino» marcado), más actividades para Creadores, rúbricas de evaluación, tiempo de trabajo real (`activity_attempts`).
