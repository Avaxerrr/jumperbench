import fs from "node:fs/promises";
import os from "node:os";
import { invokeCadWorker } from "./cadWorker.js";
import { createInterface } from "node:readline/promises";
import { getViewerRelease } from "./htmlBuilder.js";
import { APP_VERSION } from "./version.js";
import { SoftwareUpdates, newer } from "./softwareUpdates.js";

// A real solid catches missing native libraries as well as a broken Python path.
// The optional probe is deliberately separate from the updater's startup check.
export async function checkCadInstallation(invoke = invokeCadWorker) {
  try {
    const report = JSON.parse(await invoke(os.tmpdir(), {
      action: "validate", board: { width: 10, depth: 20, thickness: 1.5 }, bodies: [],
    }, "worker"));
    const solid = report.bodies?.[0];
    if (!report.valid || solid?.id !== "perfboard" || solid.solids !== 1 ||
        !Number.isFinite(solid.volume) || Math.abs(solid.volume - 300) > 1e-6)
      throw Error("Unexpected test solid.");
    return "CAD ready. CadQuery verified a 10 × 20 × 1.5 mm solid.";
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Worker check failed.";
    return "Optional 3D solids unavailable. " + reason +
      (reason.includes("JUMPERBENCH_CAD_PYTHON") ? "" : " Check JUMPERBENCH_CAD_PYTHON and cad/requirements.txt.");
  }
}

async function confirm(args: string[], message: string) {
  if (args.includes("--yes")) return true;
  if (!process.stdin.isTTY) throw Error("Review the release and confirm interactively or with --yes.");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try { return /^y(es)?$/i.test((await rl.question(message + " [y/N] ")).trim()); }
  finally { rl.close(); }
}

export async function updateCommand(command: string, args: string[]) {
  const manager = new SoftwareUpdates();
  if (command === "doctor") {
    const viewer = await getViewerRelease();
    const core = JSON.parse(await fs.readFile(new URL("../package.json", import.meta.resolve("@jumperbench/core")), "utf8"));
    if (core.version !== APP_VERSION || viewer.version !== APP_VERSION || !viewer.build)
      throw Error("Server, core and viewer versions must agree. Rebuild or roll back.");
    for (const file of ["cad/worker.py", "cad/requirements.txt", "firmware/jb-stock.json"])
      await fs.access(new URL("../" + file, import.meta.url));
    if (args.includes("--verify-release")) return console.log(APP_VERSION);
    console.log("JumperBench", APP_VERSION, "· UI", viewer.build, "· Node", process.version);
    console.log("Core, viewer, CAD worker and firmware manifest present.");
    console.log("Optional CAD Python:", process.env.JUMPERBENCH_CAD_PYTHON || "system default",
      "· Native slicer:", process.env.JUMPERBENCH_SLICER || "not configured");
    console.log(await checkCadInstallation());
    console.log("Installation:", process.env.JUMPERBENCH_LAUNCHER_VERSION ? manager.folder : "source or unmanaged");
    console.log("Selected versions:", await manager.selected());
    if (await fs.stat(manager.folder + "/busy").catch(() => undefined))
      console.log("Update lock present. If no updater is running, remove the empty busy directory in this installation.");
    return;
  }
  if (command === "rollback") {
    const { previous } = await manager.selected();
    if (!previous) throw Error("No previous installation is available.");
    if (await confirm(args, "Select v" + previous + " for the next start?"))
      console.log("Next start:", (await manager.run({ action: "rollback", version: previous })).next);
    return;
  }
  const result = await manager.run({ action: "check" });
  if (result.warning) throw Error(result.warning);
  const r = result.release;
  console.log("Running", result.running, "· Next start", result.next, "· Latest stable", r?.version ?? "unavailable");
  if (!r || !newer(r.version, result.next)) return;
  console.log(r.notes.replace(/[\x00-\x09\x0B-\x1F\x7F-\x9F]/g, ""));
  if (args.includes("--check")) return;
  if (!result.managed) throw Error("Use Git to update this checkout or install the managed npm package.");
  if (!r.digest) throw Error("This release has no verified distribution ZIP.");
  if (await confirm(args, "Install v" + r.version + " for the next start?")) {
    const next = await manager.run({ action: "install", version: r.version, digest: r.digest });
    console.log("Selected v" + next.next + " for the next start. Running v" + next.running + ".");
    console.log("Save your work, then restart the server. In Codex Desktop, fully quit and reopen Codex. For standalone use, stop the server with Ctrl+C and run jumperbench open again.");
  }
}
