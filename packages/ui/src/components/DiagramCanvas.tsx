import { useEffect, useMemo, useState } from "preact/hooks";
import { ArrangeMenu } from "./ArrangeMenu.js";
import type {
  BoardSpec,
  CanvasGroup,
  Arrangement,
  ComputedDiagram,
  NetTraceResult,
  NormalizedPin,
  Point,
  SavedLibraryItem,
  SimulationInputState,
  SimulationResult,
  ThemeMode,
} from "@jumperbench/core";
import {
  evaluateProposedWire,
  getBoardConnections,
  renderSvgMaterialDefs,
} from "@jumperbench/core";
import type { BenchLens } from "../state/useBenchLenses.js";
import type { BenchViewport, UiPalette } from "../state/useDiagramState.js";
import {
  IconBoxSelect,
  IconGithub,
  IconHand,
  IconHelpCircle,
  IconLocate,
  IconLock,
  IconMaximize,
  IconPlus,
  IconTrash,
  IconUnlock,
  IconX,
  IconZap,
  IconZoomIn,
  IconZoomOut,
} from "./Icons.js";
import { CanvasGroupLayer } from "./canvas/CanvasGroupLayer.js";
import { BoardLayer } from "./canvas/BoardLayer.js";
import { CanvasTooltip } from "./canvas/CanvasTooltip.js";
import { QuickAddPopover } from "./canvas/QuickAddPopover.js";
import { useCanvasInteraction } from "./canvas/useCanvasInteraction.js";
import { WireLayer } from "./canvas/WireLayer.js";

interface DiagramCanvasProps {
  sheetId: string;
  savedViewport: BenchViewport | null;
  onViewportChange: (viewport: BenchViewport) => void;
  computed: ComputedDiagram;
  lens: BenchLens;
  traceMode: boolean;
  simPowered: boolean;
  buildActiveWireId: string | null;
  connectionBoardIds?: Set<string>;
  selectedCanvasGroupId?: string | null;
  onSelectGroup?: (group: CanvasGroup) => void;
  onClearConnections?: () => void;
  onCreateGroup?: (boardIds: string[]) => void;
  onEditGroup?: (group: CanvasGroup) => void;
  onUngroup?: (id: string) => void;
  activeTrace: NetTraceResult | null;
  traceThroughPassives: boolean;
  simulation: SimulationResult | null;
  simInput: SimulationInputState;
  probeMode: boolean;
  probeRedPin: string | null;
  probeBlackPin: string | null;
  activeTab: string;
  visibleWireIds: Set<string>;
  hoveredWireId: string | null;
  selectedWireId: string | null;
  selectedBoardIds: Set<string>;
  setSelectedBoardIds: (next: Set<string> | ((prev: Set<string>) => Set<string>)) => void;
  maintainBoardSelection?: (next: Set<string> | ((prev: Set<string>) => Set<string>)) => void;
  wiredKeys: Set<string>;
  colorOverrides: Record<string, string>;
  layoutLocked: boolean;
  allowUnsafeWiring: boolean;
  hasCustomLayout: boolean;
  sidebarOpen: boolean;
  focusBoardRequest?: { boardId: string; seq: number } | null;
  userLibrary: SavedLibraryItem[];
  theme: ThemeMode;
  palette: UiPalette;
  onHoverWire: (wireId: string | null) => void;
  onSelectWire: (wireId: string | null) => void;
  onSelectSingleBoard: (boardId: string) => void;
  onOpenWireActions: (wireId: string) => void;
  onQuickToggleWired: (stableKey: string) => void;
  onMoveBoards: (moves: Record<string, Point>, persistNow?: boolean) => void;
  onDeleteBoards: (boardIds: string[]) => void;
  onFlipBoard: (boardId: string) => void;
  onBreakWire: (wireId: string) => void;
  onBreakWires: (wireIds: string[]) => void;
  onOpenAddPart: () => void;
  onToggleShortcuts: () => void;
  onToggleLock: () => void;
  onResetLayout: (mode?: Arrangement) => void;
  onOpenAddPartAt: (worldPos: Point) => void;
  onQuickAddPartAt: (board: Omit<BoardSpec, "id">, worldPos: Point) => void;
  onEditBoard: (boardId: string) => void;
  onOpenBoardInfo: (boardId: string) => void;
  onEditPin: (boardId: string, pinId: string) => void;
  onConnectPins: (fromRef: string, toRef: string) => boolean;
  onTracePin: (pinRef: string | null) => void;
  onExitTraceMode: () => void;
  onToggleTraceThroughPassives: () => void;
  onToggleSimPower: () => void;
  onToggleProbeMode: () => void;
  onToggleTraceMode: () => void;
  onToggleSimSwitch: (boardId: string) => void;
  onToggleSimMcuUsb: (boardId: string) => void;
  onCycleSimGpio: (pinRef: string) => void;
  onPlaceSimProbePin: (pinRef: string) => void;
}

