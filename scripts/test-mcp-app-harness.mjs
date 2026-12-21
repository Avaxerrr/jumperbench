/** Local acceptance harness: actual MCP Apps SDK iframe + production MCP tools.
 * Run after npm run build: node scripts/test-mcp-app-harness.mjs
 * Open the printed URL, or pass it to test-mcp-app-browser.mjs.
 * Ctrl+C or POST /shutdown closes the harness and removes its isolated data.
 * Never accesses hardware or the user's saved diagrams.
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { createJumperBenchMcpServer } from "../packages/server/dist/mcpServer.js";

const root = path.resolve(fileURLToPath(new URL("../", import.meta.url)));
const tempRoot = path.resolve(os.tmpdir());
const dataDir = await fs.mkdtemp(path.join(tempRoot, "jumperbench-app-host-"));
let mcpServer, client, httpServer, closing = false;
async function close() {
  if (closing) return; closing = true;
  if (httpServer?.listening) await new Promise(resolve => httpServer.close(resolve));
  await Promise.allSettled([client?.close(), mcpServer?.close()]);
  const resolved = path.resolve(dataDir);
  if (path.dirname(resolved) !== tempRoot || !path.basename(resolved).startsWith("jumperbench-app-host-")) throw new Error("Unexpected temporary path");
  await fs.rm(resolved, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
process.on("SIGINT", () => void close());
process.on("SIGTERM", () => void close());
try {
({ server: mcpServer } = createJumperBenchMcpServer({ dataDir }));
const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
client = new Client({ name: "jumperbench-sdk-acceptance-host", version: "1" });
await Promise.all([mcpServer.connect(serverTransport), client.connect(clientTransport)]);
const spec = { title: "Embedded MCP acceptance", boards: [
  { id: "supply", kind: "battery", voltage: "5V", value: "5V", name: "Acceptance supply" },
  { id: "resistor", kind: "resistor", value: "1kΩ", name: "Acceptance resistor" },
  { id: "led", kind: "led", value: "Red", name: "Acceptance LED" },
], wires: [{ from: "supply.POS", to: "resistor.A" }, { from: "resistor.B", to: "led.A" }, { from: "led.K", to: "supply.NEG" }] };
const argumentsForRender = { spec };
const initialResult = await client.callTool({ name: "render_wiring_diagram", arguments: argumentsForRender });
if (initialResult.isError) throw new Error(JSON.stringify(initialResult));
const tools = (await client.listTools()).tools;
const renderTool = tools.find(tool => tool.name === "render_wiring_diagram");
const resourceUri = renderTool?._meta?.ui?.resourceUri ?? renderTool?._meta?.["ui/resourceUri"];
if (!resourceUri) throw new Error("Production server did not advertise an app resource");
const resource = await client.readResource({ uri: resourceUri });
const appHtml = resource.contents.find(item => typeof item.text === "string")?.text;
if (!appHtml) throw new Error("Production app resource is missing HTML");
const forbidden = /^(device_|workspace_files$)/;
const calls = [];
const boot = { argumentsForRender, initialResult, resourceUri, dataDir };
const browserSource = `
import { AppBridge, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";
const boot = await (await fetch('/boot')).json();
const state = window.__MCP_HOST_AUDIT__ = { initialized: 0, requests: [], errors: [], resourceUri: boot.resourceUri };
const iframe = document.querySelector('iframe');
const bridge = new AppBridge(null, { name: 'JumperBench acceptance host', version: '1' }, { serverTools: {}, logging: {} },
  { hostContext: { theme: 'dark', displayMode: 'inline', availableDisplayModes: ['inline'], platform: 'web' } });
bridge.onerror = error => state.errors.push(String(error));
bridge.oncalltool = async params => {
  const record = { name: params.name, arguments: params.arguments, started: Date.now() };
  state.requests.push(record);
  const response = await fetch('/call', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(params) });
  const result = await response.json();
  record.completed = Date.now(); record.isError = Boolean(result.isError);
  if (!response.ok) throw new Error(result.error || 'Host forwarding failed');
  return result;
};
bridge.oninitialized = async () => {
  state.initialized++;
  await bridge.sendToolInput({ arguments: boot.argumentsForRender });
  await bridge.sendToolResult(boot.initialResult);
};
window.addEventListener('message', event => {
  if (event.source === iframe.contentWindow && event.data?.method) state.requests.push({ protocol: event.data.method });
});
await bridge.connect(new PostMessageTransport(iframe.contentWindow, iframe.contentWindow));
window.__MCP_HOST_BRIDGE__ = bridge;
iframe.src = '/app.html';
`;
const entry = path.join(dataDir, "host-entry.js");
await fs.writeFile(entry, browserSource);
await build({ configFile: false, root, logLevel: "error",
  resolve: { alias: { "@modelcontextprotocol/ext-apps/app-bridge": fileURLToPath(import.meta.resolve("@modelcontextprotocol/ext-apps/app-bridge")) } },
  build: { outDir: path.join(dataDir, "host-assets"), emptyOutDir: true,
    lib: { entry, formats: ["es"], fileName: () => "host.js" }, minify: false } });
const hostJs = await fs.readFile(path.join(dataDir, "host-assets", "host.js"));
httpServer = http.createServer(async (req, res) => {
  try {
    if (req.url === "/favicon.ico") { res.writeHead(204); res.end(); }
    else if (req.url === "/shutdown" && req.method === "POST") {
      res.end("Closing acceptance harness");
      setImmediate(() => void close());
    } else if (req.url === "/") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end('<!doctype html><html><head><title>JumperBench MCP SDK acceptance host</title><style>html,body{margin:0;height:100%;background:#121820}iframe{width:100%;height:100%;border:0}</style></head><body><iframe title="JumperBench MCP App" sandbox="allow-scripts allow-same-origin allow-downloads"></iframe><script type="module" src="/host.js"></script></body></html>');
    } else if (req.url === "/host.js") { res.setHeader("Content-Type", "text/javascript"); res.end(hostJs); }
    else if (req.url === "/app.html") { res.setHeader("Content-Type", "text/html; charset=utf-8"); res.end(appHtml); }
    else if (req.url === "/boot") { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(boot)); }
    else if (req.url === "/calls") { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(calls)); }
    else if (req.url === "/call" && req.method === "POST") {
      let body = ""; for await (const chunk of req) body += chunk;
      const params = JSON.parse(body);
      if (forbidden.test(params.name)) throw new Error("Hardware and workspace operations are excluded from this harness");
      calls.push({ name: params.name, arguments: params.arguments });
      const result = await client.callTool(params);
      res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(result));
    } else if (req.url === "/state") {
      const result = await client.callTool({ name: "read_wiring_diagram", arguments: {} });
      res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(result));
    } else { res.writeHead(404); res.end("Not found"); }
  } catch (error) { res.writeHead(500, { "Content-Type": "application/json" }); res.end(JSON.stringify({ error: String(error) })); }
});
await new Promise(resolve => httpServer.listen(0, "127.0.0.1", resolve));
console.log(JSON.stringify({ url: `http://127.0.0.1:${httpServer.address().port}`, dataDir, resourceUri }));
} catch (error) {
  await close();
  throw error;
}
