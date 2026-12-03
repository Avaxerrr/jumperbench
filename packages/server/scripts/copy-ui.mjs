import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcHtml = path.resolve(__dirname, "../../ui/dist/index.html");
const destDir = path.resolve(__dirname, "../assets");
const destHtml = path.join(destDir, "viewer.html");

await fs.mkdir(destDir, { recursive: true });
await fs.copyFile(srcHtml, destHtml);
console.log(`[jumperbench] Bundled UI asset -> ${path.relative(process.cwd(), destHtml)}`);
