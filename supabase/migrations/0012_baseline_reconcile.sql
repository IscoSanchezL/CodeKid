-- Línea base: reconcilia el repositorio con la base real (Fase 2 · M0). Es IDEMPOTENTE: en la base de producción no cambia nada.
--  · admin_audit se creó en producción con una migración que no estaba en el repositorio.
--  · kody_projects se creó (migración «kody_projects») y después se eliminó fuera de las migraciones; ningún código la usa.

create table if not exists public.admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  actor_name text not null default '',
  action text not null,
  target text not null default '',
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_created_idx on public.admin_audit (created_at desc);
alter table public.admin_audit enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'admin_audit' and policyname = 'auditoria: solo admin lee') then
    create policy "auditoria: solo admin lee" on public.admin_audit for select using (public.is_admin());
  end if;
end $$;
revoke insert, update, delete on public.admin_audit from anon, authenticated;

-- (La tabla kody_projects ya no existe en producción; no se vuelve a crear ni se borra nada aquí.)
