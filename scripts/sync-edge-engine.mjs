// Copia el motor del juego (src/engine) a la función submit-result para que el servidor
// valide con exactamente las mismas reglas. Deno exige la extensión .ts en los imports.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const TARGETS = {
  "supabase/functions/submit-result/engine": ["types", "program", "interpreter", "dsl", "advanced", "levels"],
  // las actividades de respuesta usan el mismo intérprete para «¿dónde termina?»
  "supabase/functions/submit-answer/engine": ["types", "program", "interpreter", "dsl", "quiz"],
};
for (const [OUT, FILES] of Object.entries(TARGETS)) {
  mkdirSync(OUT, { recursive: true });
  for (const f of FILES) {
    const code = readFileSync(`src/engine/${f}.ts`, "utf8").replace(/from "\.\/([a-z]+)"/g, 'from "./$1.ts"');
    writeFileSync(`${OUT}/${f}.ts`, `// GENERADO por scripts/sync-edge-engine.mjs a partir de src/engine/${f}.ts. No editar a mano.\n${code}`);
  }
  console.log("motor sincronizado en", OUT, ":", FILES.join(", "));
}
