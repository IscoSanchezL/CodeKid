-- Revierte 0016 (aplicar DESPUÉS de revertir 0017). Borra planes, licencias, horarios y pagos preparados: hacer copia antes si ya hay datos.
drop function if exists public.admin_set_enforcement(boolean);
drop function if exists public.admin_grant_license(text, text, uuid, timestamptz, text, text, jsonb, uuid);
drop function if exists public.student_access(uuid);
drop function if exists public.activity_access(integer, integer);
drop function if exists public.my_access();
drop function if exists public.activity_access_for(uuid, integer, integer, timestamptz);
drop function if exists public.resolve_access(uuid, timestamptz);
drop function if exists public.access_enforced();
drop function if exists public.schedule_state(text, timestamptz);
drop table if exists public.coupons, public.payment_events, public.license_assignments, public.licenses, public.subscriptions,
  public.holidays, public.schedule_policies, public.platform_settings, public.plans cascade;
