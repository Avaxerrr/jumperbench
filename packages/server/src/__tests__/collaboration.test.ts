import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { DiagramStateStore, RevisionConflict, DeletedCircuit, MAX_HISTORY_BYTES } from "../store.js";
import { createJumperBenchMcpServer } from "../mcpServer.js";
import { LiveViewerServer } from "../liveServer.js";
import type { WiringSpecInput } from "@jumperbench/core";
import { SharedSync, SyncConflict, type SharedTransport } from "../../../ui/src/bridge/sharedSync.js";
import type { IncomingDiagramPayload, SyncStatus } from "../../../ui/src/bridge/types.js";

const circuit = (id = "bench-a"): WiringSpecInput => ({ id, title: id, boards: [{ id: "r", kind: "resistor", value: "220Ω" }], wires: [] });
const edited = (value: string) => (spec: WiringSpecInput) => ({ ...spec, boards: spec.boards.map((board) => ({ ...board, value })) });
const cleanups: Array<() => Promise<unknown>> = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
async function setup() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-collaboration-"));
  cleanups.push(() => fs.rm(directory, { force: true, recursive: true }));
  return { directory, store: new DiagramStateStore(directory) };
}
describe("shared circuit transactions", () => {
  it("serializes two clients and rejects the losing stale write", async () => {
    const { store, directory } = await setup();
    await store.openDiagram(circuit());
    const second = new DiagramStateStore(directory);
    const results = await Promise.allSettled([
      store.editDiagram("bench-a", 1, edited("330Ω"), { source: "ai", label: "AI resistor edit" }),
      second.editDiagram("bench-a", 1, edited("470Ω"), { source: "user", label: "Manual resistor edit" }),
    ]);
    expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
    expect((results.find((item) => item.status === "rejected") as PromiseRejectedResult).reason).toBeInstanceOf(RevisionConflict);
    expect((await second.getSnapshot("bench-a"))?.revision).toBe(2);
    const disk = JSON.parse(await fs.readFile(path.join(directory, "state.json"), "utf8"));
    const saved = JSON.parse(await fs.readFile(path.join(directory, "circuits", disk.circuits["bench-a"].file), "utf8"));
    expect(saved.record.spec).toEqual((await store.getSnapshot("bench-a"))?.spec);
  });
  it("keeps diagram targeting independent of the last opened tab and supports shared undo/redo", async () => {
    const { store } = await setup();
    await store.openDiagram(circuit());
    await store.openDiagram(circuit("bench-b"));
    await store.editDiagram("bench-a", 1, edited("330Ω"), { source: "ai", label: "AI resistor edit" });
    expect((await store.getLastSpec())?.id).toBe("bench-b");
    expect((await store.getSnapshot("bench-b"))?.revision).toBe(1);
    const undo = await store.history("bench-a", 2, "undo", "undo-once");
    expect(undo.spec.boards[0]?.value).toBe("220Ω");
    expect((await store.history("bench-a", 2, "undo", "undo-once")).revision).toBe(3);
    expect((await store.history("bench-a", 3, "redo", "redo-once")).spec.boards[0]?.value).toBe("330Ω");
    await expect(store.history("bench-a", 1, "undo", "stale")).rejects.toBeInstanceOf(RevisionConflict);
  });
  it("does not increment circuit revision for layout saves and handles a lost save response", async () => {
    const { store } = await setup();
    await store.openDiagram(circuit());
    const state = { wiredKeys: [], colorOverrides: {}, boardPositions: { r: { x: -100, y: 40 } } };
    await store.saveState("bench-a", state, 1);
    expect((await store.getSnapshot("bench-a"))?.revision).toBe(1);
    const next = edited("330Ω")(circuit());
    await store.saveState("bench-a", { ...state, specOverride: next }, 1);
    // Idempotent retry: server committed but the first response never reached the UI.
    expect((await store.saveState("bench-a", { ...state, specOverride: next }, 1))?.revision).toBe(2);
    await expect(store.saveState("bench-a", { ...state, specOverride: edited("470Ω")(circuit()) }, 1)).rejects.toBeInstanceOf(RevisionConflict);
    expect((await store.getSnapshot("bench-a"))?.spec.boards[0]?.value).toBe("330Ω");
  });
  it("migrates manual overrides and refuses to overwrite them on render", async () => {
    const { directory } = await setup();
    await fs.writeFile(path.join(directory, "state.json"), JSON.stringify({ version: 1, lastSpec: circuit(), states: {
      "bench-a": { wiredKeys: [], colorOverrides: {}, specOverride: edited("470Ω")(circuit()) },
    } }));
    const store = new DiagramStateStore(directory);
    expect((await store.getSnapshot("bench-a"))?.spec.boards[0]?.value).toBe("470Ω");
    await expect(store.openDiagram(circuit())).rejects.toBeInstanceOf(RevisionConflict);
  });
  it("persists shared history across a fresh server process", async () => {
    const { store, directory } = await setup();
    await store.openDiagram(circuit());
    await store.editDiagram("bench-a", 1, edited("330Ω"), { source: "ai", label: "AI edit" });
    const data = JSON.parse(await fs.readFile(path.join(directory, "state.json"), "utf8"));
    const saved = JSON.parse(await fs.readFile(path.join(directory, "circuits", data.circuits["bench-a"].file), "utf8"));
    expect(saved.record.past).toHaveLength(1);
    expect(saved.record.revision).toBe(2);
    // Loading a copy uses a fresh backend, exercising the restart hydration path.
    const copy = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-restart-"));
    cleanups.push(() => fs.rm(copy, { recursive: true, force: true }));
    await fs.copyFile(path.join(directory, "state.json"), path.join(copy, "state.json"));
    await fs.cp(path.join(directory, "circuits"), path.join(copy, "circuits"), { recursive: true });
    const restarted = new DiagramStateStore(copy);
    expect((await restarted.history("bench-a", 2, "undo", "after-restart")).spec.boards[0]?.value).toBe("220Ω");
  });
});

