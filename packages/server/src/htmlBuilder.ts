import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { WiringSpecInput } from "@jumperbench/core";
import type { SavedDiagramState } from "./store.js";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Resolves the bundled single-file JumperBench viewer HTML.
 * Priority:
 * 1. `JUMPERBENCH_APP_HTML` env override (for rapid UI iteration)
 * 2. Self-contained packaged asset `../assets/viewer.html` (works when installed via npm / npx)
 * 3. Workspace `@jumperbench/ui/viewer.html` fallback
 */
export function resolveViewerHtmlPath(): string {
  if (process.env.JUMPERBENCH_APP_HTML) {
    return path.resolve(process.env.JUMPERBENCH_APP_HTML);
  }
  const bundledAsset = path.resolve(__dirname, "../assets/viewer.html");
  if (existsSync(bundledAsset)) {
    return bundledAsset;
  }
  return require.resolve("@jumperbench/ui/viewer.html");
}

export async function loadViewerHtmlTemplate(): Promise<string> {
  const htmlPath = resolveViewerHtmlPath();
  return fs.readFile(htmlPath, "utf-8");
}

/**
 * Safely serializes JSON for inline `<script>` injection without allowing `</script>` breakout.
 */
function safeInlineJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function injectHeadScript(templateHtml: string, scriptBody: string): string {
  const tag = `<script>${scriptBody}</script>`;
  const headCloseIdx = templateHtml.indexOf("</head>");
  if (headCloseIdx >= 0) {
    return `${templateHtml.slice(0, headCloseIdx)}${tag}${templateHtml.slice(headCloseIdx)}`;
  }
  return `${tag}\n${templateHtml}`;
}

/**
 * Builds a zero-server, offline-capable standalone HTML diagram artifact.
 */
export async function buildStandaloneHtml(
  spec: WiringSpecInput,
  savedState?: SavedDiagramState,
): Promise<string> {
  const template = await loadViewerHtmlTemplate();
  const titleTagSafe = spec.title.replace(/[<>&]/g, "");
  const withTitle = template.replace(
    /<title>.*?<\/title>/i,
    `<title>${titleTagSafe} — JumperBench</title>`,
  );

  const lines = [`window.__JUMPERBENCH_SPEC__ = ${safeInlineJson(spec)};`];
  if (savedState) {
    lines.push(
      `window.__JUMPERBENCH_SAVED_STATE__ = ${safeInlineJson({
        wiredKeys: savedState.wiredKeys,
        colorOverrides: savedState.colorOverrides,
        boardPositions: savedState.boardPositions,
        specOverride: savedState.specOverride,
      })};`,
    );
  }
  return injectHeadScript(withTitle, lines.join("\n"));
}

/**
 * Builds the HTML served by `jumperbench serve` / MCP `--live` companion web viewer.
 */
export async function buildLiveServerHtml(): Promise<string> {
  const template = await loadViewerHtmlTemplate();
  return injectHeadScript(template, "window.__JUMPERBENCH_LIVE_SERVER__ = true;");
}

/** Read the currently packaged UI, so a running companion sees rebuilt assets. */
export async function getViewerRelease(includeHtml = false) {
  const html = await loadViewerHtmlTemplate();
  const build = /<meta name="jumperbench-build" content="([^"]+)"/.exec(html)?.[1];
  const version = /<meta name="jumperbench-version" content="([^"]+)"/.exec(html)?.[1];
  if (!build || !version) throw new Error("Rebuild JumperBench to enable UI updates.");
  return { build, version, ...(includeHtml ? { html } : {}) };
}
