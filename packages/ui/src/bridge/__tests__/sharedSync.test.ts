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
describe("existing canvas synchronization", () => {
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
});
