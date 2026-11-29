"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Star } from "lucide-react";
import { lookFromAvatar } from "@/avatar/look";
import type { ArchApi } from "@/components/scene3d/archipelago";
import { ISLAND_COUNT, type IslandStatus } from "@/components/scene3d/archipelago-layout";
import { levelTitle, useT } from "@/i18n";
import { LEVELS } from "@/lib/levels";
import { Constellation } from "./constellation";

/** Mundo 1 abierto; en la portada se muestran todos encendidos para enseñar el archipiélago completo. */
const SHOWCASE: IslandStatus[] = Array.from({ length: ISLAND_COUNT }, (_, i) => (i === 0 ? "current" : "open"));

function canWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * El archipiélago de verdad (el mismo mapa 3D del juego) en la portada: se crea al acercarse a la sección,
 * de noche como el resto de la portada, con el robot en el primer mundo. Si el navegador no puede con WebGL, se ve la ruta 2D.
 */
export function LandingMap() {
  const t = useT();
  const boxRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<(HTMLLIElement | null)[]>([]);
  const [gl, setGl] = useState<boolean | null>(null);
  const [near, setNear] = useState(false);
  const [width, setWidth] = useState(1100);
  const [api, setApi] = useState<ArchApi | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const hoverRef = useRef<(i: number | null) => void>(() => {});
  hoverRef.current = setHover;
  const tall = width < 760;

  useEffect(() => setGl(canWebGL()), []);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const upd = () => setWidth(el.clientWidth);
    upd();
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "400px" });
    io.observe(el);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!gl || !near || !hostRef.current) return;
    let dead = false;
    let made: ArchApi | null = null;
    import("@/components/scene3d/archipelago")
      .then(({ createArchipelago }) => {
        if (dead || !hostRef.current) return;
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        made = createArchipelago(
          hostRef.current,
          { look: lookFromAvatar(null, "portada") },
          { calm, tall, onFail: () => setGl(false), onPick: () => {}, onHover: (i) => hoverRef.current(i), onArrive: () => {}, night: true },
        );
        made.setStates(SHOWCASE, 1);
        made.setLabels(labelRefs.current);
        made.setBubble(bubbleRef.current);
        setApi(made);
      })
      .catch(() => setGl(false));
    return () => {
      dead = true;
      made?.dispose();
      setApi(null);
    };
  }, [gl, near, tall]);

  if (gl === false) return <Constellation />;

  const stageH = tall ? Math.round(Math.min(width * 3.1, 1900)) : undefined;
  return (
    <div ref={boxRef}>
      <div
        className={`ar-stage ${tall ? "ar-tall" : "ar-wide"}`}
        style={{ ...(stageH ? { height: stageH } : {}), background: "linear-gradient(180deg,#050a2c,#27428f)", borderColor: "rgb(190 210 255 / 0.85)" }}
        role="group"
        aria-label={t("map.archAria")}
      >
        <div ref={hostRef} className="absolute inset-0" />
        {api && (
          <div ref={bubbleRef} className="ar-bubble" aria-hidden>
            {t("land.map.robot")}
          </div>
        )}
        <ol className="m-0 list-none p-0">
          {LEVELS.slice(0, ISLAND_COUNT).map((l, i) => (
            <li
              key={l.id}
              ref={(el) => {
                labelRefs.current[i] = el;
              }}
              className="ar-anchor"
            >
              <div className="ar-wrap" data-hover={hover === i ? "1" : undefined}>
                <div className="ar-label" data-status={SHOWCASE[i]}>
                  <span className="ar-badge" aria-hidden>
                    {i === 0 ? <Star className="h-[1em] w-[1em]" fill="currentColor" strokeWidth={1.5} /> : l.id}
                  </span>
                  <span className="ar-main">
                    <span className="ar-name">{levelTitle(t, l.id, l.title)}</span>
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ol>
        {!api && (
          <p className="absolute inset-0 grid place-items-center text-sm font-semibold text-white/70">
            {t("land.map.loading")}
          </p>
        )}
      </div>
      <p className="mt-4 text-center">
        <Link href="/clase" className="font-bold text-[#5ee3ff] underline-offset-4 hover:underline">
          {t("land.map.cta")}
        </Link>
      </p>
    </div>
  );
}
