import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { unzipSync } from "fflate";
import { afterEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { cadBodySchema, defaultLayout, printerSettings } from "@jumperbench/core";
import { CadAssemblyService } from "../cadAssembly.js";
import { sha } from "../cadWorker.js";
import { createJumperBenchMcpServer } from "../mcpServer.js";
import { DiagramStateStore } from "../store.js";
import { LiveViewerServer } from "../liveServer.js";

const cleanup: (() => Promise<unknown>)[] = [];
afterEach(async () => { for (const fn of cleanup.splice(0).reverse()) await fn(); });

const diagramId = "cad-fixture";
const spec = { id: diagramId, title: "50 × 70 mm", boards: [{ id: "cpu", template: "espressif/esp32-c3-supermini" }], wires: [] };
const spacer = { id: "spacer", label: "Spacer", role: "printable", x: 0, y: 0, z: 12, angle: 0,
  accuracy: "estimated", features: [{ op: "add", shape: "cylinder", radius: 4, height: 3 },
    { op: "cut", shape: "cylinder", radius: 1.5, height: 5, z: -1 }] };

async function setup() {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-cad-"));
  cleanup.push(() => fs.rm(dataDir, { recursive: true, force: true, maxRetries: 3 }));
  const store = new DiagramStateStore(dataDir);
  const before = await store.openDiagram(spec);
  const cad = new CadAssemblyService(store);
  const call = (action: string, args = {}) => cad.request({ action, diagramId, ...args });
  return { call, store, dataDir, before };
}

describe("saved mechanical assemblies", () => {
  it("shares named printer profiles across circuits without changing either design", async () => {
    const { call, store, dataDir, before } = await setup();
    await store.openDiagram({ ...spec, id: "second" });
    const another = new CadAssemblyService(new DiagramStateStore(dataDir));
    const request = (printer: object) => call("profiles", { printer });
    const other = (printer: object) => another.request({ action: "profiles", diagramId: "second", printer });
    expect(await request({ op: "list" })).toMatchObject({ version: 0, defaultId: "generic",
      profiles: expect.arrayContaining([expect.objectContaining({ id: "a1-mini",
        settings: expect.objectContaining({ bed: [180,180,180] }) })]) });
    const { selectedId: id } = await request({ op: "duplicate", id: "a1", name: "Office", expectedVersion: 0 });
    const settings = printerSettings({ bed: [210,215,195], preset: "petg", shrinkage: 0.73 });
    await other({ op: "save", id, name: "Office PETG", settings, expectedVersion: 1 });
    await request({ op: "default", id, expectedVersion: 2 });
    const { file } = await other({ op: "export", id });
    expect(file).toEqual({ format: "jumperbench-printer-1", name: "Office PETG", settings });
    await expect(request({ op: "import", file, expectedVersion: 3 })).rejects.toThrow("already in use");
    const imported = await request({ op: "import", name: "Spare", file, expectedVersion: 3 });
    expect(imported.selectedId).not.toBe(id);
    expect(await other({ op: "delete", id, expectedVersion: 4 })).toMatchObject({ defaultId: "generic", version: 5 });
    expect(await request({ op: "export", id: imported.selectedId })).toMatchObject({ file: { settings } });
    expect(await call("poll")).toMatchObject({ revision: 0, canUndo: false });
    expect(await store.getSnapshot(diagramId)).toEqual(before);
    expect(await another.request({ action: "poll", diagramId: "second" })).toMatchObject({ revision: 0 });
  });

  it("keeps built-ins immutable, rejects invalid files and serializes concurrent library writes", async () => {
    const { call, dataDir } = await setup();
    const second = new CadAssemblyService(new DiagramStateStore(dataDir));
    const settings = printerSettings();
    for (const command of [
      { op: "delete", id: "generic" }, { op: "save", id: "a1", name: "A", settings },
      { op: "save", name: "Small", settings: { ...settings, bed: [1,2,3] } },
      { op: "save", name: "Bad layer", settings: { ...settings, layerHeight: 0.6 } },
      { op: "default", id: "missing" },
      { op: "import", file: { format: "jumperbench-printer-1", name: "Bad", settings: { ...settings, scale: 2 } } },
      { op: "import", file: { format: "other", name: "Bad", settings } },
    ]) await expect(call("profiles", { printer: { ...command, expectedVersion: 0 } })).rejects.toThrow();
    const printer = { op: "save", name: "Printer", settings, expectedVersion: 0 };
    const writes = await Promise.allSettled([call("profiles", { printer }),
      second.request({ action: "profiles", diagramId, printer: { ...printer, name: "Other" } })]);
    expect(writes.filter(w => w.status === "fulfilled")).toHaveLength(1);
    expect(await call("profiles", { printer: { op: "list" } })).toMatchObject({ version: 1 });
    await expect(call("slice", { profileId: "generic", profileVersion: 0 })).rejects.toThrow("changed");
    await expect(call("slice", { profileId: "generic", profile: {} })).rejects.toThrow("inline");
    await expect(call("slice", { profileId: "unknown" })).rejects.toThrow("Unknown printer");
  });

  it.skipIf(!process.env.JUMPERBENCH_CAD_PYTHON)("changes shrinkage and layer estimates while retaining the same exported solid", async () => {
    const { call } = await setup();
    const settings = printerSettings({ engine: "builtin", shrinkage: 0, layerHeight: 0.2 });
    const { selectedId: id } = await call("profiles", { printer: { op: "save", expectedVersion: 0, name: "Test", settings } });
    await call("profiles", { printer: { op: "default", expectedVersion: 1, id } });
    const first = await call("workflow", { expectedRevision: 0, patch: { upsert: [spacer] } });
    expect(first.review).toMatchObject({ printer: { name: "Test", id }, settings });
    const changed = { ...settings, shrinkage: 2, layerHeight: 0.1 };
    await call("profiles", { printer: { op: "save", expectedVersion: 2, id, name: "Changed", settings: changed } });
    expect((await call("inspect")).review).toEqual(first.review);
    const second = await call("workflow", { expectedRevision: 1, profileId: id, profileVersion: 3 });
    const stl = (r: typeof first) => (r.exports as {file: string; token: string}[]).find(f => f.file.endsWith(".stl"))!.token;
    const part = (r: typeof first) => (r.review as { manufacturing: { parts: { predictedSize: number[]; layers: number }[] } }).manufacturing.parts[0]!;
    expect(stl(second)).toBe(stl(first));
    expect(second.design).toEqual(first.design);
    expect(part(second).layers).toBeGreaterThan(part(first).layers);
    expect(part(second).predictedSize[0]).toBeLessThan(part(first).predictedSize[0]!);
    expect(second.review).toMatchObject({ printer: { name: "Changed", id }, settings: changed });
    await call("profiles", { printer: { op: "delete", expectedVersion: 3, id } });
    expect((await call("inspect")).review).toEqual(second.review);
    expect(await call("undo", { expectedRevision: 2 })).toMatchObject({ design: { bodies: [] } });
  }, 150_000);

  it("restores CAD history only to the matching circuit and detects damaged backups", async () => {
    const { call, store, before } = await setup();
    await call("edit", { expectedRevision: 0, patch: { upsert: [spacer] } });
    const { base64 } = await call("backup");
    const damaged = JSON.parse(Buffer.from(String(base64), "base64").toString());
    damaged.journal.design.bodies[0].x = 1;
    await expect(call("restore", { expectedRevision: 1, base64: Buffer.from(JSON.stringify(damaged)).toString("base64") }))
      .rejects.toThrow("integrity");
    await call("undo", { expectedRevision: 1 });
    await expect(call("restore", { expectedRevision: 1, base64 })).rejects.toThrow("expectedRevision 2");
    expect(await call("restore", { expectedRevision: 2, base64 })).toMatchObject({
      revision: 3, design: { bodies: [spacer] }, canUndo: true, canRedo: false, hasPreview: false,
    });
    expect(await store.getSnapshot(diagramId)).toEqual(before);
    await store.manageCircuit(diagramId, 1, "rename", "Another name");
    expect(await call("poll")).toMatchObject({ stale: false });
    expect(await call("restore", { expectedRevision: 3, base64 })).toMatchObject({
      revision: 4, design: { bodies: [spacer] }, canUndo: true,
    });
    await store.manageCircuit(diagramId, 2, "rename", "Another size 80 × 90 mm");
    await expect(call("restore", { expectedRevision: 4, base64 })).rejects.toThrow("matching circuit");
    await store.manageCircuit(diagramId, 3, "rename", "Another name");
    await store.saveState(diagramId, { wiredKeys: [], colorOverrides: {}, boardPositions: { cpu: { x: 100, y: 20 } } }, 4);
    await expect(call("restore", { expectedRevision: 4, base64 })).rejects.toThrow("matching circuit");
  });

  it("matches a legacy backup to a prior title without rolling back placement changes", async () => {
    const { call, store, before } = await setup();
    const { base64 } = await call("backup");
    const archive = JSON.parse(Buffer.from(String(base64), "base64").toString());
    delete archive.digest;
    archive.circuit = sha(JSON.stringify([before.spec, before.savedState?.boardPositions]));
    archive.journal.design.bodies = [cadBodySchema.parse({ ...spacer, role: "reference", id: "cpu" })];
    archive.digest = sha(JSON.stringify(archive));
    const legacy = Buffer.from(JSON.stringify(archive)).toString("base64");
    await store.manageCircuit(diagramId, 1, "rename", "New title");
    expect(await call("restore", { expectedRevision: 0, base64: legacy })).toMatchObject({
      revision: 1, design: { bodies: [{ binding: "component" }] },
    });
    await store.saveState(diagramId, { wiredKeys: [], colorOverrides: {}, boardPositions: { cpu: { x: 20, y: 10 } } }, 2);
    await expect(call("restore", { expectedRevision: 1, base64: legacy })).rejects.toThrow("matching circuit");
  });

  it("backs up a stale legacy design without reclassifying standalone references", async () => {
    const { call, store, dataDir, before } = await setup();
    const directory = path.join(dataDir, "cad", sha(diagramId));
    await fs.mkdir(directory, { recursive: true });
    const bodies = ["cpu", "external"].map(id => ({ ...spacer, role: "reference", id }));
    await fs.writeFile(path.join(directory, "assembly.json"), JSON.stringify({
      version: 1, revision: 1, circuit: sha(JSON.stringify([before.spec, before.savedState?.boardPositions])),
      design: { layout: defaultLayout(""), bodies }, past: [], future: [],
    }));
    await store.openDiagram({ ...spec, boards: [{ id: "r", kind: "resistor", value: "100" }] }, 1);
    await expect(call("preview", { expectedRevision: 1 })).rejects.toThrow(/Missing circuit component.*cpu/);
    const { base64 } = await call("backup");
    await store.openDiagram(spec, 2);
    expect(await call("restore", { expectedRevision: 1, base64 })).toMatchObject({
      design: { bodies: [{ binding: "component" }, { binding: "standalone" }] },
    });
  });

  it("keeps replacement poses bound across backup and history, and blocks orphaned previews", async () => {
    const { call, store } = await setup();
    const replacement = { ...spacer, role: "reference", id: "cpu", z: 0 };
    const separate = { ...spacer, role: "reference", id: "external", x: 20 };
    await call("edit", { expectedRevision: 0, patch: { upsert: [replacement, separate],
      edits: { cpu: { x: 12, y: 13, lift: 2 } } } });
    const { base64 } = await call("backup");
    await call("undo", { expectedRevision: 1 });
    await call("restore", { base64, expectedRevision: 2 });
    const changed = { ...spec, boards: [{ id: "r", kind: "resistor", value: "100" }] };
    await store.openDiagram(changed, 1);
    const error = /Missing circuit component.*cpu/;
    expect(await call("inspect")).toMatchObject({ stale: true, hasPreview: false,
      resolutionError: expect.stringMatching(error), design: { bodies: [
        { binding: "component" }, { binding: "standalone" },
      ] } });
    for (const action of ["edit", "workflow", "preview", "validate"]) {
      const patch = action === "edit" ? { edits: { r: { x: 4 } } } : undefined;
      await expect(call(action, { expectedRevision: 3, patch })).rejects.toThrow(error);
    }
    await expect(call("edit", { expectedRevision: 3, patch: { upsert: [replacement] } })).rejects.toThrow(error);
    const repaired = await call("edit", { expectedRevision: 3, patch: { remove: ["cpu"] } });
    expect(repaired.components).toMatchObject([{ id: "r" }, { id: "external", x: 20 }]);
    await expect(call("undo", { expectedRevision: 4 })).rejects.toThrow(error);
    await store.openDiagram(spec, 2);
    expect((await call("undo", { expectedRevision: 4 })).components).toMatchObject([
      { id: "cpu", x: 12, y: 13, z: 2 }, { id: "external", x: 20 },
    ]);
    await store.openDiagram(changed, 3);
    const detached = await call("edit", { expectedRevision: 5, patch: {
      upsert: [{ ...replacement, binding: "standalone", x: -10, y: 4 }] } });
    expect(detached.components).toContainEqual(expect.objectContaining({ id: "cpu", x: -10, y: 4 }));
    await store.openDiagram(spec, 4);
    expect((await call("inspect")).resolutionError).toMatch(/Standalone reference.*cpu/);
  });

  it("rejects a different component even when circuit title and dimensions match", async () => {
    const { call, store } = await setup();
    const { base64 } = await call("backup");
    await store.openDiagram({ ...spec, boards: [{ id: "cpu", kind: "resistor", value: "100" }] }, 1);
    await expect(call("restore", { expectedRevision: 0, base64 })).rejects.toThrow("matching circuit");
  });

  it("rejects invalid settings before publishing a review", async () => {
    const { call } = await setup();
    for (const opts of [{ profile: { nozzle: 0.4, layerHeight: 0.5 } }, { corrections: { maxPasses: 10 } },
      { layer: 0 }, { profile: { command: "unknown" } }]) {
      await expect(call("workflow", { expectedRevision: 0, ...opts })).rejects.toThrow();
    }
    expect(await call("poll")).toMatchObject({ revision: 0, hasPreview: false });
  });

  it.skipIf(!process.env.JUMPERBENCH_CAD_PYTHON)("checks access, corrects and slices a case, then invalidates its bundle on undo", async () => {
    const { call, store, before } = await setup();
    const enclosure = { wall: 0.8, lid: 1.5, floor: 1.5, cornerRadius: 4, posts: [], openings: [],
      lip: { width: 1.2, height: 2, gap: 0.3 } };
    const patch = { enclosure, edits: { cpu: { x: -8, y: 23 } }, probes: [{ id: "USB", kind: "connector",
      attachedTo: "cpu", anchor: "USB", axis: "y", width: 12, depth: 6, distance: 18, clearance: 0.25 }] };
    const outcome = await call("workflow", { expectedRevision: 0, patch, profile: { engine: "builtin" }, minWall: 1.2,
      corrections: { openAccess: true, thicken: true, vents: { x: 0, y: -12, width: 3, length: 18, count: 5, spacing: 6 } } });
    expect(outcome).toMatchObject({ revision: 1, hasPreview: true, design: { enclosure: { wall: 1.2 } },
      preview: { report: { probes: [{ clear: true }] } }, review: { status: "review" } });
    const { bundle, independent } = outcome.review as { bundle: { token: string }; independent: { parts: unknown[] } };
    expect(independent.parts).toHaveLength(2);
    const { base64 } = await call("mesh", { token: bundle.token });
    const files = unzipSync(Buffer.from(String(base64), "base64"));
    expect(Object.keys(files)).toEqual(expect.arrayContaining(["assembly.png", "report.json", "design.json"]));
    for (const ext of ["step", "stl", "3mf"]) expect(Object.keys(files).filter(n => n.endsWith("." + ext))).toHaveLength(2);
    expect((await call("inspect")).review).toEqual(outcome.review);
    await call("undo", { expectedRevision: 1 });
    await expect(call("mesh", { token: bundle.token })).rejects.toThrow("stale");
    expect(await store.getSnapshot(diagramId)).toEqual(before);
  }, 180_000);

  it("executes one writer at a time across store instances without changing electrical state", async () => {
    const { call, dataDir, store, before } = await setup();
    const separate = new CadAssemblyService(new DiagramStateStore(dataDir));
    const args = { expectedRevision: 0, patch: { upsert: [spacer], edits: { cpu: { x: 4 } } } };
    const writes = await Promise.allSettled([call("edit", args), separate.request({ ...args, action: "edit", diagramId })]);
    expect(writes.filter(r => r.status === "fulfilled")).toHaveLength(1);
    await expect(call("edit", args)).rejects.toThrow("expectedRevision 1");
    expect(await separate.request({ action: "inspect", diagramId })).toMatchObject({
      revision: 1, canUndo: true, design: { bodies: [spacer] }, components: [{ id: "cpu", x: 4 }, { id: "spacer" }],
    });
    expect(await call("undo", { expectedRevision: 1 })).toMatchObject({ revision: 2, design: { bodies: [] } });
    expect(await call("redo", { expectedRevision: 2 })).toMatchObject({ revision: 3, design: { bodies: [spacer] } });
    expect(await store.getSnapshot(diagramId)).toEqual(before);
    await store.openDiagram({ ...spec, title: "Edited 90 x 80 mm" }, 1);
    expect(await call("poll")).toMatchObject({ revision: 3, stale: true });
    await expect(call("export", { expectedRevision: 3 })).rejects.toThrow("changed");
  });

  it("does not retain a verification claim when an agent changes the measured dimensions", async () => {
    const { call } = await setup();
    await call("edit", { expectedRevision: 0, patch: { edits: { cpu: { width: 19, accuracy: "measured", source: "Calipers" } } } });
    const moved = await call("edit", { expectedRevision: 1, patch: { edits: { cpu: { x: 2 } } } });
    expect(moved.components).toMatchObject([{ accuracy: "measured" }]);
    const resized = await call("edit", { expectedRevision: 2, patch: { edits: { cpu: { height: 8 } } } });
    expect(resized.components).toMatchObject([{ accuracy: "estimated" }]);
  });

  it("invalidates stale mounting measurements for both shared layouts and agent edits", async () => {
    const { call } = await setup();
    const measured = { lift: 3, accuracy: "verified", source: "Calipers" };
    const share = (expectedRevision: number, lift: number) => call("saveLayout", { expectedRevision,
      layout: { ...defaultLayout(""), edits: { cpu: { ...measured, x: expectedRevision, lift } } } });
    await share(0, 3);
    expect((await share(1, 3)).components).toMatchObject([{ accuracy: "verified", source: "Calipers" }]);
    expect((await share(2, 0)).design).toMatchObject({ layout: { edits: {
      cpu: { lift: 0, accuracy: "estimated" },
    } } });
    expect(JSON.stringify((await call("inspect")).design)).not.toContain("Calipers");
    await call("undo", { expectedRevision: 3 });
    const changed = await call("edit", { expectedRevision: 4, patch: { edits: { cpu: { lift: 0 } } } });
    expect(changed.components).toMatchObject([{ accuracy: "estimated", z: 0 }]);
  });

  it("rejects broken references, unknown fields, missing evidence and unlinked STEP paths", async () => {
    const { call } = await setup();
    for (const patch of [{ upsert: [{ ...spacer, attachedTo: "missing" }] },
      { upsert: [{ ...spacer, accuracy: "verified" }] }, { upsert: [{ ...spacer, assetId: "a".repeat(64) }] },
      { edits: { cpu: { height: -1 } } }, { edits: { unknown: { angle: 0 } } }, { unknown: true }])
      await expect(call("edit", { expectedRevision: 0, patch })).rejects.toThrow();
    await expect(call("importStep", { path: "../external.step" })).rejects.toThrow();
    await expect(call("importStep", { base64: "Zm9v" })).rejects.toThrow("STEP");
    await expect(call("mesh", { token: "c".repeat(64) })).rejects.toThrow("Unknown");
    expect(await call("poll")).toMatchObject({ revision: 0 });
  });

  it("shares edits between the model, app and live viewer and returns the schema on demand", async () => {
    const { dataDir, store } = await setup();
    const { server } = createJumperBenchMcpServer({ dataDir });
    const client = new Client({ name: "cad-tests", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([client.connect(a), server.connect(b)]);
    cleanup.push(() => server.close(), () => client.close());
    const name = "manage_cad_assembly";
    const run = (action: string, args = {}) => client.callTool({ name, arguments: { action, diagramId, ...args } });
    expect((await client.listTools()).tools.find(t => t.name === name)?._meta).toMatchObject({ ui: { visibility: ["model", "app"] } });
    expect((await run("schema", { detail: "full" })).structuredContent).toHaveProperty("design");
    expect((await run("edit", { patch: { upsert: [spacer] }, expectedRevision: 0 })).structuredContent).toHaveProperty("revision", 1);
    const live = new LiveViewerServer({ store, port: 0 });
    const url = await live.start();
    cleanup.push(() => live.stop());
    const post = (args: object, origin = url) => fetch(url + "/api/cad", { method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify({ diagramId, ...args }) });
    expect((await run("profiles", { printer: { op: "default", id: "mk4s", expectedVersion: 0 } })).structuredContent)
      .toMatchObject({ version: 1, defaultId: "mk4s" });
    expect(await (await post({ action: "profiles", printer: { op: "list" } })).json())
      .toMatchObject({ version: 1, defaultId: "mk4s" });
    const result = await (await post({ action: "inspect" })).json();
    expect(result.design.bodies).toEqual([spacer]);
    const reads = await Promise.all(Array.from({ length: 24 }, () => post({ action: "poll" })));
    for (const response of reads) expect(await response.json()).toMatchObject({ revision: 1 });
    result.design.layout.edits.cpu = { angle: 90 };
    expect((await post({ action: "saveLayout", layout: result.design.layout, expectedRevision: 1 })).ok).toBe(true);
    expect((await run("inspect", { detail: "full" })).structuredContent).toMatchObject({
      revision: 2, design: { bodies: [spacer], layout: { edits: { cpu: { angle: 90 } } } },
    });
    expect((await post({ action: "poll" }, "https://example.com")).ok).toBe(false);
  });

  it.skipIf(!process.env.JUMPERBENCH_CAD_PYTHON)("round trips a real STEP model through the kernel and invalidates old meshes", async () => {
    const { call } = await setup();
    await call("edit", { patch: { upsert: [spacer] }, expectedRevision: 0 });
    const result = await call("export", { formats: ["step"], expectedRevision: 1 });
    const step = (result.files as { token: string }[])[0]!;
    const { base64 } = await call("mesh", { token: step.token });
    const imported = await call("importStep", { base64 });
    expect(imported).toMatchObject({ report: { solids: 1 } });
    // STEP preserves the world placement at Z=12. Shift the copy down to the board.
    const model = { ...spacer, role: "reference", id: "second", x: 20, z: -12, assetId: imported.assetId, features: [] };
    await call("edit", { patch: { upsert: [model] }, expectedRevision: 2 });
    await expect(call("mesh", { token: step.token })).rejects.toThrow("stale");
    const measured = await call("measure", { ids: ["spacer", "second"] });
    expect(measured).toMatchObject({ report: { distance: expect.closeTo(15, 4), overlapVolume: 0 } });
    const trial = await call("validate", { patch: { upsert: [{ ...model, x: 1, z: 0 }] } });
    expect(trial).toMatchObject({ trial: true, report: { valid: false } });
    expect(await call("poll")).toMatchObject({ revision: 3 });
    const preview = await call("preview", { expectedRevision: 3 });
    expect(preview).toMatchObject({ revision: 4, hasPreview: true });
    const { image } = await call("render", { ids: ["second"] });
    expect(image).toMatchObject({ mimeType: "image/png" });
  }, 120000);
});
