import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SharedSync, SyncConflict, type SharedTransport } from "../sharedSync.js";
import type { IncomingDiagramPayload, PersistedDiagramState, SyncStatus } from "../types.js";

const snapshot = (revision: number, value = "220Ω"): IncomingDiagramPayload => ({ diagramId: "a", revision,
  spec: { id: "a", title: "Bench A", boards: [{ id: "r", kind: "resistor", value }], wires: [] }, canUndo: revision > 1 });
const draft = (value: string): PersistedDiagramState => ({ wiredKeys: [], colorOverrides: {}, specOverride: snapshot(1, value).spec });
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
let instances: SharedSync[] = [];
beforeEach(() => vi.useFakeTimers());
afterEach(() => { instances.forEach((sync) => sync.stop()); instances = []; vi.useRealTimers(); vi.unstubAllGlobals(); });
function setup(overrides: Partial<SharedTransport> = {}, retained = new Map<string, any>()) {
  const transport: SharedTransport = {
    poll: vi.fn(async () => ({ snapshots: [snapshot(1)], latestDiagramId: "a" })),
    save: vi.fn(async (_id, state) => snapshot(2, state.specOverride?.boards[0]?.value)),
    history: vi.fn(async () => snapshot(3)), ...overrides,
  };
  const received: IncomingDiagramPayload[] = [];
  const statuses: SyncStatus[] = [];
  const sync = new SharedSync(transport, {
    get: (id) => retained.get(id) ?? null,
    set: (id, value) => { if (value) retained.set(id, structuredClone(value)); else retained.delete(id); },
  });
  instances.push(sync);
  sync.start({ onDiagram: (item) => received.push(item), onSyncStatus: (status) => statuses.push(status) });
  return { sync, transport, received, statuses, retained };
}

