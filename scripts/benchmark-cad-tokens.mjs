/**
 * After npm run build, run node scripts/benchmark-cad-tokens.mjs.
 * Set JUMPERBENCH_CAD_PYTHON for the complete build, validate, preview and print cycle.
 * No model API, hardware, existing diagrams or persistent state are used.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { getEncoding } from "js-tiktoken";
import { createJumperBenchMcpServer } from "../packages/server/dist/mcpServer.js";
import { DiagramStateStore } from "../packages/server/dist/store.js";

const tokenizer = getEncoding("o200k_base");
const cost = value => tokenizer.encode(JSON.stringify(value)).length;
const name = "manage_cad_assembly", diagramId = "cad-efficiency";
const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-cad-cost-"));
const kernel = !!process.env.JUMPERBENCH_CAD_PYTHON;
const resistors = Array.from({ length: 21 }, (_, i) => ({ id: "r" + i, kind: "resistor", value: "10kΩ" }));
const spec = { id: diagramId, title: "100 × 100 mm", wires: [], boards: [
  { id: "cpu", template: "espressif/esp32-c3-supermini" }, ...resistors,
] };
const cpu = { x: -36, y: 35, lift: 3, accuracy: "measured", source: "Fixture measurements" };
const opening = { op: "cut", shape: "box", axis: "y", width: 12, depth: 7, height: 15,
  attachedTo: "cpu", anchor: "USB", y: -0.5 };
const initial = {
  edits: { cpu, ...Object.fromEntries(resistors.map(({ id }, i) => [id, {
    x: (i % 7 - 3) * 13, y: 14 - Math.floor(i / 7) * 12,
  }])) },
  enclosure: { wall: 2, floor: 2, lid: 2, cornerRadius: 4, posts: [], openings: [opening] },
  probes: [{ id: "USB access", kind: "connector", attachedTo: "cpu", anchor: "USB",
    axis: "y", width: 10, depth: 5, distance: 20, clearance: 0.25 }],
  upsert: [{ id: "spacer", label: "Spacer", role: "printable", x: 35, y: 35, z: 12,
    angle: 0, accuracy: "estimated", features: [
      { op: "add", shape: "cylinder", radius: 4, height: 3 },
      { op: "cut", shape: "cylinder", radius: 1.5, height: 5, z: -1 },
    ] }],
};

async function scenario(full) {
  const dir = path.join(dataDir, full ? "full" : "compact");
  await new DiagramStateStore(dir).openDiagram(spec);
  const { server } = createJumperBenchMcpServer({ dataDir: dir });
  const client = new Client({ name: "cad-efficiency", version: "1" });
  const [a,b] = InMemoryTransport.createLinkedPair();
  const rows = [];
  const sample = async (label, action, params = {}) => {
    const args = { action, diagramId, ...(full && { detail: "full" }), ...params };
    const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 420_000 });
    assert.ok(!result.isError, JSON.stringify(result.content).slice(0, 250));
    const visible = Object.fromEntries(["content", "structuredContent", "isError"]
      .filter(key => result[key] !== undefined).map(key => [key, result[key]]));
    rows.push({ label, request: cost({ name, arguments: args }), data: cost(result.structuredContent), response: cost(visible) });
    return result.structuredContent;
  };
  try {
    await Promise.all([server.connect(a), client.connect(b)]);
    const guide = await sample("guide", "schema");
    assert.ok(guide.coordinates && guide.example);
    if (!full) {
      assert.ok((await sample("layout contract", "schema", { topic: "layout" })).layout);
      assert.ok((await sample("enclosure contract", "schema", { topic: "enclosure" })).enclosure);
    }
    await sample("initial inspect", "inspect");
    const first = await sample("set up", "edit", { expectedRevision: 0, patch: initial });
    const inspect = await sample("overview", "inspect");
    assert.equal(inspect.components.length, 23);
    const target = full ? inspect : await sample("inspect controller", "inspect", { ids: ["cpu"] });
    const controller = target.components.find(b => b.id === "cpu");
    assert.equal(controller.source, cpu.source);
    assert.ok(controller.worldAnchors.some(a => a.id === "USB" && a.x === cpu.x));
    assert.deepEqual((full ? target.design.enclosure : target).openings, [opening]);
    const edit = await sample("move controller", "edit", { expectedRevision: first.revision,
      patch: { edits: { cpu: { x: -35.75 } } } });
    const moved = (full ? edit : edit.changes).components.find(b => b.id === "cpu");
    assert.equal(moved.x, -35.75);
    assert.equal(moved.accuracy, cpu.accuracy);
    assert.equal(moved.worldAnchors.find(a => a.id === "USB").x, moved.x);
    if (!full) {
      assert.deepEqual(edit.changes.openings, [opening]);
      assert.deepEqual(edit.changes.probes, initial.probes);
      assert.equal(edit.needsValidation, true);
    }
    const outcome = { controller, moved };
    if (kernel) {
      const validation = await sample("validate", "validate", { clearance: 0.25, minWall: 1.2 });
      const preview = await sample("preview", "preview", { expectedRevision: edit.revision });
      const printed = await sample("print review", "workflow", { expectedRevision: preview.revision,
        profile: { engine: "builtin" }, clearance: 0.25, minWall: 1.2 });
      const report = full ? printed.preview.report : printed.report;
      assert.deepEqual(report.issues, validation.report.issues);
      assert.deepEqual(report.probes, validation.report.probes);
      assert.ok(report.issues.some(i => i.code === "unconfirmed"));
      assert.ok(report.probes.some(p => p.id === "USB access" && p.clear));
      const { status, reasons, manufacturing } = printed.review;
      assert.ok(printed.review.bundle?.token && manufacturing?.parts.length === 3);
      Object.assign(outcome, { status, reasons, geometryIssues: report.issues, probes: report.probes,
        slicerIssues: manufacturing.issues, print: manufacturing.parts.map(({id,size,predictedSize,fits}) =>
          ({id,size,predictedSize,fits})) });
    }
    const total = rows.reduce((sum,r) => sum + r.request + r.response, 0);
    return { rows, total, outcome };
  } finally {
    await client.close();
    await server.close();
  }
}

try {
  const full = await scenario(true), compact = await scenario(false);
  assert.deepEqual(compact.outcome, full.outcome);
  assert.ok(compact.total < full.total * 0.65, "Expected at least 35% lower overall context cost");
  console.log(JSON.stringify({ tokenizer: "o200k_base", kernel,
    methodology: "Totals include arguments and both visible response fields. Data column is structuredContent only, already included in response. No model output, host framing, discovery or billing.",
    full: full.rows, compact: compact.rows, fullTotal: full.total, compactTotal: compact.total,
    reductionPercent: +(100 * (1 - compact.total / full.total)).toFixed(1), contextChecks: "passed",
  }, null, 2));
} finally {
  await fs.rm(dataDir, { recursive: true, force: true, maxRetries: 3 });
}
