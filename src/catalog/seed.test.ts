import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { build, FILE } from "../../scripts/catalog/seed";

describe("migración del catálogo", () => {
  it("coincide con el catálogo del código (regenerar con: npx vite-node scripts/catalog/write.ts)", () => {
    expect(readFileSync(FILE, "utf8")).toBe(build());
  });
});
