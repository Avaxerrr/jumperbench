import { App, applyDocumentTheme, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps";
import type { IncomingDiagramPayload, JumperBenchBridge, PersistedDiagramState, SavedLibraryItem, SavedCircuitList } from "./types.js";
import { SharedSync, SyncConflict, DeletedOnServer, type SharedTransport } from "./sharedSync.js";
import { createDraftStorage } from "./draftStorage.js";
import { APP_VERSION } from "../version.js";

interface LocalStorageHelpers {
  readState(id: string): PersistedDiagramState | null;
  writeState(id: string, state: PersistedDiagramState): void;
  readLibrary(): SavedLibraryItem[];
  writeLibrary(items: SavedLibraryItem[]): void;
}
interface Reply {
  isError?: boolean;
  content?: Array<{ type: string; text?: string }>;
  structuredContent?: Record<string, unknown>;
  _meta?: Record<string, unknown>;
}
function dataOf(reply: Reply): Record<string, unknown> {
  if (reply.isError) {
    if (typeof reply.structuredContent?.deletedDiagramId === "string") throw new DeletedOnServer(reply.structuredContent.deletedDiagramId);
    const snapshot = reply._meta?.snapshot as IncomingDiagramPayload | undefined;
    if (snapshot) throw new SyncConflict(snapshot);
    throw new Error(reply.content?.map((item) => item.text ?? "").join(" ") || "Server request failed");
  }
  return reply.structuredContent ?? {};
}

export function createSharedBridge(mode: "live-server" | "mcp-app", local: LocalStorageHelpers): JumperBenchBridge {
  const app = mode === "mcp-app" ? new App({ name: "JumperBench", version: APP_VERSION }, {}) : null;
  let hostConnected = false;
  let connecting: Promise<void> | undefined;
  let markStarted!: () => void;
  const started = new Promise<void>(resolve => { markStarted = resolve; });
  let stopped = false;
  let stopController = new AbortController();
  let retryConnection: (() => Promise<void>) | undefined;
  let canSendMessage = false;
  let canUpdateContext = false;
  const call = async (name: string, args: Record<string, unknown>) => {
    if (!app) throw new Error("MCP host unavailable");
    const request = (async () => {
      const signal = stopController.signal;
      if (signal.aborted) throw new Error("MCP bridge stopped");
      await new Promise<void>((resolve, reject) => {
        const onStop = () => reject(new Error("MCP bridge stopped"));
        signal.addEventListener("abort", onStop, { once: true });
        (async () => { await started; if (connecting) await connecting; })()
          .then(resolve, reject).finally(() => signal.removeEventListener("abort", onStop));
      });
      if (stopped || signal.aborted) throw new Error("MCP bridge stopped");
      if (!hostConnected) throw new Error("MCP host is not connected. Try reconnecting.");
      const options = name === "manage_cad_assembly" && (args.action === "workflow" || args.action === "preview")
        ? { timeout: args.action === "workflow" ? 420000 : 120000 } : undefined;
      return app.callServerTool({ name, arguments: args }, name === "manage_software_update" ? { timeout: 180000 } : options) as Promise<Reply>;
    })();
    if (!name.startsWith("get_") && name !== "list_saved_circuits") return request;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try { return await Promise.race([request, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Server request timed out. Try reconnecting.")), 10000); })]); }
    finally { clearTimeout(timer); }
  };
  const http = async (url: string, body?: unknown, timeout = 10000) => {
    const response = await fetch(url, body === undefined ? { cache: "no-store", signal: AbortSignal.timeout(10000) } : {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeout),
    });
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 410 && data.deletedDiagramId) throw new DeletedOnServer(data.deletedDiagramId);
      if (response.status === 409 && data.snapshot) throw new SyncConflict(data.snapshot);
      throw new Error(data.error ?? `Server returned ${response.status}`);
    }
    return data;
  };
  const transport: SharedTransport = {
    async poll(known) {
      return app ? dataOf(await call("get_diagram_updates", { diagrams: known, includeLatest: true })) as unknown as Awaited<ReturnType<SharedTransport["poll"]>>
        : http(`/api/updates?known=${encodeURIComponent(JSON.stringify(known))}`);
    },
    async save(id, state, expectedRevision) {
      const data = app ? dataOf(await call("save_diagram_state", { diagramId: id, expectedRevision, ...state }))
        : await http(`/api/state/${encodeURIComponent(id)}`, { ...state, expectedRevision });
      if (!data.snapshot) throw new Error("Server did not confirm this edit");
      local.writeState(id, { ...state, specOverride: undefined });
      return data.snapshot as IncomingDiagramPayload;
    },
    async history(id, revision, direction, requestId) {
      const args = { diagramId: id, expectedRevision: revision, direction, requestId };
      if (!app) return (await http("/api/history", args)).snapshot;
      dataOf(await call("change_diagram_history", args));
      const result = await this.poll([{ diagramId: id, revision: -1 }]);
      const snapshot = result.snapshots.find((item) => item.diagramId === id);
      if (!snapshot) throw new Error("History update could not be read");
      return snapshot;
    },
  };
  // Defer browser storage access until use, so denied storage becomes a visible save error.
  let drafts: ReturnType<typeof createDraftStorage> | undefined;
  const draftStore = () => drafts ??= createDraftStorage(window.localStorage, crypto.randomUUID());
  const sync = new SharedSync(transport, { get: (id) => draftStore().get(id), set: (id, pending) => draftStore().set(id, pending) });
  return {
    mode,
    openLink: app ? url => {
      if (!app.getHostCapabilities()?.openLinks) return undefined;
      return app.openLink({ url }, { timeout: 10000 }).then(result => !result.isError);
    } : undefined,
    async cad(diagramId, request) {
      const args = { diagramId, ...request };
      const result = app ? dataOf(await call("manage_cad_assembly", { ...args, detail: "full" }))
        : await http("/api/cad", args, request.action === "workflow" ? 420000 : request.action === "preview" ? 120000 : 15000);
      if (result.error) throw new Error(result.error);
      return result;
    },
    async deviceFirmware(request) {
      return app ? dataOf(await call("device_firmware", { ...request })) as unknown as import("@jumperbench/core").FirmwareReply : http("/api/firmware", request);
    },
    async viewerGuide(acknowledge = false) {
      const result = app ? dataOf(await call("manage_viewer_guide", { acknowledge }))
        : await http("/api/guide", { acknowledge });
      return result.offer === "welcome" || result.offer === "news" ? result.offer : "none";
    },
    async viewerRelease() {
      return app ? dataOf(await call("get_viewer_release", {})) as unknown as import("./types.js").ViewerRelease : http("/api/viewer");
    },
    async software(request) {
      return app ? dataOf(await call("manage_software_update", { request })) as unknown as import("@jumperbench/core").SoftwareStatus
        : http("/api/software", request, 180000);
    },
    async reconnect() { if (app && !hostConnected && retryConnection) await retryConnection(); else await sync.refresh(); },
    async refreshViewer() {
      const ensureSafe = () => {
        if (sync.hasUnconfirmedEdits()) throw new Error("Wait for circuit edits to sync or resolve the retained draft before refreshing.");
        if (!window.dispatchEvent(new Event("jumperbench-before-refresh", { cancelable: true }))) throw new Error("Save or discard your source drafts before refreshing. Your edits have been kept.");
      };
      ensureSafe();
      if (!app) { await http("/api/viewer"); ensureSafe(); window.location.reload(); return; }
      const release = dataOf(await call("get_viewer_release", { includeHtml: true }));
      if (typeof release.html !== "string" || !release.html.includes('name="jumperbench-build"')) throw new Error("The server did not return an updated viewer.");
      ensureSafe();
      sync.stop();
      // Replace this app document, bypassing the host's cached resource without opening a canvas.
      document.open(); document.write(release.html); document.close();
    },
    async workspaceFiles(request) {
      return app ? dataOf(await call("workspace_files", { ...request })) as unknown as import("./types.js").WorkspaceReply : http("/api/workspace", request);
    },
    get canSendMessage() { return canSendMessage; },
    get canUpdateContext() { return canUpdateContext; },
    async start(callbacks) {
      if (stopped) stopController = new AbortController();
      stopped = false;
      if (!app) {
        callbacks.onTheme(window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light");
        sync.start(callbacks); return;
      }
      let ready = false;
      let pendingOpen: IncomingDiagramPayload | undefined;
      app.ontoolresult = (result) => {
        const payload = result._meta?.snapshot as IncomingDiagramPayload | undefined;
        if (payload?.spec) {
          if (ready) sync.accept(payload, true);
          else pendingOpen = payload;
        }
      };
      app.onhostcontextchanged = (context) => {
        if (context.theme) { applyDocumentTheme(context.theme); callbacks.onTheme(context.theme === "dark" ? "dark" : "light"); }
        if (context.styles?.variables) applyHostStyleVariables(context.styles.variables);
      };
      retryConnection = () => {
        if (connecting) return connecting;
        connecting = (async () => {
          try {
            await app.connect();
            if (stopped) return;
            hostConnected = true;
            const context = app.getHostContext();
            if (context?.theme) { applyDocumentTheme(context.theme); callbacks.onTheme(context.theme === "dark" ? "dark" : "light"); }
            const capabilities = app.getHostCapabilities();
            canSendMessage = !!capabilities?.message; canUpdateContext = !!capabilities?.updateModelContext;
            callbacks.onCapabilitiesChange?.({ canSendMessage, canUpdateContext });
            ready = true; sync.start(callbacks);
            if (pendingOpen) sync.accept(pendingOpen, true);
          } catch {
            if (!stopped) callbacks.onSyncStatus?.({ state: "disconnected", message: "Could not connect to the MCP host. Local work is retained. Try Reconnect." });
          }
        })().finally(() => { connecting = undefined; });
        return connecting;
      };
      const connection = retryConnection();
      markStarted();
      await connection;
    },
    async saveState(id, state) { local.writeState(id, state); sync.save(id, state); },
    loadLocalState: local.readState,
    async saveUserLibrary(items) {
      local.writeLibrary(items);
      if (app) dataOf(await call("save_user_library", { items }));
      else await http("/api/library", { items });
    },
    loadLocalLibrary: local.readLibrary,
    async askAi(prompt) {
      if (!app || !canSendMessage) return false;
      try { await app.sendMessage({ role: "user", content: [{ type: "text", text: prompt }] }); return true; }
      catch { return false; }
    },
    async syncContextToAi(summary) {
      if (!app || !canUpdateContext) return false;
      try { await app.updateModelContext({ content: [{ type: "text", text: summary }] }); return true; }
      catch { return false; }
    },
    watchDiagrams: (diagrams) => sync.watch(diagrams),
    changeHistory: (id, direction) => sync.history(id, direction),
    resolveConflict: (id) => sync.resolve(id),
    async listSavedCircuits() {
      return app ? dataOf(await call("list_saved_circuits", {})) as unknown as SavedCircuitList : http("/api/saved-circuits");
    },
    async manageSavedCircuit(request) {
      const result = app ? dataOf(await call("manage_saved_circuit", { ...request })) : await http("/api/saved-circuits", request);
      if (result.snapshot && request.action !== "export") sync.accept(result.snapshot as IncomingDiagramPayload, request.action === "open");
      if (typeof result.deletedDiagramId === "string") sync.markDeleted(result.deletedDiagramId);
      return result;
    },
    stop: () => { stopped = true; stopController.abort(); markStarted(); sync.stop(); },
  };
}
