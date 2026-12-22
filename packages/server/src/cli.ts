#!/usr/bin/env node
import fs from "node:fs/promises";
import { watch } from "node:fs";
import http from "node:http";
import path from "node:path";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import type { ThemeMode, WiringSpecInput } from "@jumperbench/core";
import {
  computeDiagram,
  normalizeWiringSpec,
  renderDiagramSvg,
  renderMarkdownSummary,
} from "@jumperbench/core";
import { buildStandaloneHtml } from "./htmlBuilder.js";
import { cliDataDirectory, configureCad, runStandalone } from "./open.js";
import { LiveViewerServer } from "./liveServer.js";
import { createJumperBenchMcpServer } from "./mcpServer.js";
import { DiagramStateStore } from "./store.js";
import { WorkspaceFiles } from "./workspaceFiles.js";

function parseFlagValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx >= 0 && args[idx + 1] && !args[idx + 1]!.startsWith("-")) {
    return args[idx + 1];
  }
  const prefix = `${flag}=`;
  const eq = args.find((a) => a.startsWith(prefix));
  return eq ? eq.slice(prefix.length) : undefined;
}

function hasFlag(args: string[], flag: string): boolean {
  return args.includes(flag) || args.some((a) => a.startsWith(`${flag}=`));
}

function printHelp(): void {
  console.log(`JumperBench — Universal Interactive Wiring Diagram Tool & MCP App

Usage:
  jb [options]                                 Short for jumperbench open (npm install v0.5.0+)
  jumperbench open [options]                   Open or reuse the local browser workbench
    --data-dir <dir>                      Same circuit directory as MCP
    --port <number>                       Choose a local port (0 requests a new one)
    --no-browser                          Print the URL without opening a browser
    --cad-python <path>                   Python executable with CadQuery
    --slicer <path>                       Optional native slicer executable

  jumperbench shortcut [options]               Create a Windows desktop shortcut
    --output <path.lnk>                   Optional destination. Accepts open options except --no-browser.

  jumperbench mcp [options]                    Start MCP Apps server (stdio by default)
    --http                                Serve over Streamable HTTP instead of stdio
    --port <number>                       HTTP port when using --http (default: 3333)
    --live                                Also start a live-reloading local browser viewer
    --live-port <number>                  Port for live viewer (default: random)
    --data-dir <dir>                      Persistent directory for checklist/color state
    --workspace <dir>                     Explicit local source folder to link to opened circuits
    --html-dir <dir>                      Auto-export standalone HTML files on every render

  jumperbench render <spec.json> [options]     Render spec to standalone HTML, SVG, or Markdown
    -o, --out <path>                      Output file path (inferred format from extension)
    --format <html|svg|markdown>          Output format (default: html)
    --theme <light|dark>                  Theme for SVG export (default: light)

  jumperbench serve <spec.json> [options]      Start a live local browser viewer
    --workspace <dir>                     Link the source folder for Code & files
    --port <number>                       Server port (default: 4173)
    --watch                               Reload diagram live whenever spec.json changes

  jumperbench validate <spec.json>             Validate schema and run safety guardrails
  jumperbench update [--check] [--yes]         Check releases or stage a confirmed update
  jumperbench rollback [--yes]                 Select the previous installation for next start
  jumperbench doctor                           Check installation and version selection
`);
}

async function readSpecFile(filePath: string): Promise<WiringSpecInput> {
  const raw = await fs.readFile(path.resolve(filePath), "utf-8");
  return JSON.parse(raw) as WiringSpecInput;
}

async function runMcpCommand(args: string[]): Promise<void> {
  const dataDir = cliDataDirectory(parseFlagValue(args, "--data-dir"));
  const workspacePath = parseFlagValue(args, "--workspace");
  const defaultHtmlDir = parseFlagValue(args, "--html-dir");
  const useHttp = hasFlag(args, "--http");
  const useLive = hasFlag(args, "--live");

  const store = new DiagramStateStore(dataDir);
  let liveViewer: LiveViewerServer | undefined;

  if (useLive) {
    const livePort = Number(parseFlagValue(args, "--live-port") ?? "0");
    liveViewer = new LiveViewerServer({
      port: Number.isNaN(livePort) ? 0 : livePort,
      store,
    });
    const url = await liveViewer.start();
    console.error(`[jumperbench] Live companion viewer listening at ${url}`);
  }

  if (useHttp) {
    const port = Number(parseFlagValue(args, "--port") ?? "3333");
    const httpServer = http.createServer(async (req, res) => {
      if (req.url === "/health") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, name: "jumperbench" }));
        return;
      }

      if (req.url === "/mcp") {
        // Stateless per-request transport for universal compatibility with remote MCP hosts
        const { server } = createJumperBenchMcpServer({
          workspacePath,
          dataDir,
          defaultHtmlDir,
          liveViewer,
        });
        const transport = new NodeStreamableHTTPServerTransport({
          sessionIdGenerator: undefined,
        });
        res.on("close", () => {
          void transport.close();
          void server.close();
        });
        await server.connect(transport);
        await transport.handleRequest(req, res);
        return;
      }

      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("JumperBench MCP server: POST /mcp");
    });

    httpServer.listen(port, "127.0.0.1", () => {
      console.error(`[jumperbench] MCP Streamable HTTP server listening at http://127.0.0.1:${port}/mcp`);
    });
    return;
  }

  // Default stdio transport (Claude Desktop, Claude Code, Cursor, Codex, Antigravity, Goose)
  const { server } = createJumperBenchMcpServer({
    workspacePath,
    dataDir,
    defaultHtmlDir,
    liveViewer,
  });
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

