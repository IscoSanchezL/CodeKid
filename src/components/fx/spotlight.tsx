"use client";

import { useEffect } from "react";

/**
 * Efectos que siguen al puntero (todo con listeners delegados, sin tocar cada componente):
 *  - las tarjetas brillan donde pasa el cursor (--mx / --my),
 *  - las tarjetas con «lift» se inclinan un poco en 3D (--rx / --ry),
 *  - los botones lanzan una onda de luz al pulsarlos.
 */
export function Spotlight() {
  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hover = window.matchMedia("(hover: hover)").matches;
    let frame = 0;

    const move = (e: PointerEvent) => {
      const target = e.target as Element | null;
      const card = target?.closest<HTMLElement>(".card-3d");
      if (!card) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = card.getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        card.style.setProperty("--mx", `${x}px`);
        card.style.setProperty("--my", `${y}px`);
        if (card.classList.contains("lift") && !calm) {
          card.style.setProperty("--ry", `${((x / r.width - 0.5) * 8).toFixed(2)}deg`);
          card.style.setProperty("--rx", `${((0.5 - y / r.height) * 6).toFixed(2)}deg`);
        }
      });
    };
    const leave = (e: PointerEvent) => {
      const card = (e.target as Element | null)?.closest<HTMLElement>(".lift");
      if (!card) return;
      card.style.removeProperty("--rx");
      card.style.removeProperty("--ry");
    };
    const ripple = (e: PointerEvent) => {
      if (calm) return;
      const btn = (e.target as Element | null)?.closest<HTMLElement>(".btn-gloss");
      if (!btn) return;
      const r = btn.getBoundingClientRect();
      const size = Math.max(r.width, r.height) * 2;
      const dot = document.createElement("span");
      dot.className = "fx-ripple";
      dot.style.width = dot.style.height = `${size}px`;
      dot.style.left = `${e.clientX - r.left - size / 2}px`;
      dot.style.top = `${e.clientY - r.top - size / 2}px`;
      btn.appendChild(dot);
      window.setTimeout(() => dot.remove(), 650);
    };

    if (hover) {
      window.addEventListener("pointermove", move, { passive: true });
      window.addEventListener("pointerout", leave, { passive: true });
    }
    window.addEventListener("pointerdown", ripple, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerout", leave);
      window.removeEventListener("pointerdown", ripple);
      cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}
