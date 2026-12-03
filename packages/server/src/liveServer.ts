import http from "node:http";
import type { AddressInfo } from "node:net";
import type { SavedLibraryItem, WiringSpecInput } from "@jumperbench/core";
import { computeDiagram, normalizeWiringSpec, renderDiagramSvg } from "@jumperbench/core";
import { buildLiveServerHtml } from "./htmlBuilder.js";
import type { DiagramStateStore } from "./store.js";

export interface LiveViewerOptions {
  port?: number;
  host?: string;
  store: DiagramStateStore;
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
  private readonly host: string;
  private readonly requestedPort: number;

  constructor(options: LiveViewerOptions) {
    this.store = options.store;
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
      void this.handleRequest(req, res);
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

    if (req.method === "GET" && reqUrl.pathname === "/") {
      const html = await buildLiveServerHtml();
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
      return;
    }

    if (req.method === "GET" && reqUrl.pathname === "/api/diagram") {
      if (!this.currentSpec) {
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "No wiring diagram loaded yet." }));
        return;
      }
      const normalized = normalizeWiringSpec(this.currentSpec);
      const savedState = await this.store.getState(normalized.id);
      const userLibrary = await this.store.getUserLibrary();
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ spec: this.currentSpec, savedState, userLibrary }));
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
        const items = Array.isArray(body.items) ? body.items : [];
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
      if (!this.currentSpec) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("No diagram loaded");
        return;
      }
      const normalized = normalizeWiringSpec(this.currentSpec);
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
        };
        const saved = await this.store.saveState(diagramId, {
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
        });
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(saved));
      } catch {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Invalid JSON payload" }));
      }
      return;
    }

    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
  }
}