export function DiagramCanvas({
  sheetId,
  savedViewport,
  onViewportChange,
  computed,
  lens,
  traceMode,
  simPowered,
  buildActiveWireId,
  connectionBoardIds,
  selectedCanvasGroupId,
  onSelectGroup,
  onClearConnections,
  onCreateGroup,
  onEditGroup,
  onUngroup,
  activeTrace,
  traceThroughPassives,
  simulation,
  simInput,
  probeMode,
  probeRedPin,
  probeBlackPin,
  activeTab,
  visibleWireIds,
  hoveredWireId,
  selectedWireId,
  selectedBoardIds,
  setSelectedBoardIds,
  maintainBoardSelection,
  wiredKeys,
  colorOverrides,
  layoutLocked,
  allowUnsafeWiring,
  hasCustomLayout,
  sidebarOpen,
  focusBoardRequest,
  userLibrary,
  theme,
  palette,
  onHoverWire,
  onSelectWire,
  onSelectSingleBoard,
  onOpenWireActions,
  onQuickToggleWired,
  onMoveBoards,
  onDeleteBoards,
  onFlipBoard,
  onBreakWire,
  onBreakWires,
  onOpenAddPart,
  onToggleShortcuts,
  onToggleLock,
  onResetLayout,
  onOpenAddPartAt,
  onQuickAddPartAt,
  onEditBoard,
  onOpenBoardInfo,
  onEditPin,
  onConnectPins,
  onTracePin,
  onExitTraceMode,
  onToggleTraceThroughPassives,
  onToggleSimPower,
  onToggleProbeMode,
  onToggleTraceMode,
  onToggleSimSwitch,
  onToggleSimMcuUsb,
  onCycleSimGpio,
  onPlaceSimProbePin,
}: DiagramCanvasProps) {
  const [arrangeFitPending, setArrangeFitPending] = useState(false);
  const [hoveredPin, setHoveredPin] = useState<NormalizedPin | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    screenX: number;
    screenY: number;
    worldPos: Point;
  } | null>(null);
  const effectiveDragLocked = layoutLocked || lens !== "workbench";

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [contextMenu]);

  const interaction = useCanvasInteraction({
    sheetId,
    savedViewport,
    onViewportChange,
    computed,
    lens,
    effectiveDragLocked,
    selectedWireId,
    selectedBoardIds,
    setSelectedBoardIds,
    maintainBoardSelection,
    focusBoardRequest,
    onSelectSingleBoard,
    onClearConnections,
    onMoveBoards,
    onDeleteBoards,
    onFlipBoard,
    onBreakWire,
    onBreakWires,
    onOpenAddPart,
    onToggleShortcuts,
    onToggleSimPower,
    onToggleProbeMode,
    onToggleTraceMode,
  });

  useEffect(() => {
    if (!arrangeFitPending) return;
    const frame = window.requestAnimationFrame(() => {
      interaction.fitToCircuit();
      setArrangeFitPending(false);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [arrangeFitPending, computed.boards, interaction.fitToCircuit]);

  const bg =
    theme === "light"
      ? palette === "warm"
        ? "#F3F0E8"
        : palette === "mono"
          ? "#F7F7F7"
          : "#F4F4F5"
      : palette === "warm"
        ? "#141311"
        : palette === "mono"
          ? "#0A0A0A"
          : "#111113";
  const textPrimary = theme === "light" ? "#18181B" : "#F4F4F5";
  const textMuted = theme === "light" ? "#71717A" : "#A1A1AA";
  const pinHoleBg = theme === "light" ? "#FFFFFF" : "#111113";
  const pinRing = theme === "light" ? "#52525B" : "#A1A1AA";

  const errorWireIds = new Set<string>();
  const warnWireIds = new Set<string>();
  for (const issue of computed.issues) {
    for (const wid of issue.wireIds) {
      if (issue.severity === "error") errorWireIds.add(wid);
      else if (issue.severity === "warning") warnWireIds.add(wid);
    }
  }

  const focusWireId =
    lens === "build"
      ? buildActiveWireId
      : traceMode
        ? null
        : selectedWireId ?? (connectionBoardIds?.size ? null : hoveredWireId);

  const focusedWire = focusWireId
    ? computed.wires.find((w) => w.wire.id === focusWireId) ?? null
    : null;
  const tooltipWire = focusedWire ?? (lens === "workbench" && !traceMode && hoveredWireId
    ? computed.wires.find(w => w.wire.id === hoveredWireId) ?? null : null);

  const connectionWires = useMemo(() => connectionBoardIds?.size && !traceMode && !probeMode
    ? getBoardConnections(computed, connectionBoardIds) : null, [computed, connectionBoardIds, traceMode, probeMode]);
  const connectionWireIds = connectionWires && (lens === "build" || !focusWireId)
    ? new Set(connectionWires.map(wire => wire.wire.id)) : null;
  const connectionRelatedBoardIds = connectionWires ? new Set([
    ...(connectionBoardIds ?? []), ...(connectionWireIds ? connectionWires : focusedWire ? [focusedWire] : []).flatMap(w => [w.wire.fromBoardId, w.wire.toBoardId]),
    ...(lens === "build" && focusedWire ? [focusedWire.wire.fromBoardId, focusedWire.wire.toBoardId] : []),
  ]) : null;

  const highlightedPins = new Set<string>();
  if (focusedWire) {
    highlightedPins.add(focusedWire.wire.fromRef);
    highlightedPins.add(focusedWire.wire.toRef);
  }
  if (connectionWireIds) for (const routed of connectionWires ?? []) {
    highlightedPins.add(routed.wire.fromRef); highlightedPins.add(routed.wire.toRef);
  }
  if (interaction.wiringFromRef) {
    highlightedPins.add(interaction.wiringFromRef);
  }
  if (activeTrace) {
    for (const pr of activeTrace.pinRefs) highlightedPins.add(pr);
  }

  const wiringStartPos = interaction.wiringFromRef
    ? computed.pinPositions.get(interaction.wiringFromRef) ?? null
    : null;

  const proposedWireEval = useMemo(() => {
    if (!interaction.wiringFromRef || !hoveredPin) return null;
    return evaluateProposedWire(computed.diagram, interaction.wiringFromRef, hoveredPin.ref);
  }, [computed.diagram, hoveredPin, interaction.wiringFromRef]);

  const svgDefsMarkup = useMemo(
    () =>
      [
        `<pattern id="ui-grid" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="var(--jb-grid-dot)" opacity="0.7" /></pattern>`,
        `<filter id="ui-board-shadow" x="-8%" y="-8%" width="116%" height="120%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000000" flood-opacity="0.14" /></filter>`,
        renderSvgMaterialDefs(theme),
      ].join("\n"),
    [theme],
  );

  // When a wire group filter is active (e.g. "LED", "Button", "Power First"), collect every board/part
  // connected to those visible wires so unrelated parts gently dim while the sub-circuit pops!
  const activeFilterBoardIds =
    activeTab !== "All"
      ? (() => {
          const set = new Set<string>();
          for (const rw of computed.wires) {
            if (visibleWireIds.has(rw.wire.id)) {
              set.add(rw.wire.fromBoardId);
              set.add(rw.wire.toBoardId);
            }
          }
          return set;
        })()
      : null;

  const handleCanvasContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    if (lens !== "workbench") return;
    if (e.ctrlKey || e.metaKey || interaction.consumeSuppressContextMenu()) {
      return;
    }
    const world = interaction.clientToWorld(e.clientX, e.clientY);
    const menuW = 224;
    const menuH = 310;
    const screenX = Math.min(window.innerWidth - menuW - 10, Math.max(10, e.clientX));
    const screenY = Math.min(window.innerHeight - menuH - 10, Math.max(10, e.clientY));
    setContextMenu({
      screenX,
      screenY,
      worldPos: { x: world.x - 60, y: world.y - 36 },
    });
  };

  const canvasCursor =
    interaction.knifeTrail
      ? "crosshair"
      : interaction.spaceHeld
        ? "grab"
        : interaction.toolMode === "select" && lens === "workbench"
          ? "default"
          : undefined;

  return (
    <div
      class="jb-canvas-wrap"
      style={canvasCursor ? { cursor: canvasCursor } : undefined}
      onWheel={interaction.handleWheel}
      onPointerDown={interaction.handleCanvasPointerDown}
      onPointerMove={interaction.handleCanvasPointerMove}
      onPointerUp={interaction.handleCanvasPointerUp}
      onPointerLeave={interaction.handleCanvasPointerUp}
      onContextMenu={handleCanvasContextMenu}
      onClick={() => {
        if (contextMenu) setContextMenu(null);
        if (!interaction.wasDragged()) {
          onClearConnections?.();
          if (interaction.wiringFromRef) interaction.setWiringFromRef(null);
          else if (interaction.selectedBoardIds.size > 0) interaction.clearBoardSelection();
          else if (traceMode && activeTrace) onTracePin(null);
          else if (selectedWireId) onSelectWire(null);
        }
      }}
    >
      {interaction.wiringFromRef && (() => {
        const isBlocked =
          proposedWireEval?.status === "block" &&
          (!allowUnsafeWiring ||
            proposedWireEval.ruleId === "self-pin" ||
            proposedWireEval.ruleId === "duplicate-wire");
        const isWarn =
          proposedWireEval?.status === "warn" ||
          (proposedWireEval?.status === "block" && allowUnsafeWiring && !isBlocked);
        const isReady = proposedWireEval?.status === "ok";
        const bannerClass = isBlocked
          ? "jb-wiring-banner jb-wiring-banner-block"
          : isWarn
            ? "jb-wiring-banner jb-wiring-banner-warn"
            : isReady
              ? "jb-wiring-banner jb-wiring-banner-ok"
              : "jb-wiring-banner";
        const bannerText = isBlocked
          ? `✕ Blocked: ${proposedWireEval?.title ?? "Unsafe connection"}`
          : isWarn
            ? `⚠ Warning: ${proposedWireEval?.title ?? "Check wiring"} (click to connect anyway)`
            : isReady && hoveredPin
              ? `✓ Connect ${interaction.wiringFromRef} → ${hoveredPin.ref}`
              : `Wiring from ${interaction.wiringFromRef} — click any target pin hole`;
        return (
          <div class={bannerClass} onClick={(e) => e.stopPropagation()}>
            <span>{bannerText}</span>
            <button
              type="button"
              class="jb-btn jb-btn-sm"
              onClick={() => interaction.setWiringFromRef(null)}
            >
              <IconX size={12} />
              <span>Cancel</span>
            </button>
          </div>
        );
      })()}

      {lens === "workbench" && traceMode && (
        <div class="jb-trace-bar" onClick={(e) => e.stopPropagation()}>
          <IconZap size={14} style={{ color: "#f59e0b" }} />
          <span>
            {activeTrace
              ? `Traced ${activeTrace.startPinRef}: ${activeTrace.wireIds.size} wire(s), ${activeTrace.pinRefs.size} pin(s)`
              : "Trace Net: Click any pin hole or wire to highlight its electrical path"}
          </span>
          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              fontSize: "11px",
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              class="jb-checkbox"
              checked={traceThroughPassives}
              onChange={onToggleTraceThroughPassives}
            />
            <span>Through series parts</span>
          </label>
          {activeTrace && (
            <button
              type="button"
              class="jb-btn jb-btn-sm"
              onClick={() => onTracePin(null)}
            >
              Clear
            </button>
          )}
          <button
            type="button"
            class="jb-btn jb-btn-ghost jb-btn-icon-sm"
            onClick={onExitTraceMode}
            title="Exit Trace Net tool"
            aria-label="Exit Trace Net tool"
          >
            <IconX size={13} />
          </button>
        </div>
      )}

      <svg
        ref={interaction.svgRef}
        class="jb-canvas-svg"
      >
        <defs dangerouslySetInnerHTML={{ __html: svgDefsMarkup }} />

        <g
          ref={interaction.worldGroupRef}
          transform={`translate(${interaction.pan.x}, ${interaction.pan.y}) scale(${interaction.zoom})`}
        >
          <rect x="-20000" y="-20000" width="40000" height="40000" fill="url(#ui-grid)" />
          <CanvasGroupLayer layer="background" computed={computed} dragOffsets={interaction.dragOffsets} editable={false}
            onStartDrag={() => {}} onSelect={() => {}} onEdit={() => {}} />
          <WireLayer
            computed={computed}
            lens={lens}
            traceMode={traceMode}
            simPowered={simPowered}
            activeTrace={activeTrace}
            simulation={simulation}
            dragOffsets={interaction.dragOffsets}
            visibleWireIds={connectionWireIds ?? (connectionWires && focusWireId ? new Set([...visibleWireIds, focusWireId]) : visibleWireIds)}
            focusWireId={focusWireId}
            connectionWireIds={connectionWireIds}
            selectedWireId={selectedWireId}
            wiredKeys={wiredKeys}
            errorWireIds={errorWireIds}
            warnWireIds={warnWireIds}
            knifeHitWireIds={interaction.knifeHitWireIds}
            colorOverrides={colorOverrides}
            theme={theme}
            bg={bg}
            wiringStartPos={wiringStartPos}
            cursorWorld={interaction.cursorWorld}
            proposedWireEval={proposedWireEval}
            allowUnsafeWiring={allowUnsafeWiring}
            onHoverWire={onHoverWire}
            onSelectWire={onSelectWire}
            onOpenWireActions={onOpenWireActions}
            onQuickToggleWired={onQuickToggleWired}
            onBreakWire={onBreakWire}
            onTracePin={onTracePin}
          />
          <CanvasGroupLayer layer="header" background={bg} computed={computed} dragOffsets={interaction.dragOffsets} editable={lens === "workbench"} selectedGroupId={selectedCanvasGroupId}
            onStartDrag={(group, event) => {
              if (lens === "workbench" && !interaction.spaceHeld && !interaction.wiringFromRef) { onSelectWire(null); onHoverWire(null); }
              interaction.startGroupDrag(group.boardIds, event);
            }}
            onSelect={group => {
              if (!interaction.spaceHeld) {
                onSelectWire(null); onHoverWire(null);
                if (onSelectGroup) onSelectGroup(group); else setSelectedBoardIds(new Set(group.boardIds));
              }
            }}
            onEdit={group => onEditGroup?.(group)} />

          <BoardLayer
            computed={computed}
            lens={lens}
            traceMode={traceMode}
            simPowered={simPowered}
            activeTrace={activeTrace}
            simulation={simulation}
            simInput={simInput}
            probeMode={probeMode}
            probeRedPin={probeRedPin}
            probeBlackPin={probeBlackPin}
            dragOffsets={interaction.dragOffsets}
            activeFilterBoardIds={connectionRelatedBoardIds ?? activeFilterBoardIds}
            selectedBoardIds={interaction.selectedBoardIds}
            highlightedPins={highlightedPins}
            hoveredPinRef={hoveredPin?.ref ?? null}
            wiringFromRef={interaction.wiringFromRef}
            proposedWireEval={proposedWireEval}
            allowUnsafeWiring={allowUnsafeWiring}
            effectiveDragLocked={effectiveDragLocked}
            theme={theme}
            textPrimary={textPrimary}
            textMuted={textMuted}
            pinHoleBg={pinHoleBg}
            pinRing={pinRing}
            onStartBoardDrag={interaction.startBoardDrag}
            onEditBoard={onEditBoard}
            onSelectBoard={onSelectSingleBoard}
            onOpenBoardInfo={onOpenBoardInfo}
            onEditPin={onEditPin}
            onHoverPin={setHoveredPin}
            onSetWiringFrom={(pinRef, startPos) => {
              interaction.setWiringFromRef(pinRef);
              if (startPos) interaction.setCursorWorld(startPos);
            }}
            onConnectPins={onConnectPins}
            onTracePin={onTracePin}
            onToggleSimSwitch={onToggleSimSwitch}
            onToggleSimMcuUsb={onToggleSimMcuUsb}
            onCycleSimGpio={onCycleSimGpio}
            onPlaceSimProbePin={onPlaceSimProbePin}
          />

          {/* Live Marquee / Lasso Selection Box */}
          {interaction.marqueeRect && (
            <rect
              class="jb-marquee-rect"
              x={interaction.marqueeRect.x}
              y={interaction.marqueeRect.y}
              width={interaction.marqueeRect.width}
              height={interaction.marqueeRect.height}
              rx="3"
              style={{ pointerEvents: "none" }}
            />
          )}

          {/* Live Blender-Style Wire Knife Swipe Trail (Ctrl + Right-Drag) */}
          {interaction.knifeTrail && interaction.knifeTrail.length >= 2 && (
            <g style={{ pointerEvents: "none" }}>
              <polyline
                class="jb-knife-glow"
                points={interaction.knifeTrail.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}
                fill="none"
              />
              <polyline
                class="jb-knife-trail"
                points={interaction.knifeTrail.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}
                fill="none"
              />
            </g>
          )}
        </g>
      </svg>

      <CanvasTooltip
        computed={computed}
        lens={lens}
        traceMode={traceMode}
        probeMode={probeMode}
        simPowered={simPowered}
        simulation={simulation}
        simInput={simInput}
        hoveredPin={hoveredPin}
        focusedWire={tooltipWire}
        proposedWireEval={proposedWireEval}
        colorOverrides={colorOverrides}
        theme={theme}
      />

      {/* Auto-appearing "Return to Circuit" Pill whenever user pans away into empty space */}
      {interaction.isCircuitOffscreen && (
        <button
          type="button"
          class="jb-return-pill"
          onClick={(e) => {
            e.stopPropagation();
            interaction.fitToCircuit();
          }}
          title="Center and fit all boards back into view (Shortcut: F)"
        >
          <IconLocate size={15} />
          <span>Return to circuit</span>
          <span class="jb-kbd">F</span>
        </button>
      )}

      {/* Floating Multi-Select Action Pill (appears when 2+ components are selected via Shift/Ctrl+Click or Lasso) */}
      {lens === "workbench" && interaction.selectedBoardIds.size >= 2 && (
        <div
          class="jb-multiselect-bar"
          onClick={(e) => e.stopPropagation()}
        >
          <span class="jb-multiselect-count">
            {interaction.selectedBoardIds.size} parts selected
          </span>
          <div class="jb-divider-v" />
          <button type="button" class="jb-btn jb-btn-sm" onClick={() => onCreateGroup?.([...interaction.selectedBoardIds])}>Create group</button>
          {(computed.diagram.canvasGroups ?? []).filter(group => group.boardIds.length === interaction.selectedBoardIds.size && group.boardIds.every(id => interaction.selectedBoardIds.has(id))).map(group =>
            <button type="button" key={group.id} class="jb-btn jb-btn-ghost jb-btn-sm" onClick={() => onUngroup?.(group.id)}>Ungroup {group.name}</button>)}
          <button
            type="button"
            class="jb-btn jb-btn-ghost jb-btn-sm"
            onClick={() => interaction.alignSelectedBoards("left")}
            title="Align selected parts along their leftmost edge"
          >
            Align Left
          </button>
          <button
            type="button"
            class="jb-btn jb-btn-ghost jb-btn-sm"
            onClick={() => interaction.alignSelectedBoards("top")}
            title="Align selected parts along their top edge"
          >
            Align Top
          </button>
          <button
            type="button"
            class="jb-btn jb-btn-danger jb-btn-sm"
            onClick={() => {
              const ids = Array.from(interaction.selectedBoardIds);
              interaction.clearBoardSelection();
              onDeleteBoards(ids);
            }}
            title="Delete selected parts (Delete / Backspace)"
          >
            <IconTrash size={12} />
            <span>Delete</span>
          </button>
          <button
            type="button"
            class="jb-btn jb-btn-ghost jb-btn-icon-sm"
            onClick={interaction.clearBoardSelection}
            title="Clear selection (Esc)"
            aria-label="Clear selection"
          >
            <IconX size={13} />
          </button>
        </div>
      )}

      {/* Frosted-Glass Floating Viewport Dock (always anchored Bottom-Left!) */}
      <div
        class="jb-viewport-dock"
        onClick={(e) => e.stopPropagation()}
      >
        {lens === "workbench" && (
          <>
            <button
              type="button"
              class={`jb-btn jb-btn-icon-sm ${interaction.toolMode === "select" ? "jb-btn-active-soft" : "jb-btn-ghost"}`}
              onClick={() => interaction.setToolMode("select")}
              title="Select / Lasso tool (V) — Left-Drag selects parts, Right-Drag or Space+Drag pans"
              aria-label="Lasso select tool"
              aria-pressed={interaction.toolMode === "select"}
            >
              <IconBoxSelect size={14} />
            </button>
            <button
              type="button"
              class={`jb-btn jb-btn-icon-sm ${interaction.toolMode === "pan" ? "jb-btn-active-soft" : "jb-btn-ghost"}`}
              onClick={() => interaction.setToolMode("pan")}
              title="Hand Pan tool (H) — Left-Drag pans canvas, Shift+Drag selects parts"
              aria-label="Pan tool"
              aria-pressed={interaction.toolMode === "pan"}
            >
              <IconHand size={14} />
            </button>
            <div class="jb-divider-v" />
            <button
              type="button"
              class={`jb-btn jb-btn-icon-sm ${layoutLocked ? "jb-btn-active-soft" : "jb-btn-ghost"}`}
              onClick={onToggleLock}
              title={layoutLocked ? "Unlock board dragging" : "Lock board positions"}
              aria-label={layoutLocked ? "Unlock board dragging" : "Lock board positions"}
            >
              {layoutLocked ? <IconLock size={14} /> : <IconUnlock size={14} />}
            </button>
            <ArrangeMenu
              disabled={computed.boards.length === 0}
              onArrange={(mode) => {
                onResetLayout(mode);
                setArrangeFitPending(true);
              }}
            />
            <div class="jb-divider-v" />
          </>
        )}

        <button
          type="button"
          class="jb-btn jb-btn-ghost jb-btn-icon-sm"
          onClick={interaction.zoomOut}
          title="Zoom out"
          aria-label="Zoom out"
        >
          <IconZoomOut size={14} />
        </button>
        <span class="jb-zoom-readout">{Math.round(interaction.zoom * 100)}%</span>
        <button
          type="button"
          class="jb-btn jb-btn-ghost jb-btn-icon-sm"
          onClick={interaction.zoomIn}
          title="Zoom in"
          aria-label="Zoom in"
        >
          <IconZoomIn size={14} />
        </button>

        <div class="jb-divider-v" />

        <button
          type="button"
          class="jb-btn jb-btn-ghost jb-btn-sm"
          onClick={interaction.fitToCircuit}
          title="Center & fit entire circuit in view (Shortcut: F)"
        >
          <IconMaximize size={13} />
          <span>Fit</span>
        </button>

        <div class="jb-divider-v" />

        <button
          type="button"
          class="jb-btn jb-btn-ghost jb-btn-icon-sm"
          onClick={onToggleShortcuts}
          title="Controls & Keyboard Shortcuts (?)"
          aria-label="Controls and Keyboard Shortcuts"
        >
          <IconHelpCircle size={14} />
        </button>
      </div>

      {/* Instant Searchable Right-Click Quick-Add Popover */}
      {contextMenu && (
        <QuickAddPopover
          screenX={contextMenu.screenX}
          screenY={contextMenu.screenY}
          worldPos={contextMenu.worldPos}
          userLibrary={userLibrary}
          hasCustomLayout={hasCustomLayout}
          onQuickAddPartAt={onQuickAddPartAt}
          onOpenAddPartAt={onOpenAddPartAt}
          onFitToCircuit={interaction.fitToCircuit}
          onResetLayout={onResetLayout}
          onClose={() => setContextMenu(null)}
        />
      )}

      {/* Empty blank bench prompt */}
      {computed.boards.length === 0 && (
        <div
          class="jb-blank-canvas-prompt"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div class="jb-blank-canvas-title">Blank Bench</div>
          <div class="jb-blank-canvas-sub">
            Add your first board or component, or right-click anywhere on the canvas.
          </div>
          <button
            type="button"
            class="jb-btn jb-btn-primary jb-btn-sm"
            onClick={onOpenAddPart}
          >
            <IconPlus size={13} />
            <span>Add Part</span>
          </button>
        </div>
      )}

      {/* Subtle attribution fallback when sidebar is collapsed */}
      {!sidebarOpen && (
        <a
          href="https://github.com/Avaxerrr/jumperbench"
          target="_blank"
          rel="noopener noreferrer"
          class="jb-canvas-credit"
          onClick={(e) => e.stopPropagation()}
          title="JumperBench by Avaxerrr on GitHub"
        >
          <IconGithub size={12} />
          <span>Avaxerrr</span>
        </a>
      )}
    </div>
  );
}
