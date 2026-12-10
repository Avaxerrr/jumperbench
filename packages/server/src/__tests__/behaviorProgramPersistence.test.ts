import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { createJumperBenchMcpServer } from "../mcpServer.js";

it("validates behavior programs and preserves edits, history, library and reopened circuits through MCP", async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-program-contract-"));
  let server = createJumperBenchMcpServer({ dataDir }).server;
  let client = new Client({ name: "behavior-contract", version: "1" });
  const connect = async () => { const [a,b] = InMemoryTransport.createLinkedPair(); await Promise.all([server.connect(b), client.connect(a)]); };
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: args }); expect(result.isError, JSON.stringify(result.content)).toBeFalsy();
    return result.structuredContent as Record<string, any>;
  };
  const program = { version: 1, instructions: [{ op: "wait", seconds: 1 }, { op: "jump", target: 0 }] };
  const read = () => call("read_wiring_diagram", { diagramId: "program-contract" });
  try {
    await connect();
    await call("render_wiring_diagram", { spec: { id: "program-contract", title: "Behavior persistence", boards: [{ id: "board", kind: "module", pins: { left: ["A", "B"] } }], wires: [] } });
    await call("edit_wiring_diagram", { diagramId: "program-contract", expectedRevision: 1, updateBoards: [{ id: "board", behaviorProgram: program }] });
    expect((await read()).spec.boards[0].behaviorProgram.instructions).toEqual(program.instructions);
    await call("change_diagram_history", { diagramId: "program-contract", expectedRevision: 2, direction: "undo", requestId: "program-undo" });
    expect((await read()).spec.boards[0].behaviorProgram).toBeUndefined();
    await call("change_diagram_history", { diagramId: "program-contract", expectedRevision: 3, direction: "redo", requestId: "program-redo" });
    const invalid = await client.callTool({ name: "edit_wiring_diagram", arguments: { diagramId: "program-contract", expectedRevision: 4, updateBoards: [{ id: "board", behaviorProgram: { version: 1, instructions: [{ op: "jump", target: 8 }] } }] } });
    expect(invalid.isError).toBe(true); expect((await read()).revision).toBe(4);
    const library = await call("save_user_library", { items: [{ id: "program-board", label: "Program board", savedAt: "2026-12-10T00:00:00Z", spec: { kind: "module", pins: { left: ["A", "B"] }, behaviorProgram: program } }] });
    expect(library.items[0].spec.behaviorProgram.instructions).toEqual(program.instructions);
    const reference = await call("get_jumperbench_reference", { topic: "power" });
    expect(reference.behaviorProgramSchema).toHaveProperty("properties.instructions");
    expect(reference.timelineOptionsSchema).toHaveProperty("properties.events");
    await client.close(); await server.close();
    server = createJumperBenchMcpServer({ dataDir }).server; client = new Client({ name: "behavior-restarted", version: "1" }); await connect();
    const reopened = await call("manage_saved_circuit", { action: "open", diagramId: "program-contract" });
    expect(reopened.snapshot.spec.boards[0].behaviorProgram.instructions).toEqual(program.instructions);
    await call("edit_wiring_diagram", { diagramId: "program-contract", expectedRevision: 4, updateBoards: [{ id: "board", behaviorProgram: null }] });
    expect((await read()).spec.boards[0].behaviorProgram).toBeUndefined();
  } finally {
    await Promise.allSettled([client.close(), server.close()]);
    const resolved = path.resolve(dataDir);
    if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith("jumperbench-program-contract-")) throw new Error("Unexpected test directory");
    await fs.rm(resolved, { recursive: true, force: true });
  }
});
