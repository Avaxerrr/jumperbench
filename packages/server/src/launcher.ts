#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { SoftwareUpdates } from "./softwareUpdates.js";
import { APP_VERSION } from "./version.js";

// Only distribution packages opt into version management. Running a checkout
// never redirects a developer's CLI to a different tree.
const pkg = JSON.parse(await fs.readFile(new URL("../package.json", import.meta.url), "utf8"));
let entry = new URL("./cli.js", import.meta.url);
delete process.env.JUMPERBENCH_LAUNCHER_VERSION;
if (pkg.jumperbenchLauncher === 1) {
  process.env.JUMPERBENCH_LAUNCHER_VERSION = APP_VERSION;
  const manager = new SoftwareUpdates();
  // Keep recovery available even if the staged runtime is broken.
  if (process.argv[2] !== "rollback") {
    const { active } = await manager.selected();
    if (active !== APP_VERSION) {
      const folder = path.join(manager.folder, active);
      const receipt = JSON.parse(await fs.readFile(path.join(folder, "receipt.json"), "utf8"));
      if (receipt.version !== active) throw Error("Missing release receipt. Run jumperbench rollback.");
      entry = pathToFileURL(path.join(folder, "dist", "cli.js"));
    }
  }
}
await import(entry.href);
