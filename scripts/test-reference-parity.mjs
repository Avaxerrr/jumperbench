/** Compare production references against the pre-optimization commit, with extensions
 * and a populated saved library. Run only in an isolated checkout after building.
 * node scripts/test-reference-parity.mjs [--output report.json]
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import ts from "typescript";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import * as core from "../packages/core/dist/index.js";
import { createJumperBenchMcpServer } from "../packages/server/dist/mcpServer.js";
import { topologyExample } from "../packages/core/dist/parts/examples/topology.example.js";
import { workflowExample } from "../packages/core/dist/parts/examples/workflow.example.js";
import { componentExample } from "../packages/core/dist/parts/examples/component.example.js";
import { moduleExample } from "../packages/core/dist/parts/examples/module.example.js";
import { boardExample } from "../packages/core/dist/parts/examples/board.example.js";
import { sourceExample } from "../packages/core/dist/parts/examples/source.example.js";
import { variantExample } from "../packages/core/dist/parts/examples/variant.example.js";

const args = process.argv.slice(2);
assert.ok(args.length === 0 || args.length === 2 && args[0] === "--output", "Usage: test-reference-parity.mjs [--output report.json]");
const root = fileURLToPath(new URL("../", import.meta.url));
const baselineCommit = "410c55c4d1883bf46e62f25e48d64e2ba73e6991";
const stockCount = core.getAllComponentTemplates().length;
for (const pkg of [topologyExample, workflowExample, componentExample, moduleExample, boardExample, sourceExample, variantExample]) core.registerPartPackage(pkg);
const catalog = core.getAllComponentTemplates();
const baselineSource = execFileSync("git", ["show", `${baselineCommit}:packages/server/src/mcpServer.ts`], { cwd: root, encoding: "utf8", windowsHide: true });
const baselineModule = path.join(root, "packages/server/dist", `.reference-baseline-${process.pid}.mjs`);
const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-reference-parity-"));
const clients = [], servers = [];
const library = Array.from({ length: 120 }, (_, i) => ({ id: `saved-${i}`, label: i === 119 ? "測試 custom sensor" : `Saved custom sensor ${i}`,
  description: `User-authored module ${i}`, savedAt: "2026-12-08T00:00:00.000Z",
  spec: { kind: "module", name: `User sensor ${i}`, voltage: "3.3V", props: { customProperty: i },
    pins: { left: [{ id: "VCC", role: "power_3v3" }, { id: "GND", role: "gnd" }], right: ["SDA", "SCL", `CUSTOM_${i}`] } } }));

try {
  await fs.writeFile(baselineModule, ts.transpileModule(baselineSource, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
  const baselineFactory = (await import(pathToFileURL(baselineModule).href)).createJumperBenchMcpServer;
  async function connect(factory, name) {
    const { server, store } = factory({ dataDir: path.join(dataDir, name) });
    servers.push(server); await store.saveUserLibrary(library);
    const client = new Client({ name: `reference-parity-${name}`, version: "1" }); clients.push(client);
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(b), client.connect(a)]);
    return { client, store };
  }
  const before = await connect(baselineFactory, "before"), after = await connect(createJumperBenchMcpServer, "after");
  const queries = [...new Set([undefined, "", "   ", " ReGuLaTor ", "arduino uno", "esp32", "example", "saved custom sensor", "測試", "no-such-reference", ...catalog.map(item => item.templateId)])];
  const stats = { stockCatalogEntries: stockCount, extensionCatalogEntries: catalog.length - stockCount,
    savedCustomParts: library.length, queries: queries.length, pairedResponses: 0, effectivePinChecks: 0,
    readableNonPinContentMatches: 0, requestedMetadataMatches: 0, fullUnfilteredChecks: 0 };
  const expectedContent = content => content.map(item => {
    if (item.type !== "text") return item;
    let text = item.text;
    // The historical formatter inserted a fictitious 3.3 V for missing ratings.
    for (const b of core.listBoardDatabaseEntries().filter(b => !b.spec.voltage)) {
      const prefix = `- \`${b.id}\` (${b.manufacturer} ${b.model} ${b.revision}`;
      text = text.replace(prefix + ", 3.3V)", prefix + ")");
    }
    return { ...item, text };
  });
  const withoutPinDetail = content => content.map(item => item.type === "text" ? { ...item, text: item.text.replace(/(?: — catalogId: [^\n]+?)? — pins:[^\n]*/g, "") } : item);
  const instances = new Map(catalog.map(t => [t.templateId, core.normalizeWiringSpec({
    title: "Pin contract", boards: [{ ...t.spec, id: "part", catalogId: t.templateId }],
  }).boards[0]]));
  for (const topic of [undefined, "all", "workflow", "colors", "components"]) for (const query of queries) {
    const argumentsForTool = { ...(topic ? { topic } : {}), ...(query !== undefined ? { query } : {}) };
    const invoke = client => client.callTool({ name: "get_jumperbench_reference", arguments: argumentsForTool });
    const old = await invoke(before.client), current = await invoke(after.client);
    assert.ok(!old.isError && !current.isError);
    const readable = expectedContent(old.content);
    assert.deepEqual(withoutPinDetail(current.content), withoutPinDetail(readable), `Readable instructions or descriptions changed: ${JSON.stringify(argumentsForTool)}`);
    stats.readableNonPinContentMatches++;
    const effectiveTopic = topic ?? "all", expected = structuredClone(old.structuredContent);
    const excluded = effectiveTopic === "workflow" ? ["semanticColors", "dupontColors", "boardTemplates", "components", "userLibrary"]
      : effectiveTopic === "colors" ? ["boardTemplates", "components", "userLibrary"]
        : effectiveTopic === "components" ? ["semanticColors", "dupontColors"] : [];
    for (const key of excluded) expected[key] = [];
    const count = expected.components.length;
    let totalPins = 0;
    for (const entry of expected.components) {
      const instance = instances.get(entry.templateId);
      totalPins += instance.pins.length;
      entry.capabilities = core.getPartCapabilities(instance);
    }
    const detailed = Boolean(query?.trim()) && (count <= 5 || count <= 8 && totalPins <= 48);
    if (detailed) for (const entry of expected.components) {
      const template = catalog.find(item => item.templateId === entry.templateId);
      assert.ok(template, `Unknown catalog item ${entry.templateId}`);
      const pinIds = instances.get(entry.templateId).pins.map(pin => pin.id);
      entry.pinIds = pinIds;
      Object.assign(entry, core.getCatalogReference(template));
      if (!template.spec.template || !expected.boardTemplates.some(b => b.template === template.spec.template) || expected.boardTemplates.length > 5)
        assert.ok(current.content[0].text.includes((query.trim().toLowerCase() === entry.templateId.toLowerCase() ? "" :
          ` — catalogId: ${entry.templateId}`) + ` — pins: ${pinIds.join(", ")}`));
      assert.ok(pinIds.length > 0, `No wireable terminals for ${entry.templateId}`);
      stats.effectivePinChecks++;
    }
    assert.deepEqual(current.structuredContent, expected, `Requested metadata lost or unrequested data leaked: ${JSON.stringify(argumentsForTool)}`);
    stats.requestedMetadataMatches++;
    if ((effectiveTopic === "all") && !query?.trim()) {
      assert.deepEqual(current, { ...old, content: readable, structuredContent: expected }, "Full reference changed"); stats.fullUnfilteredChecks++;
    }
    stats.pairedResponses++;
  }
  assert.deepEqual(await before.store.getUserLibrary(), library);
  assert.deepEqual(await after.store.getUserLibrary(), library);
  const report = { baselineCommit, status: "passed", stats,
    informationPolicy: "Checks the historical response with only specified changes for topic filtering, removal of assumed voltages, effective catalog capabilities and focused pin, ID and manufacturer details.",
    scope: "Actual production MCP handlers and SDK transports, 7 registered extension packages, isolated 120-part saved library; no user data or hardware" };
  if (args.length) { await fs.mkdir(path.dirname(path.resolve(args[1])), { recursive: true }); await fs.writeFile(args[1], JSON.stringify(report, null, 2) + "\n"); }
  console.log(JSON.stringify(report, null, 2));
} finally {
  await Promise.allSettled(clients.map(client => client.close()));
  await Promise.allSettled(servers.map(server => server.close()));
  await fs.rm(baselineModule, { force: true });
  assert.equal(path.dirname(path.resolve(dataDir)), path.resolve(os.tmpdir()));
  assert.ok(path.basename(dataDir).startsWith("jumperbench-reference-parity-"));
  await fs.rm(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
