import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { createJumperBenchMcpServer } from "../mcpServer.js";
import { DiagramStateStore } from "../store.js";

const diagramId = "compact";
const disposers: (() => Promise<unknown>)[] = [];
afterEach(async () => { for (const close of disposers.splice(0).reverse()) await close(); });
async function setup() {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "cad-summary-"));
  disposers.push(() => fs.rm(dataDir, { recursive: true, force: true, maxRetries: 3 }));
  const store = new DiagramStateStore(dataDir);
  const spec = { id: diagramId, title: "Compact test", boards: [
    { id: "cpu", template: "espressif/esp32-c3-supermini" },
    { id: "r", kind: "resistor", value: "10kΩ" },
  ], wires: [] };
  await store.openDiagram(spec);
  const { server } = createJumperBenchMcpServer({ dataDir });
  const client = new Client({ name: "compact", version: "1" });
  const [a,b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  disposers.push(() => server.close(), () => client.close());
  const request = (action: string, params = {}) => client.callTool({
    name: "manage_cad_assembly", arguments: { action, diagramId, ...params },
  }, undefined, { timeout: 120_000 });
  const call = async (action: string, params = {}) => {
    const result = await request(action, params);
    if (result.isError) throw Error(JSON.stringify(result.content));
    return result.structuredContent!;
  };
  return { call, request, store, spec };
}

const child = { id: "switch", label: "Button", role: "reference", x: 1, y: 1, z: 0,
  angle: 0, accuracy: "measured", source: "Caliper notes", attachedTo: "cpu", anchor: "USB",
  features: [{ op: "add", shape: "box", width: 2, depth: 2, height: 1 }] };
const { anchor: _anchor, ...armBase } = child;
const arm = { ...armBase, id: "arm", attachedTo: "switch" };
const opening = { op: "cut", shape: "box", width: 4, depth: 2, height: 5, attachedTo: "arm" };
const enclosure = { wall: 2, floor: 1, lid: 1, cornerRadius: 1, posts: [], openings: [opening] };
const probe = { id: "Button access", kind: "button", distance: 10, attachedTo: "switch", radius: 3 };
const initial = { upsert: [arm, child], enclosure, probes: [probe],
  edits: { cpu: { lift: 3, x: 0, y: 0, accuracy: "verified", source: "Sample board" } } };

