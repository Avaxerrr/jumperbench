/** Production transport acceptance test. Run `npm run build` first. Uses only isolated temporary data. */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const root = fileURLToPath(new URL("../", import.meta.url));
const cli = path.join(root, "packages/server/dist/cli.js");
await fs.access(cli);
const tempRoot = path.resolve(os.tmpdir());
const directory = await fs.mkdtemp(path.join(tempRoot, "jumperbench-protocol-"));
const completed = [];
const clients = new Set();
let httpChild;
let stderr = "";
async function test(name, fn) { await fn(); completed.push(name); console.log(`PASS ${name}`); }
async function stdio(dataDir, preload) {
  const transport = new StdioClientTransport({ command: process.execPath,
    args: [...(preload ? ["--import", pathToFileURL(preload).href] : []), cli, "mcp", "--data-dir", dataDir], cwd: root, stderr: "pipe" });
  transport.stderr?.on("data", data => { stderr += data.toString(); });
  const client = new Client({ name: "production-protocol-acceptance", version: "1" });
  await client.connect(transport);
  clients.add(client);
  return client;
}
async function close(client) { await client.close(); clients.delete(client); }
async function call(client, name, args = {}) {
  const response = await client.callTool({ name, arguments: args });
  assert.ok(!response.isError, `${name}: ${JSON.stringify(response.content)}`);
  return response;
}
async function reject(client, name, args) {
  try { const response = await client.callTool({ name, arguments: args }); assert.equal(response.isError, true, `${name} unexpectedly succeeded`); return response; }
  catch (error) { if (error.code !== undefined && error.code < 0) return { isError: true }; throw error; }
}
const spec = { id: "production-protocol", title: "Protocol acceptance", boards: [
  { id: "battery", kind: "battery", voltage: "5V" }, { id: "r", kind: "resistor", value: "1000Ω" }, { id: "led", kind: "led", value: "Red" },
], wires: [{ from: "battery.POS", to: "r.A" }, { from: "r.B", to: "led.A" }, { from: "led.K", to: "battery.NEG" }] };
const diagramId = spec.id;
let persistedRevision;
try {
  const dataDir = path.join(directory, "stdio-data");
  let client = await stdio(dataDir);
  await test("stdio initialization, tool discovery, UI visibility metadata", async () => {
    const { tools } = await client.listTools();
    for (const name of ["render_wiring_diagram", "read_wiring_diagram", "edit_wiring_diagram", "change_diagram_history", "get_jumperbench_reference", "get_diagram_updates", "get_viewer_release"]) assert.ok(tools.some(tool => tool.name === name), name);
    assert.ok(tools.find(tool => tool.name === "render_wiring_diagram")._meta.ui.resourceUri);
    assert.equal(tools.find(tool => tool.name === "edit_wiring_diagram")._meta?.ui?.resourceUri, undefined);
    assert.deepEqual(tools.find(tool => tool.name === "get_diagram_updates")._meta.ui.visibility, ["app"]);
  });
  await test("production MCP App resource and release metadata", async () => {
    const resources = await client.listResources();
    assert.ok(resources.resources.length);
    const resource = await client.readResource({ uri: resources.resources[0].uri });
    assert.ok(resource.contents[0].text.includes("jumperbench-build"));
    assert.ok(resource.contents[0].text.length > 100000);
    const release = (await call(client, "get_viewer_release")).structuredContent;
    assert.ok(release.build && release.version);
    const withHtml = (await call(client, "get_viewer_release", { includeHtml: true })).structuredContent;
    assert.equal(withHtml.build, release.build);
    assert.ok(withHtml.html.includes(release.build));
  });
  await test("catalog search returns capabilities and empty search remains compact", async () => {
    const found = (await call(client, "get_jumperbench_reference", { topic: "components", query: "arduino uno" })).structuredContent;
    assert.ok(found.components.some(item => item.capabilities));
    const empty = (await call(client, "get_jumperbench_reference", { topic: "components", query: "no-such-part-protocol-test" })).structuredContent;
    assert.deepEqual(empty.components, []);
  });
  await test("topic-scoped references preserve response shape, full discovery and exact pin instructions", async () => {
    const keys = ["query", "semanticColors", "dupontColors", "boardTemplates", "components", "userLibrary"].sort();
    for (const topic of ["workflow", "colors"]) {
      const result = await call(client, "get_jumperbench_reference", { topic });
      const scoped = result.structuredContent;
      assert.deepEqual(Object.keys(scoped).sort(), keys);
      for (const key of ["boardTemplates", "components", "userLibrary"]) assert.deepEqual(scoped[key], []);
      if (topic === "workflow") {
        assert.deepEqual(scoped.semanticColors, []);
        assert.deepEqual(scoped.dupontColors, []);
        assert.ok(result.content[0].text.includes("expectedRevision"));
      } else {
        assert.ok(scoped.semanticColors.includes("gnd"));
        assert.equal(scoped.dupontColors.length, 10);
      }
    }
    const full = (await call(client, "get_jumperbench_reference", { topic: "all" })).structuredContent;
    assert.ok(full.components.length > 0 && full.boardTemplates.length > 0 && full.semanticColors.length > 0);
    const narrow = await call(client, "get_jumperbench_reference", { topic: "components", query: "arduino uno" });
    assert.ok(narrow.content[0].text.includes("pins:") && narrow.content[0].text.includes("D13"));
    assert.ok(narrow.structuredContent.components.some(item => item.pinIds?.includes("D13")));
    assert.deepEqual(narrow.structuredContent.semanticColors, []);
  });
  await test("invalid schemas and invalid pin references are rejected without persistence", async () => {
    await reject(client, "render_wiring_diagram", { spec: { title: "Invalid", boards: [{ id: "r", kind: "resistor" }], wires: [{ from: "r.A", to: "missing.P" }] } });
    await reject(client, "edit_wiring_diagram", { diagramId, expectedRevision: -1, addBoards: [] });
    assert.deepEqual((await call(client, "read_wiring_diagram")).structuredContent.diagrams, []);
  });
  await test("dry-run validation creates no saved circuit or export", async () => {
    const dry = await call(client, "render_wiring_diagram", { spec, dryRun: true, outputHtmlPath: path.join(directory, "must-not-exist.html") });
    assert.equal(dry.structuredContent.valid, true);
    assert.deepEqual((await call(client, "read_wiring_diagram")).structuredContent.diagrams, []);
    await assert.rejects(fs.access(path.join(directory, "must-not-exist.html")));
  });
  const workspace = path.join(directory, "workspace");
  await fs.mkdir(workspace);
  await fs.writeFile(path.join(workspace, "main.py"), "print('initial')\n");
  await test("render creates revision 1, carries app snapshot, exports standalone HTML/SVG", async () => {
    const html = path.join(directory, "circuit.html"), svg = path.join(directory, "circuit.svg");
    const opened = await call(client, "render_wiring_diagram", { spec, workspacePath: workspace, outputHtmlPath: html, outputSvgPath: svg, theme: "dark" });
    assert.equal(opened.structuredContent.revision, 1);
    assert.equal(opened._meta.snapshot.spec.id, diagramId);
    assert.equal(opened.structuredContent.spec, undefined);
    assert.ok((await fs.readFile(html, "utf8")).includes("__JUMPERBENCH_SPEC__"));
    assert.ok((await fs.readFile(svg, "utf8")).includes("<svg"));
  });
  await test("targeted read and dry-run edit preserve the saved revision", async () => {
    const read = (await call(client, "read_wiring_diagram", { diagramId, boardIds: ["r"] })).structuredContent;
    assert.equal(read.partial, true); assert.equal(read.spec.boards.length, 1);
    await call(client, "edit_wiring_diagram", { diagramId, expectedRevision: 1, updateBoards: [{ id: "r", value: "2200Ω" }], dryRun: true });
    const saved = (await call(client, "read_wiring_diagram", { diagramId })).structuredContent;
    assert.equal(saved.revision, 1); assert.equal(saved.spec.boards.find(board => board.id === "r").value, "1000Ω");
  });
  await test("revision-safe edit, stale-write rejection and incremental app synchronization", async () => {
    const edit = await call(client, "edit_wiring_diagram", { diagramId, expectedRevision: 1, updateBoards: [{ id: "r", props: { resistanceOhms: 2200 } }] });
    assert.equal(edit.structuredContent.revision, 2);
    const stale = await reject(client, "edit_wiring_diagram", { diagramId, expectedRevision: 1, updateBoards: [{ id: "r", value: "4700Ω" }] });
    assert.equal(stale.structuredContent.conflict, true);
    const update = (await call(client, "get_diagram_updates", { diagrams: [{ diagramId, revision: 1 }] })).structuredContent;
    assert.equal(update.snapshots[0].revision, 2);
    const unchanged = (await call(client, "get_diagram_updates", { diagrams: [{ diagramId, revision: 2 }] })).structuredContent;
    assert.deepEqual(unchanged.snapshots, []);
  });
  await test("invalid compound edits are atomic and leave the saved circuit unchanged", async () => {
    await reject(client, "edit_wiring_diagram", { diagramId, expectedRevision: 2,
      updateBoards: [{ id: "r", value: "9999Ω" }], addWires: [{ from: "r.A", to: "missing.P" }] });
    const saved = (await call(client, "read_wiring_diagram", { diagramId })).structuredContent;
    assert.equal(saved.revision, 2);
    assert.equal(saved.spec.boards.find(board => board.id === "r").props.resistanceOhms, 2200);
  });
  await test("larger circuit validation stays within the production tool contract", async () => {
    const size = 80;
    const result = await call(client, "render_wiring_diagram", { dryRun: true, spec: {
      id: "production-stress", title: "Transport circuit stress", boards: Array.from({ length: size }, (_, i) => ({ id: `r${i}`, kind: "resistor", value: "1000Ω" })),
      wires: Array.from({ length: size - 1 }, (_, i) => ({ from: `r${i}.B`, to: `r${i + 1}.A` })),
    } });
    assert.equal(result.structuredContent.summary.boardCount, size);
    assert.equal(result.structuredContent.summary.wireCount, size - 1);
    assert.equal(result.structuredContent.valid, true);
    assert.equal((await call(client, "read_wiring_diagram", { diagramId })).structuredContent.revision, 2);
  });
  await test("undo/redo and request-ID retries are idempotent", async () => {
    const args = { diagramId, expectedRevision: 2, direction: "undo", requestId: "protocol-undo" };
    const undo = await call(client, "change_diagram_history", args);
    assert.equal(undo.structuredContent.revision, 3);
    assert.equal((await call(client, "change_diagram_history", args)).structuredContent.revision, 3);
    assert.equal((await call(client, "read_wiring_diagram", { diagramId })).structuredContent.spec.boards.find(board => board.id === "r").value, "1000Ω");
    const redo = await call(client, "change_diagram_history", { diagramId, expectedRevision: 3, direction: "redo", requestId: "protocol-redo" });
    assert.equal(redo.structuredContent.revision, 4);
    persistedRevision = 4;
  });
  await test("workspace save enforces versions and blocks path traversal", async () => {
    const file = (await call(client, "workspace_files", { diagramId, action: "read", path: "main.py" })).structuredContent;
    await call(client, "workspace_files", { diagramId, action: "save", path: "main.py", content: "print('updated')\n", expectedVersion: file.version });
    await reject(client, "workspace_files", { diagramId, action: "save", path: "main.py", content: "bad overwrite", expectedVersion: file.version });
    await reject(client, "workspace_files", { diagramId, action: "read", path: "../outside.txt" });
    assert.equal(await fs.readFile(path.join(workspace, "main.py"), "utf8"), "print('updated')\n");
  });
  await close(client);
  client = await stdio(dataDir);
  await test("fresh process restores saved circuit, values and undo history", async () => {
    const saved = (await call(client, "read_wiring_diagram", { diagramId })).structuredContent;
    assert.equal(saved.revision, persistedRevision); assert.equal(saved.canUndo, true);
    assert.equal(saved.spec.boards.find(board => board.id === "r").props.resistanceOhms, 2200);
    const reopened = await call(client, "render_wiring_diagram", {});
    assert.equal(reopened.structuredContent.diagramId, diagramId);
    assert.equal(reopened.structuredContent.revision, persistedRevision);
    const replayed = await call(client, "change_diagram_history", { diagramId, expectedRevision: 3, direction: "redo", requestId: "protocol-redo" });
    assert.equal(replayed.structuredContent.revision, persistedRevision);
  });
  await test("delete preserves tombstone and blocks stale resurrection", async () => {
    await call(client, "manage_saved_circuit", { diagramId, expectedRevision: persistedRevision, action: "delete" });
    const updates = (await call(client, "get_diagram_updates", { diagrams: [{ diagramId, revision: persistedRevision }] })).structuredContent;
    assert.ok(updates.deletedDiagramIds.includes(diagramId));
    await reject(client, "edit_wiring_diagram", { diagramId, expectedRevision: persistedRevision, title: "Resurrect" });
    await reject(client, "render_wiring_diagram", { spec, expectedRevision: 0 });
  });
  await test("HTML exports escape script-breaking circuit payloads", async () => {
    const payload = "</script><img src=x onerror=alert('protocol-test')>";
    const htmlPath = path.join(directory, "escaped-export.html");
    await call(client, "render_wiring_diagram", { spec: { ...spec, id: "escaped-payload", title: payload }, outputHtmlPath: htmlPath });
    const html = await fs.readFile(htmlPath, "utf8");
    assert.ok(!html.includes(payload));
    assert.ok(html.includes("\\u003c/script\\u003e"));
  });
  await close(client);
  const preload = path.join(directory, "register-test-parts.mjs");
  const url = relative => pathToFileURL(path.join(root, relative)).href;
  await fs.writeFile(preload, `import {registerPartPackage} from ${JSON.stringify(url("packages/core/dist/index.js"))};
import {workflowExample} from ${JSON.stringify(url("packages/core/dist/parts/examples/workflow.example.js"))};
import {topologyExample} from ${JSON.stringify(url("packages/core/dist/parts/examples/topology.example.js"))};
registerPartPackage(workflowExample); registerPartPackage(topologyExample);
`);
  const extension = await stdio(path.join(directory, "extension-data"), preload);
  await test("production stdio discovers and renders registered new families without server edits", async () => {
    const found = (await call(extension, "get_jumperbench_reference", { topic: "components", query: "example workflow peripheral" })).structuredContent;
    assert.ok(found.components.some(item => item.templateId === "example-workflow-peripheral" && item.capabilities.simulation === "model"));
    assert.ok(found.components.some(item => item.templateId === "example-workflow-peripheral" && ["VCC", "GND", "CS", "SDA"].every(pin => item.pinIds?.includes(pin))));
    const result = await call(extension, "render_wiring_diagram", { dryRun: true, spec: { title: "Registered source", boards: [{ id: "s", kind: "example-topology-source" }, { id: "c", template: "example/workflow-controller" }], wires: [{ from: "s.A", to: "c.VCC" }, { from: "s.GND", to: "c.GND" }] } });
    assert.equal(result.structuredContent.valid, true);
  });
  await close(extension);

  const socket = net.createServer();
  await new Promise(resolve => socket.listen(0, "127.0.0.1", resolve));
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  httpChild = spawn(process.execPath, [cli, "mcp", "--http", "--port", String(port), "--data-dir", path.join(directory, "http-data")], { cwd: root, stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
  httpChild.stderr.on("data", data => { stderr += data.toString(); });
  const base = `http://127.0.0.1:${port}`;
  let health;
  for (let i = 0; i < 100; i++) {
    if (httpChild.exitCode !== null) throw new Error(`HTTP server exited: ${stderr}`);
    try { const response = await fetch(`${base}/health`, { signal: AbortSignal.timeout(500) }); if (response.ok) { health = await response.json(); break; } } catch {}
    await delay(25);
  }
  assert.deepEqual(health, { ok: true, name: "jumperbench" });
  async function httpClient() {
    const client = new Client({ name: "http-acceptance", version: "1" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)));
    clients.add(client); return client;
  }
  const h1 = await httpClient(), h2 = await httpClient();
  await test("Streamable HTTP initialization, health, discovery and App resource", async () => {
    assert.ok((await h1.listTools()).tools.some(tool => tool.name === "render_wiring_diagram"));
    const resources = await h1.listResources();
    assert.ok((await h1.readResource({ uri: resources.resources[0].uri })).contents[0].text.includes("jumperbench-build"));
    assert.equal((await fetch(`${base}/missing`)).status, 404);
  });
  await test("separate HTTP clients share state and reject the losing concurrent edit", async () => {
    await call(h1, "render_wiring_diagram", { spec });
    assert.equal((await call(h2, "read_wiring_diagram", { diagramId })).structuredContent.revision, 1);
    const attempts = await Promise.all(["3300Ω", "4700Ω"].map((value, i) => [h1, h2][i].callTool({ name: "edit_wiring_diagram", arguments: { diagramId, expectedRevision: 1, updateBoards: [{ id: "r", value }] } })));
    assert.equal(attempts.filter(result => !result.isError).length, 1);
    assert.equal(attempts.filter(result => result.structuredContent?.conflict).length, 1);
    assert.equal((await call(h2, "read_wiring_diagram", { diagramId })).structuredContent.revision, 2);
  });
  await test("HTTP sustained concurrent reads and schema rejection preserve revision", async () => {
    const results = await Promise.all(Array.from({ length: 30 }, (_, i) => call(i % 2 ? h1 : h2, "read_wiring_diagram", { diagramId })));
    assert.ok(results.every(result => result.structuredContent.revision === 2));
    await reject(h1, "edit_wiring_diagram", { diagramId, expectedRevision: -1 });
    assert.equal((await call(h2, "read_wiring_diagram", { diagramId })).structuredContent.revision, 2);
  });
  console.log(JSON.stringify({ passed: completed.length, cases: completed, transports: ["stdio", "Streamable HTTP"], isolatedData: true }, null, 2));
} catch (error) {
  if (stderr.trim()) console.error(stderr);
  throw error;
} finally {
  for (const client of clients) await client.close().catch(() => {});
  if (httpChild && httpChild.exitCode === null) { const exited = once(httpChild, "exit"); httpChild.kill(); await exited; }
  const resolved = path.resolve(directory);
  assert.equal(path.dirname(resolved), tempRoot);
  assert.ok(path.basename(resolved).startsWith("jumperbench-protocol-"));
  await fs.rm(resolved, { recursive: true, force: true });
}
