import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { DiagramStateStore } from "../store.js";
import { WorkspaceFiles } from "../workspaceFiles.js";
import { createJumperBenchMcpServer } from "../mcpServer.js";
import { LiveViewerServer } from "../liveServer.js";

const cleanup: Array<() => Promise<unknown>> = [];
afterEach(async () => { for (const fn of cleanup.splice(0).reverse()) await fn(); });
async function setup() {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-code-tests-"));
  cleanup.push(() => fs.rm(folder, { recursive: true, force: true }));
  const root = path.join(folder, "project"); await fs.mkdir(root);
  const directory = path.join(folder, "data");
  const store = new DiagramStateStore(directory);
  const spec = { id: "code-project", title: "Code project", boards: [{ id: "r", kind: "resistor" }], wires: [] };
  await store.openDiagram(spec);
  const files = new WorkspaceFiles(store);
  await files.link(spec.id, root);
  await fs.writeFile(path.join(root, "main.ino"), "void setup() {}\r\nvoid loop() {}\r\n");
  return { folder, root, directory, store, files, spec };
}
describe("linked project source files", () => {
  it("links and persists the same project folder without copying its source", async () => {
    const { root, directory, files, spec } = await setup();
    const result = await files.request({ diagramId: spec.id, action: "tree" });
    expect(result).toMatchObject({ linked: true, root: await fs.realpath(root), entries: [{ name: "main.ino", directory: false }] });
    const restarted = new DiagramStateStore(directory);
    expect(await restarted.getWorkspace(spec.id)).toBe(await fs.realpath(root));
    await restarted.manageCircuit(spec.id, 1, "rename", "Renamed");
    expect(await restarted.getWorkspace(spec.id)).toBe(await fs.realpath(root));
    expect(await fs.readdir(directory)).not.toContain("main.ino");
    expect(await files.request({ diagramId: "unlinked", action: "tree" })).toMatchObject({ linked: false });
  });
  it("writes explicit edits and rejects stale or competing saves", async () => {
    const { root, files, spec, store } = await setup();
    const read = await files.request({ diagramId: spec.id, action: "read", path: "main.ino" });
    const saved = await files.request({ diagramId: spec.id, action: "save", path: "main.ino", content: "// human edit\r\n", expectedVersion: read.version as string });
    expect(await fs.readFile(path.join(root, "main.ino"), "utf8")).toBe("// human edit\r\n");
    await fs.writeFile(path.join(root, "main.ino"), "// external AI edit\n");
    await expect(files.request({ diagramId: spec.id, action: "save", path: "main.ino", content: "stale", expectedVersion: saved.version as string })).rejects.toThrow("changed on disk");
    const latest = await files.request({ diagramId: spec.id, action: "read", path: "main.ino" });
    const other = new WorkspaceFiles(store);
    const results = await Promise.allSettled([files, other].map((service, i) => service.request({ diagramId: spec.id, action: "save", path: "main.ino", content: `// client ${i}`, expectedVersion: latest.version as string })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await store.getSnapshot(spec.id))!.revision).toBe(1);
  });
  it("excludes private/generated files and rejects traversal, binary and oversized input", async () => {
    const { root, folder, files, spec } = await setup();
    for (const dir of [".git", "node_modules", "src"]) await fs.mkdir(path.join(root, dir));
    await fs.writeFile(path.join(root, ".env"), "SECRET=private");
    await fs.writeFile(path.join(root, "secrets.json"), "private");
    await fs.writeFile(path.join(root, "binary.txt"), Buffer.from([65, 0, 66]));
    await fs.writeFile(path.join(root, "large.txt"), "a".repeat(256 * 1024 + 1));
    await fs.writeFile(path.join(root, "src", "app.py"), "print('hello')");
    await fs.writeFile(path.join(folder, "outside.txt"), "outside");
    const tree = await files.request({ diagramId: spec.id, action: "tree" });
    expect(JSON.stringify(tree)).not.toMatch(/\.env|secrets.json|node_modules|\.git/);
    for (const name of ["../outside.txt", ".env", "secrets.json", "node_modules/hidden.js", "binary.txt", "large.txt", path.join(folder, "outside.txt"), "src/../../outside.txt"]) {
      await expect(files.request({ diagramId: spec.id, action: "read", path: name })).rejects.toBeDefined();
    }
    expect(await files.request({ diagramId: spec.id, action: "tree", path: "src" })).toMatchObject({ entries: [{ path: "src/app.py" }] });
    await expect(files.request({ diagramId: spec.id, action: "tree", path: "../" })).rejects.toThrow();
    await fs.symlink(folder, path.join(root, "linked"), process.platform === "win32" ? "junction" : "dir");
    await expect(files.request({ diagramId: spec.id, action: "read", path: "linked/outside.txt" })).rejects.toThrow("Linked");
  });
  it("opens linked files through app-only MCP tools and the live companion API", async () => {
    const { directory, root, spec, store } = await setup();
    const { server } = createJumperBenchMcpServer({ dataDir: directory });
    const client = new Client({ name: "code-tests", version: "1" });
    const [a,b] = InMemoryTransport.createLinkedPair();
    await Promise.all([client.connect(a), server.connect(b)]);
    cleanup.push(() => server.close(), () => client.close());
    const rendered = await client.callTool({ name: "render_wiring_diagram", arguments: { diagramId: spec.id, workspacePath: root } });
    expect(rendered.isError).toBeFalsy();
    const tools = await client.listTools();
    expect(tools.tools.find((tool) => tool.name === "workspace_files")!._meta).toMatchObject({ ui: { visibility: ["app"] } });
    const source = await client.callTool({ name: "workspace_files", arguments: { diagramId: spec.id, action: "read", path: "main.ino" } });
    expect(source.structuredContent).toHaveProperty("content", "void setup() {}\r\nvoid loop() {}\r\n");
    const live = new LiveViewerServer({ store, port: 0 }); const url = await live.start(); cleanup.push(() => live.stop());
    const response = await fetch(`${url}/api/workspace`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ diagramId: spec.id, action: "tree" }) });
    expect(await response.json()).toHaveProperty("linked", true);
    const blocked = await fetch(`${url}/api/workspace`, { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://example.com" }, body: JSON.stringify({ diagramId: spec.id, action: "tree" }) });
    expect(blocked.ok).toBe(false);
  });
});
