import { writeFileSync } from "node:fs";
import { REFRESH_FILE, refreshSql } from "./seed";

// 0015 es una siembra ya aplicada y no se vuelve a generar; los cambios del catálogo van en migraciones nuevas.
writeFileSync(REFRESH_FILE, refreshSql());
console.log("escrito", REFRESH_FILE);
