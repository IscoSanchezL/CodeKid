"use client";

import { useEffect, useState } from "react";
import { Clock, Sparkles } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { denialOf, formatWindow, loadActivityAccess, type Denial } from "@/lib/access";
import { useLang, useT } from "@/i18n";
import { createClient } from "@/lib/supabase/client";

/** Protege una actividad según horario y plan. Solo actúa con la sesión de un estudiante y con la aplicación activada por el
 *  superadmin; si no se puede comprobar, deja pasar (el servidor vuelve a comprobar al guardar). */
export function AccessGate({ level, challenge, children }: { level: number; challenge: number; children: React.ReactNode }) {
  const [denial, setDenial] = useState<Denial | null>(null);
  const t = useT();
  const lang = useLang();

  useEffect(() => {
    let alive = true;
    void (async () => {
      const { data } = await createClient().auth.getSession();
      if (!data.session) return;
      const acc = await loadActivityAccess(level, challenge);
      if (alive) setDenial(denialOf(acc));
    })();
    return () => {
      alive = false;
    };
  }, [level, challenge]);

  if (!denial) return <>{children}</>;
  const hours = denial.kind === "outside_hours";
  const Icon = hours ? Clock : Sparkles;
  return (
    <Card className="mx-auto mt-6 max-w-md text-center" role="status">
      <Icon aria-hidden className="mx-auto h-12 w-12" strokeWidth={2} />
      <h2 className="mt-2 text-2xl font-extrabold">{t(hours ? "acc.hoursTitle" : "acc.premiumTitle")}</h2>
      <p className="mt-2 text-muted">{t(hours ? "acc.hoursBody" : "acc.premiumBody")}</p>
      {hours && denial.nextAt && (
        <p className="mt-2 font-semibold">{t("acc.hoursBack", { when: formatWindow(denial.nextAt, lang) })}</p>
      )}
      <div className="mt-4 flex justify-center">
        <ButtonLink href="/mapa">{t("acc.toMap")}</ButtonLink>
      </div>
    </Card>
  );
}
