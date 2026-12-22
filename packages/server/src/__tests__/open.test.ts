import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cliDataDirectory, configureCad, runStandalone, startStandalone, windowsShortcut } from "../open.js";
import { DiagramStateStore } from "../store.js";
import type { LiveViewerServer } from "../liveServer.js";

let folder: string;
const viewers = new Set<LiveViewerServer>();
beforeEach(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), "jb manual "));
  const filename = path.join(folder, "app.html");
  await fs.writeFile(filename, '<html><head><meta name="jumperbench-build" content="test"><meta name="jumperbench-version" content="1.0.0"></head></html>');
  vi.stubEnv("JUMPERBENCH_APP_HTML", filename);
  vi.stubEnv("JUMPERBENCH_DATA_DIR", undefined);
});
afterEach(async () => {
  for (const viewer of viewers) await viewer.stop();
  viewers.clear();
  vi.unstubAllEnvs();
  await fs.rm(folder, { recursive: true, force: true });
});
async function launch(dir = folder, port?: number) {
  const result = await startStandalone(dir, port);
  if (result.viewer) viewers.add(result.viewer);
  return result;
}

it("starts an editable blank bench once, reuses it and shares edits with a second store", async () => {
  const { viewer, url } = await launch();
  expect(viewer).toBeDefined();
  expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  expect(await (await fetch(url)).text()).toContain("__JUMPERBENCH_LIVE_SERVER__");
  const bench = (await (await fetch(url + "/api/updates")).json()).snapshots[0];
  expect(bench.spec).toMatchObject({ title: "Bench 1", boards: [], wires: [] });
  const store = new DiagramStateStore(folder);
  await store.editDiagram(bench.diagramId, bench.revision, spec => ({ ...spec, title: "From MCP" }), { source: "ai", label: "Rename" });
  expect(await launch()).toEqual({ url, viewer: undefined });
  const { spec, revision } = await (await fetch(url + "/api/diagram")).json();
  expect(spec.title).toBe("From MCP");
  const saved = await fetch(url + "/api/state/" + bench.diagramId, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expectedRevision: revision, specOverride: { ...spec, title: "From browser" } }),
  });
  expect(saved.ok).toBe(true);
  expect((await store.getLastSpec())?.title).toBe("From browser");
  expect(await store.listDiagrams()).toHaveLength(1);
  await viewer!.stop();
  const fresh = await launch();
  expect(fresh.url).toBe(url);
  expect((await (await fetch(url + "/api/diagram")).json()).spec.title).toBe("From browser");
});

it("shares one initial bench across concurrent launches and never opens the wrong directory", async () => {
  const [one, two] = await Promise.all([launch(), launch()]);
  expect(one.url).toBe(two.url);
  expect(viewers.size).toBe(1);
  expect(await new DiagramStateStore(folder).listDiagrams()).toHaveLength(1);
  const other = path.join(folder, "different");
  await expect(launch(other, Number(new URL(one.url).port))).rejects.toThrow(/different server/);
  expect(await new DiagramStateStore(other).listDiagrams()).toHaveLength(0);
  expect((await launch(other, 0)).url).not.toBe(one.url);
});

it("leaves saved circuits and library intact when the last circuit marker is absent", async () => {
  const store = new DiagramStateStore(folder);
  await store.saveState("saved", { wiredKeys: [], colorOverrides: {},
    specOverride: { id: "saved", title: "Saved before launch", boards: [], wires: [] } }, 0);
  expect(await store.getLastSpec()).toBeUndefined();
  const before = await store.getSnapshot("saved");
  await launch();
  expect(await store.getSnapshot("saved")).toEqual(before);
  expect((await store.getLastSpec())?.id).toBe("saved");
  expect(await store.listDiagrams()).toHaveLength(1);
});

it("keeps explicit, environment and legacy data directories in priority order", async () => {
  const resolve = (dir?: string) => cliDataDirectory(dir, folder, folder);
  expect(resolve()).toBe(path.join(folder, ".jumperbench-data"));
  const legacy = path.join(folder, "jumperbench-data");
  await fs.mkdir(legacy);
  await fs.writeFile(path.join(legacy, "state.json"), "{}");
  expect(resolve()).toBe(legacy);
  vi.stubEnv("JUMPERBENCH_DATA_DIR", folder);
  expect(resolve()).toBe(folder);
  expect(resolve(legacy)).toBe(legacy);
});

it("uses the local CAD environment but preserves the configured interpreter", async () => {
  vi.stubEnv("JUMPERBENCH_CAD_PYTHON", undefined);
  const python = path.join(folder, ".jumperbench", "cadenv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
  await fs.mkdir(path.dirname(python), { recursive: true });
  await fs.writeFile(python, "");
  configureCad(folder);
  expect(process.env.JUMPERBENCH_CAD_PYTHON).toBe(python);
  vi.stubEnv("JUMPERBENCH_CAD_PYTHON", "custom");
  configureCad(folder);
  expect(process.env.JUMPERBENCH_CAD_PYTHON).toBe("custom");
});

it("rejects malformed arguments before launching anything", async () => {
  await expect(runStandalone("open", ["--port", "70000"])).rejects.toThrow(/port/);
  await expect(runStandalone("open", ["--data-dir="])).rejects.toThrow(/Missing/);
  await expect(runStandalone("open", ["--output", "example"])).rejects.toThrow(/only/);
  await expect(runStandalone("shortcut", ["--no-browser"])).rejects.toThrow(/only/);
});

it.runIf(process.platform === "win32")("creates a real .lnk in a temporary folder and preserves existing files", async () => {
  const shortcut = path.join(folder, "Test Shortcut.lnk");
  const dir = path.join(folder, "Jack's circuit & parts");
  const args = ["launcher.js", "open", "--data-dir", dir];
  expect(await windowsShortcut(args, shortcut)).toBe(shortcut);
  const { stdout } = await promisify(execFile)("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
    "(New-Object -ComObject WScript.Shell).CreateShortcut($env:JB_LINK).Arguments"],
    { windowsHide: true, env: { ...process.env, JB_LINK: shortcut } });
  expect(stdout.trim()).toBe(args.map(value => '"' + value + '"').join(" "));
  await expect(windowsShortcut(["different"], shortcut)).rejects.toThrow(/already exists/);
}, 20000);