describe("saved circuit storage", () => {
  it("migrates legacy overrides into separate files and reuses unchanged circuits", async () => {
    const { directory, store } = await setup();
    await fs.writeFile(path.join(directory, "state.json"), JSON.stringify({ version: 1, lastSpec: circuit(), states: {
      "bench-a": { wiredKeys: ["wire"], colorOverrides: {}, specOverride: edited("470Ω")(circuit()) },
    } }));
    expect(await store.listDiagrams()).toMatchObject([{ diagramId: "bench-a", boardCount: 1 }]);
    const index = JSON.parse(await fs.readFile(path.join(directory, "state.json"), "utf8"));
    expect(index.version).toBe(2);
    expect(index).not.toHaveProperty("diagrams");
    expect((await store.getSnapshot("bench-a"))?.spec.boards[0]?.value).toBe("470Ω");
    expect((await store.getState("bench-a"))?.wiredKeys).toEqual(["wire"]);
    await store.openDiagram(circuit("bench-b"));
    const next = JSON.parse(await fs.readFile(path.join(directory, "state.json"), "utf8"));
    expect(next.circuits["bench-a"].file).toBe(index.circuits["bench-a"].file);
    expect(await fs.readdir(path.join(directory, "circuits"))).toHaveLength(2);
  });
  it("guards manager actions by revision, frees files, and blocks resurrection from old tabs", async () => {
    const { store, directory } = await setup();
    await store.openDiagram(circuit("other"));
    await store.openDiagram(circuit());
    const renamed = await store.manageCircuit("bench-a", 1, "rename", "My circuit");
    expect(renamed.snapshot?.spec.title).toBe("My circuit");
    await expect(store.manageCircuit("bench-a", 1, "delete")).rejects.toBeInstanceOf(RevisionConflict);
    const cleared = await store.manageCircuit("bench-a", 2, "clear-history");
    expect(cleared.snapshot).toMatchObject({ revision: 3, canUndo: false, canRedo: false });
    expect(await store.manageCircuit("bench-a", 3, "delete")).toEqual({ deletedDiagramId: "bench-a" });
    expect((await store.getLastSpec())?.id).toBe("other");
    expect(await store.getSnapshot("bench-a")).toBeUndefined();
    expect(await fs.readdir(path.join(directory, "circuits"))).toHaveLength(1);
    await expect(store.openDiagram(circuit())).rejects.toBeInstanceOf(DeletedCircuit);
    await expect(store.saveState("bench-a", { wiredKeys: [], colorOverrides: {}, specOverride: circuit() }, 0)).rejects.toBeInstanceOf(DeletedCircuit);
    expect(await new DiagramStateStore(directory).deletedDiagramIds(["bench-a", "other"])).toEqual(["bench-a"]);
  });
  it("bounds both history size and count and reports actual stored bytes", async () => {
    const { store, directory } = await setup();
    const large = { ...circuit(), title: "x".repeat(180_000) };
    await store.openDiagram(large);
    for (let revision = 1; revision <= 6; revision++) await store.editDiagram("bench-a", revision, edited(`${revision}Ω`), { source: "user", label: "Edit" });
    let summary = await store.storageSummary();
    expect(summary.circuits[0]!.historyBytes).toBeLessThanOrEqual(MAX_HISTORY_BYTES);
    expect(summary.circuits[0]!.historyCount).toBeLessThan(6);
    const files = await fs.readdir(path.join(directory, "circuits"));
    const diskBytes = (await fs.stat(path.join(directory, "state.json"))).size + (await fs.stat(path.join(directory, "circuits", files[0]!))).size;
    expect(summary.totalBytes).toBe(diskBytes);
    await store.openDiagram(circuit("small"));
    for (let revision = 1; revision <= 45; revision++) await store.editDiagram("small", revision, edited(`${revision}Ω`), { source: "user", label: "Edit" });
    summary = await store.storageSummary();
    expect(summary.circuits.find((item) => item.diagramId === "small")!.historyCount).toBe(40);
  });
  it("keeps the committed index intact when a referenced file is missing", async () => {
    const { store, directory } = await setup();
    await store.openDiagram(circuit());
    const original = await fs.readFile(path.join(directory, "state.json"), "utf8");
    const index = JSON.parse(original);
    await fs.unlink(path.join(directory, "circuits", index.circuits["bench-a"].file));
    await expect(store.openDiagram(circuit("new"))).rejects.toThrow("index was kept intact");
    expect(await fs.readFile(path.join(directory, "state.json"), "utf8")).toBe(original);
  });
});

