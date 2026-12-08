import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { createJumperBenchMcpServer } from "../mcpServer.js";

it("preserves icon choices through MCP render, edits, undo/redo, library saves and a fresh server", async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-icon-contract-"));
  let server = createJumperBenchMcpServer({ dataDir }).server;
  let client = new Client({ name: "part-icon-contract", version: "1" });
  async function connect() {
    const [a,b] = InMemoryTransport.createLinkedPair(); await Promise.all([server.connect(b), client.connect(a)]);
  }
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: args }); expect(result.isError, JSON.stringify(result.content)).toBeFalsy();
    return result.structuredContent as Record<string, any>;
  };
  try {
    await connect();
    await call("render_wiring_diagram", { spec: { id: "icon-contract", title: "Icon persistence", boards: [
      { id: "board", kind: "module", iconId: "sensor", pins: { left: ["A", "B"] } },
    ], wires: [] } });
    const edit = await call("edit_wiring_diagram", { diagramId: "icon-contract", expectedRevision: 1, updateBoards: [{ id: "board", iconId: "display" }] });
    expect(edit.revision).toBe(2);
    expect((await call("read_wiring_diagram", { diagramId: "icon-contract" })).spec.boards[0]).toMatchObject({ kind: "module", iconId: "display" });
    await call("change_diagram_history", { diagramId: "icon-contract", expectedRevision: 2, direction: "undo", requestId: "icon-undo" });
    expect((await call("read_wiring_diagram", { diagramId: "icon-contract" })).spec.boards[0].iconId).toBe("sensor");
    await call("change_diagram_history", { diagramId: "icon-contract", expectedRevision: 3, direction: "redo", requestId: "icon-redo" });
    const library = await call("save_user_library", { items: [{ id: "custom", label: "Custom sensor", savedAt: "2026-12-08T00:00:00Z",
      spec: { kind: "module", iconId: "sensor", pins: { left: ["A", "B"] } } }] });
    expect(library.items[0].spec.iconId).toBe("sensor");
    await client.close(); await server.close();
    server = createJumperBenchMcpServer({ dataDir }).server; client = new Client({ name: "part-icon-restarted", version: "1" }); await connect();
    const reopened = await call("manage_saved_circuit", { action: "open", diagramId: "icon-contract" });
    expect(reopened.snapshot.spec.boards[0].iconId).toBe("display");
    expect((await call("get_jumperbench_reference", { topic: "components" })).userLibrary[0].spec.iconId).toBe("sensor");
    await call("edit_wiring_diagram", { diagramId: "icon-contract", expectedRevision: 4, updateBoards: [{ id: "board", iconId: null }] });
    expect((await call("read_wiring_diagram", { diagramId: "icon-contract" })).spec.boards[0].iconId).toBeUndefined();
  } finally {
    await Promise.allSettled([client.close(), server.close()]);
    const resolved = path.resolve(dataDir);
    if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith("jumperbench-icon-contract-")) throw new Error("Unexpected test directory");
    await fs.rm(resolved, { recursive: true, force: true });
  }
});
