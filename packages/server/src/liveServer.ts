import { CadAssemblyService } from "./cadAssembly.js";
import { SoftwareUpdates, updateRequest } from "./softwareUpdates.js";
import { guideRequest, viewerGuide } from "./viewerGuide.js";
import { DeviceFirmware } from "./deviceFirmware.js";
import http from "node:http";
import type { AddressInfo } from "node:net";
import type { SavedLibraryItem, WiringSpecInput } from "@jumperbench/core";
import { computeDiagram, normalizeWiringSpec, renderDiagramSvg } from "@jumperbench/core";
import { getViewerRelease } from "./htmlBuilder.js";
import { buildLiveServerHtml } from "./htmlBuilder.js";
import { RevisionConflict, DeletedCircuit, type DiagramStateStore } from "./store.js";
import { WorkspaceFiles } from "./workspaceFiles.js";

export interface LiveViewerOptions {
  port?: number;
  host?: string;
  store: DiagramStateStore;
  updates?: SoftwareUpdates;
  standaloneId?: string;
}

/**
 * Lightweight zero-dependency local web viewer with SSE live reload.
 * Ideal for CLI agents (Codex, Claude Code) or `jumperbench serve --watch` workflows.
 */
export class LiveViewerServer {
  private server: http.Server | null = null;
  private clients = new Set<http.ServerResponse>();
  private currentSpec: WiringSpecInput | null = null;
  private url = "";
  private readonly store: DiagramStateStore;
  private readonly firmware: DeviceFirmware;
  private readonly updates: SoftwareUpdates;
  private readonly host: string;
  private readonly requestedPort: number;
  private readonly standaloneId?: string;

  constructor(options: LiveViewerOptions) {
    this.store = options.store;
    this.standaloneId = options.standaloneId;
    this.updates = options.updates ?? new SoftwareUpdates();
    this.firmware = new DeviceFirmware(this.store);
    this.host = options.host ?? "127.0.0.1";
    this.requestedPort = options.port ?? 0;
  }

  getUrl(): string {
    return this.url;
  }

  setSpec(spec: WiringSpecInput): void {
    this.currentSpec = spec;
    this.broadcast("diagram", { updatedAt: Date.now() });
  }

  notifyDiagram(diagramId: string): void { this.broadcast("diagram", { diagramId }); }

  private async activeSpec(): Promise<WiringSpecInput | undefined> {
    if (this.currentSpec) {
      const saved = await this.store.getSnapshot(normalizeWiringSpec(this.currentSpec).id);
      if (saved) return saved.spec;
      this.currentSpec = null;
    }
    return this.store.getLastSpec();
  }

