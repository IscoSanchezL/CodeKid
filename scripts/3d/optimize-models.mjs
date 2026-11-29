// Optimiza los GLB descargados con glTF Transform y los deja en public/assets/3d/ (lo único que usa el juego).
//   node scripts/3d/optimize-models.mjs
import { readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, textureCompress, meshopt, weld, simplify, resample, flatten } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

const RAW = ".cache/3d-raw";
const OUT = "public/assets/3d";
mkdirSync(OUT, { recursive: true });
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });

const inv = JSON.parse(readFileSync(`${RAW}/inventory.json`, "utf8"));
const MAX_TEX = Number(process.env.MAX_TEX || 384);
const TRI_BUDGET = Number(process.env.TRI_BUDGET || 3200);
const report = [];

/** Las texturas de hojas pasan a blanco con su transparencia: así cada bioma las tiñe con su propio follaje. */
async function whitenLeaves(doc) {
  for (const tex of doc.getRoot().listTextures()) {
    if (!/leaf|leaves/i.test(tex.getName() || tex.getURI() || "")) continue;
    const { data, info } = await sharp(Buffer.from(tex.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 4) {
      // conserva el brillo de cada hoja (para el relieve), pero deja el tono neutro
      const l = Math.round(0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2]);
      const lift = Math.min(255, 150 + l * 0.65);
      data[i] = data[i + 1] = data[i + 2] = lift;
    }
    const out = await sharp(data, { raw: info }).resize(256, 256, { fit: "fill" }).webp({ quality: 85 }).toBuffer();
    tex.setImage(new Uint8Array(out)).setMimeType("image/webp");
  }
}

for (const m of inv.models) {
  const doc = await io.read(`${RAW}/${m.id}.glb`);
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) tris += (p.getIndices()?.getCount() ?? p.getAttribute("POSITION").getCount()) / 3;
  for (const mat of doc.getRoot().listMaterials()) {
    mat.setNormalTexture(null);
    mat.setOcclusionTexture(null);
    mat.setMetallicRoughnessTexture(null);
  }
  if (m.pack.startsWith("quaternius-stylized") || m.pack.startsWith("quaternius-ultimate-nature")) await whitenLeaves(doc);
  const steps = [flatten(), dedup(), weld()];
  if (tris > TRI_BUDGET) steps.push(simplify({ simplifier: MeshoptSimplifier, ratio: TRI_BUDGET / tris, error: 0.02, lockBorder: false }));
  steps.push(resample(), prune());
  if (doc.getRoot().listTextures().length) steps.push(textureCompress({ encoder: sharp, targetFormat: "webp", resize: [MAX_TEX, MAX_TEX], quality: 80 }));
  steps.push(meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  await doc.transform(...steps);
  let after = 0;
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) after += (p.getIndices()?.getCount() ?? p.getAttribute("POSITION").getCount()) / 3;
  const file = `${OUT}/${m.dir ? m.dir + "/" : ""}${m.id}.glb`;
  if (m.dir) mkdirSync(`${OUT}/${m.dir}`, { recursive: true });
  await io.write(file, doc);
  const bytes = statSync(file).size;
  m.bytes = bytes;
  m.triangles = Math.round(after);
  report.push(`${m.id.padEnd(28)} ${String(Math.round(m.rawBytes / 1024)).padStart(6)}k → ${String(Math.round(bytes / 1024)).padStart(5)}k  ${String(Math.round(tris)).padStart(6)} → ${String(Math.round(after)).padStart(5)} tris`);
}
console.log(report.join("\n"));
writeFileSync(`${RAW}/inventory.json`, JSON.stringify(inv, null, 1));
// Inventario con procedencia y licencia de cada modelo (lo lee el juego y los tests; no se descarga nada en ejecución)
const packInfo = Object.fromEntries(Object.keys(inv.packs).map((k) => [k, JSON.parse(readFileSync(`${RAW}/${k}.manifest.json`, "utf8"))]));
const inventory = {
  generatedBy: "scripts/3d/fetch-models.mjs + scripts/3d/optimize-models.mjs",
  source: inv.source,
  models: inv.models.map((m) => ({
    id: m.id,
    dir: m.dir,
    name: m.name,
    pack: packInfo[m.pack].name,
    creator: packInfo[m.pack].creator,
    license: packInfo[m.pack].license,
    packPage: packInfo[m.pack].website,
    source: m.source,
    commit: inv.packs[m.pack].sha,
    sha256: m.sha256,
    originalBytes: m.rawBytes,
    bytes: m.bytes,
    triangles: m.triangles,
  })),
};
writeFileSync(`${OUT}/inventory.json`, JSON.stringify(inventory, null, 1));
const byPack = {};
for (const m of inventory.models) (byPack[m.pack] ??= []).push(m);
const md = [
  "# Modelos 3D de CodeKid",
  "",
  "Todos los modelos de esta carpeta son **CC0 1.0 (dominio público)**. No requieren atribución; se acredita igualmente.",
  "Se descargaron de un commit fijo de https://github.com/Papyszoo/CC0-Public-Domain-Models, se verificó su SHA-256 contra el manifiesto del paquete,",
  "y se optimizaron con glTF Transform (texturas a 512 px en WebP, deduplicación y compresión Meshopt).",
  "",
  ...Object.entries(byPack).flatMap(([pack, list]) => [
    `## ${pack}`,
    `Autor: ${list[0].creator} · Licencia: ${list[0].license} · ${list[0].packPage} · commit \`${list[0].commit.slice(0, 10)}\``,
    "",
    "| Archivo | Modelo | Tamaño | Triángulos |",
    "| --- | --- | --- | --- |",
    ...list.map((m) => `| ${m.dir ? m.dir + "/" : ""}${m.id}.glb | ${m.name} | ${Math.round(m.bytes / 1024)} KB | ${m.triangles} |`),
    "",
  ]),
];
writeFileSync(`${OUT}/ATTRIBUTION.md`, md.join("\n"));
const total = inv.models.reduce((n, m) => n + m.bytes, 0);
console.log(`\nTotal en public/assets/3d: ${(total / 1024).toFixed(0)} KB (${inv.models.length} modelos)`);
