#!/usr/bin/env node
// Keep version selection and rollback in the same launcher as jumperbench.
const first = process.argv[2];
if (!first || (first.startsWith("-") && first !== "--help" && first !== "-h")) {
  process.argv.splice(2, 0, "open");
}
await import("./launcher.js");
