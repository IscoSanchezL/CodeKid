"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, BarChart3, Download, Plus, Printer, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FuzzyAvatar } from "@/components/game/fuzzy-avatar";
import { activityLabel, toCsv, type StudentReport } from "@/lib/report";
import { BASE_WORLDS } from "@/lib/skills";
import { QUIZ_LEVELS } from "@/engine/quiz";
import { buildTeacherView, CATALOG, loadTeacherRaw, type TeacherView } from "@/lib/teacher-data";
import { createClient } from "@/lib/supabase/client";
import { levelTitle, TX, useLang, useT } from "@/i18n";
import { LEVELS } from "@/lib/levels";
import { useTeacher } from "./teacher-shell";

/** Carga y calcula, una vez, todo lo que muestran Inicio, Estudiantes e Informes. */
function useTeacherView() {
  const me = useTeacher();
  const [view, setView] = useState<TeacherView | null>(null);
  const [error, setError] = useState(false);
  const load = useCallback(async () => {
    try {
      setView(buildTeacherView(await loadTeacherRaw(me.id)));
      setError(false);
    } catch {
      setError(true);
    }
  }, [me.id]);
  useEffect(() => {
    void load();
  }, [load]);
  return { view, error, reload: load };
}

function Loading({ error, onRetry }: { error: boolean; onRetry: () => void }) {
  const t = useT();
  return error ? (
    <Card className="text-center">
      <p className="font-semibold text-danger">{t("tp.error")}</p>
      <Button className="mt-3" variant="outline" size="sm" onClick={onRetry}>OK</Button>
    </Card>
  ) : (
    <p className="py-10 text-center text-muted">{t("tp.loading")}</p>
  );
}

function Kpi({ label, value, tone = "", unit = "" }: { label: string; value: number; tone?: string; unit?: string }) {
  return (
    <Card className="p-4">
      <p className={`text-3xl font-extrabold tabular-nums ${tone}`}>{value}{unit}</p>
      <p className="text-sm font-semibold text-muted">{label}</p>
    </Card>
  );
}

function Bar({ pct }: { pct: number }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-gradient-to-r from-[#22d3ee] to-[#2874ed]" style={{ width: `${pct}%` }} />
    </div>
  );
}

