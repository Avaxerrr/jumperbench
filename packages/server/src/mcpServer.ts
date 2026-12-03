import fs from "node:fs/promises";
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/server";
import {
  RESOURCE_MIME_TYPE,
  registerAppResource,
  registerAppTool,
} from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";
import {
  DUPONT_PRESETS,
  PersistedDiagramStateSchema,
  SEMANTIC_PRESETS,
  SavedLibraryItemSchema,
  WiringSpecSchema,
  computeDiagram,
  getAllComponentTemplates,
  normalizeWiringSpec,
  renderDiagramSvg,
  renderMarkdownSummary,
} from "@jumperbench/core";
import { buildStandaloneHtml, loadViewerHtmlTemplate } from "./htmlBuilder.js";
import type { LiveViewerServer } from "./liveServer.js";
import { DiagramStateStore } from "./store.js";

export const JUMPERBENCH_UI_RESOURCE_URI = "ui://jumperbench/viewer.html";

export interface JumperBenchServerOptions {
  dataDir?: string;
  /** Optional directory where standalone `.html` artifacts are written automatically */
  defaultHtmlDir?: string;
  /** Optional live companion web viewer for CLI / text-only agents */
  liveViewer?: LiveViewerServer;
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "wiring-diagram"
  );
}

/**
 * Creates a vendor-neutral, token-efficient MCP Apps server exposing JumperBench tools
 * and the `ui://` interactive viewer resource.
 *
 * Exposes just 2 model-visible tools (`render_wiring_diagram` with `dryRun` validation,
 * and `get_jumperbench_reference`) plus 1 app-only persistence tool (`save_diagram_state`)
 * to keep per-turn LLM context overhead minimal without sacrificing usability.
 */
