// Iconos de CodeKid a partir del robot oficial (public/brand/codekid-robot.jpg). No se redibuja nada: solo se quita el fondo blanco,
// se recorta y se ajusta a cada tamaño.   node scripts/brand/build-icons.mjs
import { writeFileSync } from "node:fs";
import sharp from "sharp";

const SRC = "public/brand/codekid-robot.jpg";

/** Fondo blanco → transparente: se recorre desde los bordes, así el blanco del propio robot no se toca. */
async function cutout() {
  const { data, info } = await sharp(SRC).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const white = (i) => data[i] >= 246 && data[i + 1] >= 246 && data[i + 2] >= 246;
  const seen = new Uint8Array(w * h);
  const stack = [];
  const push = (x, y) => {
    const p = y * w + x;
    if (x < 0 || y < 0 || x >= w || y >= h || seen[p] || !white(p * 4)) return;
    seen[p] = 1;
    stack.push(p);
  };
  for (let x = 0; x < w; x++) (push(x, 0), push(x, h - 1));
  for (let y = 0; y < h; y++) (push(0, y), push(w - 1, y));
  while (stack.length) {
    const p = stack.pop();
    const x = p % w, y = (p / w) | 0;
    push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
  }
  // borde suave: los píxeles junto al fondo quitado se aclaran un poco para que no quede halo blanco
  for (let p = 0; p < w * h; p++) if (seen[p]) data[p * 4 + 3] = 0;
  const edge = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x;
    if (!seen[p] && (seen[p - 1] || seen[p + 1] || seen[p - w] || seen[p + w])) edge[p] = 1;
  }
  for (let p = 0; p < w * h; p++) if (edge[p]) data[p * 4 + 3] = 170;
  return sharp(data, { raw: info }).png().toBuffer();
}

const full = await cutout();
writeFileSync("public/brand/codekid-robot.png", await sharp(full).resize(768, 768, { fit: "inside" }).png({ compressionLevel: 9 }).toBuffer());
// «cabeza»: antena y cabeza, para los tamaños en los que el cuerpo completo no se distingue
const headBuf = await sharp(full).extract({ left: 110, top: 0, width: 1040, height: 960 }).png().toBuffer();

const tile = async (size, { round = true, pad = 0.1, body = false } = {}) => {
  const src = body ? full : headBuf;
  const inner = Math.round(size * (1 - pad * 2));
  const robot = await sharp(src).resize(inner, inner, { fit: "inside", kernel: "lanczos3" }).png().toBuffer();
  const m = await sharp(robot).metadata();
  const grad = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2874ED"/><stop offset="1" stop-color="#091743"/></linearGradient></defs><rect width="${size}" height="${size}" rx="${round ? Math.round(size * 0.22) : 0}" fill="url(#g)"/></svg>`);
  return sharp(grad)
    .composite([{ input: robot, left: Math.round((size - m.width) / 2), top: Math.round((size - m.height) / 2) }])
    .png({ compressionLevel: 9 })
    .toBuffer();
};

const out = [];
const save = async (path, buf) => (writeFileSync(path, buf), out.push(path));
for (const s of [16, 32, 48]) await save(`public/icons/icon-${s}.png`, await tile(s, { pad: s <= 16 ? 0.04 : 0.07 }));
await save("public/icons/icon-192.png", await tile(192, { body: true, pad: 0.07 }));
await save("public/icons/icon-512.png", await tile(512, { body: true, pad: 0.07 }));
await save("public/icons/apple-touch-icon-180.png", await tile(180, { round: false, body: true, pad: 0.07 }));
await save("public/apple-icon.png", await tile(180, { round: false, body: true, pad: 0.07 }));
await save("public/icons/icon-maskable-512.png", await tile(512, { round: false, body: true, pad: 0.17 }));

// SVG que incrustan el recorte (cabecera y favicon vectorial)
const wrap = (b64, size, label) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"${label ? ` role="img" aria-label="${label}"` : ""}><image width="${size}" height="${size}" href="data:image/png;base64,${b64}"/></svg>\n`;
await save("public/brand/codekid-mark.svg", wrap((await tile(256, { pad: 0.07 })).toString("base64"), 256, "CodeKid"));
await save("public/favicon.svg", wrap((await tile(64, { pad: 0.05 })).toString("base64"), 64));
await save("public/apple-icon.svg", wrap((await tile(180, { round: false, body: true, pad: 0.07 })).toString("base64"), 180));

// favicon.ico (PNG incrustados 16, 32 y 48)
const sizes = [16, 32, 48];
const frames = await Promise.all(sizes.map((s) => tile(s, { pad: s <= 16 ? 0.04 : 0.07 })));
const head = Buffer.alloc(6);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(frames.length, 4);
let offset = 6 + 16 * frames.length;
const dir = frames.map((f, i) => {
  const e = Buffer.alloc(16);
  e.writeUInt8(sizes[i], 0); e.writeUInt8(sizes[i], 1); e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
  e.writeUInt32LE(f.length, 8); e.writeUInt32LE(offset, 12);
  offset += f.length;
  return e;
});
await save("src/app/favicon.ico", Buffer.concat([head, ...dir, ...frames]));
console.log(out.join("\n"));
