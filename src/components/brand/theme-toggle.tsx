"use client";

import { useEffect, useState } from "react";
import { useT } from "@/i18n";
import { flushSync } from "react-dom";
import { conRevelado } from "@/lib/theme-transition";
import { THEME_KEY } from "./theme-init";
import { Moon, Sun } from "lucide-react";

type Theme = "light" | "dark";

/** Tema que se está viendo: el elegido por el usuario o, si no eligió, el del sistema. */
function currentTheme(): Theme {
  const set = document.documentElement.getAttribute("data-theme");
  if (set === "light" || set === "dark") return set;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Botón flotante para cambiar entre tema claro y oscuro. La elección se guarda en el navegador. */
export function ThemeToggle() {
  const t = useT();
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    setTheme(currentTheme());
  }, []);

  const next: Theme = theme === "dark" ? "light" : "dark";
  const toggle = (ev: React.MouseEvent<HTMLButtonElement>) => {
    conRevelado(() => {
      document.documentElement.setAttribute("data-theme", next);
      try {
        window.localStorage.setItem(THEME_KEY, next);
      } catch {
        /* sin almacenamiento: el tema vale solo para esta visita */
      }
      flushSync(() => setTheme(next));
    }, ev);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={next === "light" ? t("theme.toLight") : t("theme.toDark")}
      title={next === "light" ? t("theme.toLight") : t("theme.toDark")}
      className="btn-gloss !fixed bottom-4 left-[12.5rem] z-40 grid h-12 w-12 place-items-center rounded-full bg-gradient-to-b from-[#ffd75e] to-[#ffb800] text-2xl shadow-[0_4px_0_#b98600,0_12px_22px_-8px_rgba(185,134,0,0.7)] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
    >
      {theme === "dark" ? <Sun aria-hidden className="h-6 w-6 text-[#5a3b00]" strokeWidth={2.4} /> : <Moon aria-hidden className="h-6 w-6 text-[#5a3b00]" strokeWidth={2.4} />}
    </button>
  );
}
