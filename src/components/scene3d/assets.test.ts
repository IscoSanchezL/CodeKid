import { existsSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BIOMES, biomeFor } from "./biomes";
import { KITS, modelsOf } from "./catalog";

const DIR = "public/assets/3d";
const inventory = JSON.parse(readFileSync(`${DIR}/inventory.json`, "utf8")) as {
  models: { id: string; dir?: string; license: string; sha256: string; source: string; commit: string; bytes: number; creator: string }[];
};

describe("modelos 3D: procedencia y licencia", () => {
  it("todos son CC0 con autor, commit fijado y SHA-256", () => {
    expect(inventory.models.length).toBeGreaterThan(30);
    for (const m of inventory.models) {
      expect(m.license, m.id).toBe("CC0");
      expect(m.creator, m.id).toMatch(/Quaternius|Kenney/);
      expect(m.commit, m.id).toMatch(/^[0-9a-f]{40}$/);
      expect(m.sha256, m.id).toMatch(/^[0-9a-f]{64}$/);
      expect(m.source, m.id).toContain(`/${m.commit}/`);
    }
  });

  it("cada archivo del inventario existe, es un GLB válido y pesa poco", () => {
    let total = 0;
    for (const m of inventory.models) {
      const file = `${DIR}/${m.dir ? m.dir + "/" : ""}${m.id}.glb`;
      expect(existsSync(file), file).toBe(true);
      const buf = readFileSync(file);
      expect(buf.readUInt32LE(0), m.id).toBe(0x46546c67); // "glTF"
      expect(buf.readUInt32LE(4), m.id).toBe(2);
      expect(buf.length, m.id).toBeLessThan(420 * 1024);
      total += statSync(file).size;
    }
    expect(total).toBeLessThan(6 * 1024 * 1024);
  });
});

describe("biomas y catálogo", () => {
  it("hay un bioma y un kit de modelos para cada planeta, y el modo avanzado usa el de su planeta", () => {
    expect(BIOMES).toHaveLength(10);
    for (let p = 1; p <= 10; p++) {
      expect(KITS[biomeFor(p).id], `planeta ${p}`).toBeDefined();
      expect(biomeFor(p + 10).id).toBe(biomeFor(p).id);
    }
  });

  it("todos los modelos que pide cada bioma existen en el inventario", () => {
    const have = new Set(inventory.models.map((m) => m.id));
    for (const [id, kit] of Object.entries(KITS)) for (const model of modelsOf(kit)) expect(have.has(model), `${id}: ${model}`).toBe(true);
  });

  it("los biomas no son el mismo escenario con otro color: cada uno usa un conjunto distinto de modelos", () => {
    const sets = Object.values(KITS).map((k) => modelsOf(k).sort().join("|"));
    expect(new Set(sets).size).toBe(sets.length);
  });
});
