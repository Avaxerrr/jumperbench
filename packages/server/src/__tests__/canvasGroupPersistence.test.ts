import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { createJumperBenchMcpServer } from "../mcpServer.js";
import { DiagramStateStore } from "../store.js";
import { LiveViewerServer } from "../liveServer.js";

it("persists canvas groups through MCP edits, atomic validation, history, board deletion and restart", async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-frame-contract-"));
  let server = createJumperBenchMcpServer({ dataDir }).server;
  let client = new Client({ name: "frame-contract", version: "1" });
  async function connect() { const [a, b] = InMemoryTransport.createLinkedPair(); await Promise.all([server.connect(b), client.connect(a)]); }
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: args });
    expect(result.isError, JSON.stringify(result.content)).toBeFalsy(); return result.structuredContent as Record<string, any>;
  };
  try {
    await connect();
    const group = { id: "g", name: "Power", boardIds: ["battery", "r"], color: "#3B82F6" };
    await call("render_wiring_diagram", { spec: { id: "frame-contract", title: "Frame persistence", canvasGroups: [group], boards: [
      { id: "battery", kind: "battery" }, { id: "r", kind: "resistor" },
    ], wires: [{ from: "battery.POS", to: "r.A" }] } });
    const invalid = await client.callTool({ name: "edit_wiring_diagram", arguments: { diagramId: "frame-contract", expectedRevision: 1,
      title: "Must not persist", canvasGroups: [{ ...group, boardIds: ["missing"] }] } });
    expect(invalid.isError).toBe(true);
    const current = await call("read_wiring_diagram", { diagramId: "frame-contract" });
    expect(current.revision).toBe(1); expect(current.spec.title).toBe("Frame persistence");
    const partial = await call("read_wiring_diagram", { diagramId: "frame-contract", boardIds: ["r"] });
    expect(partial.spec.canvasGroups[0].boardIds).toEqual(["r"]);
    await call("edit_wiring_diagram", { diagramId: "frame-contract", expectedRevision: 1, canvasGroups: [{ ...group, name: "Supply" }] });
    await call("change_diagram_history", { diagramId: "frame-contract", expectedRevision: 2, direction: "undo", requestId: "frame-undo" });
    expect((await call("read_wiring_diagram", { diagramId: "frame-contract" })).spec.canvasGroups).toEqual([group]);
    await call("change_diagram_history", { diagramId: "frame-contract", expectedRevision: 3, direction: "redo", requestId: "frame-redo" });
    await call("edit_wiring_diagram", { diagramId: "frame-contract", expectedRevision: 4, removeBoards: ["r"] });
    expect((await call("read_wiring_diagram", { diagramId: "frame-contract" })).spec.canvasGroups[0].boardIds).toEqual(["battery"]);
    await client.close(); await server.close();
    server = createJumperBenchMcpServer({ dataDir }).server; client = new Client({ name: "frame-reopened", version: "1" }); await connect();
    const reopened = await call("manage_saved_circuit", { action: "open", diagramId: "frame-contract" });
    expect(reopened.snapshot.spec.canvasGroups).toEqual([{ ...group, name: "Supply", boardIds: ["battery"] }]);
    await call("edit_wiring_diagram", { diagramId: "frame-contract", expectedRevision: 5, canvasGroups: [] });
    const ungrouped = await call("read_wiring_diagram", { diagramId: "frame-contract" });
    expect(ungrouped.spec.canvasGroups).toEqual([]); expect(ungrouped.spec.boards).toHaveLength(1);
    const positions = { battery: { x: -117, y: 35 } };
    const layout = { diagramId: "frame-contract", expectedRevision: 6, recordLayoutHistory: true,
      wiredKeys: ["keep-progress"], colorOverrides: {}, boardPositions: positions };
    expect((await call("save_diagram_state", layout)).snapshot.revision).toBe(7);
    // A lost acknowledgement can be retried, but another layout at a stale revision cannot win.
    expect((await call("save_diagram_state", layout)).snapshot.revision).toBe(7);
    expect((await client.callTool({ name: "save_diagram_state", arguments: { ...layout, boardPositions: { battery: { x: 999, y: 999 } } } })).isError).toBe(true);
    await call("change_diagram_history", { diagramId: "frame-contract", expectedRevision: 7, direction: "undo", requestId: "layout-undo" });
    const undone = await call("manage_saved_circuit", { action: "open", diagramId: "frame-contract" });
    expect(undone.snapshot.savedState.boardPositions).toBeUndefined();
    expect(undone.snapshot.savedState.wiredKeys).toEqual(["keep-progress"]);
    await call("change_diagram_history", { diagramId: "frame-contract", expectedRevision: 8, direction: "redo", requestId: "layout-redo" });
    expect((await call("manage_saved_circuit", { action: "open", diagramId: "frame-contract" })).snapshot.savedState.boardPositions).toEqual(positions);
    await call("save_diagram_state", { ...layout, recordLayoutHistory: false, boardPositions: {}, wiredKeys: ["another-check"] });
    expect((await call("manage_saved_circuit", { action: "open", diagramId: "frame-contract" })).snapshot.savedState.boardPositions).toEqual(positions);
  } finally {
    await Promise.allSettled([client.close(), server.close()]);
    const resolved = path.resolve(dataDir);
    if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith("jumperbench-frame-contract-")) throw new Error("Unexpected test directory");
    await fs.rm(resolved, { recursive: true, force: true });
  }
});

it("supports revision-safe group layout history through the live HTTP viewer without undoing checkmarks", async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-frame-http-"));
  const store = new DiagramStateStore(dataDir), live = new LiveViewerServer({ store, port: 0 });
  try {
    await store.openDiagram({ id: "http-frame", title: "HTTP frame", boards: [{ id: "r", kind: "resistor" }],
      wires: [], canvasGroups: [{ id: "one", name: "Output", boardIds: ["r"] }] });
    const url = await live.start();
    const post = (route: string, body: Record<string, unknown>) => fetch(url + route, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const state = { expectedRevision: 1, wiredKeys: [], colorOverrides: {}, recordLayoutHistory: true, boardPositions: { r: { x: 47, y: -90 } } };
    const moved = await post("/api/state/http-frame", state); expect(moved.status).toBe(200);
    expect((await moved.json()).snapshot.revision).toBe(2);
    await post("/api/state/http-frame", { ...state, expectedRevision: 2, recordLayoutHistory: false, wiredKeys: ["checked"] });
    const undo = await post("/api/history", { diagramId: "http-frame", expectedRevision: 2, direction: "undo", requestId: "http-undo" });
    const undone = (await undo.json()).snapshot;
    expect(undone.revision).toBe(3); expect(undone.savedState.boardPositions).toBeUndefined(); expect(undone.savedState.wiredKeys).toEqual(["checked"]);
    const redo = await post("/api/history", { diagramId: "http-frame", expectedRevision: 3, direction: "redo", requestId: "http-redo" });
    expect((await redo.json()).snapshot.savedState.boardPositions).toEqual(state.boardPositions);
    expect((await post("/api/state/http-frame", { ...state, boardPositions: {} })).status).toBe(409);
  } finally {
    await live.stop();
    const resolved = path.resolve(dataDir);
    if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith("jumperbench-frame-http-")) throw new Error("Unexpected test directory");
    await fs.rm(resolved, { recursive: true, force: true });
  }
});
