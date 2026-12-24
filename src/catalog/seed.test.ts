import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { REFRESH_FILE, refreshSql } from "../../scripts/catalog/seed";

describe("migración del catálogo", () => {
  it("0019 coincide con el catálogo del código (regenerar con: npx vite-node scripts/catalog/write.ts)", () => {
    expect(readFileSync(REFRESH_FILE, "utf8")).toBe(refreshSql());
  });
});
