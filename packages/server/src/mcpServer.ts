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
  BoardKindSchema,
  BoardSpecSchema,
  BoardVisualSchema,
  DUPONT_PRESETS,
  PersistedDiagramStateSchema,
  SEMANTIC_PRESETS,
  SavedLibraryItemSchema,
  WireSpecSchema,
  WiringSpecSchema,
  addBoardToSpec,
  addWireToSpec,
  computeDiagram,
  getAllComponentTemplates,
  listBoardDatabaseEntries,
  normalizeWiringSpec,
  parsePinRef,
  removeBoardsFromSpec,
  removeWiresFromSpec,
  renderDiagramSvg,
  renderMarkdownSummary,
  updateBenchMeta,
  updateBoardInSpec,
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
 * Exposes 3 model-visible tools (`render_wiring_diagram`, `edit_wiring_diagram` for
 * low-token incremental patching, and `get_jumperbench_reference`) plus 2 app-only
 * persistence tools (`save_diagram_state`, `save_user_library`) to keep per-turn LLM
 * context overhead minimal without sacrificing usability.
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

  // 2b. Incremental patch tool: edit_wiring_diagram (low-token iterative edits on the active diagram)
  const BoardPatchSchema = z.object({
    id: z.string().min(1, "Board id is required"),
    name: z.string().min(1).optional(),
    subtitle: z.string().optional(),
    kind: BoardKindSchema.optional(),
    visual: BoardVisualSchema.optional(),
    voltage: z.string().optional(),
    value: z.string().optional(),
    props: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
    polarized: z.boolean().optional(),
    color: z.string().optional(),
  });

  const WireRemovalSelectorSchema = z.union([
    z.string().min(1).describe("Wire ID (e.g. 'w1')"),
    z
      .object({
        from: z.string().min(3),
        to: z.string().min(3),
      })
      .describe("Pin pair matching a wire in either direction (e.g. { from: 'uno.D13', to: 'led.IN' })"),
  ]);

  const AddBoardItemSchema = BoardSpecSchema.extend({
    id: z.string().min(1).optional(),
  });

  registerAppTool(
    server,
    "edit_wiring_diagram",
    {
      title: "Incrementally Edit Active Wiring Diagram",
      description:
        "Token-efficient incremental patch tool for iterating on the currently active wiring diagram without resending the full spec. Supports adding/updating/removing boards and adding/removing wires (by wire ID or { from, to } pin pair), then re-runs safety checks and updates the interactive viewer.",
      inputSchema: z.object({
        title: z.string().min(1).optional().describe("Optional new diagram title."),
        description: z.string().optional().describe("Optional new diagram description."),
        addBoards: z
          .array(AddBoardItemSchema)
          .optional()
          .describe("Boards/parts to add (`id` optional; `pins` optional for standard discrete parts)."),
        updateBoards: z
          .array(BoardPatchSchema)
          .optional()
          .describe("Metadata/value patches for existing boards by `id`."),
        removeBoards: z
          .array(z.string().min(1))
          .optional()
          .describe("Board IDs to remove (automatically removes attached wires)."),
        addWires: z
          .array(WireSpecSchema)
          .optional()
          .describe("Wires to add (e.g. `{ from: 'uno.D9', to: 'r1.A' }`)."),
        removeWires: z
          .array(WireRemovalSelectorSchema)
          .optional()
          .describe("Wires to remove by wire ID or `{ from, to }` pin pair."),
        dryRun: z
          .boolean()
          .optional()
          .describe("If true, validates the patched diagram without saving or updating the viewer."),
      }),
      _meta: {
        ui: {
          resourceUri: JUMPERBENCH_UI_RESOURCE_URI,
        },
      },
    },
    async ({
      title,
      description,
      addBoards,
      updateBoards,
      removeBoards,
      addWires,
      removeWires,
      dryRun,
    }) => {
      const lastSpec = await store.getLastSpec();
      if (!lastSpec) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "No active wiring diagram to edit yet. Call `render_wiring_diagram` first to create a diagram.",
            },
          ],
        };
      }

      // Build on top of any persisted manual UI edits (specOverride) so user tweaks aren't lost
      let baseDiagramId: string | null = null;
      try {
        baseDiagramId = normalizeWiringSpec(lastSpec).id;
      } catch {
        baseDiagramId = lastSpec.id ?? null;
      }
      const prevSavedState = baseDiagramId ? await store.getState(baseDiagramId) : undefined;
      let nextSpec = prevSavedState?.specOverride ?? lastSpec;
      const appliedChanges: string[] = [];

      if (title !== undefined || description !== undefined) {
        nextSpec = updateBenchMeta(nextSpec, { title, description });
        if (title !== undefined) appliedChanges.push(`renamed diagram to "${title.trim()}"`);
        if (description !== undefined) appliedChanges.push("updated description");
      }

      if (removeBoards && removeBoards.length > 0) {
        nextSpec = removeBoardsFromSpec(nextSpec, removeBoards);
        appliedChanges.push(`removed board(s): ${removeBoards.join(", ")}`);
      }

      if (addBoards && addBoards.length > 0) {
        const addedIds: string[] = [];
        for (const board of addBoards) {
          const res = addBoardToSpec(nextSpec, board);
          nextSpec = res.spec;
          addedIds.push(res.boardId);
        }
        appliedChanges.push(`added board(s): ${addedIds.join(", ")}`);
      }

      if (updateBoards && updateBoards.length > 0) {
        for (const patch of updateBoards) {
          const { id, ...rest } = patch;
          nextSpec = updateBoardInSpec(nextSpec, id, rest);
        }
        appliedChanges.push(`updated board(s): ${updateBoards.map((b) => b.id).join(", ")}`);
      }

      if (removeWires && removeWires.length > 0) {
        const currentNormalized = normalizeWiringSpec(nextSpec);
        const wireIdsToRemove = new Set<string>();

        const canonicalPair = (a: string, b: string) => {
          const pa = parsePinRef(a);
          const pb = parsePinRef(b);
          const ra = `${pa.boardId}.${pa.pinId}`;
          const rb = `${pb.boardId}.${pb.pinId}`;
          return ra < rb ? `${ra}<->${rb}` : `${rb}<->${ra}`;
        };

        for (const selector of removeWires) {
          if (typeof selector === "string") {
            wireIdsToRemove.add(selector);
          } else {
            const targetPair = canonicalPair(selector.from, selector.to);
            for (const w of currentNormalized.wires) {
              if (canonicalPair(w.fromRef, w.toRef) === targetPair) {
                wireIdsToRemove.add(w.id);
              }
            }
          }
        }

        if (wireIdsToRemove.size > 0) {
          nextSpec = removeWiresFromSpec(nextSpec, Array.from(wireIdsToRemove));
          appliedChanges.push(`removed ${wireIdsToRemove.size} wire(s)`);
        }
      }

      if (addWires && addWires.length > 0) {
        let addedCount = 0;
        for (const wire of addWires) {
          const res = addWireToSpec(nextSpec, wire);
          if (res.added) {
            nextSpec = res.spec;
            addedCount++;
          }
        }
        if (addedCount > 0) {
          appliedChanges.push(`added ${addedCount} wire(s)`);
        }
      }

      let normalized;
      try {
        normalized = normalizeWiringSpec(nextSpec);
      } catch (err) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `Patch produced an invalid wiring spec: ${err instanceof Error ? err.message : String(err)}`,
            },
          ],
        };
      }

      const computed = computeDiagram(normalized);
      const errorCount = computed.issues.filter((i) => i.severity === "error").length;
      const warningCount = computed.issues.filter((i) => i.severity === "warning").length;

      if (dryRun) {
        const lines = [
          `Dry-run patch valid for "${normalized.title}" (${normalized.boards.length} parts, ${normalized.wires.length} wires).`,
          ...(appliedChanges.length > 0 ? [`Changes: ${appliedChanges.join("; ")}.`] : []),
          `Safety check: ${errorCount} error(s), ${warningCount} warning(s).`,
          ...computed.issues.map((i) => `- [${i.severity.toUpperCase()}] ${i.title}: ${i.message}`),
        ];
        return {
          content: [{ type: "text", text: lines.join("\n") }],
          structuredContent: {
            valid: errorCount === 0,
            diagramId: normalized.id,
            appliedChanges,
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

      await store.setLastSpec(nextSpec);
      const savedState = await store.getState(normalized.id);
      const userLibrary = await store.getUserLibrary();

      if (options.liveViewer) {
        options.liveViewer.setSpec(nextSpec);
      }

      const headerNote =
        appliedChanges.length > 0
          ? `Applied edits to "${normalized.title}" (${normalized.boards.length} parts, ${normalized.wires.length} wires): ${appliedChanges.join("; ")}.`
          : `No changes applied to "${normalized.title}" (${normalized.boards.length} parts, ${normalized.wires.length} wires).`;
      const safetyLines =
        computed.issues.length > 0
          ? [
              `Safety check: ${errorCount} error(s), ${warningCount} warning(s).`,
              ...computed.issues.map((i) => `- [${i.severity.toUpperCase()}] ${i.title}: ${i.message}`),
            ]
          : ["Safety check: 0 error(s), 0 warning(s)."];

      return {
        content: [{ type: "text", text: [headerNote, ...safetyLines].join("\n") }],
        structuredContent: {
          spec: nextSpec,
          diagramId: normalized.id,
          savedState: savedState ?? null,
          userLibrary,
          appliedChanges,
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

  // 3. Single compact reference tool (workflow + color presets + component catalog)
  server.registerTool(
    "get_jumperbench_reference",
    {
      title: "Get AI Workflow, Color Presets & Component Reference",
      description:
        "Returns JumperBench's token-efficient AI workflow cheat-sheet, semantic & 10-color Dupont wire preset keys, and built-in electronic component kinds (with auto-default pin IDs).",
      inputSchema: z.object({
        topic: z
          .enum(["all", "workflow", "colors", "components"])
          .optional()
          .default("all")
          .describe("Which reference section to return."),
        query: z
          .string()
          .optional()
          .describe(
            "Optional keyword filter for `components` (e.g. 'esp32', 'oled', 'motor', 'mosfet') to keep token usage minimal as the catalog grows. When narrowed to ≤5 board templates, includes exact pin IDs.",
          ),
      }),
    },
    async ({ topic, query }) => {
      const sections: string[] = [];
      const q = query?.trim().toLowerCase() ?? "";

      if ((!q && topic === "all") || topic === "workflow") {
        sections.push(
          "## Token-Efficient AI Agent Workflow",
          "- **Create:** Call `render_wiring_diagram` with a compact `spec` (`title`, `boards`, `wires`). Use `template` for manufacturer boards (1 line, exact pinout!) and omit `pins` on standard discrete parts (`resistor`, `led`, `capacitor`, `diode`, `battery`, `psu`, `button`, `transistor`, `mosfet`, `regulator`).",
          "- **Iterate:** Call `edit_wiring_diagram` for follow-up tweaks (`addBoards`, `updateBoards`, `removeBoards`, `addWires`, `removeWires`) instead of resending the full spec.",
          "- **Remove wires easily:** Pass `{ from: \"boardA.pin\", to: \"boardB.pin\" }` in `removeWires` (direction-insensitive — no need to look up wire IDs).",
          "- **Validate first:** Pass `dryRun: true` on either tool to check schema & safety guardrails without mutating or exporting.",
          "- **Multi-tab safe:** Incoming diagrams update their matching tab by `id` (or open in a new tab) without wiping the user's other scratch tabs.",
        );
      }

      if ((!q && topic === "all") || topic === "colors") {
        sections.push(
          "## Wire Color Presets (optional — auto-inferred if omitted)",
          `Semantic: ${SEMANTIC_PRESETS.map((p) => `\`${p.id}\` (${p.shortLabel})`).join(", ")}`,
          `Dupont Ribbon: ${DUPONT_PRESETS.map((p) => `\`${p.id}\``).join(", ")}`,
          "Custom `#RRGGBB` hex colors are also accepted.",
        );
      }

      const allTemplates = getAllComponentTemplates();
      const boardDb = listBoardDatabaseEntries();
      const userLibrary = await store.getUserLibrary();

      const filteredDb = q
        ? boardDb.filter((b) =>
            `${b.id} ${b.manufacturer} ${b.model} ${b.revision} ${b.spec.kind ?? ""} ${b.spec.subtitle ?? ""}`
              .toLowerCase()
              .includes(q),
          )
        : boardDb;

      const filteredTemplates = q
        ? allTemplates.filter((t) =>
            `${t.templateId} ${t.category} ${t.label} ${t.spec.kind ?? ""} ${t.shortDesc}`
              .toLowerCase()
              .includes(q),
          )
        : allTemplates;

      const filteredLibrary = q
        ? userLibrary.filter((item) =>
            `${item.label} ${item.description ?? ""} ${item.spec.kind ?? ""}`
              .toLowerCase()
              .includes(q),
          )
        : userLibrary;

      const extractBoardPinIds = (b: (typeof boardDb)[number]): string[] => {
        const p = b.spec.pins;
        if (!p) return [];
        return [...(p.left ?? []), ...(p.right ?? []), ...(p.top ?? []), ...(p.bottom ?? [])].map(
          (item) => (typeof item === "string" ? item : item.id),
        );
      };

      if (topic === "all" || topic === "components") {
        const includePins = Boolean(q) && filteredDb.length > 0 && filteredDb.length <= 5;
        if (filteredDb.length > 0) {
          sections.push(
            `## Manufacturer-Grounded Board Templates${q ? ` (filter: "${query}")` : ""} — 1-line instantiation via \`template\``,
            ...filteredDb.map((b) => {
              const base = `- \`${b.id}\` (${b.manufacturer} ${b.model} ${b.revision}, ${b.spec.voltage ?? "3.3V"})`;
              if (!includePins) return base;
              return `${base} — pins: ${extractBoardPinIds(b).join(", ")}`;
            }),
          );
        }
        if (filteredTemplates.length > 0) {
          sections.push(
            "",
            `## Built-in & Registered Components${q ? ` (filter: "${query}")` : ""}`,
            ...filteredTemplates.map(
              (t) => `- kind \`${t.spec.kind}\` (${t.label}): ${t.shortDesc}`,
            ),
          );
        }
        if (filteredLibrary.length > 0) {
          sections.push(
            "",
            "## User Saved Custom Boards (My Library)",
            ...filteredLibrary.map(
              (item) => `- \`${item.label}\` (kind: \`${item.spec.kind ?? "module"}\`, visual: \`${item.spec.visual ?? "auto"}\`)`,
            ),
          );
        }
        if (
          filteredDb.length === 0 &&
          filteredTemplates.length === 0 &&
          filteredLibrary.length === 0
        ) {
          sections.push(`No matching boards or components found for query "${query}".`);
        }
      }

      return {
        content: [{ type: "text", text: sections.join("\n") }],
        structuredContent: {
          query: q || null,
          semanticColors: SEMANTIC_PRESETS.map((p) => p.id),
          dupontColors: DUPONT_PRESETS.map((p) => p.id),
          boardTemplates: filteredDb.map((b) => ({
            template: b.id,
            manufacturer: b.manufacturer,
            model: b.model,
            revision: b.revision,
            voltage: b.spec.voltage ?? null,
          })),
          components: filteredTemplates.map((t) => ({
            templateId: t.templateId,
            kind: t.spec.kind,
            label: t.label,
            defaultValue: t.defaultValue ?? null,
          })),
          userLibrary: filteredLibrary,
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
