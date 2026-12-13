import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { normalizeWiringSpec } from "@jumperbench/core";
import { createJumperBenchMcpServer } from "../mcpServer.js";

it("keeps MCP wire selectors stable across a combined board removal, edit, cut and reconnect", async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-wire-edit-"));
  const { server } = createJumperBenchMcpServer({ dataDir });
  const client = new Client({ name: "wire-edits", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const diagramId = "wire-identity";
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: args });
    expect(result.isError, JSON.stringify(result.content)).toBeFalsy();
    return result.structuredContent as Record<string, any>;
  };
  const read = async () => normalizeWiringSpec((await call("read_wiring_diagram", { diagramId })).spec);
  try {
    await Promise.all([client.connect(a), server.connect(b)]);
    await call("render_wiring_diagram", { spec: {
      id: diagramId, title: "Wire edits",
      boards: [
        { id: "esp", catalogId: "mcu-esp32-s3" },
        { id: "gps", pins: { left: ["TX", "RX", "GND"] } },
        { id: "extra", pins: { left: ["P"] } },
      ],
      wires: [
        { from: "extra.P", to: "gps.GND" },
        { from: "esp.IO17", to: "gps.TX" },
        { id: "w2", from: "esp.IO18", to: "gps.RX" },
      ],
    } });
    const before = await read();
    const change = await call("edit_wiring_diagram", {
      diagramId, expectedRevision: 1, removeBoards: ["extra"],
      updateWires: [{ id: "w2", note: "keep this connection" }],
      removeWires: ["w2_3", "missing"],
      addWires: [{ from: "gps.TX", to: "esp.GPIO17" }, { from: "gps.GND", to: "esp.G" },
        { from: "esp.GND", to: "gps:gnd" }],
    });
    expect(change.appliedChanges).toContain("removed 1 wire(s)");
    expect(change.appliedChanges).toContain("added 1 wire(s)");
    const after = await read();
    expect(after.wires).toMatchObject([
      { id: "w2", fromRef: "esp.GPIO17", note: "keep this connection" },
      { fromRef: "gps.GND", toRef: "esp.GND" },
    ]);
    await call("change_diagram_history", { diagramId, expectedRevision: 2, direction: "undo", requestId: "wire-undo" });
    expect((await read()).wires).toEqual(before.wires);
    await call("change_diagram_history", { diagramId, expectedRevision: 3, direction: "redo", requestId: "wire-redo" });
    expect((await read()).wires).toEqual(after.wires);
  } finally {
    await Promise.allSettled([client.close(), server.close()]);
    await fs.rm(dataDir, { recursive: true, force: true });
  }
});