  private broadcast(event: string, data: unknown): void {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of this.clients) {
      try {
        res.write(payload);
      } catch {
        this.clients.delete(res);
      }
    }
  }

  async start(): Promise<string> {
    if (this.server) return this.url;

    this.server = http.createServer((req, res) => {
      void this.handleRequest(req, res).catch((error) => {
        if (!res.headersSent) res.writeHead(error instanceof RevisionConflict ? 409 : error instanceof DeletedCircuit ? 410 : 500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error),
          snapshot: error instanceof RevisionConflict ? error.snapshot : undefined,
          deletedDiagramId: error instanceof DeletedCircuit ? error.diagramId : undefined }));
      });
    });

    await new Promise<void>((resolve, reject) => {
      this.server!.once("error", reject);
      this.server!.listen(this.requestedPort, this.host, () => {
        const addr = this.server!.address() as AddressInfo;
        this.url = `http://${this.host}:${addr.port}`;
        resolve();
      });
    });

    return this.url;
  }

  async stop(): Promise<void> {
    for (const res of this.clients) {
      res.end();
    }
    this.clients.clear();
    if (!this.server) return;
    await new Promise<void>((resolve) => {
      this.server!.close(() => resolve());
    });
    this.server = null;
  }

  private async handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const reqUrl = new URL(req.url ?? "/", `http://${this.host}`);
    if (this.standaloneId && req.method === "HEAD" && reqUrl.pathname === "/api/standalone") {
      res.writeHead(204, { "X-JumperBench-Instance": this.standaloneId, "Cache-Control": "no-store" });
      res.end();
      return;
    }
    if (req.method === "POST" && (reqUrl.pathname === "/api/software" || reqUrl.pathname === "/api/guide")) {
      if (req.headers.origin !== this.url || req.headers.host !== new URL(this.url).host ||
          !req.headers["content-type"]?.startsWith("application/json"))
        throw Error("Use the local viewer for viewer preferences and software updates.");
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 1024) throw Error("Invalid viewer request.");
      }
      const request = JSON.parse(body);
      const result = reqUrl.pathname === "/api/guide"
        ? await viewerGuide(this.store.dataDirectory, guideRequest.parse(request))
        : await this.updates.run(updateRequest.parse(request));
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(result)); return;
    }
    if (req.method === "GET" && reqUrl.pathname === "/api/viewer") {
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(await getViewerRelease())); return;
    }
    if (req.method === "POST" && reqUrl.pathname === "/api/cad") {
      if (req.headers.origin && req.headers.origin !== this.url) throw Error("CAD requests must come from the local viewer.");
      if (!req.headers["content-type"]?.startsWith("application/json")) throw Error("Expected a JSON CAD request.");
      const chunks: Buffer[] = [];
      let bytes = 0;
      for await (const chunk of req) {
        bytes += Buffer.byteLength(chunk);
        if (bytes > 46 * 1024 * 1024) throw Error("CAD request too large.");
        chunks.push(Buffer.from(chunk));
      }
      const result = await new CadAssemblyService(this.store).request(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(result));
      return;
    }
    if (req.method === "POST" && reqUrl.pathname === "/api/firmware") {
      if (req.headers.origin && req.headers.origin !== this.url) throw new Error("Firmware requests must come from the local viewer");
      const chunks: Buffer[] = []; let size = 0;
      for await (const chunk of req) { size += Buffer.byteLength(chunk); if (size > 45 * 1048576) throw new Error("Firmware request too large"); chunks.push(Buffer.from(chunk)); }
      const result = await this.firmware.request(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(result)); return;
    }
    if (req.method === "POST" && reqUrl.pathname === "/api/workspace") {
      if (req.headers.origin && req.headers.origin !== this.url) throw new Error("Workspace requests must come from the local viewer");
      const chunks: Buffer[] = []; let bytes = 0;
      for await (const chunk of req) {
        bytes += Buffer.byteLength(chunk);
        if (bytes > 2 * 1024 * 1024) throw new Error("Workspace request too large");
        chunks.push(Buffer.from(chunk));
      }
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (typeof body.diagramId !== "string" || !["tree", "read", "save"].includes(body.action)) throw new Error("Invalid workspace request");
      const result = await new WorkspaceFiles(this.store).request(body);
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(result)); return;
    }

    if (req.method === "GET" && reqUrl.pathname === "/") {
      const html = await buildLiveServerHtml();
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
      return;
    }

    if (req.method === "GET" && reqUrl.pathname === "/api/diagram") {
      const current = await this.activeSpec();
      const id = reqUrl.searchParams.get("diagramId") ?? (current ? normalizeWiringSpec(current).id : undefined);
      const snapshot = id ? await this.store.getSnapshot(id) : undefined;
      if (!snapshot) {
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "No wiring diagram loaded yet." }));
        return;
      }
      const userLibrary = await this.store.getUserLibrary();
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ...snapshot, userLibrary }));
      return;
    }

    if (req.method === "GET" && reqUrl.pathname === "/api/updates") {
      const known = JSON.parse(reqUrl.searchParams.get("known") ?? "[]") as Array<{ diagramId: string; revision?: number; viewRevision?: number }>;
      const current = await this.activeSpec();
      const latestDiagramId = current ? normalizeWiringSpec(current).id : undefined;
      if (latestDiagramId && !known.some((item) => item.diagramId === latestDiagramId)) known.push({ diagramId: latestDiagramId });
      const snapshots = [];
      for (const item of known) {
        const snapshot = await this.store.getSnapshot(item.diagramId);
        if (snapshot && (snapshot.revision !== item.revision || (snapshot.savedState?.viewRevision ?? 0) !== (item.viewRevision ?? 0))) snapshots.push({ ...snapshot,
          ...(item.revision === undefined ? { userLibrary: await this.store.getUserLibrary() } : {}) });
      }
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify({ snapshots, latestDiagramId, savedCount: (await this.store.listDiagrams()).length,
        deletedDiagramIds: await this.store.deletedDiagramIds(known.map((item) => item.diagramId)) }));
      return;
    }

    if (req.method === "GET" && reqUrl.pathname === "/api/saved-circuits") {
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(await this.store.storageSummary())); return;
    }
    if (req.method === "POST" && reqUrl.pathname === "/api/saved-circuits") {
      const chunks = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (body.action === "open" || body.action === "export") {
        const snapshot = await this.store.getSnapshot(body.diagramId);
        if (!snapshot) throw new Error("Saved circuit not found");
        res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ snapshot })); return;
      }
      if (!["rename", "delete", "clear-history"].includes(body.action) || !Number.isInteger(body.expectedRevision)) throw new Error("Invalid saved circuit request");
      const result = await this.store.manageCircuit(body.diagramId, body.expectedRevision, body.action, body.title);
      this.notifyDiagram(body.diagramId);
      res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify(result)); return;
    }

    if (req.method === "POST" && reqUrl.pathname === "/api/history") {
      const chunks = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const body = JSON.parse(Buffer.concat(chunks).toString("utf-8"));
      if (!["undo", "redo"].includes(body.direction) || typeof body.requestId !== "string") throw new Error("Invalid history request");
      const snapshot = await this.store.history(body.diagramId, body.expectedRevision, body.direction, body.requestId);
      this.notifyDiagram(body.diagramId);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ snapshot }));
      return;
    }

    if (req.method === "GET" && reqUrl.pathname === "/api/library") {
      const items = await this.store.getUserLibrary();
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ items }));
      return;
    }

    if (req.method === "POST" && reqUrl.pathname === "/api/library") {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
      }
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf-8")) as {
          items?: SavedLibraryItem[];
        };
        if (!Array.isArray(body.items)) throw new Error("Library items must be an array.");
        const items = body.items;
        const saved = await this.store.saveUserLibrary(items);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ items: saved }));
      } catch {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Invalid library JSON payload" }));
      }
      return;
    }

    if (req.method === "GET" && reqUrl.pathname === "/diagram.svg") {
      const current = await this.activeSpec();
      if (!current) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("No diagram loaded");
        return;
      }
      const snapshot = await this.store.getSnapshot(normalizeWiringSpec(current).id);
      const normalized = normalizeWiringSpec(snapshot?.spec ?? current);
      const computed = computeDiagram(normalized);
      const savedState = await this.store.getState(normalized.id);
      const theme = reqUrl.searchParams.get("theme") === "dark" ? "dark" : "light";
      const svg = renderDiagramSvg(computed, {
        theme,
        colorOverrides: savedState?.colorOverrides,
        wiredKeys: savedState?.wiredKeys,
      });
      res.writeHead(200, { "Content-Type": "image/svg+xml; charset=utf-8" });
      res.end(svg);
      return;
    }

    if (req.method === "GET" && reqUrl.pathname === "/api/events") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });
      res.write(": connected\n\n");
      this.clients.add(res);
      req.on("close", () => {
        this.clients.delete(res);
      });
      return;
    }

    if (req.method === "POST" && reqUrl.pathname.startsWith("/api/state/")) {
      const diagramId = decodeURIComponent(reqUrl.pathname.slice("/api/state/".length));
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
      }
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf-8")) as {
          wiredKeys?: string[];
          colorOverrides?: Record<string, string>;
          boardPositions?: Record<string, { x: number; y: number }>;
          specOverride?: WiringSpecInput;
          expectedRevision?: number;
          recordLayoutHistory?: boolean;
        };
        const snapshot = await this.store.saveState(diagramId, {
          recordLayoutHistory: body.recordLayoutHistory === true,
          wiredKeys: Array.isArray(body.wiredKeys) ? body.wiredKeys : [],
          colorOverrides:
            body.colorOverrides && typeof body.colorOverrides === "object"
              ? body.colorOverrides
              : {},
          boardPositions:
            body.boardPositions && typeof body.boardPositions === "object"
              ? body.boardPositions
              : undefined,
          specOverride:
            body.specOverride && typeof body.specOverride === "object"
              ? body.specOverride
              : undefined,
        }, body.expectedRevision);
        this.notifyDiagram(diagramId);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ snapshot }));
      } catch (error) {
        res.writeHead(error instanceof RevisionConflict ? 409 : error instanceof DeletedCircuit ? 410 : 400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: error instanceof Error ? error.message : "Invalid JSON payload",
          snapshot: error instanceof RevisionConflict ? error.snapshot : undefined,
          deletedDiagramId: error instanceof DeletedCircuit ? error.diagramId : undefined }));
      }
      return;
    }

    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
  }
}