describe("CAD model-facing context", () => {
  it("returns topic contracts and full data explicitly, rejects misplaced options before writes", async () => {
    const { call } = await setup();
    const guide = await call("schema");
    expect(guide.topics).toContain("modeling");
    expect(guide.example).toBeDefined();
    expect(guide).not.toHaveProperty("library");
    const complete = await call("schema", { detail: "full" });
    expect(complete).toHaveProperty("design");
    for (const topic of guide.topics as string[]) {
      const part = await call("schema", { topic });
      expect(JSON.stringify(part).length).toBeLessThan(JSON.stringify(complete).length);
      if (topic === "modeling") expect(part.body).toMatchObject({ properties: { features: { type: "array" } } });
      if (topic === "references") expect(part.library).toEqual(complete.library);
      if (topic === "printing") expect(part.printer).toEqual(complete.printer);
    }
    await expect(call("edit", { expectedRevision: 0, topic: "layout", patch: initial })).rejects.toThrow("topic");
    await expect(call("edit", { expectedRevision: 0, detail: "files", patch: initial })).rejects.toThrow("inspect");
    expect((await call("poll")).revision).toBe(0);
  });

  it("retains exact selected geometry and includes transitive dependencies in change receipts", async () => {
    const { call, store, spec } = await setup();
    await call("edit", { expectedRevision: 0, patch: initial });
    const summary = await call("inspect");
    expect(summary).toMatchObject({ revision: 1, units: "mm", hasPreview: false, needsValidation: true,
      components: expect.arrayContaining([expect.objectContaining({ id: "cpu", x: 0, z: 3, accuracy: "verified",
        anchors: expect.arrayContaining(["USB"]), envelope: expect.objectContaining({ width: 18 }) })]) });
    expect(summary).not.toHaveProperty("design");
    const result = await call("edit", { expectedRevision: 1, patch: { edits: { cpu: { x: 0.125 } } } });
    expect(result).toMatchObject({ revision: 2, needsValidation: true,
      invalidated: ["preview","review","exports"], changes: {
        changedIds: ["cpu"], openings: [opening], probes: [probe], components: expect.arrayContaining([
          expect.objectContaining({ id: "cpu", x: 0.125, source: "Sample board", accuracy: "verified" }),
          expect.objectContaining({ id: "switch", x: 1.125 }), expect.objectContaining({ id: "arm", x: 2.125 }),
        ]),
      } });
    const full = await call("inspect", { detail: "full" });
    const focused = await call("inspect", { ids: ["cpu","missing"] });
    expect(focused).toMatchObject({ missingIds: ["missing"], edits: { cpu: { x: 0.125 } },
      openings: [opening], probes: [probe], bodies: [arm, child] });
    const exact = (full.components as { id: string }[]).filter(c => c.id !== "r");
    expect(focused.components).toEqual(exact);
    expect((result.changes as { components: unknown }).components).toEqual(exact);
    expect(await call("inspect", { ids: ["case-base"] })).toMatchObject({ enclosure, probes: [probe] });
    expect(await call("undo", { expectedRevision: 2 })).toMatchObject({ changes: { changedIds: ["cpu"] } });
    expect(await call("redo", { expectedRevision: 3 })).toMatchObject({ changes: { changedIds: ["cpu"] } });
    await store.openDiagram({ ...spec, boards: [spec.boards[1]!] }, 1);
    expect(await call("inspect")).toMatchObject({ stale: true, hasPreview: false,
      resolutionError: expect.stringContaining("cpu"), unresolvedBodies: ["arm", "switch"] });
  });

  it("requires explicit transfer of backup bytes, including in text-only responses", async () => {
    const { request, call } = await setup();
    await call("edit", { expectedRevision: 0, patch: initial });
    const response = await request("backup");
    const full = await call("backup", { detail: "full" });
    expect(response.structuredContent).toMatchObject({ file: full.file, bytes: full.bytes });
    expect(JSON.stringify(response)).not.toContain(full.base64 as string);
    expect(await call("restore", { expectedRevision: 1, base64: full.base64 })).toMatchObject({ revision: 2 });
  });

  it.skipIf(!process.env.JUMPERBENCH_CAD_PYTHON)("keeps collision details and failing probes even for unrelated selections", async () => {
    const { call } = await setup();
    const patch = { ...initial, enclosure: null, edits: { cpu: { x: 0, y: 0 }, r: { x: 0, y: 0, lift: 3 } },
      probes: [{ id: "access", kind: "tool", x: 0, y: 0, z: 0, distance: 10, radius: 2 }] };
    const result = await call("preview", { expectedRevision: (await call("edit", { patch, expectedRevision: 0 })).revision });
    const full = await call("inspect", { detail: "full" });
    const { report, meshes } = full.preview as { report: { issues: unknown[]; probes: unknown[] }; meshes: {token:string}[] };
    expect(result).toMatchObject({ report: { valid: false, issues: report.issues, probes: report.probes } });
    expect(report.probes).toMatchObject([{ id: "access", clear: false }]);
    expect(await call("inspect", { ids: ["arm"] })).toMatchObject({ report: { issues: report.issues, probes: report.probes } });
    expect((await call("inspect", { detail: "validation" })).report).toEqual(report);
    expect((await call("inspect", { detail: "files" })).meshes).toEqual(meshes);
    const token = meshes[0]!.token;
    expect(await call("mesh", { token })).not.toHaveProperty("base64");
    expect(await call("mesh", { token, detail: "full" })).toHaveProperty("base64");
  }, 120_000);
});