async function runRenderCommand(args: string[]): Promise<void> {
  const specPath = args.find((a) => !a.startsWith("-"));
  if (!specPath) {
    console.error("Error: missing <spec.json> path.\nExample: jumperbench render circuit.json -o circuit.html");
    process.exit(1);
  }

  const outPath = parseFlagValue(args, "-o") ?? parseFlagValue(args, "--out");
  let format = parseFlagValue(args, "--format")?.toLowerCase();
  if (!format && outPath) {
    if (outPath.endsWith(".svg")) format = "svg";
    else if (outPath.endsWith(".md") || outPath.endsWith(".markdown")) format = "markdown";
    else format = "html";
  }
  format = format ?? "html";
  const theme: ThemeMode = parseFlagValue(args, "--theme") === "dark" ? "dark" : "light";

  const spec = await readSpecFile(specPath);
  const normalized = normalizeWiringSpec(spec);
  const computed = computeDiagram(normalized);

  let output: string;
  if (format === "svg") {
    output = renderDiagramSvg(computed, { theme });
  } else if (format === "markdown" || format === "md") {
    output = renderMarkdownSummary(computed);
  } else {
    output = await buildStandaloneHtml(spec);
  }

  if (outPath) {
    await fs.mkdir(path.dirname(path.resolve(outPath)), { recursive: true });
    await fs.writeFile(outPath, output, "utf-8");
    console.log(`Rendered ${format.toUpperCase()} (${computed.wires.length} wires, ${computed.issues.length} safety notices) -> ${path.resolve(outPath)}`);
  } else {
    process.stdout.write(output);
  }
}

async function runServeCommand(args: string[]): Promise<void> {
  const specPath = args.find((a) => !a.startsWith("-"));
  if (!specPath) {
    console.error("Error: missing <spec.json> path.\nExample: jumperbench serve circuit.json --watch");
    process.exit(1);
  }

  const port = Number(parseFlagValue(args, "--port") ?? "4173");
  const shouldWatch = hasFlag(args, "--watch");
  const dataDir = cliDataDirectory(parseFlagValue(args, "--data-dir"));

  const store = new DiagramStateStore(dataDir);
  const viewer = new LiveViewerServer({ port, store });

  const loadAndPush = async () => {
    try {
      const spec = await readSpecFile(specPath);
      normalizeWiringSpec(spec);
      await store.openDiagram(spec, (await store.getSnapshot(normalizeWiringSpec(spec).id))?.revision);
      const workspacePath = parseFlagValue(args, "--workspace");
      if (workspacePath) await new WorkspaceFiles(store).link(normalizeWiringSpec(spec).id, path.resolve(workspacePath));
      viewer.setSpec(spec);
      console.log(`[jumperbench] Loaded "${spec.title}" from ${specPath}`);
    } catch (err) {
      console.error(`[jumperbench] Failed to reload ${specPath}:`, err instanceof Error ? err.message : err);
    }
  };

  await loadAndPush();
  const url = await viewer.start();
  console.log(`[jumperbench] Live wiring viewer running at ${url}`);

  if (shouldWatch) {
    console.log(`[jumperbench] Watching ${path.resolve(specPath)} for changes...`);
    let timer: NodeJS.Timeout | null = null;
    watch(path.resolve(specPath), () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void loadAndPush();
      }, 150);
    });
  }
}

async function runValidateCommand(args: string[]): Promise<void> {
  const specPath = args.find((a) => !a.startsWith("-"));
  if (!specPath) {
    console.error("Error: missing <spec.json> path.");
    process.exit(1);
  }

  const spec = await readSpecFile(specPath);
  const normalized = normalizeWiringSpec(spec);
  const computed = computeDiagram(normalized);

  console.log(renderMarkdownSummary(computed));

  const errorCount = computed.issues.filter((i) => i.severity === "error").length;
  if (errorCount > 0) {
    process.exit(2);
  }
}

async function main(): Promise<void> {
  const [command, ...rest] = process.argv.slice(2);
  if (!command || command === "-h" || command === "--help" || command === "help") {
    printHelp();
    return;
  }

  configureCad();
  switch (command) {
    case "open":
    case "shortcut":
      await runStandalone(command, rest);
      break;
    case "doctor":
    case "update":
    case "rollback":
      await (await import("./updateCommands.js")).updateCommand(command, rest);
      break;
    case "mcp":
      await runMcpCommand(rest);
      break;
    case "render":
      await runRenderCommand(rest);
      break;
    case "serve":
      await runServeCommand(rest);
      break;
    case "validate":
      await runValidateCommand(rest);
      break;
    default:
      console.error(`Unknown command "${command}". Run "jumperbench --help" for usage.`);
      process.exit(1);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
