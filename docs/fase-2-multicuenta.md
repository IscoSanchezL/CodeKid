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

# Fase 5 — Planes, licencias y horarios (estado)

- **Una sola fuente**: la función SQL `resolve_access(estudiante, momento)` decide acceso, contenido (gratis/premium), cierre y próxima apertura. El cliente solo muestra el resultado.
  Reglas: perfil no activo = negación dura; se unen todas las fuentes (licencias vigentes + base gratuita); `past_due` conserva 7 días de gracia; licencia vencida o suspendida se ignora.
- **Planes** (tabla `plans`, `features` JSON): Family Free, Family Premium, Teacher Free, Teacher Pro y School Standard. Los gratuitos usan la política `free_school_hours`:
  lunes a viernes, 07:00–16:00, America/Bogota, festivos cerrados (`holidays`, Colombia 2026-2028 calculados con la Ley Emiliani y la Pascua; **verificar cada año** con el calendario oficial).
  Cambiar el horario = editar la fila de `schedule_policies`; no hay horas escritas en el código.
- **Licencias** independientes de los pagos (`source`: subscription, grant, promo, convenio…) con asignación por estudiante, clase, alumnos de una cuenta o clases de una cuenta (`license_assignments`).
  Superadmin: `admin_grant_license(...)` y `admin_set_enforcement(bool)`, ambas en la bitácora.
- **Aplicación del acceso APAGADA** (`platform_settings.enforce_access = false`): hoy nada cambia para nadie. Con ella apagada `award_progress` no consulta nada.
  Al encenderla, `award_progress` rechaza (`ACCESS_DENIED:<motivo>`) fuera de horario o sin plan, y la interfaz muestra un aviso (`AccessGate`).
  La licencia de **continuidad** (School Standard hasta 2027-06-30) cubre las 3 clases existentes para que sigan sin horario ni límites.
- **Pagos**: solo están las tablas (`subscriptions`, `payment_events` con idempotencia por proveedor+evento, `coupons`). No hay pasarela, webhooks ni cobros: falta decidir proveedor.
  Los textos de conversión dicen «los pagos llegarán pronto».
- **Pruebas**: `supabase/tests/fase5_acceso.sql` (≈55 comprobaciones, todas OK en producción dentro de una transacción revertida) + `src/lib/access.test.ts`.
- **Antes de encender la aplicación**: (1) desplegar de nuevo `submit-result` y `submit-answer` (ya traducen `ACCESS_DENIED` a 403; sin eso devolverían 500 y el cliente reintentaría);
  (2) decidir y revisar con el cliente fines de semana/festivos y el límite de horas; (3) probar con cuentas reales; (4) activar con `select admin_set_enforcement(true)` como superadmin.
- Límites de plan (`limits`: hijos, clases, alumnos por clase) están definidos pero **aún no se hacen cumplir**.
- Rollbacks: `supabase/rollbacks/0017_…down.sql` y luego `0016_…down.sql`.
