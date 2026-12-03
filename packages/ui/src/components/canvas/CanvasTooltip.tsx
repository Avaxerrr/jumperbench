import type {
  ComputedDiagram,
  NormalizedPin,
  ProposedWireEvaluation,
  RoutedWire,
  ThemeMode,
} from "@jumperbench/core";
import {
  lookupPinProfile,
  PIN_CAPABILITY_META,
  resolveWireColor,
} from "@jumperbench/core";
import type { BenchLens } from "../../state/useBenchLenses.js";

interface CanvasTooltipProps {
  computed: ComputedDiagram;
  lens: BenchLens;
  hoveredPin: NormalizedPin | null;
  focusedWire: RoutedWire | null;
  proposedWireEval: ProposedWireEvaluation | null;
  colorOverrides: Record<string, string>;
  theme: ThemeMode;
}

export function CanvasTooltip({
  computed,
  lens,
  hoveredPin,
  focusedWire,
  proposedWireEval,
  colorOverrides,
  theme,
}: CanvasTooltipProps) {
  if (!hoveredPin && !(lens === "workbench" && focusedWire)) {
    return null;
  }

  const hoveredBoard = hoveredPin
    ? computed.diagram.boardMap.get(hoveredPin.boardId) ?? null
    : null;
  const pinProfile =
    hoveredPin && hoveredBoard ? lookupPinProfile(hoveredBoard, hoveredPin) : null;

  return (
    <div class="jb-tooltip">
      {hoveredPin ? (
        <div>
          <div style={{ fontWeight: 700, fontFamily: "var(--jb-mono)", display: "flex", alignItems: "center", gap: "6px" }}>
            <span>
              {hoveredPin.boardId}.{hoveredPin.label}
              {hoveredPin.row ? ` · ${hoveredPin.row}` : ""}
            </span>
            {pinProfile?.maxVoltage && (
              <span class="jb-tooltip-volt">{pinProfile.maxVoltage}</span>
            )}
          </div>

          {pinProfile && pinProfile.tags.length > 0 ? (
            <div class="jb-tooltip-pills">
              {pinProfile.tags.map((t, i) => {
                const meta = PIN_CAPABILITY_META[t.category];
                return (
                  <span
                    key={`${t.label}-${i}`}
                    class="jb-cap-pill"
                    style={{ backgroundColor: meta.bg, color: meta.text }}
                  >
                    {t.label}
                  </span>
                );
              })}
            </div>
          ) : (
            <div style={{ fontSize: "11px", color: "var(--jb-text-subtle)" }}>
              Category: {hoveredPin.role}
              {hoveredPin.voltage ? ` · ${hoveredPin.voltage.raw}` : ""}
            </div>
          )}

          {pinProfile?.strapping && (
            <div class="jb-tooltip-caution">
              ⚠ Strapping pin — check boot level requirements
            </div>
          )}
          {pinProfile?.inputOnly && (
            <div class="jb-tooltip-caution">
              ⚠ Input-only pin (no output driver or internal pull-up)
            </div>
          )}

          {hoveredPin.aliases.length > 0 && (
            <div style={{ fontSize: "11px", color: "var(--jb-text-subtle)", marginTop: "3px" }}>
              Aliases: {hoveredPin.aliases.join(", ")}
            </div>
          )}
          {hoveredPin.unused && (
            <div style={{ fontSize: "11px", color: "var(--jb-warn-text)", fontWeight: 600 }}>
              Unused / leave disconnected
            </div>
          )}
          {(hoveredPin.note || pinProfile?.note) && (
            <div style={{ marginTop: "3px", fontSize: "11.5px", color: "var(--jb-text-muted)" }}>
              {hoveredPin.note ?? pinProfile?.note}
            </div>
          )}

          {proposedWireEval && proposedWireEval.status !== "ok" && (
            <div
              class={`jb-tooltip-verdict ${
                proposedWireEval.status === "block"
                  ? "jb-tooltip-verdict-block"
                  : "jb-tooltip-verdict-warn"
              }`}
            >
              <strong>
                {proposedWireEval.status === "block" ? "✕ Blocked: " : "⚠ Warning: "}
                {proposedWireEval.title}
              </strong>
              <div>{proposedWireEval.message}</div>
            </div>
          )}

          <div style={{ marginTop: "4px", fontSize: "10.5px", color: "var(--jb-text-subtle)" }}>
            {proposedWireEval
              ? proposedWireEval.status === "block"
                ? "Connection blocked by safety guardrails"
                : proposedWireEval.status === "warn"
                  ? "Click to connect anyway (warning will be logged)"
                  : "Click to complete wire connection"
              : lens === "trace"
                ? "Click pin to trace connected net"
                : "Click pin to wire · Right-click pin to edit"}
          </div>
        </div>
      ) : focusedWire ? (() => {
        const idx = computed.wires.findIndex((w) => w.wire.id === focusedWire.wire.id);
        const col = resolveWireColor(
          colorOverrides[focusedWire.wire.stableKey] ?? focusedWire.wire.color,
          [
            focusedWire.wire.inferredPresetId ?? "",
            focusedWire.wire.fromPinId,
            focusedWire.wire.toPinId,
          ],
          theme,
          idx,
        );
        return (
          <div>
            <div style={{ fontWeight: 700, fontFamily: "var(--jb-mono)" }}>
              {focusedWire.wire.fromRef} → {focusedWire.wire.toRef}
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                marginTop: "3px",
                fontSize: "11.5px",
              }}
            >
              <span
                class="jb-dot"
                style={{ backgroundColor: col.stroke, borderColor: col.casing }}
              />
              <span>{col.label}</span>
            </div>
            {focusedWire.wire.note && (
              <div style={{ marginTop: "4px", fontSize: "11.5px", color: "var(--jb-text-muted)" }}>
                {focusedWire.wire.note}
              </div>
            )}
            <div style={{ marginTop: "4px", fontSize: "10.5px", color: "var(--jb-text-subtle)" }}>
              Alt+Click: Cut · Shift+Click: Wired ✓ · Right-click: Actions
            </div>
          </div>
        );
      })() : null}
    </div>
  );
}
