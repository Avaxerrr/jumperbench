/** Reproducible group metadata measurement. Build an isolated checkout first.
 * node scripts/benchmark-group-tokens.mjs [--output report.json]
 * Uses a checked-in synthetic circuit, temporary MCP storage and no model API.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { getEncoding } from "js-tiktoken";
import { createJumperBenchMcpServer } from "../packages/server/dist/mcpServer.js";

const args = process.argv.slice(2);
assert.ok(args.length === 0 || (args.length === 2 && args[0] === "--output" && args[1] && !args[1].startsWith("--")),
  "Usage: benchmark-group-tokens.mjs [--output report.json]");
const root = fileURLToPath(new URL("../", import.meta.url));
const fixturePath = path.join(root, "examples/group-token-benchmark.json");
const fixtureText = await fs.readFile(fixturePath, "utf8");
const fixture = JSON.parse(fixtureText);
const encodings = Object.fromEntries(["o200k_base", "cl100k_base"].map(name => [name, getEncoding(name)]));
const count = value => Object.fromEntries(Object.entries(encodings).map(([name, encoding]) => [name, encoding.encode(JSON.stringify(value)).length]));
const visible = result => Object.fromEntries(["content", "structuredContent", "isError"].filter(key => result[key] !== undefined).map(key => [key, result[key]]));
const rows = [];
for (const variant of ["none", "one", "six"]) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-group-token-audit-"));
  let client, server;
  try {
    ({ server } = createJumperBenchMcpServer({ dataDir }));
    client = new Client({ name: "group-token-audit", version: "1" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
    const spec = structuredClone(fixture);
    if (variant === "none") delete spec.canvasGroups;
    if (variant === "one") spec.canvasGroups = [{ id: "group-all", name: "All components", color: "#3B82F6", boardIds: spec.boards.map(board => board.id) }];
    const call = async (name, argumentsForTool) => {
      const result = await client.callTool({ name, arguments: argumentsForTool });
      assert.ok(!result.isError, JSON.stringify(result.content));
      return result;
    };
    const renderArgs = { spec };
    const opened = await call("render_wiring_diagram", renderArgs);
    const full = await call("read_wiring_diagram", { diagramId: spec.id });
    const targeted = await call("read_wiring_diagram", { diagramId: spec.id, boardIds: [spec.boards[0].id] });
    assert.deepEqual(full.structuredContent.spec.boards, fixture.boards, "Grouping must preserve all component information");
    assert.deepEqual(full.structuredContent.spec.wires, fixture.wires, "Grouping must preserve all wiring information");
    const groups = full.structuredContent.spec.canvasGroups ?? [];
    assert.equal(groups.length, variant === "none" ? 0 : variant === "one" ? 1 : 6);
    assert.ok((targeted.structuredContent.spec.canvasGroups ?? []).every(group => group.boardIds.length === 1 && group.boardIds[0] === spec.boards[0].id));
    const edited = await call("edit_wiring_diagram", { diagramId: spec.id, expectedRevision: full.structuredContent.revision, title: "Group token audit edited" });
    rows.push({ variant, parts: spec.boards.length, wires: spec.wires.length, groups: groups.length,
      renderRequestTokens: count({ name: "render_wiring_diagram", arguments: renderArgs }),
      renderResponseTokens: count(visible(opened)), fullReadTokens: count(visible(full)),
      targetedReadTokens: count(visible(targeted)), editResponseTokens: count(visible(edited)) });
  } finally {
    await Promise.allSettled([client?.close(), server?.close()]);
    assert.equal(path.dirname(path.resolve(dataDir)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(dataDir).startsWith("jumperbench-group-token-audit-"));
    await fs.rm(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}
const report = {
  sourceCommit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8", windowsHide: true }).trim(),
  modifiedProductionSources: execFileSync("git", ["diff", "--name-only", "HEAD", "--", "packages/core/src", "packages/server/src", "packages/ui/src"], { cwd: root, encoding: "utf8", windowsHide: true }).trim().split(/\r?\n/).filter(Boolean),
  tokenizer: { package: "js-tiktoken", version: "1.0.21", encodings: Object.keys(encodings) },
  fixture: { path: "examples/group-token-benchmark.json", sha256: createHash("sha256").update(fixtureText).digest("hex") },
  methodology: "Actual isolated MCP calls on the same checked-in 24-part/28-wire fixture with zero, one, or six groups. Counts visible content/structuredContent/isError; excludes app metadata, viewer resources, transport, host wrappers, caching and billing. No model API calls or user projects modified.",
  rows,
};
if (args[1]) {
  await fs.mkdir(path.dirname(path.resolve(args[1])), { recursive: true });
  await fs.writeFile(args[1], JSON.stringify(report, null, 2) + "\n");
}
console.log(JSON.stringify(report, null, 2));
