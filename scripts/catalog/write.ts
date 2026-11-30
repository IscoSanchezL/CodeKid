import { writeFileSync } from "node:fs";
import { build, FILE } from "./seed";

writeFileSync(FILE, build());
console.log("escrito", FILE);
