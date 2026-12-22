import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { computeDiagram, normalizeWiringSpec } from "@jumperbench/core";
import { createJumperBenchMcpServer } from "../mcpServer.js";
import { DiagramStateStore, RevisionConflict } from "../store.js";

const cleanup: (() => Promise<unknown>)[] = [];
afterEach(async () => { for (const fn of cleanup.splice(0).reverse()) await fn(); });

const diagramId = "driver";
const positions = { a: { x: 10, y: 40 }, b: { x: 210, y: 40 }, c: { x: 430, y: 250 } };
const parts = {
  id: diagramId, title: "Driver",
  boards: [{ id: "a", kind: "resistor", value: "10kΩ" }, { id: "b", kind: "resistor", rotation: 90 },
    { id: "c", kind: "resistor" }],
  wires: [{ id: "w3", from: "a:A", to: "b.B", label: "link", electrical: { resistanceOhms: 0.1 } },
    { id: "w4", from: "b.A", to: "c.B" }],
  canvasGroups: [{ id: "g", name: "Pair", boardIds: ["a", "b"] }],
} as const;

async function setup() {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-selection-"));
  cleanup.push(() => fs.rm(dataDir, { recursive: true, force: true, maxRetries: 3 }));
  const store = new DiagramStateStore(dataDir);
  const { server } = createJumperBenchMcpServer({ dataDir });
  const client = new Client({ name: "selection", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([client.connect(a), server.connect(b)]);
  cleanup.push(() => Promise.allSettled([client.close(), server.close()]));
  const call = async (name: string, args: object) => {
    const result = await client.callTool({ name, arguments: { ...args } });
    if (result.isError) throw Error(JSON.stringify(result.content));
    return result.structuredContent as Record<string, any>;
  };
  const edit = (revision: number, patch: object) => call("edit_wiring_diagram",
    { diagramId, expectedRevision: revision, ...patch });
  const history = (revision: number, direction: "undo" | "redo") => call("change_diagram_history",
    { diagramId, expectedRevision: revision, direction, requestId: "tx-" + revision });
  await call("render_wiring_diagram", { spec: parts });
  const spec = (await store.getSnapshot(diagramId))!.spec;
  const key = normalizeWiringSpec(spec).wires[0]!.stableKey;
  await store.saveState(diagramId, { boardPositions: positions, wiredKeys: [key], colorOverrides: { [key]: "blue" } }, 1);
  return { client, store, call, edit, history, key, spec };
}

it("sets absolute angles and rotates a selection around its center in one undoable edit", async () => {
  const { store, edit, history, spec, key } = await setup();
  const result = await edit(1, { updateBoards: [{ id: "c", rotation: 270 }], rotateBoards: { ids: ["a", "b"], degrees: 90 } });
  expect(result.revision).toBe(2);
  const rotated = (await store.getSnapshot(diagramId))!;
  expect(rotated.spec.boards.map(b => b.rotation)).toEqual([90, 180, 270]);
  expect(rotated.spec.wires).toEqual(spec.wires);
  const drawing = computeDiagram(normalizeWiringSpec(spec), { boardPositionOverrides: positions });
  const before = drawing.boards.find(b => b.board.id === "c")!.rect;
  const delta = Math.floor(before.width / 2) - Math.floor(before.height / 2);
  const moved = rotated.savedState!.boardPositions!;
  expect(moved.c).toEqual({ x: 430 + delta, y: 250 - delta });
  expect(moved.b!.y - moved.a!.y).toBe(200);
  await history(2, "undo");
  expect(await store.getSnapshot(diagramId)).toMatchObject({ spec, savedState: { wiredKeys: [key], boardPositions: positions } });
  await history(3, "redo");
  expect(await store.getSnapshot(diagramId)).toMatchObject({ spec: rotated.spec, savedState: { boardPositions: moved } });
  await edit(4, { updateBoards: [{ id: "a", rotation: 0 }] });
  expect((await store.getSnapshot(diagramId))!.spec.boards[0]!.rotation).toBe(0);
});

it("duplicates stock parts, preserving placement, terminal identity and only internal wires", async () => {
  const { store, edit, history, key } = await setup();
  const patch = { duplicateBoards: { ids: ["a", "b"], at: { x: 501, y: -13 } } };
  const dry = await edit(1, { ...patch, dryRun: true });
  expect((await store.getSnapshot(diagramId))!.revision).toBe(1);
  const result = await edit(1, patch);
  expect(result.copied).toEqual(dry.copied);
  expect(result.copied).toEqual({ boardIds: { a: "a_copy", b: "b_copy" }, wireIds: ["w5"] });
  const after = (await store.getSnapshot(diagramId))!;
  expect(after.spec.boards.slice(3)).toMatchObject([{ id: "a_copy", value: "10kΩ" }, { id: "b_copy", rotation: 90 }]);
  expect(after.spec.wires!.slice(2)).toMatchObject([{ id: "w5", from: "a_copy.A", to: "b_copy.B",
    color: "blue", electrical: { resistanceOhms: 0.1 }, label: "link" }]);
  expect(after.spec.canvasGroups).toMatchObject([{ id: "g", boardIds: ["a", "b"] }]);
  expect(after.savedState).toMatchObject({ wiredKeys: [key], boardPositions: {
    ...positions, a_copy: { x: 500, y: -10 }, b_copy: { x: 700, y: -10 },
  } });
  const more = await edit(2, { duplicateBoards: { ...patch.duplicateBoards, includeInternalWires: false } });
  expect(more.copied).toEqual({ boardIds: { a: "a_copy_2", b: "b_copy_2" }, wireIds: [] });
  const repeated = (await store.getSnapshot(diagramId))!;
  // Moving down would crowd c at y=250. Place the pair above the first copy.
  expect(repeated.savedState!.boardPositions!.a_copy_2).toEqual({ x: 500, y: -150 });
  expect(repeated.savedState!.boardPositions!.b_copy_2).toEqual({ x: 700, y: -150 });
  await history(3, "undo");
  expect((await store.getSnapshot(diagramId))!.savedState!.boardPositions).toEqual(after.savedState!.boardPositions);
});

it("turns and duplicates one section in a single transaction without moving neighbors", async () => {
  const { store, edit, history, spec } = await setup();
  const ids = ["a", "b"];
  await edit(1, { rotateBoards: { ids, degrees: 180 }, duplicateBoards: { ids } });
  const result = (await store.getSnapshot(diagramId))!;
  expect(result.spec.boards.map(b => b.rotation ?? 0)).toEqual([180, 270, 0, 180, 270]);
  const p = result.savedState!.boardPositions!;
  expect(p.a!.x).toBeGreaterThan(p.b!.x);
  expect(p.a_copy).toEqual({ x: p.a!.x, y: p.a!.y + 140 });
  expect(p.b_copy).toEqual({ x: p.b!.x, y: p.b!.y + 140 });
  expect(p.c).toEqual(positions.c);
  await history(2, "undo");
  expect(await store.getSnapshot(diagramId)).toMatchObject({ spec, savedState: { boardPositions: positions } });
});

it("copies across diagrams only at both expected revisions without touching the source", async () => {
  const { store, edit } = await setup();
  await store.openDiagram({ id: "target", title: "Other", boards: [{ id: "a_copy", kind: "resistor" }] });
  const source = await store.getSnapshot(diagramId);
  const copyFromDiagram = { diagramId, ids: ["a", "b"], expectedRevision: 1 };
  const patch = { diagramId: "target", copyFromDiagram };
  await expect(edit(1, { ...patch, copyFromDiagram: { ...copyFromDiagram, expectedRevision: 2 } })).rejects.toThrow(/driver/);
  await expect(edit(2, patch)).rejects.toThrow(/target/);
  expect((await edit(1, patch)).copied.boardIds).toEqual({ a: "a_copy_2", b: "b_copy" });
  const dest = (await store.getSnapshot("target"))!;
  expect(dest.spec.wires).toMatchObject([{ from: "a_copy_2.A", to: "b_copy.B", color: "blue" }]);
  expect(dest.savedState!.boardPositions!.b_copy!.x - dest.savedState!.boardPositions!.a_copy_2!.x).toBe(200);
  await store.history("target", 2, "undo", "undo-copy");
  expect((await store.getSnapshot("target"))!.spec.boards).toHaveLength(1);
  expect(await store.getSnapshot(diagramId)).toEqual(source);
});

it("refuses unsupported or ambiguous edits without a partial write", async () => {
  const { edit, store } = await setup();
  const before = await store.getSnapshot(diagramId);
  for (const patch of [
    { rotate: ["a"] }, { updateBoards: [{ id: "a", rotate: 90 }] }, { updateBoards: [{ id: "a", rotation: 45 }] },
    { addBoards: [{ id: "part", rotate: 90 }] }, { duplicateBoards: { ids: ["a", "a"] } },
    { updateBoards: [{ id: "b" }] },
    { duplicateBoards: { ids: ["a", "missing"] } }, { rotateBoards: { ids: ["a"], degrees: 45 } },
    { rotateBoards: { ids: ["b"], degrees: 90 }, updateBoards: [{ id: "b", rotation: 0 }] },
  ]) await expect(edit(1, { ...patch, title: "Never applied" })).rejects.toThrow();
  expect(await store.getSnapshot(diagramId)).toEqual(before);
});

it("checks source and destination placement snapshots inside the commit lock", async () => {
  const { store } = await setup();
  const source = (await store.getSnapshot(diagramId))!;
  await store.openDiagram({ id: "target", title: "Other", boards: [{ id: "x", kind: "resistor" }] });
  const commit = () => store.editDiagram("target", 1, spec => ({ ...spec, title: "Copy" }), { source: "ai", label: "Copy" },
    { positions: {}, previousPositions: undefined, copySource: source });
  await store.saveState(diagramId, { boardPositions: {}, colorOverrides: {}, wiredKeys: [] }, 1);
  await expect(commit()).rejects.toThrow(RevisionConflict);
  await store.manageCircuit(diagramId, 1, "rename", "Source edited");
  await expect(commit()).rejects.toThrow(/driver/);
  await store.saveState("target", { boardPositions: { x: positions.a }, colorOverrides: {}, wiredKeys: [] }, 1);
  await expect(commit()).rejects.toThrow(/target/);
  expect((await store.getSnapshot("target"))!.revision).toBe(1);
});