export function createJumperBenchMcpServer(options: JumperBenchServerOptions = {}): {
  server: McpServer;
  store: DiagramStateStore;
} {
  const store = new DiagramStateStore(options.dataDir);
  const server = new McpServer({
    name: "jumperbench",
    version: "0.1.0",
  });

  // 1. Register the self-contained single-file MCP App UI resource (0 LLM tokens!)
  registerAppResource(
    server,
    "JumperBench Wiring Diagram Viewer",
    JUMPERBENCH_UI_RESOURCE_URI,
    {
      description:
        "Interactive breadboard & module wiring workbench with orthogonal routing, frameless electronic parts, Dupont color presets, safety guardrails, Guided Build mode, and Net Trace.",
      _meta: {
        ui: {
          prefersBorder: false,
        },
      },
    },
    async () => {
      const html = await loadViewerHtmlTemplate();
      return {
        contents: [
          {
            uri: JUMPERBENCH_UI_RESOURCE_URI,
            mimeType: RESOURCE_MIME_TYPE,
            text: html,
            _meta: {
              ui: {
                prefersBorder: false,
              },
            },
          },
        ],
      };
    },
  );

  // 2. Primary tool: render_wiring_diagram (renders inline MCP App + validates safety + optional dryRun/HTML/SVG)
  registerAppTool(
    server,
    "render_wiring_diagram",
    {
      title: "Render or Validate Interactive Wiring Diagram",
      description:
        "Renders an interactive wiring diagram from a compact JSON spec (boards/parts + wires) and runs electronics safety checks (VCC->GND shorts, 5V->3.3V, missing GND, UART/I2C swaps, LED missing resistor, reversed polarity). Tip: pin arrays accept string shorthands like [\"3V3\",\"GND\"] and `pins` may be omitted for standard parts (resistor, led, capacitor, diode, battery, psu, button, transistor, mosfet, regulator). Set `dryRun: true` to validate without rendering.",
      inputSchema: z.object({
        spec: WiringSpecSchema.optional().describe(
          "Declarative wiring spec. If omitted, re-opens the last rendered diagram.",
        ),
        dryRun: z
          .boolean()
          .optional()
          .describe("If true, validates schema & safety guardrails only without exporting files."),
        outputHtmlPath: z
          .string()
          .optional()
          .describe("Optional path to export a self-contained offline HTML viewer."),
        outputSvgPath: z
          .string()
          .optional()
          .describe("Optional path to export a standalone SVG image."),
        theme: z
          .enum(["light", "dark"])
          .optional()
          .describe("Theme for optional static SVG export (default: light)."),
      }),
      _meta: {
        ui: {
          resourceUri: JUMPERBENCH_UI_RESOURCE_URI,
        },
      },
    },
    async ({ spec, dryRun, outputHtmlPath, outputSvgPath, theme }) => {
      const activeSpec = spec ?? (await store.getLastSpec());
      if (!activeSpec) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "No wiring spec provided and no previous diagram is saved yet. Pass `spec` with `title`, `boards`, and `wires`.",
            },
          ],
        };
      }

      let normalized;
      try {
        normalized = normalizeWiringSpec(activeSpec);
      } catch (err) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `Invalid wiring spec: ${err instanceof Error ? err.message : String(err)}`,
            },
          ],
        };
      }

      const computed = computeDiagram(normalized);
      const errorCount = computed.issues.filter((i) => i.severity === "error").length;
      const warningCount = computed.issues.filter((i) => i.severity === "warning").length;

      if (dryRun) {
        const lines = [
          `Validation passed for "${normalized.title}" (${normalized.boards.length} parts, ${normalized.wires.length} wires).`,
          `Safety check: ${errorCount} error(s), ${warningCount} warning(s).`,
          ...computed.issues.map((i) => `- [${i.severity.toUpperCase()}] ${i.title}: ${i.message}`),
        ];
        return {
          content: [{ type: "text", text: lines.join("\n") }],
          structuredContent: {
            valid: errorCount === 0,
            diagramId: normalized.id,
            summary: {
              boardCount: normalized.boards.length,
              wireCount: normalized.wires.length,
              errorCount,
              warningCount,
            },
            issues: computed.issues,
          },
        };
      }

      await store.setLastSpec(activeSpec);
      const savedState = await store.getState(normalized.id);
      const userLibrary = await store.getUserLibrary();

      if (options.liveViewer) {
        options.liveViewer.setSpec(activeSpec);
      }

      const extraNotes: string[] = [];
      const resolvedHtmlPath =
        outputHtmlPath ??
        (options.defaultHtmlDir
          ? path.join(options.defaultHtmlDir, `${slugify(normalized.title)}.html`)
          : undefined);

      if (resolvedHtmlPath) {
        const html = await buildStandaloneHtml(activeSpec, savedState);
        await fs.mkdir(path.dirname(path.resolve(resolvedHtmlPath)), { recursive: true });
        await fs.writeFile(resolvedHtmlPath, html, "utf-8");
        extraNotes.push(`Standalone HTML saved to: \`${path.resolve(resolvedHtmlPath)}\``);
      }

      if (outputSvgPath) {
        const svg = renderDiagramSvg(computed, {
          theme: theme ?? "light",
          colorOverrides: savedState?.colorOverrides,
          wiredKeys: savedState?.wiredKeys,
        });
        await fs.mkdir(path.dirname(path.resolve(outputSvgPath)), { recursive: true });
        await fs.writeFile(outputSvgPath, svg, "utf-8");
        extraNotes.push(`Standalone SVG saved to: \`${path.resolve(outputSvgPath)}\``);
      }

      if (options.liveViewer && options.liveViewer.getUrl()) {
        extraNotes.push(`Live browser viewer: ${options.liveViewer.getUrl()}`);
      }

      const markdown = renderMarkdownSummary(computed, savedState?.colorOverrides);
      const textOutput =
        extraNotes.length > 0 ? `${extraNotes.join("\n")}\n\n${markdown}` : markdown;

      return {
        content: [{ type: "text", text: textOutput }],
        structuredContent: {
          spec: activeSpec,
          diagramId: normalized.id,
          savedState: savedState ?? null,
          userLibrary,
          summary: {
            boardCount: normalized.boards.length,
            wireCount: normalized.wires.length,
            errorCount,
            warningCount,
          },
          issues: computed.issues,
        },
      };
    },
  );

  // 3. Single compact reference tool (replaces separate color + component list tools)
  server.registerTool(
    "get_jumperbench_reference",
    {
      title: "Get Color Presets & Electronic Component Reference",
      description:
        "Returns JumperBench semantic & 10-color Dupont wire preset keys and/or built-in electronic component kinds (with auto-default pin IDs).",
      inputSchema: z.object({
        topic: z
          .enum(["all", "colors", "components"])
          .optional()
          .default("all")
          .describe("Which reference section to return."),
      }),
    },
    async ({ topic }) => {
      const sections: string[] = [];

      if (topic === "all" || topic === "colors") {
        sections.push(
          "## Wire Color Presets (optional — auto-inferred if omitted)",
          `Semantic: ${SEMANTIC_PRESETS.map((p) => `\`${p.id}\` (${p.shortLabel})`).join(", ")}`,
          `Dupont Ribbon: ${DUPONT_PRESETS.map((p) => `\`${p.id}\``).join(", ")}`,
          "Custom `#RRGGBB` hex colors are also accepted.",
        );
      }

      const allTemplates = getAllComponentTemplates();
      const userLibrary = await store.getUserLibrary();
      if (topic === "all" || topic === "components") {
        sections.push(
          "## Built-in & Registered Components (pins optional — auto-populated!)",
          ...allTemplates.map(
            (t) => `- kind \`${t.spec.kind}\` (${t.label}): ${t.shortDesc}`,
          ),
        );
        if (userLibrary.length > 0) {
          sections.push(
            "## User Saved Custom Boards (My Library)",
            ...userLibrary.map(
              (item) => `- \`${item.label}\` (kind: \`${item.spec.kind ?? "module"}\`, visual: \`${item.spec.visual ?? "auto"}\`)`,
            ),
          );
        }
      }

      return {
        content: [{ type: "text", text: sections.join("\n") }],
        structuredContent: {
          semanticColors: SEMANTIC_PRESETS.map((p) => p.id),
          dupontColors: DUPONT_PRESETS.map((p) => p.id),
          components: allTemplates.map((t) => ({
            templateId: t.templateId,
            kind: t.spec.kind,
            label: t.label,
            defaultValue: t.defaultValue ?? null,
          })),
          userLibrary,
        },
      };
    },
  );

  // 4. App-only persistence tool (hidden from model — 0 LLM token cost!)
  registerAppTool(
    server,
    "save_diagram_state",
    {
      title: "Save Diagram Desk State",
      description:
        "App-only tool that persists checked-off wires, desk jumper wire color overrides, dragged board positions, and manual circuit edits.",
      inputSchema: PersistedDiagramStateSchema.extend({
        diagramId: z.string().min(1),
      }),
      _meta: {
        ui: {
          visibility: ["app"],
        },
      },
    },
    async ({ diagramId, wiredKeys, colorOverrides, boardPositions, specOverride }) => {
      const saved = await store.saveState(diagramId, {
        wiredKeys,
        colorOverrides,
        boardPositions,
        specOverride,
      });
      return {
        content: [{ type: "text", text: "Saved diagram state." }],
        structuredContent: { saved },
      };
    },
  );

  // 5. App-only user library persistence tool (hidden from model — 0 LLM token cost!)
  registerAppTool(
    server,
    "save_user_library",
    {
      title: "Save User Custom Parts Library",
      description:
        "App-only tool that persists user-saved custom boards and components in My Library across diagrams.",
      inputSchema: z.object({
        items: z.array(SavedLibraryItemSchema),
      }),
      _meta: {
        ui: {
          visibility: ["app"],
        },
      },
    },
    async ({ items }) => {
      const saved = await store.saveUserLibrary(items);
      return {
        content: [{ type: "text", text: `Saved ${saved.length} custom library item(s).` }],
        structuredContent: { items: saved },
      };
    },
  );

  return { server, store };
}
