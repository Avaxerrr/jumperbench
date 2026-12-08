import { validatePartCatalog, getAllComponentTemplates } from "../packages/core/dist/index.js";
const errors = validatePartCatalog();
if (errors.length) {
  for (const error of errors) console.error(error);
  process.exitCode = 1;
} else console.log(`Validated ${getAllComponentTemplates().length} catalog entries (pins, properties, artwork and references).`);
