// Prueba del cambio de tema con revelado circular. Uso: BASE=http://localhost:3100 OUT=dir node scripts/tema-circular.mjs
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || "playwright");
const BASE = process.env.BASE || "http://localhost:3100";
const OUT = process.env.OUT || "./capturas-tema";
import { mkdirSync } from "node:fs";
mkdirSync(OUT, { recursive: true });
let ok = 0, mal = 0;
const chk = (n, c, d = "") => { c ? ok++ : mal++; console.log(`${c ? "✓" : "✗"} ${n}${c ? "" : " " + d}`); };
const browser = await chromium.launch();
const tema = (p) => p.evaluate(() => document.documentElement.getAttribute("data-theme"));

async function sesion(nombre, ctxOpts) {
  const ctx = await browser.newContext({ locale: "es-CO", ...ctxOpts });
  const page = await ctx.newPage();
  const errores = [];
  page.on("console", (m) => { if (["error", "warning"].includes(m.type())) errores.push(m.text()); });
  page.on("pageerror", (e) => errores.push("pageerror " + e.message));
  await page.goto(BASE + (process.env.RUTA || "/login"), { waitUntil: "networkidle" });
  const btn = page.getByRole("button", { name: /tema (claro|oscuro)/i });
  for (const [de, a] of [["light", "dark"], ["dark", "light"]]) {
    await page.evaluate((t) => { document.documentElement.setAttribute("data-theme", t); }, de);
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${OUT}/${nombre}-${de}-a-${a}-0-antes.png` });
    await btn.click();
    // congela el revelado en ~300 ms para poder fotografiarlo (la captura de una página pesada tarda más que la animación)
    await page.waitForFunction(() => document.getAnimations().some((x) => x.effect?.pseudoElement === "::view-transition-new(root)"), null, { timeout: 5000 });
    for (const ms of [150, 300]) {
      await page.evaluate((t) => document.getAnimations().filter((x) => x.effect?.pseudoElement === "::view-transition-new(root)").forEach((x) => { x.pause(); x.currentTime = t; }), ms);
      await page.screenshot({ path: `${OUT}/${nombre}-${de}-a-${a}-1-mitad-${ms}ms.png` });
    }
    await page.evaluate(() => document.getAnimations().filter((x) => x.effect?.pseudoElement === "::view-transition-new(root)").forEach((x) => x.play()));
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}/${nombre}-${de}-a-${a}-2-final.png` });
    chk(`${nombre}: ${de}→${a}`, (await tema(page)) === a);
    chk(`${nombre}: guardado ${a}`, (await page.evaluate(() => localStorage.getItem("labs-theme"))) === a);
    chk(`${nombre}: sin tema-vt residual`, !(await page.evaluate(() => document.documentElement.classList.contains("tema-vt"))));
  }
  // persistencia tras recargar
  const guardado = await page.evaluate(() => localStorage.getItem("labs-theme"));
  await page.reload({ waitUntil: "networkidle" });
  chk(`${nombre}: persiste tras recargar`, (await tema(page)) === guardado);
  // clics rápidos
  for (let i = 0; i < 6; i++) await btn.click({ delay: 0 }).catch(() => {});
  await page.waitForTimeout(1200);
  chk(`${nombre}: tras 6 clics rápidos queda coherente`, (await tema(page)) === (await page.evaluate(() => localStorage.getItem("labs-theme"))));
  chk(`${nombre}: sin errores de consola/CSP`, errores.length === 0, JSON.stringify(errores));
  await ctx.close();
}
await sesion("escritorio", { viewport: { width: 1280, height: 800 } });
await sesion("celular", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

// movimiento reducido: inmediato, sin startViewTransition
{
  const ctx = await browser.newContext({ locale: "es-CO", reducedMotion: "reduce", viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(BASE + (process.env.RUTA || "/login"), { waitUntil: "networkidle" });
  await page.evaluate(() => { window.__vt = 0; const o = document.startViewTransition?.bind(document); document.startViewTransition = (...a) => { window.__vt++; return o(...a); }; document.documentElement.setAttribute("data-theme", "light"); });
  await page.getByRole("button", { name: /tema (claro|oscuro)/i }).click();
  chk("reduced: tema cambia inmediato", (await tema(page)) === "dark");
  chk("reduced: no usa startViewTransition", (await page.evaluate(() => window.__vt)) === 0);
  await ctx.close();
}
// sin soporte de la API
{
  const ctx = await browser.newContext({ locale: "es-CO", viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => { Object.defineProperty(document, "startViewTransition", { value: undefined, configurable: true }); });
  await page.goto(BASE + (process.env.RUTA || "/login"), { waitUntil: "networkidle" });
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
  await page.getByRole("button", { name: /tema (claro|oscuro)/i }).click();
  chk("sin API: cambia igual (mejora progresiva)", (await tema(page)) === "dark");
  await ctx.close();
}
await browser.close();
console.log(`\n${ok} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