it("retains undoable layout intent when a queued move is followed by a checklist save", async () => {
  let finish!: (value: IncomingDiagramPayload) => void;
  const save = vi.fn<SharedTransport["save"]>().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockImplementationOnce(async (_id, state) => ({ ...snapshot(3), savedState: state }));
  const { sync, received } = setup({ save }); await settle();
  sync.save("a", draft("330Ω"));
  sync.save("a", { wiredKeys: [], colorOverrides: {}, recordLayoutHistory: true, boardPositions: { r: { x: -117, y: 35 } } });
  sync.save("a", { wiredKeys: ["checked"], colorOverrides: {}, boardPositions: { r: { x: -117, y: 35 } } });
  finish(snapshot(2, "330Ω")); await settle();
  expect(save.mock.calls[1]?.[1]).toMatchObject({ recordLayoutHistory: true, wiredKeys: ["checked"] });
  expect(save.mock.calls[1]?.[2]).toBe(2); expect(received.at(-1)?.revision).toBe(3);
});
it("keeps a move made during shared undo as a draft instead of rebasing it over the restored layout", async () => {
  let finish!: (value: IncomingDiagramPayload) => void;
  const { sync, retained, statuses, transport } = setup({ history: vi.fn(() => new Promise<IncomingDiagramPayload>(resolve => { finish = resolve; })) });
  await settle(); const pendingHistory = sync.history("a", "undo");
  sync.save("a", { wiredKeys: [], colorOverrides: {}, recordLayoutHistory: true, boardPositions: { r: { x: 80, y: 50 } } });
  finish(snapshot(2)); await pendingHistory;
  expect(statuses.at(-1)?.state).toBe("conflict"); expect(transport.save).not.toHaveBeenCalled();
  expect(retained.get("a").state.boardPositions.r).toEqual({ x: 80, y: 50 });
});
describe("existing canvas synchronization", () => {
  it("keeps acknowledged checkmarks when an older background view response arrives late", async () => {
    const older = { ...snapshot(1), savedState: { wiredKeys: [], colorOverrides: {}, viewRevision: 1 } };
    const acknowledged = { ...snapshot(1), savedState: { wiredKeys: ["wire-one"], colorOverrides: {}, viewRevision: 2 } };
    const { sync, received } = setup({
      poll: vi.fn(async () => ({ snapshots: [older], latestDiagramId: "a" })),
      save: vi.fn(async () => acknowledged),
    });
    await settle();
    sync.save("a", { wiredKeys: ["wire-one"], colorOverrides: {} });
    await settle();
    expect(received.at(-1)?.savedState?.wiredKeys).toEqual(["wire-one"]);
    await sync.refresh();
    expect(received.at(-1)?.savedState?.wiredKeys).toEqual(["wire-one"]);
    sync.accept({ ...snapshot(2, "470Ω"), savedState: { wiredKeys: [], colorOverrides: {}, viewRevision: 0 } });
    expect(received.at(-1)?.revision).toBe(2);
    expect(received.at(-1)?.spec.boards[0]?.value).toBe("470Ω");
  });
  it("queues rapid manual edits and rebases only its own acknowledged saves", async () => {
    let finish!: (value: IncomingDiagramPayload) => void;
    const save = vi.fn<SharedTransport["save"]>().mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
      .mockImplementationOnce(async () => snapshot(3, "470Ω"));
    const { sync, received, retained } = setup({ save }); await settle();
    sync.save("a", draft("330Ω")); sync.save("a", draft("470Ω"));
    finish(snapshot(2, "330Ω")); await settle();
    expect(save.mock.calls[0]?.[2]).toBe(1);
    expect(save.mock.calls[1]?.[2]).toBe(2);
    expect(received.at(-1)?.spec.boards[0]?.value).toBe("470Ω");
    expect(retained.size).toBe(0);
  });
  it("keeps the accepted circuit and view revisions after resolving a conflict before a late save acknowledgement", async () => {
    let finish!: (value: IncomingDiagramPayload) => void;
    const save = vi.fn<SharedTransport["save"]>().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockImplementationOnce(async () => snapshot(4, "470Ω"));
    const { sync, transport, received, retained } = setup({ save }); await settle();
    sync.save("a", draft("330Ω"));
    sync.accept({ ...snapshot(3, "1000Ω"), savedState: { wiredKeys: ["new-view"], colorOverrides: {}, viewRevision: 4 } });
    sync.resolve("a");
    finish({ ...snapshot(2, "330Ω"), savedState: { wiredKeys: ["old-view"], colorOverrides: {}, viewRevision: 2 } });
    await settle();
    expect(received.at(-1)?.revision).toBe(3);
    expect(received.at(-1)?.savedState?.wiredKeys).toEqual(["new-view"]);
    expect(retained.size).toBe(0);
    await sync.refresh();
    expect(transport.poll).toHaveBeenLastCalledWith([{ diagramId: "a", revision: 3, viewRevision: 4 }]);
    sync.save("a", draft("470Ω")); await settle();
    expect(save.mock.calls[1]?.[2]).toBe(3);
    expect(received.at(-1)?.spec.boards[0]?.value).toBe("470Ω");
  });
  it("preserves a newer local edit queued after conflict resolution while the discarded save is still in flight", async () => {
    let finish!: (value: IncomingDiagramPayload) => void;
    const save = vi.fn<SharedTransport["save"]>().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockImplementationOnce(async () => snapshot(4, "470Ω"));
    const { sync, received, retained } = setup({ save }); await settle();
    sync.save("a", draft("330Ω"));
    sync.accept(snapshot(3, "1000Ω")); sync.resolve("a");
    sync.save("a", draft("470Ω"));
    expect(save).toHaveBeenCalledTimes(1);
    finish(snapshot(2, "330Ω")); await settle();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]?.[1].specOverride?.boards[0]?.value).toBe("470Ω");
    expect(save.mock.calls[1]?.[2]).toBe(3);
    expect(received.map(item => item.revision)).toEqual([1, 3, 4]);
    expect(retained.size).toBe(0);
  });
  it.each([false, true])("does not reinstate a reviewed conflict from a discarded request (new edit queued: %s)", async queued => {
    let reject!: (error: Error) => void;
    const save = vi.fn<SharedTransport["save"]>().mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }))
      .mockImplementationOnce(async () => snapshot(4, "470Ω"));
    const { sync, received, retained, statuses } = setup({ save }); await settle();
    sync.save("a", draft("330Ω"));
    sync.accept(snapshot(3, "1000Ω")); sync.resolve("a");
    if (queued) sync.save("a", draft("470Ω"));
    reject(new SyncConflict(snapshot(3, "1000Ω"))); await settle();
    if (!queued) { sync.save("a", draft("470Ω")); await settle(); }
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]?.[1].specOverride?.boards[0]?.value).toBe("470Ω");
    expect(save.mock.calls[1]?.[2]).toBe(3);
    expect(statuses.filter(item => item.state === "conflict")).toHaveLength(1);
    expect(received.at(-1)?.revision).toBe(4);
    expect(retained.size).toBe(0);
  });
  it("still preserves a newly queued draft when the discarded request reveals an unreviewed newer conflict", async () => {
    let reject!: (error: Error) => void;
    const save = vi.fn<SharedTransport["save"]>().mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }));
    const { sync, statuses, retained } = setup({ save }); await settle();
    sync.save("a", draft("330Ω"));
    sync.accept(snapshot(3, "1000Ω")); sync.resolve("a");
    sync.save("a", draft("470Ω"));
    reject(new SyncConflict(snapshot(4, "2200Ω"))); await settle();
    expect(save).toHaveBeenCalledOnce();
    expect(statuses.at(-1)?.state).toBe("conflict");
    expect(retained.get("a").state.specOverride.boards[0].value).toBe("470Ω");
    sync.resolve("a");
    expect(retained.size).toBe(0);
  });
  it.each([false, true])("retains the newest queued conflict when older accept/error responses arrive (same circuit revision: %s)", async sameRevision => {
    let reject!: (error: Error) => void;
    const save = vi.fn<SharedTransport["save"]>().mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }));
    const { sync, received, retained } = setup({ save }); await settle();
    sync.save("a", draft("330Ω"));
    const latest = { ...snapshot(4, "2000Ω"), savedState: { wiredKeys: ["newest-view"], colorOverrides: {}, viewRevision: 4 } };
    const older = { ...snapshot(sameRevision ? 4 : 3, "1000Ω"), savedState: { wiredKeys: ["older-view"], colorOverrides: {}, viewRevision: 2 } };
    sync.accept(latest); sync.accept(older);
    reject(new SyncConflict(older)); await settle();
    expect(received.at(-1)?.revision).toBe(1);
    expect(retained.get("a").state.specOverride.boards[0].value).toBe("330Ω");
    sync.resolve("a");
    expect(received.at(-1)?.revision).toBe(4);
    expect(received.at(-1)?.spec.boards[0]?.value).toBe("2000Ω");
    expect(received.at(-1)?.savedState?.wiredKeys).toEqual(["newest-view"]);
    expect(retained.size).toBe(0);
  });
  it("does not dismiss a newer unresolved conflict or discard its draft when the earlier save is acknowledged", async () => {
    let finish!: (value: IncomingDiagramPayload) => void;
    const save = vi.fn<SharedTransport["save"]>().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockImplementationOnce(async () => snapshot(5, "470Ω"));
    const { sync, received, retained, statuses } = setup({ save }); await settle();
    sync.save("a", draft("330Ω"));
    sync.accept(snapshot(4, "2000Ω"));
    finish(snapshot(2, "330Ω")); await settle();
    expect(received.at(-1)?.revision).toBe(1);
    expect(statuses.at(-1)?.state).toBe("conflict");
    expect(retained.get("a").state.specOverride.boards[0].value).toBe("330Ω");
    sync.resolve("a");
    expect(received.at(-1)?.revision).toBe(4);
    sync.save("a", draft("470Ω")); await settle();
    expect(save.mock.calls[1]?.[2]).toBe(4);
    expect(received.at(-1)?.revision).toBe(5);
  });
  it("keeps an already observed conflict visible if its older save request fails offline", async () => {
    let reject!: (error: Error) => void;
    const save = vi.fn<SharedTransport["save"]>().mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }));
    const { sync, statuses, retained } = setup({ save }); await settle();
    sync.save("a", draft("330Ω")); sync.accept(snapshot(4, "2000Ω"));
    reject(new Error("Late network failure")); await settle();
    expect(statuses.at(-1)?.state).toBe("conflict");
    expect(retained.get("a").state.specOverride.boards[0].value).toBe("330Ω");
  });
  it.each(["conflict", "offline"])("preserves deletion status and retained work when a late save returns %s", async kind => {
    let reject!: (error: Error) => void;
    const save = vi.fn<SharedTransport["save"]>().mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }));
    const { sync, statuses, retained } = setup({ save }); await settle();
    sync.save("a", draft("330Ω")); sync.markDeleted("a");
    reject(kind === "conflict" ? new SyncConflict(snapshot(3, "1000Ω")) : new Error("Late network failure"));
    await settle();
    expect(statuses.at(-1)?.state).toBe("deleted");
    expect(retained.get("a").state.specOverride.boards[0].value).toBe("330Ω");
    sync.resolve("a");
    expect(retained.size).toBe(0);
  });
  it("keeps conflicting manual work across reconnects and resolves only explicitly", async () => {
    const save = vi.fn(async () => { throw new SyncConflict(snapshot(2, "1000Ω")); });
    const { sync, received, statuses, retained } = setup({ save }); await settle();
    sync.save("a", draft("330Ω")); await settle();
    expect(statuses.at(-1)?.state).toBe("conflict");
    expect(retained.get("a").state.specOverride.boards[0].value).toBe("330Ω");
    expect(received.at(-1)?.spec.boards[0]?.value).toBe("220Ω");
    sync.accept(snapshot(3, "2000Ω"));
    expect(statuses.at(-1)?.state).toBe("conflict");
    sync.resolve("a");
    expect(received.at(-1)?.spec.boards[0]?.value).toBe("2000Ω");
    expect(retained.size).toBe(0);
  });
  it("retains failed saves on reload and detects a newer shared circuit", async () => {
    const retained = new Map<string, any>();
    const first = setup({ save: vi.fn(async () => { throw new Error("offline"); }) }, retained); await settle();
    first.sync.save("a", draft("330Ω")); await settle();
    expect(first.statuses.at(-1)?.state).toBe("disconnected");
    first.sync.stop();
    const restarted = setup({ poll: vi.fn(async () => ({ snapshots: [snapshot(2, "1000Ω")], latestDiagramId: "a" })) }, retained);
    restarted.sync.watch([{ diagramId: "a", revision: 1 }]); await settle();
    expect(restarted.statuses.some((status) => status.state === "conflict")).toBe(true);
    expect(restarted.transport.save).not.toHaveBeenCalled();
    expect(retained.get("a").state.specOverride.boards[0].value).toBe("330Ω");
  });
  it("retries a lost save acknowledgement without overwriting a newer circuit", async () => {
    const save = vi.fn<SharedTransport["save"]>().mockRejectedValueOnce(new Error("lost response"))
      .mockResolvedValueOnce(snapshot(2, "330Ω"));
    const { sync, retained } = setup({ save }); await settle();
    sync.save("a", draft("330Ω")); await settle();
    expect(retained.size).toBe(1);
    sync.accept(snapshot(2, "330Ω")); await settle();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]?.[2]).toBe(1);
    expect(retained.size).toBe(0);
  });
  it("does not steal focus when a background diagram changes", async () => {
    const { sync, received } = setup(); await settle();
    sync.watch([{ diagramId: "b", revision: 1 }]);
    sync.accept({ ...snapshot(2), diagramId: "b", spec: { ...snapshot(2).spec, id: "b" } });
    expect(received.at(-1)?.activate).toBe(false);
  });
  it("retains drafts after deletion and ignores a late save acknowledgement", async () => {
    let finish!: (value: IncomingDiagramPayload) => void;
    const { sync, received, retained, statuses, transport } = setup({ save: vi.fn(() => new Promise<IncomingDiagramPayload>((resolve) => { finish = resolve; })) });
    await settle();
    sync.save("a", draft("680Ω"));
    sync.markDeleted("a");
    finish(snapshot(2, "680Ω")); await settle();
    expect(statuses.filter((status) => status.diagramId === "a").at(-1)?.state).toBe("deleted");
    expect(retained.get("a").state.specOverride.boards[0].value).toBe("680Ω");
    expect(received.at(-1)?.spec.boards[0]?.value).toBe("220Ω");
    await sync.refresh();
    await sync.history("a", "undo");
    expect(transport.save).toHaveBeenCalledTimes(1);
    expect(transport.history).not.toHaveBeenCalled();
  });
  it("pauses polling while hidden and immediately refreshes on return", async () => {
    const events = new Map<string, () => void>();
    const documentMock = { hidden: false, addEventListener: (name: string, callback: () => void) => events.set(name, callback), removeEventListener: vi.fn() };
    vi.stubGlobal("document", documentMock);
    const { transport } = setup(); await settle();
    expect(transport.poll).toHaveBeenCalledTimes(1);
    documentMock.hidden = true;
    await vi.advanceTimersByTimeAsync(10000);
    expect(transport.poll).toHaveBeenCalledTimes(1);
    documentMock.hidden = false; events.get("visibilitychange")?.(); await settle();
    expect(transport.poll).toHaveBeenCalledTimes(2);
  });
  it("undoes one shared transaction and blocks undo while a save is pending", async () => {
    const { sync, transport, received } = setup(); await settle();
    await sync.history("a", "undo");
    expect(transport.history).toHaveBeenCalledWith("a", 1, "undo", expect.any(String));
    expect(received.at(-1)?.revision).toBe(3);
  });
  it("rebases the latest rapid Build view edits onto its own history acknowledgement and drains without polling", async () => {
    let finishHistory!: (value: IncomingDiagramPayload) => void;
    let finishSave!: (value: IncomingDiagramPayload) => void;
    const save = vi.fn<SharedTransport["save"]>(() => new Promise(resolve => { finishSave = resolve; }));
    const { sync, transport, received, retained, statuses } = setup({ save,
      history: vi.fn(() => new Promise<IncomingDiagramPayload>(resolve => { finishHistory = resolve; })),
    }); await settle();
    const history = sync.history("a", "undo");
    sync.save("a", { wiredKeys: ["first"], colorOverrides: {} });
    sync.save("a", { wiredKeys: ["first", "latest"], colorOverrides: { latest: "red" } });
    expect(save).not.toHaveBeenCalled();
    const acknowledgement = { ...snapshot(2, "1000Ω"), savedState: { wiredKeys: [], colorOverrides: {}, viewRevision: 3 } };
    finishHistory(acknowledgement); await history;
    expect(transport.poll).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledWith("a", { wiredKeys: ["first", "latest"], colorOverrides: { latest: "red" } }, 2);
    expect(received.at(-1)).toMatchObject({ revision: 2, spec: snapshot(2, "1000Ω").spec,
      savedState: { wiredKeys: ["first", "latest"], colorOverrides: { latest: "red" }, viewRevision: 3 }, activate: false });
    expect(retained.get("a").expectedRevision).toBe(2);
    expect(retained.get("a").state.wiredKeys).toEqual(["first", "latest"]);
    finishSave({ ...acknowledgement, savedState: { ...save.mock.calls[0]![1], viewRevision: 4 } }); await settle();
    expect(retained.size).toBe(0);
    expect(statuses.filter(status => status.state === "conflict")).toHaveLength(0);
    expect(statuses.at(-1)?.state).toBe("saved");
  });
  it("preserves semantic edits queued during history for explicit conflict review", async () => {
    let finish!: (value: IncomingDiagramPayload) => void;
    const { sync, transport, received, retained, statuses } = setup({
      history: vi.fn(() => new Promise<IncomingDiagramPayload>(resolve => { finish = resolve; })),
    }); await settle();
    const history = sync.history("a", "undo");
    sync.save("a", draft("470Ω"));
    finish(snapshot(2, "1000Ω")); await history;
    expect(transport.save).not.toHaveBeenCalled();
    expect(received.at(-1)?.revision).toBe(1);
    expect(statuses.at(-1)?.state).toBe("conflict");
    expect(retained.get("a").state.specOverride.boards[0].value).toBe("470Ω");
    sync.resolve("a");
    expect(received.at(-1)?.spec.boards[0]?.value).toBe("1000Ω");
    expect(retained.size).toBe(0);
  });
  it.each(["success", "conflict", "offline"])("keeps deletion and queued work after a late history %s", async outcome => {
    let finish!: (value: IncomingDiagramPayload) => void, reject!: (error: Error) => void;
    const { sync, transport, received, retained, statuses } = setup({
      history: vi.fn(() => new Promise<IncomingDiagramPayload>((resolve, fail) => { finish = resolve; reject = fail; })),
    }); await settle();
    const history = sync.history("a", "undo");
    sync.save("a", { wiredKeys: ["local"], colorOverrides: {} }); sync.markDeleted("a");
    if (outcome === "success") finish(snapshot(2));
    else reject(outcome === "conflict" ? new SyncConflict(snapshot(2)) : new Error("Offline"));
    await history;
    expect(transport.save).not.toHaveBeenCalled();
    expect(received.map(item => item.revision)).toEqual([1]);
    expect(statuses.at(-1)?.state).toBe("deleted");
    expect(retained.get("a").state.wiredKeys).toEqual(["local"]);
  });
  it.each(["success", "conflict", "offline"])("retains a newer unresolved conflict after a late history %s", async outcome => {
    let finish!: (value: IncomingDiagramPayload) => void, reject!: (error: Error) => void;
    const { sync, transport, received, retained, statuses } = setup({
      history: vi.fn(() => new Promise<IncomingDiagramPayload>((resolve, fail) => { finish = resolve; reject = fail; })),
    }); await settle();
    const history = sync.history("a", "undo");
    sync.save("a", draft("470Ω"));
    sync.accept({ ...snapshot(4, "2200Ω"), savedState: { wiredKeys: ["newer"], colorOverrides: {}, viewRevision: 5 } });
    if (outcome === "success") finish(snapshot(2, "1000Ω"));
    else reject(outcome === "conflict" ? new SyncConflict(snapshot(2, "1000Ω")) : new Error("Offline"));
    await history;
    expect(transport.save).not.toHaveBeenCalled();
    expect(received.map(item => item.revision)).toEqual([1]);
    expect(statuses.at(-1)?.state).toBe("conflict");
    expect(retained.get("a").state.specOverride.boards[0].value).toBe("470Ω");
    sync.resolve("a");
    expect(received.at(-1)).toMatchObject({ revision: 4, savedState: { wiredKeys: ["newer"] } });
  });
  it.each([false, true])("ignores a late history acknowledgement older than a reviewed circuit/view version (same circuit revision: %s)", async sameRevision => {
    let finish!: (value: IncomingDiagramPayload) => void;
    const { sync, received, transport } = setup({ history: vi.fn(() => new Promise<IncomingDiagramPayload>(resolve => { finish = resolve; })) });
    await settle();
    const history = sync.history("a", "undo");
    sync.save("a", draft("470Ω"));
    const reviewed = { ...snapshot(4, "2200Ω"), savedState: { wiredKeys: ["newest"], colorOverrides: {}, viewRevision: 5 } };
    sync.accept(reviewed); sync.resolve("a");
    finish({ ...snapshot(sameRevision ? 4 : 2, "1000Ω"), savedState: { wiredKeys: ["old"], colorOverrides: {}, viewRevision: 2 } });
    await history;
    expect(received.at(-1)).toMatchObject(reviewed);
    expect(transport.save).not.toHaveBeenCalled();
  });
  it("does not label a genuine history conflict with a pending draft as saved", async () => {
    let reject!: (error: Error) => void;
    const { sync, transport, statuses, retained } = setup({
      history: vi.fn(() => new Promise<IncomingDiagramPayload>((_resolve, fail) => { reject = fail; })),
    }); await settle();
    const history = sync.history("a", "undo");
    sync.save("a", { wiredKeys: ["local"], colorOverrides: {} });
    reject(new SyncConflict(snapshot(2, "1000Ω"))); await history;
    expect(statuses.at(-1)?.state).toBe("conflict");
    expect(transport.save).not.toHaveBeenCalled();
    expect(retained.get("a").state.wiredKeys).toEqual(["local"]);
  });
  it("drains queued view edits at the original revision when history fails without an acknowledgement", async () => {
    let reject!: (error: Error) => void;
    const save = vi.fn<SharedTransport["save"]>(async (_id, state) => ({ ...snapshot(1), savedState: { ...state, viewRevision: 2 } }));
    const { sync, transport, retained, statuses } = setup({ save,
      history: vi.fn(() => new Promise<IncomingDiagramPayload>((_resolve, fail) => { reject = fail; })),
    }); await settle();
    const history = sync.history("a", "undo");
    sync.save("a", { wiredKeys: ["local"], colorOverrides: {} });
    reject(new Error("History failed")); await history; await settle();
    expect(transport.poll).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledWith("a", { wiredKeys: ["local"], colorOverrides: {} }, 1);
    expect(retained.size).toBe(0);
    expect(statuses.at(-1)?.state).toBe("saved");
  });
  it("retains queued Build edits if a lost history acknowledgement makes their original revision stale", async () => {
    let reject!: (error: Error) => void;
    const save = vi.fn<SharedTransport["save"]>(async () => { throw new SyncConflict(snapshot(2, "1000Ω")); });
    const { sync, statuses, retained } = setup({ save,
      history: vi.fn(() => new Promise<IncomingDiagramPayload>((_resolve, fail) => { reject = fail; })),
    }); await settle();
    const history = sync.history("a", "undo");
    sync.save("a", { wiredKeys: ["local"], colorOverrides: {} });
    reject(new Error("History response lost")); await history; await settle();
    expect(save).toHaveBeenCalledWith("a", { wiredKeys: ["local"], colorOverrides: {} }, 1);
    expect(statuses.at(-1)?.state).toBe("conflict");
    expect(retained.get("a").state.wiredKeys).toEqual(["local"]);
  });
});