describe("MCP collaboration protocol", () => {
  it("returns compact edit results, protects revisions, and publishes app-only updates", async () => {
    const { directory } = await setup();
    const { server } = createJumperBenchMcpServer({ dataDir: directory });
    const client = new Client({ name: "collaboration-test", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([client.connect(a), server.connect(b)]);
    cleanups.push(() => server.close()); cleanups.push(() => client.close());
    const rendered = await client.callTool({ name: "render_wiring_diagram", arguments: { spec: circuit() } });
    expect(rendered.structuredContent).not.toHaveProperty("spec");
    expect(rendered._meta).toHaveProperty("snapshot.spec");
    const tools = await client.listTools();
    expect(tools.tools.find((tool) => tool.name === "edit_wiring_diagram")?._meta ?? {}).not.toHaveProperty("ui.resourceUri");
    const result = await client.callTool({ name: "edit_wiring_diagram", arguments: {
      diagramId: "bench-a", expectedRevision: 1, updateBoards: [{ id: "r", value: "330Ω" }],
    } });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toMatchObject({ revision: 2 });
    expect(result.structuredContent).not.toHaveProperty("spec");
    const stale = await client.callTool({ name: "edit_wiring_diagram", arguments: {
      diagramId: "bench-a", expectedRevision: 1, updateBoards: [{ id: "r", value: "470Ω" }],
    } });
    expect(stale.isError).toBe(true);
    expect(stale.structuredContent).toMatchObject({ conflict: true, revision: 2 });
    const updates = await client.callTool({ name: "get_diagram_updates", arguments: { diagrams: [{ diagramId: "bench-a", revision: 1 }] } });
    expect(updates.structuredContent).toHaveProperty("snapshots.0.spec.boards.0.value", "330Ω");
    const unchanged = await client.callTool({ name: "get_diagram_updates", arguments: { diagrams: [{ diagramId: "bench-a", revision: 2 }] } });
    expect(unchanged.structuredContent).toMatchObject({ snapshots: [] });
    const selected = await client.callTool({ name: "read_wiring_diagram", arguments: { diagramId: "bench-a", boardIds: ["r"] } });
    expect(selected.structuredContent).toMatchObject({ partial: true, revision: 2 });
    expect(JSON.stringify(result.structuredContent).length).toBeLessThan(800);
    expect(tools.tools.find((tool) => tool.name === "list_saved_circuits")?._meta).toMatchObject({ ui: { visibility: ["app"] } });
    expect(tools.tools.find((tool) => tool.name === "manage_saved_circuit")?._meta).toMatchObject({ ui: { visibility: ["app"] } });
    const list = await client.callTool({ name: "list_saved_circuits", arguments: {} });
    expect(list.structuredContent).toHaveProperty("circuits.0.historyCount", 1);
    const exported = await client.callTool({ name: "manage_saved_circuit", arguments: { diagramId: "bench-a", action: "export" } });
    expect(exported.structuredContent).toHaveProperty("snapshot.spec.boards.0.value", "330Ω");
    const rename = await client.callTool({ name: "manage_saved_circuit", arguments: { diagramId: "bench-a", action: "rename", expectedRevision: 2, title: "Practice LED" } });
    expect(rename.structuredContent).toHaveProperty("snapshot.spec.title", "Practice LED");
    const cleared = await client.callTool({ name: "manage_saved_circuit", arguments: { diagramId: "bench-a", action: "clear-history", expectedRevision: 3 } });
    expect(cleared.structuredContent).toHaveProperty("snapshot.canUndo", false);
    const removed = await client.callTool({ name: "manage_saved_circuit", arguments: { diagramId: "bench-a", action: "delete", expectedRevision: 4 } });
    expect(removed.structuredContent).toMatchObject({ deletedDiagramId: "bench-a" });
    const deletion = await client.callTool({ name: "get_diagram_updates", arguments: { diagrams: [{ diagramId: "bench-a", revision: 4 }] } });
    expect(deletion.structuredContent).toMatchObject({ savedCount: 0, deletedDiagramIds: ["bench-a"] });
  });
});

describe("live viewer collaboration", () => {
  it("manages saved circuits over HTTP and follows the remaining circuit after deletion", async () => {
    const { store } = await setup();
    await store.openDiagram(circuit("remaining"));
    await store.openDiagram(circuit());
    const viewer = new LiveViewerServer({ store, port: 0 });
    viewer.setSpec(circuit());
    const url = await viewer.start(); cleanups.push(() => viewer.stop());
    const manage = (action: string, expectedRevision?: number, title?: string) => fetch(`${url}/api/saved-circuits`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ diagramId: "bench-a", action, expectedRevision, title }),
    });
    expect(await (await fetch(`${url}/api/saved-circuits`)).json()).toHaveProperty("circuits.length", 2);
    expect(await (await manage("open")).json()).toHaveProperty("snapshot.spec.id", "bench-a");
    expect(await (await manage("rename", 1, "Renamed")).json()).toHaveProperty("snapshot.revision", 2);
    expect((await manage("delete", 1)).status).toBe(409);
    expect((await manage("delete", 2)).status).toBe(200);
    expect(await (await fetch(`${url}/api/diagram`)).json()).toHaveProperty("diagramId", "remaining");
    const resurrect = await fetch(`${url}/api/state/bench-a`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ expectedRevision: 0, specOverride: circuit(), wiredKeys: [], colorOverrides: {} }) });
    expect(resurrect.status).toBe(410);
  });
  it("propagates user → server → AI → two existing views, then preserves an offline conflicting draft", async () => {
    const { store, directory } = await setup();
    await store.openDiagram(circuit());
    const viewer = new LiveViewerServer({ store, port: 0 });
    const url = await viewer.start(); cleanups.push(() => viewer.stop());
    const { server } = createJumperBenchMcpServer({ dataDir: directory, liveViewer: viewer });
    const client = new Client({ name: "shared-views-test", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([client.connect(a), server.connect(b)]);
    cleanups.push(() => server.close()); cleanups.push(() => client.close());
    let offline = false;
    const transport: SharedTransport = {
      async poll(known) {
        if (offline) throw new Error("offline");
        return (await fetch(`${url}/api/updates?known=${encodeURIComponent(JSON.stringify(known))}`)).json();
      },
      async save(id, state, expectedRevision) {
        if (offline) throw new Error("offline");
        const response = await fetch(`${url}/api/state/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...state, expectedRevision }) });
        const data = await response.json();
        if (response.status === 409) throw new SyncConflict(data.snapshot);
        if (!response.ok) throw new Error(data.error);
        return data.snapshot;
      },
      async history(id, expectedRevision, direction, requestId) {
        return (await (await fetch(`${url}/api/history`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ diagramId: id, expectedRevision, direction, requestId }) })).json()).snapshot;
      },
    };
    const drafts = new Map<string, any>();
    const left: IncomingDiagramPayload[] = [], right: IncomingDiagramPayload[] = [], statuses: SyncStatus[] = [];
    const makeView = (updates: IncomingDiagramPayload[]) => {
      const view = new SharedSync(transport, { get: (id) => drafts.get(id) ?? null, set: (id, draft) => draft ? drafts.set(id, draft) : drafts.delete(id) });
      view.start({ onDiagram: (snapshot) => updates.push(snapshot), onSyncStatus: (status) => statuses.push(status) });
      cleanups.push(async () => view.stop()); return view;
    };
    const first = makeView(left), second = makeView(right);
    await vi.waitFor(() => { expect(left.at(-1)?.revision).toBe(1); expect(right.at(-1)?.revision).toBe(1); });
    first.save("bench-a", { wiredKeys: [], colorOverrides: {}, specOverride: edited("330Ω")(circuit()) });
    await vi.waitFor(() => expect(left.at(-1)?.revision).toBe(2));
    await second.refresh();
    expect(right.at(-1)?.spec.boards[0]?.value).toBe("330Ω");
    const ai = await client.callTool({ name: "edit_wiring_diagram", arguments: { diagramId: "bench-a", expectedRevision: 2, updateBoards: [{ id: "r", value: "470Ω" }] } });
    expect(ai.isError).toBeFalsy();
    await first.refresh(); await second.refresh();
    expect(left.at(-1)?.spec.boards[0]?.value).toBe("470Ω");
    expect(right.at(-1)?.spec.boards[0]?.value).toBe("470Ω");
    expect(right.at(-1)?.activate).toBe(false);
    await first.history("bench-a", "undo");
    expect(left.at(-1)?.spec.boards[0]?.value).toBe("330Ω");
    offline = true;
    first.save("bench-a", { wiredKeys: [], colorOverrides: {}, specOverride: edited("680Ω")(circuit()) });
    await vi.waitFor(() => expect(statuses.at(-1)?.state).toBe("disconnected"));
    await client.callTool({ name: "edit_wiring_diagram", arguments: { diagramId: "bench-a", expectedRevision: 4, updateBoards: [{ id: "r", value: "1000Ω" }] } });
    offline = false; await first.refresh();
    expect(statuses.some((status) => status.state === "conflict")).toBe(true);
    expect(drafts.get("bench-a").state.specOverride.boards[0].value).toBe("680Ω");
    expect((await store.getSnapshot("bench-a"))?.spec.boards[0]?.value).toBe("1000Ω");
  });
  it("supports disconnected startup, conditional updates, conflict responses and shared undo", async () => {
    const { store } = await setup();
    const viewer = new LiveViewerServer({ store, port: 0 });
    const url = await viewer.start(); cleanups.push(() => viewer.stop());
    expect((await fetch(`${url}/api/diagram`)).status).toBe(404);
    await store.openDiagram(circuit());
    const initial = await (await fetch(`${url}/api/diagram`)).json();
    expect(initial.revision).toBe(1);
    const save = (value: string, revision: number) => fetch(`${url}/api/state/bench-a`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expectedRevision: revision, specOverride: edited(value)(circuit()), wiredKeys: [], colorOverrides: {} }) });
    expect((await save("330Ω", 1)).status).toBe(200);
    const stale = await save("470Ω", 1);
    expect(stale.status).toBe(409);
    expect(await stale.json()).toHaveProperty("snapshot.spec.boards.0.value", "330Ω");
    const undone = await fetch(`${url}/api/history`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      diagramId: "bench-a", expectedRevision: 2, direction: "undo", requestId: "http-undo",
    }) });
    expect(await undone.json()).toHaveProperty("snapshot.spec.boards.0.value", "220Ω");
  });
});
