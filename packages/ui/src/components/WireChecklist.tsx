import { useEffect, useRef, useState } from "preact/hooks";
import { Fragment } from "preact";
import type {
  BoardKind,
  BoardSizeMode,
  BoardVisual,
  ComponentPropsMap,
  ComputedDiagram,
  GpioDriveMode,
  MultimeterReading,
  NormalizedBoard,
  PinRole,
  PinSide,
  RoutedWire,
  SimulationInputState,
  SimulationResult,
  ThemeMode,
} from "@jumperbench/core";
import { resolveWireColor } from "@jumperbench/core";
import type { BenchLens } from "../state/useBenchLenses.js";
import { getBuildGroupProgress, type BuildWireGroup } from "../state/buildSequence.js";
import {
  IconCheckList,
  IconCpu,
  IconGithub,
  IconLocate,
  IconRotateCcw,
  IconSliders,
  IconX,
  PartKindIcon,
} from "./Icons.js";
import { PartInspectorPanel } from "./PartInspectorPanel.js";
import { APP_VERSION } from "../version.js";
import { SoftwareUpdates, type useSoftwareUpdates } from "./SoftwareUpdates.js";

interface WireChecklistProps {
  updates?: ReturnType<typeof useSoftwareUpdates>;
  computed: ComputedDiagram;
  orderedWires?: RoutedWire[];
  wireGroups?: BuildWireGroup[];
  lens: BenchLens;
  selectedBoard: NormalizedBoard | null;
  selectedCount: number;
  simPowered: boolean;
  simInput: SimulationInputState;
  simulation: SimulationResult | null;
  probeMode: boolean;
  probeRedPin: string | null;
  probeBlackPin: string | null;
  multimeterReading: MultimeterReading | null;
  visibleWireIds: Set<string>;
  selectedWireId: string | null;
  wiredKeys: Set<string>;
  colorOverrides: Record<string, string>;
  theme: ThemeMode;
  floating?: boolean;
  activeTab?: "primary" | "bom";
  onChangeTab?: (tab: "primary" | "bom") => void;
  onToggleWired: (stableKey: string, checked?: boolean) => void;
  onTraceConnection?: (ref: string) => void;
  onSelectWire: (wireId: string | null) => void;
  onHoverWire: (wireId: string | null) => void;
  onOpenColorPicker: (wireId: string) => void;
  onFocusBoard: (boardId: string) => void;
  onSelectBoard: (boardId: string) => void;
  onClearBoardSelection: () => void;
  onClearChecklist: () => void;
  onToggleSimSwitch: (boardId: string) => void;
  onSetSimPotPosition: (boardId: string, pos: number) => void;
  onSetSimGpioDrive: (pinRef: string, drive: GpioDriveMode | null) => void;
  onToggleProbeMode: () => void;
  onClearProbes: () => void;
  onResetSimControls: () => void;
  onRestoreGeometry?: (boardId: string) => void;
  onEditBoardInline: (
    boardId: string,
    patch: {
      iconId?: string | null;
      name?: string;
      subtitle?: string;
      kind?: BoardKind;
      visual?: BoardVisual;
      sizeMode?: BoardSizeMode;
      width?: number;
      height?: number;
      voltage?: string;
      value?: string;
      props?: ComponentPropsMap;
      polarized?: boolean;
    },
  ) => void;
  onSaveBoardToLibrary: (board: NormalizedBoard) => void;
  onAddPin: (boardId: string, side: PinSide, pin: { label: string; role: PinRole }) => void;
  onEditPin: (boardId: string, pinId: string) => void;
  onReorderPin: (boardId: string, pinId: string, targetSide: PinSide, targetIndex?: number) => void;
  onOpenBoardInfo: (boardId: string) => void;
  onFlipBoard: (boardId: string) => void;
  onDeleteBoard: (boardId: string) => void;
  onClose?: () => void;
}

