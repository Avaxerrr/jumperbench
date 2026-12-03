import { resolveWireColor } from "./presets.js";
import type { ComputedDiagram } from "./router.js";

/**
 * Generates a compact, readable Markdown wiring guide + safety summary.
 * Used as the text fallback in MCP tool results and CLI output so text-only
 * agents and terminal users always get complete, accurate instructions.
 */
export function renderMarkdownSummary(
  computed: ComputedDiagram,
  colorOverrides: Record<string, string> = {},
): string {
  const { diagram, issues } = computed;
  const lines: string[] = [];

  lines.push(`# ${diagram.title}`);
  if (diagram.description) {
    lines.push("", diagram.description);
  }

  lines.push(
    "",
    `**Boards:** ${diagram.boards.map((b) => (b.voltage ? `${b.name} (${b.voltage.raw})` : b.name)).join(", ")}  `,
    `**Total Wires:** ${diagram.wires.length} (${diagram.wires.filter((w) => w.isPower).length} power/ground)`,
  );

  if (issues.length > 0) {
    lines.push("", "## Safety Guardrails");
    for (const issue of issues) {
      const tag = issue.severity === "error" ? "ERROR" : issue.severity === "warning" ? "WARNING" : "INFO";
      lines.push(`- **[${tag}] ${issue.title}:** ${issue.message}`);
    }
  } else {
    lines.push("", "## Safety Guardrails", "- No power shorts, voltage mismatches, or missing common grounds detected.");
  }

  const powerWires = diagram.wires.filter((w) => w.isPower);
  const signalWires = diagram.wires.filter((w) => !w.isPower);

  const formatTable = (wires: typeof diagram.wires) => {
    lines.push("| # | From | To | Color | Groups | Note |");
    lines.push("| --- | --- | --- | --- | --- | --- |");
    wires.forEach((w, idx) => {
      const color = resolveWireColor(
        colorOverrides[w.stableKey] ?? w.color,
        [w.inferredPresetId ?? "", w.fromPinId, w.toPinId],
        "light",
        idx,
      );
      const fromPin = diagram.pinMap.get(w.fromRef)!;
      const toPin = diagram.pinMap.get(w.toRef)!;
      const fromText = fromPin.row ? `\`${w.fromRef}\` (${fromPin.row})` : `\`${w.fromRef}\``;
      const toText = toPin.row ? `\`${w.toRef}\` (${toPin.row})` : `\`${w.toRef}\``;
      lines.push(
        `| ${w.id} | ${fromText} | ${toText} | ${color.label} | ${w.groups.join(", ")} | ${w.note ?? ""} |`,
      );
    });
  };

  if (powerWires.length > 0) {
    lines.push("", "## 1. Power First (Wire & Verify Before Plugging In USB)");
    formatTable(powerWires);
  }

  if (signalWires.length > 0) {
    lines.push("", "## 2. Signal Connections");
    formatTable(signalWires);
  }

  const unusedPins = diagram.boards.flatMap((b) =>
    b.pins.filter((p) => p.unused).map((p) => ({ board: b.name, pin: p })),
  );
  if (unusedPins.length > 0) {
    lines.push("", "## Unused Pins");
    for (const item of unusedPins) {
      lines.push(`- **${item.board} · \`${item.pin.label}\`**: ${item.pin.note ?? "Leave disconnected"}`);
    }
  }

  return lines.join("\n");
}
