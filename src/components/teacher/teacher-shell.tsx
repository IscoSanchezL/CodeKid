"use client";

import { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  Home,
  Library,
  LogOut,
  School,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/i18n";

export type Teacher = { id: string; name: string; role: string };
const TeacherCtx = createContext<Teacher | null>(null);
export const useTeacher = () => {
  const c = useContext(TeacherCtx);
  if (!c) throw new Error("Falta el panel docente");
  return c;
};

const NAV: { href?: string; key: string; Icon: LucideIcon }[] = [
  { href: "/docente", key: "home", Icon: Home },
  { href: "/docente/clases", key: "classes", Icon: School },
  { href: "/docente/estudiantes", key: "students", Icon: Users },
  { key: "activities", Icon: ClipboardList },
  { key: "assignments", Icon: CalendarCheck },
  { key: "library", Icon: Library },
  { href: "/docente/informes", key: "reports", Icon: BarChart3 },
  { key: "resources", Icon: BookOpen },
  { href: "/docente/ajustes", key: "settings", Icon: Settings },
];

/** Estructura del espacio docente: menú lateral (arriba en móvil), sesión y control de acceso por rol. */
export function TeacherShell({ children }: { children: React.ReactNode }) {
  const t = useT();
  const router = useRouter();
  const path = usePathname();
  const [me, setMe] = useState<Teacher | null>(null);

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return router.replace("/login");
      const { data: p } = await supabase.from("profiles").select("role, display_name").eq("id", auth.user.id).maybeSingle();
      if (!p) return router.replace("/login");
      if (p.role === "guardian") return router.replace("/familia");
      if (p.role !== "teacher" && p.role !== "admin") return router.replace("/mapa");
      setMe({ id: auth.user.id, name: p.display_name as string, role: p.role as string });
    })();
  }, [router]);

  async function logout() {
    await createClient().auth.signOut();
    router.push("/");
    router.refresh();
  }

  if (!me) return <p className="py-20 text-center text-muted">{t("tp.loading")}</p>;

  return (
    <TeacherCtx.Provider value={me}>
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 pb-20 lg:flex-row lg:gap-8">
        <div className="lg:hidden print:hidden"><Logo href="/docente" /></div>
        <aside className="lg:sticky lg:top-4 lg:h-fit lg:w-60 lg:shrink-0 print:hidden">
          <div className="mb-3 hidden lg:block"><Logo href="/docente" /></div>
          <nav aria-label="Docente" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:flex-col lg:overflow-visible">
            {NAV.map(({ href, key, Icon }) => {
              const active = href ? (href === "/docente" ? path === href : path.startsWith(href)) : false;
              const cls = `flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 font-semibold transition-colors`;
              const body = (
                <>
                  <Icon aria-hidden className="h-5 w-5 shrink-0" strokeWidth={2.2} />
                  <span className="whitespace-nowrap">{t(`tp.nav.${key}`)}</span>
                  {!href && <span className="ml-auto hidden rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted lg:inline">{t("tp.soon")}</span>}
                </>
              );
              return href ? (
                <Link key={key} href={href} aria-current={active ? "page" : undefined} className={`${cls} ${active ? "bg-brand text-brand-fg" : "hover:bg-surface-2"}`}>
                  {body}
                </Link>
              ) : (
                <span key={key} aria-disabled="true" className={`${cls} cursor-not-allowed text-muted opacity-60`}>
                  {body}
                </span>
              );
            })}
          </nav>
          <div className="mt-4 hidden rounded-xl border border-border p-3 lg:block">
            <p className="truncate text-sm font-bold">{t("tp.hello", { name: me.name })}</p>
            <button type="button" onClick={logout} className="mt-2 flex items-center gap-2 text-sm font-semibold text-muted hover:text-fg">
              <LogOut aria-hidden className="h-4 w-4" />
              {t("tp.logout")}
            </button>
          </div>
        </aside>
        <main className="min-w-0 flex-1 py-2">{children}</main>
      </div>
    </TeacherCtx.Provider>
  );
}
