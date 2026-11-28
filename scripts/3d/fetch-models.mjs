// Descarga los modelos GLB de scripts/3d/models.json desde un commit FIJADO del repositorio CC0 (solo en desarrollo:
// el juego nunca depende de enlaces externos). Cada archivo se verifica con el SHA-256 del manifiesto del paquete.
//   node scripts/3d/fetch-models.mjs            → guarda en .cache/3d-raw/
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";

const cfg = JSON.parse(readFileSync("scripts/3d/models.json", "utf8"));
const OUT = ".cache/3d-raw";
mkdirSync(OUT, { recursive: true });

const manifests = {};
async function manifestOf(pack) {
  if (manifests[pack]) return manifests[pack];
  const sha = cfg.packs[pack].sha;
  const res = await fetch(`${cfg.rawBase}/${sha}/packs/${pack}/store-manifest.json`);
  if (!res.ok) throw new Error(`Sin manifiesto de ${pack}: ${res.status}`);
  const m = await res.json();
  writeFileSync(`${OUT}/${pack}.manifest.json`, JSON.stringify({ name: m.name, creator: m.creator, website: m.website, license: m.license, pinnedSha: m.pinnedSha }, null, 1));
  return (manifests[pack] = m);
}

let ok = 0;
for (const model of cfg.models) {
  const m = await manifestOf(model.pack);
  if (m.license !== "CC0") throw new Error(`${model.pack}: licencia ${m.license}, se esperaba CC0`);
  const item = m.items.find((i) => i.name === model.name);
  if (!item) throw new Error(`No existe «${model.name}» en ${model.pack}`);
  const path = item.files.find((f) => f.role === "Mesh").path;
  const meta = m.files.find((f) => f.path === path);
  const file = `${OUT}/${model.id}.glb`;
  if (!existsSync(file)) {
    const res = await fetch(`${cfg.rawBase}/${cfg.packs[model.pack].sha}/${path}`);
    if (!res.ok) throw new Error(`${model.id}: ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const digest = createHash("sha256").update(buf).digest("hex");
    if (digest !== meta.sha256) throw new Error(`${model.id}: SHA-256 no coincide`);
    if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(`${model.id}: no es un GLB válido`);
    writeFileSync(file, buf);
  }
  model.source = `${cfg.rawBase}/${cfg.packs[model.pack].sha}/${path}`;
  model.sha256 = meta.sha256;
  model.rawBytes = meta.size;
  ok++;
}
writeFileSync(`${OUT}/inventory.json`, JSON.stringify(cfg, null, 1));
console.log(`✔ ${ok} modelos descargados y verificados (SHA-256 + cabecera GLB)`);
