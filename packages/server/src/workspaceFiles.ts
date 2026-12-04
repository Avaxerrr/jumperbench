import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import type { DiagramStateStore } from "./store.js";

const LIMIT = 256 * 1024;
const excluded = new Set(["node_modules", "dist", "build", "vendor", "coverage", "target", "__pycache__"]);
const extensions = new Set([".ino", ".c", ".h", ".cpp", ".hpp", ".cc", ".py", ".js", ".jsx", ".ts", ".tsx", ".json", ".md", ".txt", ".yaml", ".yml", ".toml", ".ini", ".cfg", ".csv", ".css", ".html", ".cmake"]);
const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const writes = new Map<string, Promise<unknown>>();
const allowed = (name: string) => !name.startsWith(".") && !/^(credentials|secrets?)([._-]|$)/i.test(name) &&
  (extensions.has(path.extname(name).toLowerCase()) || ["CMakeLists.txt", "Makefile", "Kconfig", "sdkconfig", "sdkconfig.defaults"].includes(name));
export interface WorkspaceRequest { diagramId: string; action: "tree" | "read" | "save"; path?: string; content?: string; expectedVersion?: string }

/** Local source files only. No build execution, credential browsing, or circuit-file duplication. */
export class WorkspaceFiles {
  constructor(private store: DiagramStateStore) {}
  async link(id: string, root: string) {
    if (!path.isAbsolute(root)) throw new Error("Workspace must be an absolute path supplied by the host or user");
    const real = await fs.realpath(root);
    if (!(await fs.stat(real)).isDirectory()) throw new Error("Workspace is not a directory");
    await this.store.linkWorkspace(id, real);
  }
  private async file(root: string, relative: string) {
    if (!relative || path.isAbsolute(relative) || relative.includes("\\") || relative.split("/").some((part) => !part || part === ".." || part.startsWith(".") || excluded.has(part))) throw new Error("Invalid workspace path");
    if (!allowed(path.basename(relative))) throw new Error("This file type is not available in the source editor");
    let current = root;
    for (const part of relative.split("/")) {
      current = path.join(current, part);
      if ((await fs.lstat(current)).isSymbolicLink()) throw new Error("Linked files and directories are not available in the source editor");
    }
    const real = await fs.realpath(current);
    const rel = path.relative(root, real);
    if (rel.startsWith("..") || path.isAbsolute(rel)) throw new Error("File is outside the linked workspace");
    const stat = await fs.stat(real);
    if (!stat.isFile() || stat.size > LIMIT) throw new Error("Open text files up to 256 KB in this editor");
    return real;
  }
  private async read(root: string, relative: string) {
    const filename = await this.file(root, relative);
    const bytes = await fs.readFile(filename);
    if (bytes.length > LIMIT || bytes.includes(0)) throw new Error("This is not a supported text file");
    let content: string;
    try { content = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes); }
    catch { throw new Error("Only UTF-8 text files can be edited"); }
    return { path: relative, content, version: digest(bytes), filename, bytes };
  }
  async request(req: WorkspaceRequest): Promise<Record<string, unknown>> {
    if (req.action !== "save") return this.perform(req);
    const root = await this.store.getWorkspace(req.diagramId);
    const key = root ? path.resolve(root, req.path ?? "") : req.diagramId;
    const previous = writes.get(key) ?? Promise.resolve();
    const operation = previous.catch(() => {}).then(() => this.perform(req));
    writes.set(key, operation);
    try { return await operation; }
    finally { if (writes.get(key) === operation) writes.delete(key); }
  }
  private async perform(req: WorkspaceRequest): Promise<Record<string, unknown>> {
    const linked = await this.store.getWorkspace(req.diagramId);
    if (!linked) return { linked: false, entries: [] };
    const root = await fs.realpath(linked);
    if (req.action === "tree") {
      if (req.path && (path.isAbsolute(req.path) || req.path.includes("\\") || req.path.split("/").some((p) => !p || p.startsWith(".") || excluded.has(p)))) throw new Error("Invalid directory");
      const relative = req.path ?? "";
      let directory = root;
      for (const part of relative ? relative.split("/") : []) {
        directory = path.join(directory, part);
        if ((await fs.lstat(directory)).isSymbolicLink()) throw new Error("Linked directories cannot be browsed");
      }
      const entries = (await fs.readdir(directory, { withFileTypes: true }))
        .filter((e) => !e.isSymbolicLink() && !e.name.startsWith(".") && !excluded.has(e.name) && (e.isDirectory() || allowed(e.name)))
        .sort((a,b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name));
      return { linked: true, root, path: relative, truncated: entries.length > 400,
        entries: entries.slice(0, 400).map((e) => ({ name: e.name, path: [relative, e.name].filter(Boolean).join("/"), directory: e.isDirectory() })) };
    }
    const saved = await this.read(root, req.path ?? "");
    if (req.action === "save") {
      if (typeof req.content !== "string" || Buffer.byteLength(req.content) > LIMIT || req.content.includes("\0")) throw new Error("Save text files up to 256 KB");
      if (req.expectedVersion !== saved.version) throw new Error("File changed on disk. Your draft was kept. Reload the disk version before saving again.");
      const temp = path.join(path.dirname(saved.filename), `.jumperbench-${randomUUID()}.tmp`);
      try {
        await fs.writeFile(temp, req.content, { flag: "wx", mode: (await fs.stat(saved.filename)).mode });
        const latest = await this.read(root, req.path!);
        if (latest.version !== saved.version) throw new Error("File changed on disk. Your draft was kept. Reload before saving.");
        await fs.rename(temp, saved.filename);
      } finally { await fs.unlink(temp).catch(() => {}); }
      return { linked: true, path: req.path, content: req.content, version: digest(Buffer.from(req.content)) };
    }
    return { linked: true, path: saved.path, content: saved.content, version: saved.version };
  }
}
