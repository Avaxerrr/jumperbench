import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { createJumperBenchMcpServer } from "../mcpServer.js";

const profile = { version: 1, kind: "load", selectedMode: "idle", evidence: { basis: "configured", conditions: "5V test fixture" },
  modes: [{ id: "idle", loads: [{ id: "logic", pinId: "VCC", returnPinId: "GND", nominalVoltageV: 5, minVoltageV: 4.5, maxVoltageV: 5.5,
    model: { type: "constant-current", typicalMa: 20, peakMa: 40 } }] }] };

it("preserves profiles through MCP edits, history, library persistence, clear and reset", async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-power-profile-"));
  let server = createJumperBenchMcpServer({ dataDir }).server;
  let client = new Client({ name: "power-profile-contract", version: "1" });
  const connect = async () => { const [a, b] = InMemoryTransport.createLinkedPair(); await Promise.all([server.connect(b), client.connect(a)]); };
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: args }); expect(result.isError, JSON.stringify(result.content)).toBeFalsy();
    return result.structuredContent as Record<string, any>;
  };
  const read = () => call("read_wiring_diagram", { diagramId: "power-profile-contract" });
  try {
    await connect();
    await call("render_wiring_diagram", { spec: { id: "power-profile-contract", title: "Profile persistence", boards: [
      { id: "board", name: "Custom board", kind: "module", pins: { left: ["VCC", "GND"] } },
    ], wires: [] } });
    await call("edit_wiring_diagram", { diagramId: "power-profile-contract", expectedRevision: 1, updateBoards: [{ id: "board", powerProfile: profile }] });
    expect((await read()).spec.boards[0].powerProfile).toEqual(profile);
    await call("change_diagram_history", { diagramId: "power-profile-contract", expectedRevision: 2, direction: "undo", requestId: "profile-undo" });
    expect((await read()).spec.boards[0].powerProfile).toBeUndefined();
    await call("change_diagram_history", { diagramId: "power-profile-contract", expectedRevision: 3, direction: "redo", requestId: "profile-redo" });
    expect((await read()).spec.boards[0].powerProfile).toEqual(profile);
    const invalid = structuredClone(profile); invalid.modes[0]!.loads[0]!.pinId = "MISSING";
    const rejected = await client.callTool({ name: "edit_wiring_diagram", arguments: { diagramId: "power-profile-contract", expectedRevision: 4, updateBoards: [{ id: "board", powerProfile: invalid }] } });
    expect(rejected.isError).toBe(true);
    expect((await read()).revision).toBe(4);
    expect((await read()).spec.boards[0].powerProfile).toEqual(profile);
    const malformed = structuredClone(profile); malformed.modes[0]!.loads[0]!.model.peakMa = -1;
    const malformedResult = await client.callTool({ name: "edit_wiring_diagram", arguments: { diagramId: "power-profile-contract", expectedRevision: 4, updateBoards: [{ id: "board", powerProfile: malformed }] } });
    expect(malformedResult.isError).toBe(true);
    expect((await read()).revision).toBe(4);
    const powerReference = await call("get_jumperbench_reference", { topic: "power" });
    expect((powerReference.powerProfileSchema.anyOf ?? powerReference.powerProfileSchema.oneOf).map((variant: any) => variant.properties.kind.const).sort()).toEqual(["battery", "converter", "load", "reference", "system"]);
    expect(JSON.stringify(powerReference.powerProfileSchema)).toContain("constant-current");
    expect(powerReference.boardTemplates).toEqual([]);
    expect(powerReference.components).toEqual([]);
    const saved = await call("save_user_library", { items: [{ id: "profile-board", label: "Profiled board", savedAt: "2026-12-10T00:00:00Z",
      spec: { kind: "module", pins: { left: ["VCC", "GND"] }, powerProfile: profile } }] });
    expect(saved.items[0].spec.powerProfile).toEqual(profile);
    const invalidLibrary = await client.callTool({ name: "save_user_library", arguments: { items: [{ id: "invalid", label: "Invalid", savedAt: "2026-12-10T00:00:00Z",
      spec: { kind: "module", pins: { left: ["VCC", "GND"] }, powerProfile: malformed } }] } });
    expect(invalidLibrary.isError).toBe(true);
    await client.close(); await server.close();
    server = createJumperBenchMcpServer({ dataDir }).server; client = new Client({ name: "profile-restarted", version: "1" }); await connect();
    const reopened = await call("manage_saved_circuit", { action: "open", diagramId: "power-profile-contract" });
    expect(reopened.snapshot.spec.boards[0].powerProfile).toEqual(profile);
    expect((await call("get_jumperbench_reference", { topic: "components" })).userLibrary[0].spec.powerProfile).toEqual(profile);
    await call("edit_wiring_diagram", { diagramId: "power-profile-contract", expectedRevision: 4, updateBoards: [{ id: "board", powerProfile: null }] });
    expect((await read()).spec.boards[0].powerProfile).toBeNull();
    await call("edit_wiring_diagram", { diagramId: "power-profile-contract", expectedRevision: 5, updateBoards: [{ id: "board", resetPowerProfile: true }] });
    expect((await read()).spec.boards[0].powerProfile).toBeUndefined();
  } finally {
    await Promise.allSettled([client.close(), server.close()]);
    const resolved = path.resolve(dataDir);
    if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith("jumperbench-power-profile-")) throw new Error("Unexpected test directory");
    await fs.rm(resolved, { recursive: true, force: true });
  }
});
