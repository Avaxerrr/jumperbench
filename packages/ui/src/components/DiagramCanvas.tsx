import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { ComponentCommand } from "../state/componentEdits.js";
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
  arrangeSelectedBoards,
  getBoardConnections,
  getDrawingBounds,
  renderSvgMaterialDefs,
} from "@jumperbench/core";
import type { BenchLens } from "../state/useBenchLenses.js";
import type { BenchViewport, UiPalette } from "../state/useDiagramState.js";
import {
  IconBoxSelect,
  IconCopy,
  IconPaste,
  IconRotateCcw,
  IconRotateCw,
  IconBookOpen,
  IconGithub,
  IconHand,
  IconGrid,
  IconInfo,
  IconLayers,
  IconLayoutColumn,
  IconLayoutRow,
  IconHelpCircle,
  IconLocate,
  IconLock,
  IconMaximize,
  IconPlus,
  IconPencil,
  IconPin,
  IconScissors,
  IconTrash,
  IconUnlock,
  IconUngroup,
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
import { CanvasContextMenu, type CanvasMenuAction } from "./canvas/CanvasContextMenu.js";
import { traceWires, type TraceScope } from "../state/connectionTrace.js";
import { traceActions, type StartTrace } from "./canvas/traceActions.js";
import { TraceBar } from "./canvas/TraceBar.js";
import { shortcutLabel } from "../state/shortcuts.js";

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
  onShowConnections?: () => void;
  onCreateGroup?: (boardIds: string[]) => void;
  onEditGroup?: (group: CanvasGroup) => void;
  onUngroup?: (id: string) => void;
  activeTrace: NetTraceResult | null;
  traceScope: TraceScope;
  traceWireId: string | null;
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
  focusBoardRequest?: { boardId: string; seq: number; revealOnly?: boolean } | null;
  userLibrary: SavedLibraryItem[];
  theme: ThemeMode;
  palette: UiPalette;
  onHoverWire: (wireId: string | null) => void;
  onSelectWire: (wireId: string | null) => void;
  onSelectSingleBoard: (boardId: string) => void;
  onOpenWireActions: (wireId: string) => void;
  onQuickToggleWired: (stableKey: string) => void;
  onMoveBoards: (moves: Record<string, Point>, persistNow?: boolean) => void;
  canPaste?: boolean;
  onEditParts?: (command: ComponentCommand, ids: Set<string>, at?: Point) => void;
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
  onTracePin: StartTrace;
  onExitTraceMode: () => void;
  onExitDiagnostics?: () => void;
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
  onShowConnections,
  onCreateGroup,
  onEditGroup,
  onUngroup,
  activeTrace: fullTrace,
  traceScope, traceWireId,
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
  canPaste, onEditParts,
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
  onExitDiagnostics,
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
  const [quickAdd, setQuickAdd] = useState<{
    screenX: number;
    screenY: number;
    worldPos: Point;
  } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; target:
    { type: "canvas"; worldPos: Point } | { type: "board"; id: string } |
    { type: "wire"; id: string } | { type: "group"; id: string } | { type: "pin"; boardId: string; pinId: string } } | null>(null);
  const [tracePreview, setTracePreview] = useState<NetTraceResult | null>(null);
  const [isolate, setIsolate] = useState(false);
  const wireFocus = fullTrace && traceWireId && fullTrace.wireIds.has(traceWireId)
    ? computed.diagram.wires.find(w => w.id === traceWireId) : null;
  const activeTrace = tracePreview ?? (wireFocus && fullTrace ? traceWires(fullTrace.startPinRef, [wireFocus]) : fullTrace);
  const showingTrace = traceMode || !!tracePreview;
  useEffect(() => { setTracePreview(null); }, [menu, fullTrace, sheetId]);
  useEffect(() => { if (!fullTrace) setIsolate(false); }, [fullTrace]);
  const [disconnectPreview, setDisconnectPreview] = useState<Set<string>>(new Set());
  const lastCanvasPointer = useRef<{ x: number; y: number } | null>(null);
  const selectedGroup = computed.diagram.canvasGroups?.find(group => group.id === selectedCanvasGroupId);
  const effectiveDragLocked = layoutLocked || lens !== "workbench";

  useEffect(() => {
    if (!quickAdd) return;
    const close = () => setQuickAdd(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); close(); }
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [quickAdd]);

  const closeMenu = () => {
    setMenu(null); setDisconnectPreview(new Set());
    interaction.svgRef.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (!menu) return;
    const close = () => { setMenu(null); setDisconnectPreview(new Set()); };
    window.addEventListener("mousedown", close);
    window.addEventListener("resize", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("resize", close);
      window.removeEventListener("blur", close);
    };
  }, [menu]);
  useEffect(() => {
    setMenu(null); setQuickAdd(null); setHoveredPin(null); setDisconnectPreview(new Set()); lastCanvasPointer.current = null;
  }, [sheetId, lens]);
  useEffect(() => { setMenu(null); setDisconnectPreview(new Set()); }, [computed.diagram]);

  const interaction = useCanvasInteraction({
    sheetId,
    savedViewport,
    onViewportChange,
    computed,
    lens,
    diagnosticMode: probeMode ? "probe" : traceMode ? "trace" : null,
    onExitDiagnostics,
    effectiveDragLocked,
    selectedWireId,
    selectedBoardIds,
    selectedGroupId: selectedCanvasGroupId,
    selectedGroupBoardIds: selectedGroup?.boardIds,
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
    onOpenQuickAdd: () => openQuickAdd(),
    onEditParts: command => {
      if (!onEditParts || (command === "paste" ? !canPaste : !selectedBoardIds.size)) return false;
      if (effectiveDragLocked && (command === "rotate" || command === "rotateBack")) return false;
      const at = command === "paste" ? pointerOrCenter() : null;
      onEditParts(command, selectedBoardIds, at ? interaction.clientToWorld(at.x, at.y) : undefined);
      interaction.svgRef.current?.focus({ preventScroll: true });
      return true;
    },
    onCreateGroup: () => { if (selectedBoardIds.size >= 2) onCreateGroup?.([...selectedBoardIds]); },
    onUngroup: () => { if (selectedGroup) onUngroup?.(selectedGroup.id); },
    onEditSelection: () => {
      if (selectedGroup) onEditGroup?.(selectedGroup);
      else if (selectedBoardIds.size === 1) onEditBoard([...selectedBoardIds][0]!);
      else if (selectedWireId) onOpenWireActions(selectedWireId);
    },
    onToggleShortcuts,
    onToggleSimPower,
    onToggleProbeMode,
    onToggleTraceMode: () => {
      if (hoveredPin) onTracePin(hoveredPin.ref, "net");
      else onToggleTraceMode?.();
    },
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
      : showingTrace
        ? null
        : selectedWireId ?? (connectionBoardIds?.size ? null : hoveredWireId);

  const focusedWire = focusWireId
    ? computed.wires.find((w) => w.wire.id === focusWireId) ?? null
    : null;
  const tooltipWire = focusedWire ?? (lens === "workbench" && !showingTrace && hoveredWireId
    ? computed.wires.find(w => w.wire.id === hoveredWireId) ?? null : null);

  const connectionWires = useMemo(() => connectionBoardIds?.size && !showingTrace && !probeMode
    ? getBoardConnections(computed, connectionBoardIds) : null, [computed, connectionBoardIds, showingTrace, probeMode]);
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

  const pointerOrCenter = () => {
    const bounds = interaction.svgRef.current?.getBoundingClientRect();
    return lastCanvasPointer.current ?? { x: (bounds?.left ?? 0) + (bounds?.width ?? window.innerWidth) / 2,
      y: (bounds?.top ?? 0) + (bounds?.height ?? window.innerHeight) / 2 };
  };
  const openQuickAdd = (screen = pointerOrCenter(), worldPos?: Point) => {
    if (lens !== "workbench") return;
    setMenu(null); setDisconnectPreview(new Set());
    setQuickAdd({ screenX: screen.x, screenY: screen.y,
      worldPos: worldPos ?? interaction.clientToWorld(screen.x, screen.y) });
  };
  const openMenu = (event: MouseEvent, target: NonNullable<typeof menu>["target"]) => {
    event.preventDefault(); event.stopPropagation();
    if (interaction.consumeSuppressContextMenu()) return;
    setQuickAdd(null); setDisconnectPreview(new Set());
    setMenu({ x: event.clientX, y: event.clientY, target });
  };
  const handleCanvasContextMenu = (event: MouseEvent) => {
    openMenu(event, { type: "canvas", worldPos: interaction.clientToWorld(event.clientX, event.clientY) });
  };
  const arrangeContents = (ids: readonly string[], mode: "grid" | "row" | "column") => {
    if (effectiveDragLocked) return;
    onMoveBoards(arrangeSelectedBoards(computed.boards, new Set(ids), mode, computed.diagram.canvasGroups), true);
  };
  const alignmentWouldOverlap = (axis: "left" | "top") => {
    const targets = computed.boards.filter(board => selectedBoardIds.has(board.board.id));
    if (targets.length < 2) return false;
    const edge = Math.min(...targets.map(board => axis === "left" ? board.rect.x : board.rect.y));
    const rectangles = computed.boards.map(board => {
      const bounds = getDrawingBounds([board]);
      return { id: board.board.id, ...bounds,
        ...(selectedBoardIds.has(board.board.id) ? axis === "left"
          ? { x: bounds.x + edge - board.rect.x } : { y: bounds.y + edge - board.rect.y } : {}) };
    });
    return rectangles.some((a, index) => rectangles.slice(index + 1).some(b =>
      (selectedBoardIds.has(a.id) || selectedBoardIds.has(b.id)) && a.x < b.x + b.width && a.x + a.width > b.x
      && a.y < b.y + b.height && a.y + a.height > b.y));
  };
  const menuActions: CanvasMenuAction[] = [];
  let menuLabel = "Canvas actions";
  if (menu) {
    const target = menu.target;
    const actions = traceActions(computed.diagram, onTracePin, setTracePreview);
    const fit: CanvasMenuAction = { id: "fit", label: "Fit circuit", icon: IconMaximize, shortcut: "fit", run: interaction.fitToCircuit };
    if (target.type === "canvas") {
      if (lens === "workbench") menuActions.push(
        { id: "add", label: "Add component", icon: IconPlus, shortcut: "quickAdd", run: () => openQuickAdd({ x: menu.x, y: menu.y }, target.worldPos) },
        { id: "catalog", label: "Component catalog", icon: IconBookOpen, shortcut: "catalog", run: () => onOpenAddPartAt(target.worldPos) },
        { id: "paste", label: "Paste components", icon: IconPaste, shortcut: "paste", disabled: !canPaste,
          run: () => { interaction.activateTool("select"); onEditParts?.("paste", new Set(), target.worldPos); } },
        { id: "arrange", label: "Arrange circuit", icon: IconGrid, separatorBefore: true, disabled: effectiveDragLocked || !computed.boards.length,
          run: () => { onResetLayout("grid"); setArrangeFitPending(true); } },
      );
      menuActions.push(fit);
    } else if (target.type === "wire") {
      const wire = computed.diagram.wires.find(w => w.id === target.id);
      menuLabel = "Wire actions";
      if (wire) menuActions.push(
        { id: "edit-wire", label: "Wire properties", icon: IconPencil, run: () => {
          interaction.activateTool("select"); onSelectWire(wire.id); onOpenWireActions(wire.id);
        } },
        ...actions.wire(wire, () => {
          interaction.activateTool("select");
          onSelectWire(null);
          setSelectedBoardIds(new Set([wire.fromBoardId, wire.toBoardId]));
        }),
        { id: "disconnect", label: "Disconnect wire", icon: IconScissors, separatorBefore: true, danger: true,
          preview: () => setDisconnectPreview(new Set([wire.id])), run: () => onBreakWire(wire.id) });
    } else {
      const group = target.type === "group" ? computed.diagram.canvasGroups?.find(item => item.id === target.id) : null;
      const board = target.type === "board" ? computed.diagram.boardMap.get(target.id) : null;
      const ids = group?.boardIds ?? (board ? (selectedBoardIds.has(board.id) ? [...selectedBoardIds] : [board.id]) : []);
      menuLabel = group ? "Group actions" : target.type === "pin" ? "Pin actions" : "Component actions";
      if (group || board) {
        menuActions.push({ id: "focus", label: "Focus selection", icon: IconLocate, shortcut: "focus", run: interaction.focusSelection });
        if (lens === "workbench") {
          if (group) {
            menuActions.push({ id: "edit", label: "Edit group", icon: IconPencil, shortcut: "edit", run: () => onEditGroup?.(group) });
            menuActions.push({ id: "arrange-contents", label: "Arrange contents", icon: IconGrid, separatorBefore: true,
              disabled: effectiveDragLocked, children: (["grid", "row", "column"] as const).map(mode => ({ id: `arrange-${mode}`,
                label: mode === "grid" ? "Grid" : mode === "row" ? "Horizontal row" : "Vertical column",
                icon: mode === "grid" ? IconGrid : mode === "row" ? IconLayoutRow : IconLayoutColumn,
                run: () => arrangeContents(group.boardIds, mode) })) });
            menuActions.push({ id: "members", label: "Select contents", icon: IconBoxSelect, run: () => setSelectedBoardIds(new Set(group.boardIds)) },
              { id: "ungroup", label: "Ungroup", icon: IconUngroup, shortcut: "ungroup", run: () => onUngroup?.(group.id) });
          } else if (board) {
            menuActions.push({ id: "edit", label: "Properties", icon: IconPencil, shortcut: "edit", run: () => onEditBoard(board.id) },
              { id: "info", label: "Component info", icon: IconInfo, run: () => onOpenBoardInfo(board.id) });
            menuActions.push(...actions.board(board, () => {
              interaction.activateTool("select"); onSelectSingleBoard(board.id);
            }));
            const commands: [ComponentCommand, string, CanvasMenuAction["icon"]][] = [
              ["duplicate", "Duplicate", IconLayers], ["copy", "Copy", IconCopy], ["cut", "Cut", IconScissors],
              ["rotate", "Rotate clockwise", IconRotateCw], ["rotateBack", "Rotate counterclockwise", IconRotateCcw],
            ];
            for (const [id, label, icon] of commands) menuActions.push({
              id, label, icon, shortcut: id, separatorBefore: id === "duplicate" || id === "rotate",
              disabled: effectiveDragLocked && (id === "rotate" || id === "rotateBack"),
              run: () => {
                if (id !== "copy") interaction.activateTool("select");
                onEditParts?.(id, new Set(ids));
              },
            });
            if (ids.length >= 2) menuActions.push({ id: "group", label: "Create group", icon: IconLayers, shortcut: "group", run: () => onCreateGroup?.(ids) });
          }
          for (const scope of (group ? ["external", "all"] : ["all"]) as Array<"all" | "external">) {
            const wires = getBoardConnections(computed, new Set(ids), scope).map(w => w.wire.id);
            menuActions.push({ id: `disconnect-${scope}`, label: scope === "external" ? "Disconnect external" : "Disconnect all",
              icon: IconScissors, count: wires.length, separatorBefore: group ? scope === "external" : true,
              disabled: !wires.length, danger: true, preview: () => setDisconnectPreview(new Set(wires)), run: () => onBreakWires(wires) });
          }
          if (board) menuActions.push({ id: "delete", label: ids.length > 1 ? "Delete selected parts" : "Delete component", icon: IconTrash, shortcut: "delete",
            danger: true, run: () => onDeleteBoards(ids) });
        } else menuActions.push({ id: "connections", label: "Show connections", icon: IconPin, run: () => onShowConnections?.() });
      } else if (target.type === "pin") {
        if (lens === "workbench") {
          const ref = `${target.boardId}.${target.pinId}`;
          const wires = computed.wires.filter(w => w.wire.fromRef === ref || w.wire.toRef === ref).map(w => w.wire.id);
          menuActions.push({ id: "edit", label: "Edit terminal", icon: IconPencil, run: () => onEditPin(target.boardId, target.pinId) },
            ...actions.pin(ref),
            { id: "disconnect-all", label: "Disconnect all", icon: IconScissors, count: wires.length, separatorBefore: true, danger: true, disabled: !wires.length,
              preview: () => setDisconnectPreview(new Set(wires)), run: () => onBreakWires(wires) });
        } else menuActions.push(fit);
      }
    }
  }

  const canvasCursor =
    interaction.toolMode === "knife" && lens === "workbench"
      ? "crosshair"
      : interaction.spaceHeld
        ? "grab"
        : interaction.toolMode === "select" && lens === "workbench"
          ? "default"
          : undefined;

  return (
    <div
      class="jb-canvas-wrap" data-guide="canvas"
      data-tool-mode={interaction.toolMode}
      style={canvasCursor ? { cursor: canvasCursor } : undefined}
      onWheel={event => {
        if (event.target instanceof Element && event.target.closest('[role="dialog"], [role="menu"]')) return;
        interaction.handleWheel(event);
      }}
      onPointerDown={event => {
        if (event.target instanceof Element && event.target.closest('button, input, textarea, select, [role="dialog"], [role="menu"]')) return;
        interaction.handleCanvasPointerDown(event);
      }}
      onPointerMove={event => {
        if (event.target instanceof Element && event.target.closest("svg.jb-canvas-svg")) lastCanvasPointer.current = { x: event.clientX, y: event.clientY };
        interaction.handleCanvasPointerMove(event);
      }}
      onPointerUp={interaction.handleCanvasPointerUp}
      onPointerLeave={interaction.handleCanvasPointerCancel}
      onPointerCancel={interaction.handleCanvasPointerCancel}
      onContextMenu={handleCanvasContextMenu}
      onClick={() => {
        if (quickAdd) setQuickAdd(null);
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
        <TraceBar diagram={computed.diagram} trace={fullTrace} scope={traceScope} wireId={wireFocus?.id ?? null}
          isolate={isolate} onIsolate={() => setIsolate(!isolate)} onPreview={setTracePreview}
          onFit={() => { if (activeTrace) interaction.focusSelection(activeTrace); }}
          onTrace={onTracePin} onExit={onExitTraceMode} />
      )}

      <svg
        ref={interaction.svgRef}
        class="jb-canvas-svg"
        tabindex={0}
        aria-label="Circuit canvas"
        onPointerDownCapture={event => {
          interaction.svgRef.current?.focus({ preventScroll: true });
          if (lens === "workbench" && interaction.toolMode === "knife" && event.button === 0 && !interaction.spaceHeld) {
            event.stopPropagation(); interaction.handleCanvasPointerDown(event);
          }
        }}
        onClickCapture={event => {
          if (interaction.toolMode === "knife" && lens === "workbench") { event.preventDefault(); event.stopPropagation(); }
        }}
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
            traceMode={showingTrace}
            isolateTrace={isolate && !tracePreview}
            onContextWire={(id, e) => openMenu(e, { type: "wire", id })}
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
            disconnectPreviewWireIds={disconnectPreview}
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
            suppressContextMenu={interaction.consumeSuppressContextMenu}
          />
          <CanvasGroupLayer layer="header" background={bg} computed={computed} dragOffsets={interaction.dragOffsets} editable={lens === "workbench"} selectedGroupId={selectedCanvasGroupId}
            onStartDrag={(group, event) => {
              if (lens === "workbench" && !interaction.spaceHeld && !interaction.wiringFromRef) {
                onSelectWire(null); onHoverWire(null); onSelectGroup?.(group);
              }
              interaction.startGroupDrag(group.boardIds, event);
            }}
            onSelect={group => {
              if (!interaction.spaceHeld) {
                onSelectWire(null); onHoverWire(null);
                if (onSelectGroup) onSelectGroup(group); else setSelectedBoardIds(new Set(group.boardIds));
              }
            }}
            onEdit={group => onEditGroup?.(group)}
            onContextGroup={(group, event) => {
              if (interaction.consumeSuppressContextMenu()) return;
              onSelectWire(null); onSelectGroup?.(group);
              openMenu(event, { type: "group", id: group.id });
            }} />

          <BoardLayer
            computed={computed}
            lens={lens}
            traceMode={showingTrace}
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
            onContextBoard={(id, event) => {
              if (interaction.consumeSuppressContextMenu()) return;
              if (!selectedBoardIds.has(id)) onSelectSingleBoard(id);
              onSelectWire(null); openMenu(event, { type: "board", id });
            }}
            onContextPin={(boardId, pinId, event) => {
              if (interaction.consumeSuppressContextMenu()) return;
              openMenu(event, { type: "pin", boardId, pinId });
            }}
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

          {/* Cutting stays a preview until the pointer is released. */}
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

      {lens === "workbench" && interaction.toolMode === "knife" && <div class="jb-knife-status" role="status">
        Wire cutting · drag across wires · {interaction.knifeHitWireIds.size} highlighted · Esc cancels
      </div>}

      {lens === "workbench" && selectedGroup && <div class="jb-multiselect-bar" onClick={event => event.stopPropagation()}>
        <span class="jb-multiselect-count">Group: {selectedGroup.name} · {selectedGroup.boardIds.length} parts</span>
        <button type="button" class="jb-btn jb-btn-sm" onClick={() => onEditGroup?.(selectedGroup)}>Edit group</button>
        <button type="button" class="jb-btn jb-btn-sm" disabled={effectiveDragLocked}
          onClick={() => arrangeContents(selectedGroup.boardIds, "grid")}>Arrange contents</button>
        <button type="button" class="jb-btn jb-btn-ghost jb-btn-sm" onClick={() => onUngroup?.(selectedGroup.id)}
          title="Remove the frame; keep its components and wires">Ungroup</button>
        <button type="button" class="jb-btn jb-btn-ghost jb-btn-icon-sm" aria-label="Clear selection"
          onClick={onClearConnections}><IconX size={13} /></button>
      </div>}

      {/* Auto-appearing "Return to Circuit" Pill whenever user pans away into empty space */}
      {interaction.isCircuitOffscreen && (
        <button
          type="button"
          class="jb-return-pill"
          onClick={(e) => {
            e.stopPropagation();
            interaction.fitToCircuit();
          }}
          title={`Center and fit all boards back into view (${shortcutLabel("fit")})`}
        >
          <IconLocate size={15} />
          <span>Return to circuit</span>
          <span class="jb-kbd">{shortcutLabel("fit")}</span>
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
          <button type="button" class="jb-btn jb-btn-ghost jb-btn-sm" disabled={effectiveDragLocked}
            onClick={() => arrangeContents([...interaction.selectedBoardIds], "grid")}>Arrange selected</button>
          <button
            type="button"
            class="jb-btn jb-btn-ghost jb-btn-sm"
            onClick={() => interaction.alignSelectedBoards("left")}
            disabled={effectiveDragLocked || alignmentWouldOverlap("left")}
            title={alignmentWouldOverlap("left") ? "Alignment would overlap components. Use Arrange selected to keep spacing." : "Align selected parts along their leftmost edge"}
          >
            Align Left
          </button>
          <button
            type="button"
            class="jb-btn jb-btn-ghost jb-btn-sm"
            onClick={() => interaction.alignSelectedBoards("top")}
            disabled={effectiveDragLocked || alignmentWouldOverlap("top")}
            title={alignmentWouldOverlap("top") ? "Alignment would overlap components. Use Arrange selected to keep spacing." : "Align selected parts along their top edge"}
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
            title={`Delete selected parts (${shortcutLabel("delete")})`}
          >
            <IconTrash size={12} />
            <span>Delete</span>
          </button>
          <button
            type="button"
            class="jb-btn jb-btn-ghost jb-btn-icon-sm"
            onClick={interaction.clearBoardSelection}
            title={`Clear selection (${shortcutLabel("cancel")})`}
            aria-label="Clear selection"
          >
            <IconX size={13} />
          </button>
        </div>
      )}

      {/* Frosted-Glass Floating Viewport Dock (always anchored Bottom-Left!) */}
      <div
        class="jb-viewport-dock" data-guide="navigation"
        onClick={(e) => e.stopPropagation()}
      >
        {lens === "workbench" && (
          <>
            <button
              type="button"
              class={`jb-btn jb-btn-icon-sm ${interaction.toolMode === "select" ? "jb-btn-active-soft" : "jb-btn-ghost"}`}
              onClick={() => interaction.activateTool("select")}
              title="Select / Lasso tool (V) — Left-Drag selects parts, Right-Drag or Space+Drag pans"
              aria-label="Lasso select tool"
              aria-pressed={interaction.toolMode === "select"}
            >
              <IconBoxSelect size={14} />
            </button>
            <button
              type="button"
              class={`jb-btn jb-btn-icon-sm ${interaction.toolMode === "pan" ? "jb-btn-active-soft" : "jb-btn-ghost"}`}
              onClick={() => interaction.activateTool("pan")}
              title="Hand Pan tool (H) — Left-Drag pans canvas, Shift+Drag selects parts"
              aria-label="Pan tool"
              aria-pressed={interaction.toolMode === "pan"}
            >
              <IconHand size={14} />
            </button>
            <div class="jb-divider-v" />
            <button type="button" class={`jb-btn jb-btn-icon-sm ${interaction.toolMode === "knife" ? "jb-btn-active-soft" : "jb-btn-ghost"}`}
              aria-label="Wire cutting tool" aria-pressed={interaction.toolMode === "knife"}
              title={`Wire cutting tool (${shortcutLabel("knife")}) — drag across wires, release to disconnect`}
              onClick={() => interaction.activateTool("knife")}>
              <IconScissors size={14} />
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
          title={`Center and fit entire circuit in view (${shortcutLabel("fit")})`}
        >
          <IconMaximize size={13} />
          <span>Fit</span>
        </button>

        <div class="jb-divider-v" />

        <button
          type="button"
          class="jb-btn jb-btn-ghost jb-btn-icon-sm"
          data-guide="help" onClick={onToggleShortcuts}
          title={`Controls and keyboard shortcuts (${shortcutLabel("help")})`}
          aria-label="Controls and Keyboard Shortcuts"
        >
          <IconHelpCircle size={14} />
        </button>
      </div>

      {menu && <CanvasContextMenu x={menu.x} y={menu.y} label={menuLabel} actions={menuActions}
        onClose={closeMenu} onClearPreview={() => { setDisconnectPreview(new Set()); setTracePreview(null); }} />}

      {/* Keyboard search and the canvas menu share the same quick-add UI. */}
      {quickAdd && (
        <QuickAddPopover
          screenX={quickAdd.screenX}
          screenY={quickAdd.screenY}
          worldPos={quickAdd.worldPos}
          userLibrary={userLibrary}
          hasCustomLayout={hasCustomLayout}
          onQuickAddPartAt={onQuickAddPartAt}
          onOpenAddPartAt={onOpenAddPartAt}
          onFitToCircuit={interaction.fitToCircuit}
          onResetLayout={onResetLayout}
          onClose={() => { setQuickAdd(null); interaction.svgRef.current?.focus({ preventScroll: true }); }}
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
