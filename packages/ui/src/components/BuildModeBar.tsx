import { useEffect } from "preact/hooks";
import type { ComputedDiagram, RoutedWire, ThemeMode } from "@jumperbench/core";
import { resolveWireColor } from "@jumperbench/core";
import {
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconX,
  IconZap,
} from "./Icons.js";

interface BuildModeBarProps {
  computed: ComputedDiagram;
  orderedWires: RoutedWire[];
  stepIndex: number;
  wiredKeys: Set<string>;
  colorOverrides: Record<string, string>;
  theme: ThemeMode;
  onPrev: () => void;
  onNext: () => void;
  onMarkWiredAndNext: () => void;
  onExit: () => void;
}

export function BuildModeBar({
  computed,
  orderedWires,
  stepIndex,
  wiredKeys,
  colorOverrides,
  theme,
  onPrev,
  onNext,
  onMarkWiredAndNext,
  onExit,
}: BuildModeBarProps) {
  const total = orderedWires.length;
  const current = orderedWires[stepIndex] ?? null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        onMarkWiredAndNext();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        onPrev();
      } else if (e.key === "Escape") {
        onExit();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onExit, onMarkWiredAndNext, onNext, onPrev]);

  if (!current || total === 0) {
    return (
      <div class="jb-build-bar" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <strong>No wires to build yet — click pin holes in Workbench mode to connect parts.</strong>
          <button type="button" class="jb-btn jb-btn-sm" onClick={onExit}>
            <IconX size={13} />
            <span>Exit Build</span>
          </button>
        </div>
      </div>
    );
  }

  const origIdx = computed.wires.findIndex((w) => w.wire.id === current.wire.id);
  const resolved = resolveWireColor(
    colorOverrides[current.wire.stableKey] ?? current.wire.color,
    [current.wire.inferredPresetId ?? "", current.wire.fromPinId, current.wire.toPinId],
    theme,
    origIdx >= 0 ? origIdx : stepIndex,
  );
  const fromPin = computed.diagram.pinMap.get(current.wire.fromRef);
  const toPin = computed.diagram.pinMap.get(current.wire.toRef);
  const fromBoard = computed.diagram.boardMap.get(current.wire.fromBoardId);
  const toBoard = computed.diagram.boardMap.get(current.wire.toBoardId);
  const isDone = wiredKeys.has(current.wire.stableKey);

  return (
    <div class="jb-build-bar" onClick={(e) => e.stopPropagation()} role="region" aria-label="Guided Build Step">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <span class="jb-pill" style={{ background: "var(--jb-accent-soft)", color: "var(--jb-accent-text)" }}>
            Step {stepIndex + 1} / {total}
          </span>
          {current.wire.isPower && (
            <span class="jb-pill" style={{ color: "#ef4444" }}>
              <IconZap size={12} />
              <span>Power First</span>
            </span>
          )}
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontWeight: 600, fontSize: "12px" }}>
            <span
              class="jb-dot"
              style={{ backgroundColor: resolved.stroke, borderColor: resolved.casing, width: "12px", height: "12px" }}
            />
            {resolved.label}
          </span>
        </div>

        <button type="button" class="jb-btn jb-btn-ghost jb-btn-sm" onClick={onExit}>
          <IconX size={13} />
          <span>Exit</span>
        </button>
      </div>

      <div style={{ fontSize: "13.5px", fontWeight: 700, fontFamily: "var(--jb-mono)" }}>
        {fromBoard?.name ?? current.wire.fromBoardId}{" "}
        <span style={{ color: "var(--jb-accent)" }}>
          {fromPin?.label ?? current.wire.fromPinId}
          {fromPin?.row ? ` [${fromPin.row}]` : ""}
        </span>{" "}
        →{" "}
        {toBoard?.name ?? current.wire.toBoardId}{" "}
        <span style={{ color: "var(--jb-accent)" }}>
          {toPin?.label ?? current.wire.toPinId}
          {toPin?.row ? ` [${toPin.row}]` : ""}
        </span>
      </div>

      {current.wire.note && (
        <div style={{ fontSize: "11.5px", color: "var(--jb-text-muted)" }}>
          Note: {current.wire.note}
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
        <button
          type="button"
          class="jb-btn jb-btn-sm"
          disabled={stepIndex <= 0}
          onClick={onPrev}
        >
          <IconChevronLeft size={14} />
          <span>Prev</span>
        </button>

        <button
          type="button"
          class={`jb-btn ${isDone ? "jb-btn-success" : "jb-btn-primary"}`}
          onClick={onMarkWiredAndNext}
        >
          <IconCheck size={14} />
          <span>
            {isDone
              ? stepIndex < total - 1
                ? "Already Wired · Next (Space)"
                : "All Done!"
              : stepIndex < total - 1
                ? "Mark Wired & Next (Space)"
                : "Mark Final Wire Done (Space)"}
          </span>
        </button>

        <button
          type="button"
          class="jb-btn jb-btn-sm"
          disabled={stepIndex >= total - 1}
          onClick={onNext}
        >
          <span>Next</span>
          <IconChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}
