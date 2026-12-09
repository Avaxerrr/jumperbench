/** Production MCP payload benchmark; no model API calls, hardware, or user data.
 * npm run test:tokens -- --compare docs/benchmarks/mcp-token-baseline.json --output docs/benchmarks/mcp-token-optimized.json
 * Counts reference encodings, not host billing or hidden model/tool wrappers.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { getEncoding } from "js-tiktoken";
import { createJumperBenchMcpServer } from "../packages/server/dist/mcpServer.js";

const args = process.argv.slice(2);
const options = {};
for (let i = 0; i < args.length; i += 2) {
  assert.ok(["--output", "--compare"].includes(args[i]) && args[i + 1] && !args[i + 1].startsWith("--"), "Usage: benchmark-mcp-tokens.mjs [--compare baseline.json] [--output report.json]");
  assert.equal(options[args[i]], undefined, `Duplicate option ${args[i]}`);
  options[args[i]] = args[i + 1];
}
if (options["--compare"] && options["--output"]) {
  const canonical = value => process.platform === "win32" ? path.resolve(value).toLowerCase() : path.resolve(value);
  assert.notEqual(canonical(options["--compare"]), canonical(options["--output"]), "Keep the baseline and output report at separate paths");
}
const baseline = options["--compare"] ? JSON.parse(await fs.readFile(options["--compare"], "utf8")) : undefined;
const encodings = Object.fromEntries(["o200k_base", "cl100k_base"].map(name => [name, getEncoding(name)]));
const tokenizer = { package: "js-tiktoken", version: "1.0.21", encodings: Object.keys(encodings) };
if (baseline) assert.deepEqual(baseline.tokenizer, tokenizer, "Compare reports produced with the same tokenizer and encodings");
const encode = value => Object.fromEntries(Object.entries(encodings).map(([name, enc]) => [name, enc.encode(typeof value === "string" ? value : JSON.stringify(value)).length]));
const visible = result => Object.fromEntries(["content", "structuredContent", "isError"].filter(key => result[key] !== undefined).map(key => [key, result[key]]));
const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-token-benchmark-"));
const tempRoot = path.resolve(os.tmpdir());
const { server } = createJumperBenchMcpServer({ dataDir });
const client = new Client({ name: "jumperbench-token-benchmark", version: "1" });
const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
const rows = [], results = new Map();
let tools;

async function sample(label, name, argumentsForTool = {}, allowError = false) {
  const result = await client.callTool({ name, arguments: argumentsForTool });
  if (!allowError) assert.ok(!result.isError, `${label}: ${JSON.stringify(result.content)}`);
  const tool = tools.find(tool => tool.name === name);
  const visibility = tool?._meta?.ui?.visibility;
  const appOnly = visibility?.includes("app") === true && !visibility.includes("model");
  const response = visible(result);
  const text = result.content.filter(item => item.type === "text").map(item => item.text).join("\n");
  const row = { label, tool: name, channel: appOnly ? "app-only" : "model-facing",
    requestTokens: encode({ name, arguments: argumentsForTool }), responseTokens: encode(response),
    textTokens: encode(text), structuredTokens: encode(result.structuredContent ?? {}),
    responseCharacters: JSON.stringify(response).length,
    appMetadataBytes: result._meta ? Buffer.byteLength(JSON.stringify(result._meta)) : 0 };
  rows.push(row); results.set(label, result);
  return result;
}

try {
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  tools = (await client.listTools()).tools;
  const modelTools = tools.filter(tool => !tool._meta?.ui?.visibility || tool._meta.ui.visibility.includes("model"));
  const resources = (await client.listResources()).resources;
  const resource = await client.readResource({ uri: resources[0].uri });
  const html = resource.contents.find(item => typeof item.text === "string").text;
  for (const [label, argumentsForTool] of [
    ["reference.workflow", { topic: "workflow" }], ["reference.colors", { topic: "colors" }],
    ["reference.all", { topic: "all" }], ["reference.catalog", { topic: "components" }],
    ["reference.regulator", { topic: "components", query: "regulator" }],
    ["reference.regulator-exact", { topic: "components", query: "regulator-3v3" }],
    ["reference.uno", { topic: "components", query: "arduino uno" }],
    ["reference.empty", { topic: "components", query: "no-such-token-benchmark-part" }],
  ]) await sample(label, "get_jumperbench_reference", argumentsForTool);

  const smallId = "token-small";
  const spec = { id: smallId, title: "Token benchmark", boards: [
    { id: "s", kind: "battery", voltage: "5V" }, { id: "r", kind: "resistor", value: "1000Ω" }, { id: "led", kind: "led", value: "Red" },
  ], wires: [{ from: "s.POS", to: "r.A" }, { from: "r.B", to: "led.A" }, { from: "led.K", to: "s.NEG" }] };
  await sample("small.open", "render_wiring_diagram", { spec });
  await sample("small.read", "read_wiring_diagram", { diagramId: smallId });
  await sample("small.targeted-read", "read_wiring_diagram", { diagramId: smallId, boardIds: ["r"] });
  await sample("small.edit", "edit_wiring_diagram", { diagramId: smallId, expectedRevision: 1, updateBoards: [{ id: "r", value: "3300Ω" }] });
  const stale = await sample("small.conflict", "edit_wiring_diagram", { diagramId: smallId, expectedRevision: 1, title: "Stale edit" }, true);
  assert.equal(stale.structuredContent.conflict, true);
  await sample("small.undo", "change_diagram_history", { diagramId: smallId, expectedRevision: 2, direction: "undo", requestId: "token-undo" });
  await sample("small.redo", "change_diagram_history", { diagramId: smallId, expectedRevision: 3, direction: "redo", requestId: "token-redo" });

  const largeId = "token-large", count = 79;
  const large = { id: largeId, title: "80-part token benchmark", boards: [{ id: "s", kind: "battery", voltage: "5V" },
    ...Array.from({ length: count }, (_, i) => ({ id: `r${i}`, kind: "resistor", value: "1000Ω" }))],
    wires: [{ from: "s.POS", to: "r0.A" }, ...Array.from({ length: count - 1 }, (_, i) => ({ from: `r${i}.B`, to: `r${i + 1}.A` })), { from: `r${count - 1}.B`, to: "s.NEG" }] };
  await sample("large.open", "render_wiring_diagram", { spec: large });
  await sample("large.read", "read_wiring_diagram", { diagramId: largeId });
  await sample("large.targeted-read", "read_wiring_diagram", { diagramId: largeId, boardIds: ["r40"] });
  await sample("large.edit", "edit_wiring_diagram", { diagramId: largeId, expectedRevision: 1, updateBoards: [{ id: "r40", value: "3300Ω" }] });
  await sample("large.synced-poll", "get_diagram_updates", { diagrams: [{ diagramId: largeId, revision: 2, viewRevision: 0 }] });
  await sample("viewer.release", "get_viewer_release");

  const unsafe = { id: "token-warning", title: "Diagnostic benchmark", boards: [{ id: "s", kind: "battery", voltage: "5V" },
    ...Array.from({ length: 20 }, (_, i) => ({ id: `led${i}`, kind: "led", value: "Red" }))],
    wires: Array.from({ length: 20 }, (_, i) => [{ from: "s.POS", to: `led${i}.A` }, { from: `led${i}.K`, to: "s.NEG" }]).flat() };
  await sample("diagnostics.validate", "render_wiring_diagram", { spec: unsafe, dryRun: true });
  const diagnosticResult = results.get("diagnostics.validate");
  const diagnosticText = diagnosticResult.content.filter(item => item.type === "text").map(item => item.text).join("\n");
  const diagnosticIssues = diagnosticResult.structuredContent.issues;
  const diagnosticSummary = diagnosticResult.structuredContent.summary;
  const row = label => rows.find(row => row.label === label);
  const budgets = [
    ["workflow reference excludes catalog and colors", ["semanticColors", "dupontColors", "boardTemplates", "components", "userLibrary"].every(key => results.get("reference.workflow").structuredContent[key].length === 0)],
    ["color reference excludes catalog and saved parts", ["boardTemplates", "components", "userLibrary"].every(key => results.get("reference.colors").structuredContent[key].length === 0)],
    ["workflow reference stays under 400 tokens", row("reference.workflow").responseTokens.o200k_base < 400],
    ["color reference stays under 400 tokens", row("reference.colors").responseTokens.o200k_base < 400],
    ["exact component reference stays under 180 tokens", row("reference.regulator-exact").responseTokens.o200k_base < 180
      && results.get("reference.regulator-exact").structuredContent.components.length === 1],
    ["small edit stays compact", row("small.edit").responseTokens.o200k_base < 700],
    ["large edit stays compact", row("large.edit").responseTokens.o200k_base < 700],
    ["large targeted read is under one quarter of a full read", row("large.targeted-read").responseTokens.o200k_base < row("large.read").responseTokens.o200k_base / 4],
    ["render sends full circuit only through app metadata", !results.get("large.open").structuredContent.spec && row("large.open").appMetadataBytes > row("large.open").responseCharacters],
    ["app polling and release checks stay app-only", ["large.synced-poll", "viewer.release"].every(label => row(label).channel === "app-only")],
    ["narrow board search includes exact pin IDs", results.get("reference.uno").content.some(item => item.type === "text" && item.text.includes("pins:"))
      && results.get("reference.uno").structuredContent.components.some(item => item.pinIds?.includes("D13"))],
    ["narrow component search preserves capabilities and wireable terminals", !!results.get("reference.regulator-exact").structuredContent.components[0].capabilities
      && ["IN", "GND", "OUT"].every(pin => results.get("reference.regulator-exact").structuredContent.components[0].pinIds?.includes(pin))],
    ["dry-run preserves every safety diagnostic", diagnosticIssues.length > 0
      && diagnosticIssues.length === diagnosticSummary.errorCount + diagnosticSummary.warningCount
      && diagnosticIssues.every(issue => diagnosticText.includes(issue.title) && diagnosticText.includes(issue.message))],
  ].map(([name, passed]) => ({ name, passed }));

  const comparisons = baseline ? baseline.cases.map(before => {
    const after = row(before.label);
    assert.ok(after, `Missing baseline case ${before.label}`);
    return { label: before.label, channel: after.channel, beforeResponseTokens: before.responseTokens,
      currentResponseTokens: after.responseTokens,
      reductionPercent: Object.fromEntries(Object.keys(encodings).map(name => [name, Number((100 * (before.responseTokens[name] - after.responseTokens[name]) / before.responseTokens[name]).toFixed(1))])),
      readableTextTokenCountUnchanged: JSON.stringify(before.textTokens) === JSON.stringify(after.textTokens) };
  }) : [];
  const leakage = ["reference.workflow", "reference.colors"].map(label => ({ label,
    unrequestedComponentCount: results.get(label).structuredContent.components.length,
    unrequestedBoardCount: results.get(label).structuredContent.boardTemplates.length }));
  const report = {
    sourceCommit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", windowsHide: true }).trim(),
    modifiedProductionSources: execFileSync("git", ["diff", "--name-only", "HEAD", "--", "packages/core/src", "packages/server/src", "packages/ui/src"], { encoding: "utf8", windowsHide: true }).trim().split(/\r?\n/).filter(Boolean),
    tokenizer,
    methodology: { responseTokens: "JSON serialization of content, structuredContent and isError when present; excludes _meta and UI resources",
      requestTokens: "JSON serialization of tool name and arguments; excludes transport and host/model wrappers",
      appOnly: "Payload counts shown for diagnostics only; these calls are hidden from the model by tool visibility",
      limitations: "Reference encoding counts, not actual billed tokens. Host serialization, caching and tool loading vary. Generated IDs and timestamps can slightly vary counts.",
      comparisons: "Actual tool response measurements against the supplied baseline; no projected optimizations. No saved user circuits changed." },
    discovery: { modelToolCount: modelTools.length, appOnlyToolCount: tools.length - modelTools.length,
      modelToolDefinitionTokens: encode(modelTools), viewerResourceBytes: Buffer.byteLength(html) },
    cases: rows, topicLeakage: leakage, baselineSourceCommit: baseline?.sourceCommit ?? null, comparisons, budgets,
  };
  if (options["--output"]) { await fs.mkdir(path.dirname(path.resolve(options["--output"])), { recursive: true }); await fs.writeFile(options["--output"], JSON.stringify(report, null, 2) + "\n"); }
  console.log(JSON.stringify(report, null, 2));
  assert.ok(budgets.every(item => item.passed), "A workflow budget failed; inspect report.budgets");
} finally {
  await Promise.allSettled([client.close(), server.close()]);
  const resolved = path.resolve(dataDir);
  assert.equal(path.dirname(resolved), tempRoot);
  assert.ok(path.basename(resolved).startsWith("jumperbench-token-benchmark-"));
  await fs.rm(resolved, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
