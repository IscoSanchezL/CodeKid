/**
 * Cambio de tema con revelado circular (API View Transitions).
 * Solo envuelve `aplicar`: cómo se guarda y aplica el tema no cambia.
 * Mejora progresiva: sin soporte, o con "reducir movimiento", se aplica al instante.
 */
export function conRevelado(aplicar: () => void, ev?: { clientX: number; clientY: number; currentTarget: EventTarget | null }) {
  const root = document.documentElement;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (typeof document.startViewTransition !== "function" || reduce) {
    aplicar();
    return;
  }
  const el = ev?.currentTarget instanceof Element ? ev.currentTarget.getBoundingClientRect() : null;
  const x = ev?.clientX || (el ? el.left + el.width / 2 : window.innerWidth / 2);
  const y = ev?.clientY || (el ? el.top + el.height / 2 : window.innerHeight / 2);
  const radio = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

  root.classList.add("tema-vt");
  const quitar = () => root.classList.remove("tema-vt");
  try {
    const vt = document.startViewTransition(aplicar);
    vt.updateCallbackDone.catch(() => {});
    vt.ready
      .then(() => {
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radio}px at ${x}px ${y}px)`] },
          { duration: 650, easing: "cubic-bezier(.4,0,.2,1)", pseudoElement: "::view-transition-new(root)" },
        );
      })
      .catch(() => {});
    vt.finished.then(quitar, quitar);
  } catch {
    quitar();
    aplicar();
  }
}
