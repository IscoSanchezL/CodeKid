// Genera la identidad gráfica de CodeKid: símbolo (cabecera), favicon, Apple Touch Icon e iconos PWA.
//   node scripts/brand/build-icons.mjs
import { writeFileSync } from "node:fs";
import sharp from "sharp";

const C = { deep: "#091743", blue: "#2874ED", cyan: "#22D3EE", white: "#FFFFFF", yellow: "#FFBD32" };

const defs = `<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.blue}"/><stop offset="1" stop-color="${C.deep}"/></linearGradient>
  <linearGradient id="hd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#D6E4FF"/></linearGradient>
  <radialGradient id="gl" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${C.cyan}" stop-opacity="0.55"/><stop offset="1" stop-color="${C.cyan}" stop-opacity="0"/></radialGradient>
</defs>`;

/** Robot completo (símbolo oficial): antena, cabeza, visor, ojos, sonrisa y base con </>. */
const robot = `
  <line x1="128" y1="44" x2="128" y2="66" stroke="#D6E4FF" stroke-width="9" stroke-linecap="round"/>
  <circle cx="128" cy="34" r="12" fill="${C.yellow}"/><circle cx="124" cy="30" r="4" fill="#FFF3C4"/>
  <rect x="34" y="104" width="22" height="52" rx="11" fill="${C.cyan}"/><rect x="200" y="104" width="22" height="52" rx="11" fill="${C.cyan}"/>
  <rect x="46" y="62" width="164" height="122" rx="46" fill="url(#hd)"/>
  <rect x="66" y="82" width="124" height="82" rx="32" fill="${C.deep}"/>
  <ellipse cx="102" cy="122" rx="22" ry="22" fill="url(#gl)"/><ellipse cx="154" cy="122" rx="22" ry="22" fill="url(#gl)"/>
  <circle cx="102" cy="120" r="11" fill="${C.cyan}"/><circle cx="154" cy="120" r="11" fill="${C.cyan}"/>
  <circle cx="98" cy="116" r="3.5" fill="#fff"/><circle cx="150" cy="116" r="3.5" fill="#fff"/>
  <path d="M110 143q18 15 36 0" fill="none" stroke="${C.cyan}" stroke-width="7" stroke-linecap="round"/>
  <rect x="84" y="196" width="88" height="38" rx="19" fill="${C.yellow}"/>
  <g fill="none" stroke="${C.deep}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M112 207l-9 8 9 8"/><path d="M144 207l9 8-9 8"/><path d="M134 205l-12 20"/></g>`;

/** Robot simplificado para tamaños diminutos: sin base ni brillos, formas grandes. */
const robotMini = `
  <line x1="128" y1="40" x2="128" y2="70" stroke="#D6E4FF" stroke-width="16" stroke-linecap="round"/>
  <circle cx="128" cy="36" r="20" fill="${C.yellow}"/>
  <rect x="30" y="112" width="26" height="64" rx="13" fill="${C.cyan}"/><rect x="200" y="112" width="26" height="64" rx="13" fill="${C.cyan}"/>
  <rect x="40" y="66" width="176" height="156" rx="58" fill="${C.white}"/>
  <rect x="64" y="92" width="128" height="104" rx="40" fill="${C.deep}"/>
  <circle cx="102" cy="136" r="16" fill="${C.cyan}"/><circle cx="154" cy="136" r="16" fill="${C.cyan}"/>
  <path d="M106 170q22 16 44 0" fill="none" stroke="${C.cyan}" stroke-width="11" stroke-linecap="round"/>`;

/** Para 16×16: solo lo esencial (antena, cabeza, visor y dos ojos grandes). */
const robotMicro = `
  <line x1="128" y1="30" x2="128" y2="72" stroke="${C.white}" stroke-width="22" stroke-linecap="round"/>
  <circle cx="128" cy="34" r="26" fill="${C.yellow}"/>
  <rect x="22" y="70" width="212" height="170" rx="64" fill="${C.white}"/>
  <rect x="50" y="98" width="156" height="114" rx="46" fill="${C.deep}"/>
  <circle cx="96" cy="150" r="21" fill="${C.cyan}"/><circle cx="160" cy="150" r="21" fill="${C.cyan}"/>`;

const svg = (inner, { bg = "round", scale = 1 } = {}) => {
  const rect = bg === "round" ? `<rect width="256" height="256" rx="56" fill="url(#bg)"/>` : `<rect width="256" height="256" fill="url(#bg)"/>`;
  const t = scale === 1 ? "" : ` transform="translate(${128 * (1 - scale)} ${128 * (1 - scale)}) scale(${scale})"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">${defs}${rect}<g${t}>${inner}</g></svg>\n`;
};
const labeled = (s, label) => s.replace("<svg ", `<svg role="img" aria-label="${label}" `);

const mark = labeled(svg(robot), "CodeKid");
const favicon = svg(robotMini);
const faviconMicro = svg(robotMicro);
const square = svg(robot, { bg: "square", scale: 0.9 });
const maskable = svg(robot, { bg: "square", scale: 0.74 });

writeFileSync("public/brand/codekid-mark.svg", mark);
writeFileSync("public/favicon.svg", favicon);
writeFileSync("public/apple-icon.svg", square);

const png = async (source, size, out) => {
  await sharp(Buffer.from(source), { density: 384 }).resize(size, size).png({ compressionLevel: 9 }).toFile(out);
  return out;
};
const made = [];
// tamaños pequeños desde el símbolo simplificado
for (const s of [16, 32, 48]) made.push(await png(s === 16 ? faviconMicro : favicon, s, `public/icons/icon-${s}.png`));
// Apple Touch Icon: cuadrado sin transparencia (iOS aplica sus propias esquinas)
made.push(await png(square, 180, "public/icons/apple-touch-icon-180.png"));
writeFileSync("public/apple-icon.png", await sharp(Buffer.from(square), { density: 384 }).resize(180, 180).png().toBuffer());
for (const s of [192, 512]) made.push(await png(mark, s, `public/icons/icon-${s}.png`));
made.push(await png(maskable, 512, "public/icons/icon-maskable-512.png"));

// favicon.ico (PNG incrustados 16, 32 y 48) para navegadores que piden /favicon.ico
const frames = await Promise.all([16, 32, 48].map((s) => sharp(Buffer.from(s === 16 ? faviconMicro : favicon), { density: 384 }).resize(s, s).png().toBuffer()));
const head = Buffer.alloc(6);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(frames.length, 4);
let offset = 6 + 16 * frames.length;
const dir = frames.map((f, i) => {
  const s = [16, 32, 48][i];
  const e = Buffer.alloc(16);
  e.writeUInt8(s, 0); e.writeUInt8(s, 1); e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
  e.writeUInt32LE(f.length, 8); e.writeUInt32LE(offset, 12);
  offset += f.length;
  return e;
});
writeFileSync("src/app/favicon.ico", Buffer.concat([head, ...dir, ...frames]));
console.log(made.join("\n"), "\nsrc/app/favicon.ico (16/32/48)");