/* ── Inicio ───────────────────────────────────────────────────────────────────────────── */
export function TeacherHome() {
  const t = useT();
  const me = useTeacher();
  const { view, error, reload } = useTeacherView();
  if (!view) return <Loading error={error} onRetry={reload} />;
  const help = view.students.filter((s) => s.help);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-extrabold">{t("tp.hello", { name: me.name })}</h1>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label={t("tp.kpi.classes")} value={view.totals.classes} />
        <Kpi label={t("tp.kpi.students")} value={view.totals.students} />
        <Kpi label={t("tp.kpi.active")} value={view.totals.activeWeek} tone="text-success" />
        <Kpi label={t("tp.kpi.help")} value={view.totals.needHelp} tone={view.totals.needHelp ? "text-warn" : ""} />
      </div>

      <section aria-labelledby="tp-help">
        <h2 id="tp-help" className="mb-3 flex items-center gap-2 text-xl font-extrabold">
          <AlertTriangle aria-hidden className="h-5 w-5 text-warn" />
          {t("tp.needHelp")}
        </h2>
        {help.length === 0 ? (
          <Card className="text-muted">{t("tp.allGood")}</Card>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {help.map((s) => (
              <li key={s.id}>
                <Card className="flex items-center gap-3 p-3">
                  <FuzzyAvatar id={s.id} size={40} />
                  <div className="min-w-0">
                    <p className="truncate font-bold">{s.name} <span className="font-normal text-muted">· {s.className}</span></p>
                    <p className="text-sm text-muted"><TX text={s.help ?? ""} /></p>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="tp-classes">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="tp-classes" className="text-xl font-extrabold">{t("tp.myClasses")}</h2>
          <Link href="/docente/clases" className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-sm font-bold text-brand-fg">
            <Plus aria-hidden className="h-4 w-4" />
            {t("tp.createClass")}
          </Link>
        </div>
        {view.classes.length === 0 ? (
          <Card className="text-center text-muted">{t("tp.noClasses")}</Card>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {view.classes.map(({ cls, summary }) => (
              <li key={cls.id}>
                <Card className="flex flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-extrabold">{cls.name}</h3>
                      <p className="text-sm text-muted">{t("tp.studentsN", { n: summary.students })} · {t("tp.code")} <span className="font-mono font-bold text-fg">{cls.join_code}</span></p>
                    </div>
                    <Link href="/docente/clases" className="rounded-lg border border-border px-3 py-1.5 text-sm font-bold hover:bg-surface-2">{t("tp.manage")}</Link>
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-xs font-semibold text-muted">
                      <span>{t("tp.avg")}</span>
                      <span>{summary.avgPct}%</span>
                    </div>
                    <Bar pct={summary.avgPct} />
                  </div>
                  <p className="text-xs text-muted">
                    {t("tp.kpi.active")}: {summary.activeWeek} · {t("tp.kpi.help")}: {summary.needHelp}
                  </p>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ── Estudiantes ─────────────────────────────────────────────────────────────────────── */
export function TeacherStudents() {
  const t = useT();
  const lang = useLang();
  const { view, error, reload } = useTeacherView();
  const [q, setQ] = useState("");
  const [onlyHelp, setOnlyHelp] = useState(false);
  const now = useMemo(() => new Date(), []);

  if (!view) return <Loading error={error} onRetry={reload} />;
  const list = view.students.filter(
    (s) => (!onlyHelp || s.help) && s.name.toLowerCase().includes(q.trim().toLowerCase()),
  );
  const status = (s: StudentReport) => (s.help ? "help" : s.started ? "ok" : "new");

  return (
    <div className="flex flex-col gap-4">
      <h1 className="flex items-center gap-2 text-3xl font-extrabold"><Users aria-hidden className="h-7 w-7" />{t("tp.students.title")}</h1>
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-[14rem] flex-1">
          <span className="sr-only">{t("tp.students.search")}</span>
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("tp.students.search")}
            className="field min-h-[44px] w-full rounded-xl border border-border bg-surface py-2 pl-9 pr-3"
          />
        </label>
        <label className="flex min-h-[44px] cursor-pointer items-center gap-2 font-semibold">
          <input type="checkbox" checked={onlyHelp} onChange={(e) => setOnlyHelp(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--brand))]" />
          {t("tp.students.onlyHelp")}
        </label>
      </div>

      {list.length === 0 ? (
        <Card className="text-center text-muted">{t("tp.students.empty")}</Card>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[40rem] text-left">
            <thead className="border-b border-border text-sm text-muted">
              <tr>
                <th className="p-3">{t("tp.col.student")}</th>
                <th className="p-3">{t("tp.col.class")}</th>
                <th className="p-3">{t("tp.col.stars")}</th>
                <th className="p-3">{t("tp.col.progress")}</th>
                <th className="p-3">{t("tp.col.last")}</th>
                <th className="p-3">{t("tp.col.status")}</th>
              </tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id} className="border-b border-border last:border-0">
                  <td className="p-3">
                    <span className="flex items-center gap-2 font-bold"><FuzzyAvatar id={s.id} size={32} />{s.name}</span>
                  </td>
                  <td className="p-3 text-muted">{s.className}</td>
                  <td className="p-3 tabular-nums">{s.stars}/{s.maxStars}</td>
                  <td className="w-40 p-3"><Bar pct={s.pct} /></td>
                  <td className="p-3 text-sm text-muted">{activityLabel(s.lastActivity, now, lang)}</td>
                  <td className="p-3 text-sm font-semibold">
                    {status(s) === "help" ? <span className="text-warn"><TX text={s.help ?? ""} /></span> : status(s) === "ok" ? <span className="text-success">{t("tp.status.ok")}</span> : <span className="text-muted">{t("tp.status.notStarted")}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

/* ── Informes ────────────────────────────────────────────────────────────────────────── */
export function TeacherReports() {
  const t = useT();
  const lang = useLang();
  const { view, error, reload } = useTeacherView();
  const [sel, setSel] = useState<string | null>(null);
  const now = useMemo(() => new Date(), []);
  if (!view) return <Loading error={error} onRetry={reload} />;
  const current = view.classes.find((c) => c.cls.id === (sel ?? view.classes[0]?.cls.id)) ?? null;

  const skills = current
    ? [...BASE_WORLDS, ...QUIZ_LEVELS]
        .map((w) => {
          const cells = CATALOG.filter((c) => c.level === w);
          // solo cuentan los estudiantes para los que ese mundo forma parte de su nivel
          const who = current.rows.filter((r) => cells.some((c) => r.cells[`${c.level}-${c.challenge}`]));
          const max = cells.length * 3 * who.length;
          let stars = 0;
          let mastered = 0;
          for (const r of who) {
            const mine = cells.reduce((n, c) => n + (r.cells[`${c.level}-${c.challenge}`]?.stars ?? 0), 0);
            stars += mine;
            if (mine >= Math.min(11, cells.length * 3)) mastered++;
          }
          return { w, pct: max ? Math.round((stars / max) * 100) : 0, mastered, count: who.length };
        })
        .filter((s) => s.count > 0)
    : [];

  function exportCsv() {
    if (!current) return;
    const blob = new Blob(["﻿" + toCsv(current.rows, CATALOG, now, lang)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `informe-${current.cls.name.replace(/[^\w-]+/g, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="flex flex-col gap-5">
      <h1 className="flex items-center gap-2 text-3xl font-extrabold"><BarChart3 aria-hidden className="h-7 w-7" />{t("tp.reports.title")}</h1>
      {!current ? (
        <Card className="text-center text-muted">{t("tp.reports.noClass")}</Card>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3 print:hidden">
            <label className="flex flex-col gap-1 font-bold">
              {t("tp.reports.class")}
              <select value={current.cls.id} onChange={(e) => setSel(e.target.value)} className="field min-h-[44px] rounded-xl border border-border bg-surface px-3 font-semibold">
                {view.classes.map((c) => (
                  <option key={c.cls.id} value={c.cls.id}>{c.cls.name}</option>
                ))}
              </select>
            </label>
            <Button variant="outline" onClick={exportCsv}><Download aria-hidden className="mr-1.5 h-4 w-4" />{t("tp.reports.csv")}</Button>
            <Button variant="outline" onClick={() => window.print()}><Printer aria-hidden className="mr-1.5 h-4 w-4" />{t("tp.reports.print")}</Button>
          </div>

          <section aria-labelledby="rep-summary">
            <h2 id="rep-summary" className="mb-2 text-xl font-extrabold">{t("tp.reports.summary")} · {current.cls.name}</h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Kpi label={t("tp.kpi.students")} value={current.summary.students} />
              <Kpi label={t("tp.avg")} value={current.summary.avgPct} unit="%" />
              <Kpi label={t("tp.kpi.active")} value={current.summary.activeWeek} tone="text-success" />
              <Kpi label={t("tp.kpi.help")} value={current.summary.needHelp} tone={current.summary.needHelp ? "text-warn" : ""} />
            </div>
          </section>

          <section aria-labelledby="rep-skills">
            <h2 id="rep-skills" className="text-xl font-extrabold">{t("tp.reports.skills")}</h2>
            <p className="mb-3 text-sm text-muted">{t("tp.reports.skillsHint")}</p>
            <Card className="flex flex-col gap-3">
              {skills.map(({ w, pct, mastered }) => (
                <div key={w}>
                  <div className="mb-1 flex flex-wrap justify-between gap-2 text-sm font-semibold">
                    <span>{w <= 10 ? `${w}. ${levelTitle(t, w, LEVELS[w - 1]?.title)}` : t(`qw.${w}.title`)} <span className="font-normal text-muted">· {t(`skill.${w}`)}</span></span>
                    <span className="text-muted">{pct}% · {t("tp.reports.mastered", { n: mastered })}</span>
                  </div>
                  <Bar pct={pct} />
                </div>
              ))}
            </Card>
          </section>
        </>
      )}
    </div>
  );
}

/* ── Configuración ───────────────────────────────────────────────────────────────────── */
export function TeacherSettings() {
  const t = useT();
  const me = useTeacher();
  const [workspace, setWorkspace] = useState<string | null>(null);
  useEffect(() => {
    void (async () => {
      const { data } = await createClient().rpc("my_accounts");
      const rows = (Array.isArray(data) ? data : []) as { name: string; kind: string }[];
      setWorkspace(rows.find((r) => r.kind === "teacher")?.name ?? rows[0]?.name ?? null);
    })();
  }, []);
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-3xl font-extrabold">{t("tp.settings.title")}</h1>
      <Card>
        <h2 className="text-xl font-extrabold">{t("tp.settings.account")}</h2>
        <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr]">
          <dt className="font-semibold text-muted">{t("tp.settings.name")}</dt>
          <dd className="font-bold">{me.name}</dd>
          <dt className="font-semibold text-muted">{t("tp.settings.role")}</dt>
          <dd className="font-bold">{t(`tp.role.${me.role === "admin" ? "admin" : "teacher"}`)}</dd>
          {workspace && (
            <>
              <dt className="font-semibold text-muted">{t("tp.settings.workspace")}</dt>
              <dd className="font-bold">{workspace}</dd>
            </>
          )}
        </dl>
        <Link href="/recuperar" className="mt-4 inline-block font-bold text-brand underline-offset-4 hover:underline">{t("tp.settings.password")}</Link>
      </Card>
    </div>
  );
}
