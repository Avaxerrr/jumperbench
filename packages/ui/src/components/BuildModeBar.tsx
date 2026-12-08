import { useLayoutEffect } from "preact/hooks";
import type { ComputedDiagram, NormalizedBoard, RoutedWire, ThemeMode } from "@jumperbench/core";
import { resolveWireColor } from "@jumperbench/core";
import { getBuildGroupProgress, type BuildWireGroup } from "../state/buildSequence.js";
import type { ConnectionTarget } from "../state/useConnectionSelection.js";
import {
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconX,
  IconZap,
  PartKindIcon,
} from "./Icons.js";

interface BuildModeBarProps {
  computed: ComputedDiagram;
  currentBoard?: NormalizedBoard | null;
  connectionBoard?: NormalizedBoard | null;
  connectionTarget?: ConnectionTarget | null;
  showAllConnections?: boolean;
  onToggleConnections?: () => void;
  onClearConnections?: () => void;
  currentGroup?: BuildWireGroup | null;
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
  currentBoard,
  connectionBoard,
  connectionTarget,
  showAllConnections = false,
  onToggleConnections,
  onClearConnections,
  currentGroup,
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
  const connectionName = connectionTarget?.name ?? connectionBoard?.name;

  useLayoutEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      // Mounted overlays own the keyboard even before they move focus off the canvas.
      if (document.querySelector('[role="dialog"], [role="alertdialog"], dialog[open]')) return;
      const target = e.target;
      // Keep native keyboard activation and editing inside focused controls.
      // closest also handles text, icons, and SVG elements nested in a control.
      if (target instanceof Element && target.closest(
        'input, textarea, select, summary, dialog, [contenteditable]:not([contenteditable="false"]), '
        + '[role="dialog"], [role="alertdialog"], [role="menu"], [role="textbox"], [role="combobox"], [role="listbox"], '
        + '[role="menuitem"], [role="checkbox"], [role="radio"], [role="slider"], [role="spinbutton"], [role="tab"]',
      )) return;
      // Escape still exits Build from ordinary buttons and links; their native
      // Space activation and arrow navigation must not mark or advance wires.
      if (e.key !== "Escape" && target instanceof Element
        && target.closest('button, a[href], [role="button"], [role="link"]')) return;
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
        if (showAllConnections) { e.preventDefault(); onClearConnections?.(); }
        else onExit();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onExit, onMarkWiredAndNext, onNext, onPrev, showAllConnections, onClearConnections]);

  if (!current || total === 0) {
    return (
      <div class="jb-build-bar" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <strong>{computed.wires.length ? "No connections in this view." : "No wires to build yet — click pin holes in Workbench mode to connect parts."}</strong>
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
  const remaining = orderedWires.filter(w => !wiredKeys.has(w.wire.stableKey)).length;
  const circuitRemaining = computed.wires.filter(w => !wiredKeys.has(w.wire.stableKey)).length;
  const groupProgress = currentGroup ? getBuildGroupProgress(currentGroup, wiredKeys) : null;

  return (
    <div class="jb-build-bar" onClick={(e) => e.stopPropagation()} role="region" aria-label="Guided Build Step">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <span class="jb-pill" style={{ background: "var(--jb-accent-soft)", color: "var(--jb-accent-text)" }}>
            Step {stepIndex + 1} / {total}
          </span>
          {connectionName && onToggleConnections && <button type="button" class="jb-btn jb-btn-sm" aria-pressed={showAllConnections}
            data-connection-target-type={connectionTarget?.type ?? "board"} data-connection-target-id={connectionTarget?.id ?? connectionBoard?.id}
            title={`Show every direct wire connected to ${connectionTarget?.type === "group" ? "members of " : ""}${connectionName}`} onClick={onToggleConnections}>
            {showAllConnections ? "Hide all connections" : "Show all connections"} · {connectionTarget?.type === "group" ? "Group: " : ""}{connectionName}
          </button>}
          {currentBoard && <span class="jb-pill"><PartKindIcon part={currentBoard} />{currentBoard.name}{currentGroup && currentGroup.members.length > 1 ? ` + ${currentGroup.members.length - 1} parts` : ""}</span>}
          {groupProgress && <span class="jb-pill">{groupProgress.completed}/{groupProgress.total} connections</span>}
          {current.wire.isPower && (
            <span class="jb-pill" style={{ color: "#ef4444" }}>
              <IconZap size={12} />
              <span>Power connection</span>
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
            {circuitRemaining === 0 ? "All Done!"
              : remaining === 0 ? "Shown wires checked"
              : isDone ? "Already Wired · Next (Space)"
                : circuitRemaining === 1 ? "Mark Final Wire Done (Space)" : "Mark Wired & Next (Space)"}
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