export function WireChecklist({
  updates,
  computed,
  orderedWires,
  wireGroups,
  lens,
  selectedBoard,
  selectedCount,
  simPowered,
  simInput,
  simulation,
  probeMode,
  probeRedPin,
  probeBlackPin,
  multimeterReading,
  visibleWireIds,
  selectedWireId,
  wiredKeys,
  colorOverrides,
  theme,
  floating = false,
  activeTab,
  onChangeTab,
  onToggleWired,
  onSelectWire,
  onTraceConnection,
  onHoverWire,
  onOpenColorPicker,
  onFocusBoard,
  onSelectBoard,
  onClearBoardSelection,
  onClearChecklist,
  onToggleSimSwitch,
  onSetSimPotPosition,
  onSetSimGpioDrive,
  onToggleProbeMode,
  onClearProbes,
  onResetSimControls,
  onEditBoardInline,
  onRestoreGeometry,
  onSaveBoardToLibrary,
  onAddPin,
  onEditPin,
  onReorderPin,
  onOpenBoardInfo,
  onFlipBoard,
  onDeleteBoard,
  onClose,
}: WireChecklistProps) {
  const [internalTab, setInternalTab] = useState<"primary" | "bom">("primary");
  const sidebarTab = activeTab ?? internalTab;
  const setSidebarTab = (next: "primary" | "bom") => {
    setInternalTab(next);
    onChangeTab?.(next);
  };

  const visibleWires = (lens === "build" ? orderedWires ?? computed.wires : computed.wires).filter((rw) => visibleWireIds.has(rw.wire.id));
  const wireIndices = new Map(computed.wires.map((rw, index) => [rw.wire.id, index]));
  const wireGroupById = new Map((wireGroups ?? []).flatMap(group => group.wires.map(rw => [rw.wire.id, group] as const)));
  const boardConnections = new Map(computed.diagram.boards.map(board => [board.id, [] as RoutedWire[]]));
  for (const wire of computed.wires) {
    boardConnections.get(wire.wire.fromBoardId)!.push(wire);
    if (wire.wire.fromBoardId !== wire.wire.toBoardId) boardConnections.get(wire.wire.toBoardId)!.push(wire);
  }
  const listRef = useRef<HTMLDivElement>(null);
  const activeCardRef = useRef<HTMLDivElement>(null);
  const [boardNavigationSeq, setBoardNavigationSeq] = useState(0);
  useEffect(() => {
    if (lens !== "build" || sidebarTab !== "primary") return;
    const list = listRef.current, card = activeCardRef.current;
    if (!list || !card) return;
    const bounds = list.getBoundingClientRect(), selected = card.getBoundingClientRect();
    const previous = card.previousElementSibling;
    const top = previous?.classList.contains("jb-wire-group-header") ? previous.getBoundingClientRect().top : selected.top;
    if (top < bounds.top) list.scrollTop += top - bounds.top;
    else if (selected.bottom > bounds.bottom) list.scrollTop += selected.bottom - bounds.bottom;
  }, [boardNavigationSeq, lens, orderedWires, selectedWireId, sidebarTab]);
  const wiredVisible = visibleWires.filter((rw) => wiredKeys.has(rw.wire.stableKey)).length;
  const pct =
    visibleWires.length > 0 ? Math.round((wiredVisible / visibleWires.length) * 100) : 0;

  // Build auto-counted Jumper Wire BOM
  const jumperCounts = new Map<
    string,
    { label: string; stroke: string; casing: string; count: number }
  >();
  computed.wires.forEach((rw, idx) => {
    const fp = computed.diagram.pinMap.get(rw.wire.fromRef);
    const tp = computed.diagram.pinMap.get(rw.wire.toRef);
    const isUsbCable = fp?.role === "usb_power" && tp?.role === "usb_power";
    const isBarrelCable = fp?.role === "barrel_power" && tp?.role === "barrel_power";
    const resolved = resolveWireColor(
      colorOverrides[rw.wire.stableKey] ??
        (isUsbCable && !rw.wire.color
          ? "usb"
          : isBarrelCable && !rw.wire.color
            ? "barrel"
            : rw.wire.color),
      [rw.wire.inferredPresetId ?? "", rw.wire.fromPinId, rw.wire.toPinId],
      theme,
      idx,
    );
    const key = isUsbCable
      ? "USB Cable (5V)"
      : isBarrelCable
        ? "DC Barrel Cable"
        : resolved.label;
    const existing = jumperCounts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      jumperCounts.set(key, {
        label: key,
        stroke: resolved.stroke,
        casing: resolved.casing,
        count: 1,
      });
    }
  });
  const sortedJumpers = Array.from(jumperCounts.values()).sort((a, b) => b.count - a.count);

  const isBuildMode = lens === "build";

  return (
    <aside
      class={`jb-sidebar ${floating ? "jb-sidebar-floating" : ""}`}
      aria-label={isBuildMode ? "Build checklist and parts" : "Bench inspector and parts"}
      onClick={(e) => e.stopPropagation()}
    >
      <div class="jb-sidebar-header">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            marginBottom: isBuildMode && sidebarTab === "primary" ? "9px" : "0",
          }}
        >
          <div class="jb-sidebar-tabs" style={{ flex: 1, marginBottom: 0 }}>
            <button
              type="button"
              class={`jb-sidebar-tab ${sidebarTab === "primary" ? "jb-sidebar-tab-active" : ""}`}
              onClick={() => setSidebarTab("primary")}
            >
              {isBuildMode ? (
                <>
                  <IconCheckList size={13} />
                  <span>
                    Checklist ({wiredVisible}/{visibleWires.length})
                  </span>
                </>
              ) : (
                <>
                  <IconSliders size={13} />
                  <span>Inspector</span>
                </>
              )}
            </button>
            <button
              type="button"
              class={`jb-sidebar-tab ${sidebarTab === "bom" ? "jb-sidebar-tab-active" : ""}`}
              onClick={() => setSidebarTab("bom")}
            >
              <IconCpu size={13} />
              <span>Parts ({computed.boards.length})</span>
            </button>
          </div>
          {floating && onClose && (
            <button
              type="button"
              class="jb-btn jb-btn-ghost jb-btn-icon-sm"
              onClick={onClose}
              title="Close sidebar"
              aria-label="Close sidebar"
            >
              <IconX size={14} />
            </button>
          )}
        </div>

        {isBuildMode && sidebarTab === "primary" && (
          <>
            <div class="jb-sidebar-title-row">
              <strong style={{ fontSize: "11.5px", color: "var(--jb-text-muted)" }}>
                Desk Progress — {pct}%
              </strong>
              {wiredKeys.size > 0 && (
                <button
                  type="button"
                  class="jb-btn jb-btn-ghost jb-btn-sm"
                  onClick={onClearChecklist}
                  title="Uncheck all wires"
                >
                  <IconRotateCcw size={12} />
                  <span>Reset</span>
                </button>
              )}
            </div>
            <div class="jb-progress-track">
              <div class="jb-progress-fill" style={{ width: `${pct}%` }} />
            </div>
          </>
        )}
      </div>

      {sidebarTab === "primary" ? (
        isBuildMode ? (
          <div class="jb-wire-list" ref={listRef}>
            {visibleWires.map((rw, idx) => {
              const isWired = wiredKeys.has(rw.wire.stableKey);
              const isSelected = selectedWireId === rw.wire.id;
              const group = wireGroupById.get(rw.wire.id);
              const startsGroup = group && (idx === 0 || wireGroupById.get(visibleWires[idx - 1]!.wire.id) !== group);
              const progress = group ? getBuildGroupProgress(group, wiredKeys) : null;
              const resolved = resolveWireColor(
                colorOverrides[rw.wire.stableKey] ?? rw.wire.color,
                [rw.wire.inferredPresetId ?? "", rw.wire.fromPinId, rw.wire.toPinId],
                theme,
                wireIndices.get(rw.wire.id) ?? idx,
              );
              const fromPin = computed.diagram.pinMap.get(rw.wire.fromRef);
              const toPin = computed.diagram.pinMap.get(rw.wire.toRef);
              const fromDisplay = fromPin
                ? `${rw.wire.fromBoardId}.${fromPin.label}`
                : rw.wire.fromRef;
              const toDisplay = toPin
                ? `${rw.wire.toBoardId}.${toPin.label}`
                : rw.wire.toRef;

              return <Fragment key={rw.wire.id}>
                {startsGroup && <button type="button" class="jb-wire-group-header" data-board-id={group.board.id}
                  data-member-ids={JSON.stringify(group.members.map(board => board.id))} data-complete={progress!.complete}
                  aria-label={`Locate ${group.board.name} and show its wiring, ${progress!.completed} of ${progress!.total} connections wired`}
                  title={`Show ${group.board.name} on canvas and continue its checklist`}
                  onClick={() => {
                    const shown = group.wires.filter(wire => visibleWireIds.has(wire.wire.id));
                    const next = shown.find(wire => !wiredKeys.has(wire.wire.stableKey)) ?? shown[0];
                    onFocusBoard(group.board.id);
                    if (next) onSelectWire(next.wire.id);
                    setBoardNavigationSeq(previous => previous + 1);
                  }}>
                  <span class="jb-wire-group-name"><PartKindIcon part={group.board} />
                    <strong title={group.members.map(board => board.name).join(", ")}>{group.board.name}{group.members.length > 1 && <small> + {group.members.length - 1} parts</small>}</strong>
                  </span>
                  <span title="All connections for this board and its attached parts, including connections listed in other groups">{progress!.completed}/{progress!.total}</span>
                </button>}
                <div
                  ref={isSelected ? activeCardRef : undefined}
                  data-wire-id={rw.wire.id}
                  data-board-id={group?.board.id}
                  aria-current={isSelected ? "step" : undefined}
                  class={`jb-wire-card ${isSelected ? "jb-wire-card-selected" : ""} ${isWired ? "jb-wire-card-wired" : ""}`}
                  onMouseEnter={() => onHoverWire(rw.wire.id)}
                  onMouseLeave={() => onHoverWire(null)}
                  onClick={() => onSelectWire(isSelected ? null : rw.wire.id)}
                >
                  <div class="jb-wire-row">
                    <input
                      type="checkbox"
                      class="jb-checkbox"
                      checked={isWired}
                      aria-label={`Mark ${fromDisplay} to ${toDisplay} as wired`}
                      onClick={(e) => e.stopPropagation()}
                      onChange={event => onToggleWired(rw.wire.stableKey, event.currentTarget.checked)}
                    />
                    <button
                      type="button"
                      class="jb-swatch-btn"
                      style={{
                        backgroundColor: resolved.stroke,
                        borderColor: resolved.casing,
                      }}
                      title={`Color: ${resolved.label} — click to edit wire`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenColorPicker(rw.wire.id);
                      }}
                    />
                    <span
                      class="jb-wire-endpoints"
                      style={{ textDecoration: isWired ? "line-through" : "none" }}
                      title={`${fromDisplay} → ${toDisplay}`}
                    >
                      {fromDisplay} → {toDisplay}
                    </span>
                  </div>

                  <div class="jb-wire-meta">
                    <span>{resolved.label}</span>
                    <span>
                      {fromPin?.row || toPin?.row
                        ? `${fromPin?.row ?? "—"} → ${toPin?.row ?? "—"}`
                        : rw.wire.groups.slice(0, 2).join(" · ")}
                    </span>
                  </div>

                  {rw.wire.note && <div class="jb-wire-note">{rw.wire.note}</div>}
                </div>
              </Fragment>;
            })}
          </div>
        ) : (
          <PartInspectorPanel
            computed={computed}
            selectedBoard={selectedBoard}
            selectedCount={selectedCount}
            connectionsView={{ wiredKeys, selectedWireId, colorOverrides, theme, onSelectWire, onTraceConnection }}
            simPowered={simPowered}
            simInput={simInput}
            simulation={simulation}
            probeMode={probeMode}
            probeRedPin={probeRedPin}
            probeBlackPin={probeBlackPin}
            multimeterReading={multimeterReading}
            onToggleSimSwitch={onToggleSimSwitch}
            onSetSimPotPosition={onSetSimPotPosition}
            onSetSimGpioDrive={onSetSimGpioDrive}
            onToggleProbeMode={onToggleProbeMode}
            onClearProbes={onClearProbes}
            onResetSimControls={onResetSimControls}
            onEditBoardInline={onEditBoardInline}
            onRestoreGeometry={onRestoreGeometry}
            onSaveBoardToLibrary={onSaveBoardToLibrary}
            onAddPin={onAddPin}
            onEditPin={onEditPin}
            onReorderPin={onReorderPin}
            onOpenBoardInfo={onOpenBoardInfo}
            onFlipBoard={onFlipBoard}
            onDeleteBoard={onDeleteBoard}
            onFocusBoard={onFocusBoard}
            onClearBoardSelection={onClearBoardSelection}
          />
        )
      ) : (
        <div class="jb-insp-scroll">
          <div class="jb-bom-group">
            <h4 class="jb-popover-section-title">
              Boards &amp; Parts ({computed.boards.length}) — Click to Inspect
            </h4>
            {computed.boards.map((pb) => {
              const detail = pb.board.value ?? pb.board.voltage?.raw ?? pb.board.kind;
              const isSelected = selectedBoard?.id === pb.board.id;
              return (
                <button
                  key={pb.board.id}
                  type="button"
                  class={`jb-bom-row jb-bom-row-clickable ${isSelected ? "jb-bom-row-selected" : ""}`}
                  onClick={() => {
                    onFocusBoard(pb.board.id);
                    if (!isBuildMode) {
                      onSelectBoard(pb.board.id);
                    }
                  }}
                  title={`Locate & inspect ${pb.board.name}`}
                >
                  <div style={{ minWidth: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                    <PartKindIcon part={pb.board} />
                    <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {pb.board.name}
                    </div>
                    <div style={{ fontSize: "11px", color: "var(--jb-text-subtle)" }}>
                      {detail} · {pb.pins.length} pins
                    </div>
                    {isBuildMode && <div class="jb-board-connection-progress">
                      Connections: {boardConnections.get(pb.board.id)!.filter(wire => wiredKeys.has(wire.wire.stableKey)).length}/{boardConnections.get(pb.board.id)!.length}
                    </div>}
                    </div>
                  </div>
                  <IconLocate size={14} style={{ color: "var(--jb-text-subtle)" }} />
                </button>
              );
            })}
          </div>

          <div class="jb-bom-group">
            <h4 class="jb-popover-section-title">
              Jumper Wires Needed ({computed.wires.length} total)
            </h4>
            {sortedJumpers.map((j) => (
              <div key={j.label} class="jb-bom-row">
                <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                  <span
                    class="jb-dot"
                    style={{
                      backgroundColor: j.stroke,
                      borderColor: j.casing,
                      width: "12px",
                      height: "12px",
                    }}
                  />
                  <span>{j.label}</span>
                </span>
                <strong style={{ fontFamily: "var(--jb-mono)" }}>{j.count}×</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      <footer class="jb-sidebar-footer">
        <span>JumperBench v{updates?.status?.running ?? APP_VERSION}</span>
        <a
          href="https://github.com/Avaxerrr/jumperbench"
          target="_blank"
          rel="noopener noreferrer"
          class="jb-dev-link"
          title="View JumperBench source repository by Avaxerrr on GitHub"
        >
          <IconGithub size={13} />
          <span>Avaxerrr</span>
        </a>
        {updates && <SoftwareUpdates {...updates} />}
      </footer>
    </aside>
  );
}
