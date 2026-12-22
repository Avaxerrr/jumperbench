import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { createJumperBenchMcpServer } from "../mcpServer.js";

it("guards new stock overrides, permits custom designs and repairs legacy parts in one undoable MCP transaction", async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-stock-"));
  const { server } = createJumperBenchMcpServer({ dataDir });
  const client = new Client({ name: "stock-check", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const diagramId = "stock-check";
  const spec = { id: diagramId, title: "Stock", boards: [
    { id: "r", kind: "resistor", pins: { left: ["A"], top: ["B"] } },
    { id: "other", catalogId: "resistor-10k" },
  ], wires: [{ from: "r.B", to: "other.A" }] };
  const call = async (name: string, args: object, rejected = false) => {
    const r = await client.callTool({ name, arguments: { diagramId, ...args } });
    expect(!!r.isError, JSON.stringify(r.content)).toBe(rejected);
    return r.structuredContent;
  };
  try {
    await Promise.all([server.connect(b), client.connect(a)]);
    await call("render_wiring_diagram", { spec }, true);
    await call("render_wiring_diagram", { spec, allowCustomGeometry: true });
    expect(await call("read_wiring_diagram", {})).toMatchObject({ revision: 1, stock: [{ id: "r", canRestore: true }] });
    expect(await call("read_wiring_diagram", { boardIds: ["other"] })).not.toHaveProperty("stock");
    await call("edit_wiring_diagram", { expectedRevision: 1, addBoards: [{ ...spec.boards[0], id: "bad" }] }, true);
    await call("edit_wiring_diagram", { expectedRevision: 1, updateBoards: [{ id: "r", value: "10kΩ" }] });
    await call("edit_wiring_diagram", { expectedRevision: 2, restoreStockGeometry: ["r"], dryRun: true });
    expect(await call("read_wiring_diagram", {})).toHaveProperty("stock");
    await call("edit_wiring_diagram", { expectedRevision: 2, restoreStockGeometry: ["r"] });
    const restored = await call("read_wiring_diagram", {});
    expect(restored).not.toHaveProperty("stock");
    expect(restored).toMatchObject({ revision: 3, spec: { wires: spec.wires } });
    await call("change_diagram_history", { expectedRevision: 3, direction: "undo", requestId: "stock-undo" });
    expect(await call("read_wiring_diagram", {})).toMatchObject({ revision: 4, stock: [{ id: "r" }] });
    expect(await call("render_wiring_diagram", {})).toHaveProperty("stock");
  } finally {
    await client.close();
    await server.close();
    await fs.rm(dataDir, { recursive: true, force: true, maxRetries: 3 });
  }
});
