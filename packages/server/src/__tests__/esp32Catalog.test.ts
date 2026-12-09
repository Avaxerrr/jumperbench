import { normalizeWiringSpec } from "@jumperbench/core";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { createJumperBenchMcpServer } from "../mcpServer.js";

it("discovers, wires, edits and reopens the exact ESP32 carriers through production MCP", async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-esp32-contract-"));
  let server = createJumperBenchMcpServer({ dataDir }).server;
  let client = new Client({ name: "esp32-contract", version: "1" });
  const connect = async () => {
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(b), client.connect(a)]);
  };
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: args });
    expect(result.isError, JSON.stringify(result.content)).toBeFalsy();
    return result.structuredContent as Record<string, any>;
  };
  const records = [
    ["espressif/esp32-devkitc-v4-wroom-32e", "devkitc-v4-wroom-32e", "GPIO1"],
    ["espressif/esp32-c3-devkitm-1-n4x", "devkitm-1-n4x", "GPIO21"],
    ["espressif/esp32-c6-devkitc-1-v1-2-n8", "devkitc-1-v1-2-n8", "GPIO16"],
    ["espressif/esp32-s2-saola-1m-v1-2", "saola-1m-v1-2", "GPIO43"],
    ["espressif/esp8684-devkitm-1-v1-1-h4x", "devkitm-1-v1-1-h4x", "GPIO20"],
    ["espressif/esp32-h2-devkitm-1-v1-3-n4s", "devkitm-1-v1-3-n4s", "GPIO24"],
    ["espressif/esp32-p4x-function-ev-board-sch-v1-7", "p4x-function-ev-board-sch-v1-7", "GPIO37"],
  ];
  try {
    await connect();
    for (const [id, query, tx] of records) {
      const reference = await call("get_jumperbench_reference", { topic: "components", query });
      const record = reference.components.find((item: any) => item.templateId === id);
      expect(record).toMatchObject({ pinIds: expect.arrayContaining([tx, "USB"]), capabilities: { wiring: true, hardwareAdapter: null } });
    }
    await call("render_wiring_diagram", { spec: { id: "esp32-contract", title: "Exact ESP32 carriers", boards: [
      ...records.map(([template], i) => ({ id: `mcu${i}`, template })),
      { id: "r", kind: "resistor", value: "1kΩ" },
    ], wires: [{ from: "mcu0.TX", to: "r.A" }] } });
    const patched = await call("edit_wiring_diagram", { diagramId: "esp32-contract", expectedRevision: 1,
      removeWires: [{ from: "mcu0.GPIO1", to: "r.A" }], addWires: [{ from: "mcu2.TX", to: "r.A" }] });
    expect(patched.revision).toBe(2);
    let revision = patched.revision;
    let previous = "mcu2.tx";
    // Exercise new family aliases through revision-safe production edits too.
    for (const index of [3, 4, 5, 6]) {
      const current = `mcu${index}.TX`;
      const edit = await call("edit_wiring_diagram", { diagramId: "esp32-contract", expectedRevision: revision,
        removeWires: [{ from: "r.A", to: previous }], addWires: [{ from: current, to: "r.A" }] });
      revision = edit.revision;
      const targeted = await call("read_wiring_diagram", { diagramId: "esp32-contract" });
      expect(normalizeWiringSpec(targeted.spec).wires[0]!.fromRef).toBe(`mcu${index}.${records[index]![2]}`);
      previous = current;
    }
    const read = await call("read_wiring_diagram", { diagramId: "esp32-contract" });
    expect(read.spec.wires[0]).toMatchObject({ from: "mcu6.TX", to: "r.A" });
    expect(normalizeWiringSpec(read.spec).wires[0]!.fromRef).toBe("mcu6.GPIO37");
    expect(read.spec.boards.slice(0, 7).map((b: any) => b.template)).toEqual(records.map(([id]) => id));
    await Promise.all([client.close(), server.close()]);
    server = createJumperBenchMcpServer({ dataDir }).server;
    client = new Client({ name: "esp32-reopened", version: "1" });
    await connect();
    const reopened = await call("manage_saved_circuit", { action: "open", diagramId: "esp32-contract" });
    expect(reopened.snapshot.spec).toEqual(read.spec);
  } finally {
    await Promise.allSettled([client.close(), server.close()]);
    if (path.dirname(path.resolve(dataDir)) !== path.resolve(os.tmpdir()) || !path.basename(dataDir).startsWith("jumperbench-esp32-contract-")) throw new Error("Unexpected test directory");
    await fs.rm(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});
