"use client";

import { useEffect, useMemo, useState } from "react";
import { BlockIcon, blockLabel } from "@/components/game/program-editor";
import type { Block } from "@/engine/types";
import { toCode, type Lang } from "@/lib/codegen";
import { useLang, useT } from "@/i18n";
import { ArrowLeftRight } from "lucide-react";

/** Programa de ejemplo: el reto «Zigzag» del nivel 2. */
const DEMO: Block[] = [
  {
    id: "r",
    type: "repeat",
    times: 3,
    body: [
      { id: "a", type: "move" },
      { id: "b", type: "right" },
      { id: "c", type: "move" },
      { id: "d", type: "left" },
    ],
  },
];

const KEYWORDS = new Set(["for", "let", "in", "range", "pass"]);

/** Colorea una línea de código (palabras clave, funciones, números y comentarios). */
function Highlight({ line }: { line: string }) {
  const parts = line.match(/\/\/.*|#.*|[A-Za-z_]\w*|\d+|\s+|./g) ?? [];
  return (
    <>
      {parts.map((p, i) => {
        let cls = "text-[#c9d6ff]";
        if (p.startsWith("//") || p.startsWith("#")) cls = "text-[#6b7bb5] italic";
        else if (KEYWORDS.has(p)) cls = "text-[#c792ff]";
        else if (/^\d+$/.test(p)) cls = "text-[#ffb454]";
        else if (/^[A-Za-z_]\w*$/.test(p) && line.slice(line.indexOf(p) + p.length).startsWith("(")) cls = "text-[#5ee3ff]";
        return (
          <span key={i} className={cls}>
            {p}
          </span>
        );
      })}
    </>
  );
}

/** Los bloques tal como se ven en el juego: piezas que encajan, numeradas, con la «C» de color alrededor de lo que repiten. */
function BlockTree({ blocks, top = true }: { blocks: Block[]; top?: boolean }) {
  const t = useT();
  return (
    <ol className="flex flex-col">
      {blocks.map((b, i) => {
        const l = blockLabel(b.type);
        const container = b.type === "repeat";
        const first = i === 0 || blocks[i - 1].type === "repeat";
        return (
          <li key={b.id} className="flex items-start gap-2">
            {top && (
              <span aria-hidden className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/15 text-xs font-extrabold tabular-nums text-white/80">
                {i + 1}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div
                data-first={first || undefined}
                data-last={i === blocks.length - 1 || undefined}
                className={`step-block block-chip flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold ${l.color} ${container ? "rounded-b-md" : ""} ${!first ? "rounded-t-md" : ""} ${i < blocks.length - 1 && !container ? "rounded-b-md" : ""}`}
              >
                <BlockIcon type={b.type} />
                {t(`block.${b.type}`)}
                {b.type === "repeat" && <span className="ml-auto rounded-lg bg-black/20 px-2 py-0.5 text-xs">{t("block.times", { n: b.times })}</span>}
              </div>
              {b.type === "repeat" && (
                <div className={`flex rounded-b-xl rounded-tr-xl ${l.color}`}>
                  <div aria-hidden className="w-3 shrink-0" />
                  <div className="my-1 mb-2 mr-2 min-w-0 flex-1 rounded-lg bg-[#fff3c4]/90 p-2">
                    <BlockTree blocks={b.body} top={false} />
                  </div>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Ventana de editor: a la izquierda los bloques, a la derecha el mismo programa escrito en vivo en código real. */
export function CodeWindow() {
  const t = useT();
  const api = useLang();
  const [lang, setLang] = useState<Lang>("js");
  const full = useMemo(() => toCode(DEMO, lang, api), [lang, api]);
  const [typed, setTyped] = useState(0);

  useEffect(() => {
    setTyped(0);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setTyped(full.length);
      return;
    }
    let n = 0;
    let wait = 0;
    const timer = window.setInterval(() => {
      if (n < full.length) {
        n += 1;
        setTyped(n);
      } else if (++wait > 70) {
        n = 0;
        wait = 0; // vuelve a empezar, como una demostración
        setTyped(0);
      }
    }, 38);
    return () => window.clearInterval(timer);
  }, [full]);

  const lines = full.slice(0, typed).split("\n");

  return (
    <div className="glass mx-auto max-w-4xl overflow-hidden rounded-2xl">
      <div className="flex items-center gap-2 border-b border-white/10 bg-black/25 px-4 py-2.5">
        <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
        <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
        <span className="h-3 w-3 rounded-full bg-[#28c840]" />
        <span className="ml-2 font-mono text-xs text-white/60">{t("land.window.file")}</span>
        <div className="ml-auto flex gap-1 rounded-lg bg-black/30 p-1" role="tablist" aria-label={t("code.language")}>
          {(["js", "python"] as const).map((l) => (
            <button
              key={l}
              role="tab"
              type="button"
              aria-selected={lang === l}
              onClick={() => setLang(l)}
              className={`rounded-md px-3 py-1 text-xs font-bold ${lang === l ? "bg-[#22d3ee] text-[#03051a]" : "text-white/70 hover:text-white"}`}
            >
              {l === "js" ? "JavaScript" : "Python"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid md:grid-cols-[1fr_auto_1.25fr]">
        <div className="p-5">
          <p className="mb-3 text-xs font-bold uppercase tracking-widest text-[#5ee3ff]">{t("land.window.blocks")}</p>
          <BlockTree blocks={DEMO} />
        </div>
        <div aria-hidden className="hidden items-center md:flex">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-[#22d3ee] text-[#03051a] shadow-[0_0_24px_#22d3ee]"><ArrowLeftRight className="h-5 w-5" strokeWidth={3} /></span>
        </div>
        <div className="border-t border-white/10 bg-black/30 p-5 md:border-l md:border-t-0">
          <p className="mb-3 text-xs font-bold uppercase tracking-widest text-[#ffb454]">{t("land.window.code")}</p>
          <pre className="min-h-[9.5rem] font-mono text-sm leading-relaxed" aria-label={t("land.window.generated")}>
            {lines.map((ln, i) => (
              <div key={i}>
                <Highlight line={ln} />
                {i === lines.length - 1 && <span className="caret" />}
              </div>
            ))}
          </pre>
        </div>
      </div>
    </div>
  );
}
