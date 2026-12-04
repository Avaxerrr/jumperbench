import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { IncomingDiagramPayload, JumperBenchBridge, SyncStatus } from "../types.js";

const host = vi.hoisted(() => ({ apps: [] as any[], snapshot: {} as IncomingDiagramPayload, calls: vi.fn() }));
vi.mock("@modelcontextprotocol/ext-apps", () => ({
  applyDocumentTheme: vi.fn(), applyHostStyleVariables: vi.fn(),
  App: class {
    ontoolresult?: (result: any) => void;
    onhostcontextchanged?: (context: any) => void;
    constructor() { host.apps.push(this); }
    async connect() { this.ontoolresult?.({ _meta: { snapshot: host.snapshot } }); }
    getHostContext() { return { theme: "dark" }; }
    getHostCapabilities() { return { serverTools: {}, updateModelContext: {}, message: {} }; }
    callServerTool(args: any) { return host.calls(args); }
    sendMessage = vi.fn(async () => ({}));
    updateModelContext = vi.fn(async () => ({}));
  },
}));
import { createSharedBridge } from "../sharedBridge.js";

let bridge: JumperBenchBridge;
const settle = async () => { for (let index = 0; index < 15; index++) await Promise.resolve(); };
beforeEach(() => {
  vi.useFakeTimers(); host.apps.length = 0; host.calls.mockReset();
  const values = new Map<string, string>();
  const localStorage: Storage = { get length() { return values.size; }, key: (i) => [...values.keys()][i] ?? null,
    getItem: (key) => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); },
    removeItem: (key) => { values.delete(key); }, clear: () => values.clear() };
  vi.stubGlobal("window", { localStorage });
  vi.stubGlobal("document", { hidden: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  host.snapshot = { diagramId: "a", revision: 1, spec: { id: "a", title: "A", boards: [{ id: "r", kind: "resistor", value: "220Ω" }], wires: [] } };
});
afterEach(() => { bridge?.stop?.(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it("hydrates the existing MCP app from metadata and applies background edits without another render", async () => {
  const received: IncomingDiagramPayload[] = [];
  host.calls.mockImplementation(async ({ name, arguments: args }) => {
    if (name === "get_diagram_updates") return { content: [], structuredContent: { latestDiagramId: "a",
      snapshots: args.diagrams.some((known: any) => known.diagramId === "a" && known.revision === host.snapshot.revision) ? [] : [host.snapshot] } };
    if (name === "save_diagram_state") {
      expect(args.expectedRevision).toBe(host.snapshot.revision);
      host.snapshot = { ...host.snapshot, revision: host.snapshot.revision! + 1, spec: args.specOverride };
      return { structuredContent: { snapshot: host.snapshot } };
    }
    throw new Error(`Unexpected tool: ${name}`);
  });
  bridge = createSharedBridge("mcp-app", { readState: () => null, writeState: vi.fn(), readLibrary: () => [], writeLibrary: vi.fn() });
  await bridge.start({ onDiagram: (snapshot) => received.push(snapshot), onTheme: vi.fn() }); await settle();
  expect(received.at(-1)?.revision).toBe(1);
  await bridge.saveState("a", { wiredKeys: [], colorOverrides: {}, specOverride: { ...host.snapshot.spec, boards: [{ id: "r", kind: "resistor", value: "330Ω" }] } });
  await settle();
  expect(received.at(-1)?.spec.boards[0]?.value).toBe("330Ω");
  // External AI transaction arrives through the same app-only polling channel.
  host.snapshot = { ...host.snapshot, revision: 3, spec: { ...host.snapshot.spec, boards: [{ id: "r", kind: "resistor", value: "470Ω" }] } };
  await vi.advanceTimersByTimeAsync(2500);
  expect(received.at(-1)?.spec.boards[0]?.value).toBe("470Ω");
  expect(received.at(-1)?.activate).toBe(false);
  expect(host.calls.mock.calls.map(([args]) => args.name)).not.toContain("render_wiring_diagram");
  expect(host.apps).toHaveLength(1);
  expect(host.apps[0].sendMessage).not.toHaveBeenCalled();
  expect(host.apps[0].updateModelContext).not.toHaveBeenCalled();
});

it("recognizes app-only conflict metadata and keeps the unconfirmed draft", async () => {
  const statuses: SyncStatus[] = [], received: IncomingDiagramPayload[] = [];
  host.calls.mockImplementation(async ({ name }) => name === "get_diagram_updates"
    ? { structuredContent: { snapshots: [], latestDiagramId: "a" } }
    : { isError: true, content: [{ type: "text", text: "Conflict" }], _meta: { snapshot: { ...host.snapshot, revision: 2 } } });
  bridge = createSharedBridge("mcp-app", { readState: () => null, writeState: vi.fn(), readLibrary: () => [], writeLibrary: vi.fn() });
  await bridge.start({ onDiagram: (snapshot) => received.push(snapshot), onTheme: vi.fn(), onSyncStatus: (status) => statuses.push(status) }); await settle();
  await bridge.saveState("a", { wiredKeys: [], colorOverrides: {}, specOverride: { ...host.snapshot.spec, title: "My unsaved title" } }); await settle();
  expect(statuses.at(-1)?.state).toBe("conflict");
  expect(received.at(-1)?.spec.title).toBe("A");
  expect(window.localStorage.length).toBe(1);
});

it("refreshes the existing app document without rendering another canvas and blocks source drafts", async () => {
  host.calls.mockImplementation(async ({name}) => name === "get_viewer_release"
    ? { structuredContent: { build:"new", version:"0.1.0", html:'<html><meta name="jumperbench-build" content="new"></html>' } }
    : { structuredContent: { snapshots:[] } });
  const write = vi.fn(), open = vi.fn(), close = vi.fn();
  Object.assign(document, {write,open,close});
  const dispatch = vi.fn(() => false); Object.assign(window, {dispatchEvent:dispatch});
  bridge = createSharedBridge("mcp-app", {readState:()=>null,writeState:vi.fn(),readLibrary:()=>[],writeLibrary:vi.fn()});
  await bridge.start({onDiagram:vi.fn(),onTheme:vi.fn()}); await settle();
  await expect(bridge.refreshViewer!()).rejects.toThrow("source drafts");
  expect(write).not.toHaveBeenCalled();
  dispatch.mockReturnValue(true);
  await bridge.refreshViewer!();
  expect(write).toHaveBeenCalledWith(expect.stringContaining('content="new"'));
  expect(open).toHaveBeenCalledOnce(); expect(close).toHaveBeenCalledOnce();
  expect(host.apps).toHaveLength(1);
  expect(host.calls.mock.calls.map(([args]) => args.name)).not.toContain("render_wiring_diagram");
});

it("times out a hung read and reconnects the same app after the server returns", async () => {
  const statuses: SyncStatus[] = [];
  host.calls.mockImplementation(() => new Promise(() => {}));
  bridge = createSharedBridge("mcp-app", {readState:()=>null,writeState:vi.fn(),readLibrary:()=>[],writeLibrary:vi.fn()});
  await bridge.start({onDiagram:vi.fn(),onTheme:vi.fn(),onSyncStatus: status => statuses.push(status)});
  await vi.advanceTimersByTimeAsync(10001);
  expect(statuses.at(-1)?.state).toBe("disconnected");
  host.calls.mockResolvedValue({structuredContent:{snapshots:[host.snapshot],latestDiagramId:"a"}});
  await bridge.reconnect!(); await settle();
  expect(statuses.at(-1)?.state).toBe("saved");
  expect(host.apps).toHaveLength(1);
});

it("refuses refresh while circuit edits have not been confirmed", async () => {
  host.calls.mockImplementation(async ({name}) => {
    if(name === "get_diagram_updates") return {structuredContent:{snapshots:[host.snapshot]}};
    if(name === "save_diagram_state") throw new Error("server offline");
    throw new Error("refresh must not request HTML while unsaved");
  });
  bridge = createSharedBridge("mcp-app", {readState:()=>null,writeState:vi.fn(),readLibrary:()=>[],writeLibrary:vi.fn()});
  await bridge.start({onDiagram:vi.fn(),onTheme:vi.fn()}); await settle();
  await bridge.saveState("a", {wiredKeys:[],colorOverrides:{},specOverride:{...host.snapshot.spec,title:"Retained draft"}}); await settle();
  await expect(bridge.refreshViewer!()).rejects.toThrow("circuit edits");
  expect(window.localStorage.length).toBe(1);
});
