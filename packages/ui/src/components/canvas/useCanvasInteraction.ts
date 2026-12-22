import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import type { ComputedDiagram, Point, Rect } from "@jumperbench/core";
import { findWiresCrossedByPolyline, getCanvasDrawingBounds } from "@jumperbench/core";
import type { BenchLens } from "../../state/useBenchLenses.js";
import type { BenchViewport } from "../../state/benchTabs.js";
import type { ComponentCommand } from "../../state/componentEdits.js";
import { matchShortcut, shortcutEventAllowed } from "../../state/shortcuts.js";

export type CanvasToolMode = "select" | "pan" | "knife";

interface UseCanvasInteractionOptions {
  sheetId: string;
  savedViewport: BenchViewport | null;
  onViewportChange: (viewport: BenchViewport) => void;
  computed: ComputedDiagram;
  lens: BenchLens;
  diagnosticMode?: "probe" | "trace" | null;
  onExitDiagnostics?: () => void;
  effectiveDragLocked: boolean;
  selectedWireId: string | null;
  selectedBoardIds: Set<string>;
  selectedGroupId?: string | null;
  selectedGroupBoardIds?: string[];
  setSelectedBoardIds: (next: Set<string> | ((prev: Set<string>) => Set<string>)) => void;
  maintainBoardSelection?: (next: Set<string> | ((prev: Set<string>) => Set<string>)) => void;
  focusBoardRequest?: { boardId: string; seq: number; revealOnly?: boolean } | null;
  onSelectSingleBoard?: (boardId: string) => void;
  onClearConnections?: () => void;
  onMoveBoards: (moves: Record<string, Point>, persistNow?: boolean) => void;
  onDeleteBoards: (boardIds: string[]) => void;
  onFlipBoard: (boardId: string) => void;
  onBreakWire: (wireId: string) => void;
  onBreakWires: (wireIds: string[]) => void;
  onOpenAddPart: () => void;
  onEditParts?: (command: ComponentCommand) => boolean;
  onOpenQuickAdd?: () => void;
  onCreateGroup?: () => void;
  onUngroup?: () => void;
  onEditSelection?: () => void;
  onToggleShortcuts: () => void;
  onToggleSimPower?: () => void;
  onToggleProbeMode?: () => void;
  onToggleTraceMode?: () => void;
}

function rectsIntersect(a: Rect, b: Rect): boolean {
  return (
    a.x <= b.x + b.width &&
    a.x + a.width >= b.x &&
    a.y <= b.y + b.height &&
    a.y + a.height >= b.y
  );
}

export function useCanvasInteraction({
  sheetId,
  savedViewport,
  onViewportChange,
  computed,
  lens,
  diagnosticMode,
  onExitDiagnostics,
  effectiveDragLocked,
  selectedWireId,
  selectedBoardIds,
  selectedGroupId,
  selectedGroupBoardIds,
  setSelectedBoardIds,
  maintainBoardSelection,
  focusBoardRequest,
  onSelectSingleBoard,
  onClearConnections,
  onMoveBoards,
  onDeleteBoards,
  onBreakWire,
  onBreakWires,
  onOpenAddPart,
  onOpenQuickAdd,
  onEditParts,
  onCreateGroup,
  onUngroup,
  onEditSelection,
  onToggleShortcuts,
  onToggleSimPower,
  onToggleProbeMode,
  onToggleTraceMode,
}: UseCanvasInteractionOptions) {
  const [zoom, setZoom] = useState(() => savedViewport?.zoom ?? 1);
  const [pan, setPan] = useState(() => savedViewport?.pan ?? { x: 0, y: 0 });
  // Start with an open workbench: drag empty space to pan; V selects the lasso tool.
  const [toolMode, setToolMode] = useState<CanvasToolMode>("pan");
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [marqueeRect, setMarqueeRect] = useState<Rect | null>(null);
  const [knifeTrail, setKnifeTrail] = useState<Point[] | null>(null);
  const [knifeHitWireIds, setKnifeHitWireIds] = useState<Set<string>>(() => new Set());
  const [wiringFromRef, setWiringFromRef] = useState<string | null>(null);
  const [cursorWorld, setCursorWorld] = useState<Point | null>(null);
  const [viewportTick, setViewportTick] = useState(0);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const worldGroupRef = useRef<SVGGElement | null>(null);
  const suppressContextMenuRef = useRef(false);
  const initialFitSheetIdRef = useRef<string | null>(savedViewport ? sheetId : null);
  const emptySheetIdRef = useRef<string | null>(computed.boards.length === 0 ? sheetId : null);
  const activeSheetIdRef = useRef<string>(sheetId);
  const savedViewportRef = useRef<BenchViewport | null>(savedViewport);
  savedViewportRef.current = savedViewport;

  const panDragRef = useRef<{
    active: boolean;
    button: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    baseScale: number;
    moved: boolean;
  }>({
    active: false,
    button: 0,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    baseScale: 1,
    moved: false,
  });

  const knifeRef = useRef<{
    active: boolean;
    trail: Point[];
    hitIds: string[];
  }>({
    active: false,
    trail: [],
    hitIds: [],
  });

  const marqueeRef = useRef<{
    active: boolean;
    startWorldX: number;
    startWorldY: number;
    additive: boolean;
    baseSelection: Set<string>;
    moved: boolean;
  }>({
    active: false,
    startWorldX: 0,
    startWorldY: 0,
    additive: false,
    baseSelection: new Set(),
    moved: false,
  });

  const [dragOffsets, setDragOffsets] = useState<Record<string, Point> | null>(null);

  const boardDragRef = useRef<{
    active: boolean;
    primaryBoardId: string;
    startWorldX: number;
    startWorldY: number;
    origins: Record<string, Point>;
    lastMoves: Record<string, Point>;
    moved: boolean;
    snapTogether?: boolean;
  }>({
    active: false,
    primaryBoardId: "",
    startWorldX: 0,
    startWorldY: 0,
    origins: {},
    lastMoves: {},
    moved: false,
  });

  const cancelCanvasInteraction = useCallback(() => {
    knifeRef.current = { active: false, trail: [], hitIds: [] };
    panDragRef.current.active = false;
    boardDragRef.current.active = false;
    marqueeRef.current.active = false;
    setKnifeTrail(null);
    setKnifeHitWireIds(new Set());
    setMarqueeRect(null);
    setDragOffsets(null);
    setSpaceHeld(false);
  }, []);

  const activateTool = useCallback((mode: CanvasToolMode) => {
    cancelCanvasInteraction();
    setWiringFromRef(null);
    onExitDiagnostics?.();
    setToolMode(mode);
  }, [cancelCanvasInteraction, onExitDiagnostics]);

  // Toolbar diagnostic controls live outside the canvas. Cancel before the next
  // pointer event so a pending cut cannot survive switching to Meter or Trace.
  useLayoutEffect(() => {
    if (!diagnosticMode) return;
    cancelCanvasInteraction();
    setWiringFromRef(null);
    setToolMode("select");
  }, [diagnosticMode, cancelCanvasInteraction]);

  // A stroke belongs to the geometry it previewed. A concurrent circuit update
  // must never turn newly added or rerouted wires into unpreviewed deletions.
  useLayoutEffect(() => { cancelCanvasInteraction(); }, [computed, cancelCanvasInteraction]);

  useEffect(() => {
    const cancel = () => cancelCanvasInteraction();
    window.addEventListener("blur", cancel);
    window.addEventListener("pointercancel", cancel);
    const hidden = () => { if (document.hidden) cancel(); };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("blur", cancel);
      window.removeEventListener("pointercancel", cancel);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [cancelCanvasInteraction]);

  // Track window resizes so offscreen checks stay accurate
  useEffect(() => {
    const onResize = () => setViewportTick((t) => t + 1);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Cancel pin-to-pin wiring & clear multi-select on lens change
  useEffect(() => {
    if (lens !== "workbench") {
      cancelCanvasInteraction();
      setToolMode("pan");
      setWiringFromRef(null);
      setSelectedBoardIds(new Set());
      setMarqueeRect(null);
      setKnifeTrail(null);
      setKnifeHitWireIds(new Set());
    }
  }, [lens]);

  // Prune any deleted board IDs from selection automatically
  useEffect(() => {
    (maintainBoardSelection ?? setSelectedBoardIds)((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (computed.diagram.boardMap.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [computed.diagram.boardMap, maintainBoardSelection, setSelectedBoardIds]);

  const clearBoardSelection = useCallback(() => {
    setSelectedBoardIds((prev) => (prev.size === 0 ? prev : new Set()));
  }, []);

  const getViewportMetrics = useCallback(() => {
    const svg = svgRef.current;
    const rect = svg?.getBoundingClientRect();
    const visW = rect && rect.width > 0 ? rect.width : Math.max(800, computed.width);
    const visH = rect && rect.height > 0 ? rect.height : Math.max(600, computed.height);
    return {
      baseScale: 1,
      visMinX: 0,
      visMinY: 0,
      visMaxX: visW,
      visMaxY: visH,
      visW,
      visH,
    };
  }, [computed.height, computed.width]);

  const circuitBounds = useMemo(() => {
    if (computed.boards.length === 0) {
      return { minX: 0, minY: 0, maxX: computed.width, maxY: computed.height };
    }
    const bounds = getCanvasDrawingBounds(computed.boards, computed.wires, computed.diagram.canvasGroups);
    return { minX: bounds.x, minY: bounds.y, maxX: bounds.x + bounds.width, maxY: bounds.y + bounds.height };
  }, [computed.boards, computed.wires, computed.diagram.canvasGroups, computed.height, computed.width]);

  const fitToCircuit = useCallback(() => {
    const { visW, visH } = getViewportMetrics();
    const pad = 80;
    const boxW = Math.max(120, circuitBounds.maxX - circuitBounds.minX + pad * 2);
    const boxH = Math.max(120, circuitBounds.maxY - circuitBounds.minY + pad * 2);
    const nextZoom = Math.min(1.15, visW / boxW, visH / boxH);
    const cx = (circuitBounds.minX + circuitBounds.maxX) / 2;
    const cy = (circuitBounds.minY + circuitBounds.maxY) / 2;
    setZoom(nextZoom);
    setPan({
      x: visW / 2 - cx * nextZoom,
      y: visH / 2 - cy * nextZoom,
    });
  }, [circuitBounds, getViewportMetrics]);

  // Restore saved camera & reset transient canvas interactions when switching sheet tabs
  useEffect(() => {
    if (activeSheetIdRef.current === sheetId) return;
    activeSheetIdRef.current = sheetId;
    cancelCanvasInteraction();
    setToolMode("pan");
    setSelectedBoardIds(new Set());
    setWiringFromRef(null);
    setMarqueeRect(null);
    setKnifeTrail(null);
    setKnifeHitWireIds(new Set());

    const vp = savedViewportRef.current;
    if (vp) {
      initialFitSheetIdRef.current = sheetId;
      setZoom(vp.zoom);
      setPan(vp.pan);
    } else {
      initialFitSheetIdRef.current = null;
    }
  }, [sheetId]);

  // Fit new circuits and the first part added to an empty sheet, then preserve the camera.
  useEffect(() => {
    const hasBoards = computed.boards.length > 0;
    if (!hasBoards) emptySheetIdRef.current = sheetId;
    const firstPartAdded = hasBoards && emptySheetIdRef.current === sheetId;
    if (initialFitSheetIdRef.current === sheetId && !firstPartAdded) return;
    const raf = window.requestAnimationFrame(() => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        initialFitSheetIdRef.current = sheetId;
        if (hasBoards) emptySheetIdRef.current = null;
        fitToCircuit();
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [computed.boards.length, fitToCircuit, savedViewport, sheetId]);

  // Persist camera changes back to the active sheet tab
  useEffect(() => {
    if (activeSheetIdRef.current !== sheetId) return;
    if (initialFitSheetIdRef.current !== sheetId) return;
    onViewportChange({ zoom, pan });
  }, [onViewportChange, pan, sheetId, zoom]);

  const focusBoard = useCallback(
    (boardId: string) => {
      const target = computed.boards.find((b) => b.board.id === boardId);
      if (!target) return;
      const { visW, visH } = getViewportMetrics();
      const nextZoom = Number(Math.min(1.45, Math.max(zoom, 1.05)).toFixed(2));
      const cx = target.rect.x + target.rect.width / 2;
      const cy = target.rect.y + target.rect.height / 2;
      setZoom(nextZoom);
      setPan({
        x: visW / 2 - cx * nextZoom,
        y: visH / 2 - cy * nextZoom,
      });
    },
    [computed.boards, getViewportMetrics, zoom],
  );

  // Respond to external board focus requests (e.g., clicking a board in the Parts & Wires list)
  useEffect(() => {
    if (focusBoardRequest?.revealOnly) {
      const target = computed.boards.find(b => b.board.id === focusBoardRequest.boardId);
      if (!target) return;
      const { visW, visH } = getViewportMetrics();
      const { x, y, width, height } = target.rect;
      // Toolbar placement appends to the right. Pan only as far as necessary
      // to reveal the part, preserving the user's zoom and visible neighbors.
      const reveal = (start: number, size: number, offset: number, viewport: number) => {
        const min = 64 - start * zoom, max = viewport - 64 - (start + size) * zoom;
        return min > max ? (min + max) / 2 : Math.max(min, Math.min(max, offset));
      };
      setPan({ x: reveal(x, width, pan.x, visW), y: reveal(y, height, pan.y, visH) });
    } else if (focusBoardRequest?.boardId) {
      focusBoard(focusBoardRequest.boardId);
    }
  }, [focusBoardRequest?.seq]);

  const focusSelection = useCallback((trace?: { boardIds: Set<string>; wireIds: Set<string> }) => {
    const ids = trace?.boardIds ?? new Set(selectedGroupId ? selectedGroupBoardIds : selectedBoardIds);
    const boards = computed.boards.filter(board => ids.has(board.board.id));
    const wires = trace ? computed.wires.filter(w => trace.wireIds.has(w.wire.id)) : selectedWireId ? computed.wires.filter(wire => wire.wire.id === selectedWireId) : [];
    if (!boards.length && !wires.length) return;
    const groups = !trace && selectedGroupId ? (computed.diagram.canvasGroups ?? []).filter(group => group.id === selectedGroupId) : [];
    const bounds = getCanvasDrawingBounds(boards, wires, groups);
    const { visW, visH } = getViewportMetrics();
    const nextZoom = Math.min(1.45, visW / Math.max(160, bounds.width + 100), visH / Math.max(160, bounds.height + 100));
    setZoom(nextZoom);
    setPan({ x: visW / 2 - (bounds.x + bounds.width / 2) * nextZoom,
      y: visH / 2 - (bounds.y + bounds.height / 2) * nextZoom });
  }, [computed.boards, computed.wires, computed.diagram.canvasGroups, getViewportMetrics, selectedBoardIds, selectedGroupId, selectedGroupBoardIds, selectedWireId]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!shortcutEventAllowed(event)) return;
      const command = matchShortcut(event, lens === "workbench" ? "workbench" : "build");
      if (!command) return;
      if (command === "cancel") {
        // Build owns its own Escape chain and must never also clear canvas state.
        if (lens !== "workbench") return;
        if (knifeRef.current.active) cancelCanvasInteraction();
        else if (toolMode === "knife") setToolMode("select");
        else if (wiringFromRef) setWiringFromRef(null);
        else if (diagnosticMode === "trace") onExitDiagnostics?.();
        else if (selectedBoardIds.size || selectedGroupId || selectedWireId) {
          if (onClearConnections) onClearConnections();
          else setSelectedBoardIds(new Set());
        } else return;
        event.preventDefault();
        return;
      }
      // Opening another tool, menu, or view never commits a partially drawn cut.
      if (knifeRef.current.active) cancelCanvasInteraction();
      switch (command) {
        case "duplicate": case "copy": case "paste": case "cut": case "rotate": case "rotateBack":
          if (window.getSelection()?.toString() && (command === "copy" || command === "cut")) return;
          if (!onEditParts?.(command)) return;
          if (command !== "copy") activateTool("select");
          break;
        case "quickAdd": (onOpenQuickAdd ?? onOpenAddPart)(); break;
        case "catalog": onOpenAddPart(); break;
        case "temporaryPan": setSpaceHeld(true); break;
        case "selectAll": setSelectedBoardIds(new Set(computed.boards.map(board => board.board.id))); break;
        case "delete":
          if (selectedWireId) onBreakWire(selectedWireId);
          else if (selectedBoardIds.size) {
            const ids = [...selectedBoardIds];
            setSelectedBoardIds(new Set());
            onDeleteBoards(ids);
          } else return;
          break;
        case "select": activateTool("select"); break;
        case "pan": activateTool("pan"); break;
        case "knife": activateTool("knife"); break;
        case "power": if (!onToggleSimPower) return; onToggleSimPower(); break;
        case "probe":
          if (!onToggleProbeMode) return;
          cancelCanvasInteraction(); setWiringFromRef(null); setToolMode("select"); onToggleProbeMode(); break;
        case "trace":
          if (!onToggleTraceMode) return;
          cancelCanvasInteraction(); setWiringFromRef(null); setToolMode("select"); onToggleTraceMode(); break;
        case "group": if (selectedBoardIds.size < 2 || !onCreateGroup) return; onCreateGroup(); break;
        case "ungroup": if (!selectedGroupId || !onUngroup) return; onUngroup(); break;
        case "edit": if ((!selectedGroupId && selectedBoardIds.size !== 1 && !selectedWireId) || !onEditSelection) return; onEditSelection(); break;
        case "help": onToggleShortcuts(); break;
        case "fit": fitToCircuit(); break;
        case "focus": focusSelection(); break;
        default: return;
      }
      event.preventDefault();
    };
    const onKeyUp = (event: KeyboardEvent) => { if (event.code === "Space") setSpaceHeld(false); };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [computed.boards, fitToCircuit, focusSelection, lens, onBreakWire, onDeleteBoards,
    onOpenAddPart, onOpenQuickAdd, onEditParts, diagnosticMode, onExitDiagnostics, onCreateGroup, onUngroup, onEditSelection,
    onToggleProbeMode, onToggleShortcuts, onClearConnections, onToggleSimPower,
    onToggleTraceMode, selectedBoardIds, selectedGroupId, selectedWireId, setSelectedBoardIds,
    wiringFromRef, toolMode, cancelCanvasInteraction, activateTool]);

  // Detect when user has panned/zoomed into empty space and all boards are offscreen
  const isCircuitOffscreen = useMemo(() => {
    void viewportTick;
    if (computed.boards.length === 0) return false;
    const { visMinX, visMinY, visMaxX, visMaxY } = getViewportMetrics();
    let anyVisible = false;
    for (const pb of computed.boards) {
      const x1 = pb.rect.x * zoom + pan.x;
      const x2 = (pb.rect.x + pb.rect.width) * zoom + pan.x;
      const y1 = pb.rect.y * zoom + pan.y;
      const y2 = (pb.rect.y + pb.rect.height) * zoom + pan.y;
      const overlapX = Math.min(x2, visMaxX) - Math.max(x1, visMinX);
      const overlapY = Math.min(y2, visMaxY) - Math.max(y1, visMinY);
      if (overlapX > 20 && overlapY > 20) {
        anyVisible = true;
        break;
      }
    }
    return !anyVisible;
  }, [computed.boards, getViewportMetrics, pan.x, pan.y, viewportTick, zoom]);

  const clientToWorld = (clientX: number, clientY: number): Point => {
    const svg = svgRef.current;
    const g = worldGroupRef.current;
    if (!svg || !g) return { x: clientX, y: clientY };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = g.getScreenCTM();
    if (!ctm) return { x: clientX, y: clientY };
    const transformed = pt.matrixTransform(ctm.inverse());
    return { x: transformed.x, y: transformed.y };
  };

  const zoomAtPoint = useCallback((nextZoomRaw: number, anchorX: number, anchorY: number) => {
    setZoom((prevZoom) => {
      const nextZoom = Math.min(3, Math.max(0.01, Number(nextZoomRaw.toFixed(4))));
      if (nextZoom === prevZoom) return prevZoom;
      const ratio = nextZoom / prevZoom;
      setPan((prevPan) => ({
        x: anchorX - (anchorX - prevPan.x) * ratio,
        y: anchorY - (anchorY - prevPan.y) * ratio,
      }));
      return nextZoom;
    });
  }, []);

  const handleWheel = (e: WheelEvent) => {
    e.preventDefault();
    const rect = svgRef.current?.getBoundingClientRect();
    const mx = rect ? e.clientX - rect.left : 0;
    const my = rect ? e.clientY - rect.top : 0;
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    zoomAtPoint(zoom * factor, mx, my);
  };

  const handleCanvasPointerDown = (e: PointerEvent) => {
    if (boardDragRef.current.active) return;

    // Cutting requires the explicit K tool; modifiers never silently disconnect wires.
    if (e.button === 0 && toolMode === "knife" && !spaceHeld && lens === "workbench") {
      e.preventDefault();
      e.stopPropagation();
      try { svgRef.current?.setPointerCapture(e.pointerId); } catch { /* Synthetic events may have no active pointer. */ }
      const world = clientToWorld(e.clientX, e.clientY);
      knifeRef.current = { active: true, trail: [world], hitIds: [] };
      setKnifeTrail([world]);
      setKnifeHitWireIds(new Set());
      return;
    }

    // A right click opens context actions; dragging instead pans.
    const isRightPan = e.button === 2;
    const isMiddlePan = e.button === 1;
    const isSpacePan = e.button === 0 && spaceHeld;
    if (isMiddlePan) e.preventDefault();

    if (isRightPan || isMiddlePan || isSpacePan) {
      suppressContextMenuRef.current = false;
      const { baseScale } = getViewportMetrics();
      panDragRef.current = {
        active: true,
        button: e.button,
        startX: e.clientX,
        startY: e.clientY,
        origX: pan.x,
        origY: pan.y,
        baseScale: Math.max(0.1, baseScale),
        moved: false,
      };
      return;
    }

    if (e.button !== 0) return;

    // 3. Lasso mode or Shift/Ctrl+Drag selects parts; plain left-drag pans by default.
    const wantsMarquee =
      lens === "workbench" &&
      !wiringFromRef &&
      (toolMode === "select" || e.shiftKey || e.ctrlKey);

    if (wantsMarquee) {
      const world = clientToWorld(e.clientX, e.clientY);
      const additive = e.shiftKey || e.ctrlKey || e.metaKey;
      marqueeRef.current = {
        active: true,
        startWorldX: world.x,
        startWorldY: world.y,
        additive,
        baseSelection: additive ? new Set(selectedBoardIds) : new Set(),
        moved: false,
      };
      setMarqueeRect({ x: world.x, y: world.y, width: 0, height: 0 });
      return;
    }

    // 4. Fallback: Pan mode Left-Drag
    const { baseScale } = getViewportMetrics();
    panDragRef.current = {
      active: true,
      button: 0,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
      baseScale: Math.max(0.1, baseScale),
      moved: false,
    };
  };

  const handleCanvasPointerMove = (e: PointerEvent) => {
    if (wiringFromRef) {
      setCursorWorld(clientToWorld(e.clientX, e.clientY));
    }

    if (knifeRef.current.active) {
      const world = clientToWorld(e.clientX, e.clientY);
      const prev = knifeRef.current.trail[knifeRef.current.trail.length - 1];
      if (!prev || Math.hypot(world.x - prev.x, world.y - prev.y) >= 4) {
        const nextTrail = [...knifeRef.current.trail, world];
        knifeRef.current.trail = nextTrail;
        const hits = findWiresCrossedByPolyline(computed.wires, nextTrail);
        knifeRef.current.hitIds = hits;
        setKnifeTrail(nextTrail);
        setKnifeHitWireIds(new Set(hits));
      }
      return;
    }

    if (marqueeRef.current.active) {
      const world = clientToWorld(e.clientX, e.clientY);
      const x = Math.min(marqueeRef.current.startWorldX, world.x);
      const y = Math.min(marqueeRef.current.startWorldY, world.y);
      const width = Math.abs(world.x - marqueeRef.current.startWorldX);
      const height = Math.abs(world.y - marqueeRef.current.startWorldY);
      if (width > 4 || height > 4) marqueeRef.current.moved = true;
      const box: Rect = { x, y, width, height };
      setMarqueeRect(box);

      const nextSel = new Set(marqueeRef.current.baseSelection);
      for (const pb of computed.boards) {
        if (rectsIntersect(box, pb.rect)) {
          nextSel.add(pb.board.id);
        }
      }
      setSelectedBoardIds(nextSel);
      return;
    }

    if (boardDragRef.current.active) {
      const world = clientToWorld(e.clientX, e.clientY);
      const dx = world.x - boardDragRef.current.startWorldX;
      const dy = world.y - boardDragRef.current.startWorldY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) boardDragRef.current.moved = true;
      const moves: Record<string, Point> = {};
      const offsets: Record<string, Point> = {};
      for (const [id, orig] of Object.entries(boardDragRef.current.origins)) {
        const snappedX = boardDragRef.current.snapTogether ? orig.x + Math.round(dx / 10) * 10 : Math.round((orig.x + dx) / 10) * 10;
        const snappedY = boardDragRef.current.snapTogether ? orig.y + Math.round(dy / 10) * 10 : Math.round((orig.y + dy) / 10) * 10;
        moves[id] = { x: snappedX, y: snappedY };
        offsets[id] = { x: snappedX - orig.x, y: snappedY - orig.y };
      }
      boardDragRef.current.lastMoves = moves;
      setDragOffsets(offsets);
      return;
    }

    if (!panDragRef.current.active) return;
    const dxPx = e.clientX - panDragRef.current.startX;
    const dyPx = e.clientY - panDragRef.current.startY;
    if (Math.abs(dxPx) > 4 || Math.abs(dyPx) > 4) {
      panDragRef.current.moved = true;
      if (panDragRef.current.button === 2) {
        suppressContextMenuRef.current = true;
      }
    }
    const scale = panDragRef.current.baseScale;
    setPan({
      x: panDragRef.current.origX + dxPx / scale,
      y: panDragRef.current.origY + dyPx / scale,
    });
  };

  const handleCanvasPointerUp = (event?: PointerEvent) => {
    if (knifeRef.current.active && event && event.button !== 0) return;
    if (knifeRef.current.active) {
      const hits = event
        ? findWiresCrossedByPolyline(computed.wires, [...knifeRef.current.trail, clientToWorld(event.clientX, event.clientY)])
        : knifeRef.current.hitIds;
      knifeRef.current = { active: false, trail: [], hitIds: [] };
      setKnifeTrail(null);
      setKnifeHitWireIds(new Set());
      if (hits.length > 0) {
        onBreakWires(hits);
      }
    }
    if (marqueeRef.current.active) {
      marqueeRef.current.active = false;
      setMarqueeRect(null);
    }
    if (boardDragRef.current.active) {
      const { moved, lastMoves } = boardDragRef.current;
      boardDragRef.current.active = false;
      setDragOffsets(null);
      if (moved && Object.keys(lastMoves).length > 0) {
        onMoveBoards(lastMoves, true);
      }
    }
    panDragRef.current.active = false;
  };

  const startBoardDrag = (boardId: string, rect: { x: number; y: number }, e: PointerEvent) => {
    if (e.button !== 0 || wiringFromRef || spaceHeld || toolMode === "knife") return;
    if (lens !== "workbench") return;
    e.stopPropagation();

    const isToggleModifier = e.shiftKey || e.ctrlKey || e.metaKey;
    let activeSelection = new Set(selectedGroupId ? [] : selectedBoardIds);

    if (isToggleModifier) {
      if (activeSelection.has(boardId)) {
        activeSelection.delete(boardId);
      } else {
        activeSelection.add(boardId);
      }
      setSelectedBoardIds(activeSelection);
      return;
    }

    if (!activeSelection.has(boardId)) {
      activeSelection = new Set([boardId]);
      setSelectedBoardIds(activeSelection);
      onSelectSingleBoard?.(boardId);
    } else if (activeSelection.size === 1) {
      onSelectSingleBoard?.(boardId);
    }

    if (effectiveDragLocked) return;

    const world = clientToWorld(e.clientX, e.clientY);
    const origins: Record<string, Point> = {};
    for (const id of activeSelection) {
      const pb = computed.boards.find((b) => b.board.id === id);
      if (pb) {
        origins[id] = { x: pb.rect.x, y: pb.rect.y };
      }
    }
    if (!origins[boardId]) {
      origins[boardId] = { x: rect.x, y: rect.y };
    }

    boardDragRef.current = {
      active: true,
      primaryBoardId: boardId,
      startWorldX: world.x,
      startWorldY: world.y,
      origins,
      lastMoves: { ...origins },
      moved: false,
    };
  };

  const startGroupDrag = (ids: string[], e: PointerEvent) => {
    if (e.button !== 0 || lens !== "workbench" || wiringFromRef || spaceHeld || toolMode === "knife") return;
    e.stopPropagation();
    const members = computed.boards.filter(board => ids.includes(board.board.id));
    if (effectiveDragLocked || !members.length) return;
    const world = clientToWorld(e.clientX, e.clientY);
    const origins = Object.fromEntries(members.map(board => [board.board.id, { x: board.rect.x, y: board.rect.y }]));
    boardDragRef.current = { active: true, primaryBoardId: members[0]!.board.id,
      startWorldX: world.x, startWorldY: world.y, origins, lastMoves: { ...origins }, moved: false, snapTogether: true };
  };

  const alignSelectedBoards = useCallback(
    (axis: "left" | "top") => {
      if (selectedBoardIds.size < 2) return;
      const targets = computed.boards.filter((b) => selectedBoardIds.has(b.board.id));
      if (targets.length < 2) return;
      const moves: Record<string, Point> = {};
      if (axis === "left") {
        const minX = Math.min(...targets.map((b) => b.rect.x));
        for (const b of targets) moves[b.board.id] = { x: minX, y: b.rect.y };
      } else {
        const minY = Math.min(...targets.map((b) => b.rect.y));
        for (const b of targets) moves[b.board.id] = { x: b.rect.x, y: minY };
      }
      onMoveBoards(moves, true);
    },
    [computed.boards, onMoveBoards, selectedBoardIds],
  );

  const consumeSuppressContextMenu = () => {
    if (suppressContextMenuRef.current) {
      suppressContextMenuRef.current = false;
      return true;
    }
    return false;
  };

  const zoomIn = () => {
    const { visW, visH } = getViewportMetrics();
    zoomAtPoint(zoom + 0.15, visW / 2, visH / 2);
  };
  const zoomOut = () => {
    const { visW, visH } = getViewportMetrics();
    zoomAtPoint(zoom - 0.15, visW / 2, visH / 2);
  };
  const wasDragged = () =>
    panDragRef.current.moved || boardDragRef.current.moved || marqueeRef.current.moved || Boolean(knifeTrail);

  return {
    zoom,
    pan,
    toolMode,
    setToolMode,
    activateTool,
    spaceHeld,
    selectedBoardIds,
    setSelectedBoardIds,
    dragOffsets,
    clearBoardSelection,
    marqueeRect,
    knifeTrail,
    knifeHitWireIds,
    alignSelectedBoards,
    consumeSuppressContextMenu,
    isCircuitOffscreen,
    wiringFromRef,
    setWiringFromRef,
    cursorWorld,
    setCursorWorld,
    svgRef,
    worldGroupRef,
    handleWheel,
    handleCanvasPointerDown,
    handleCanvasPointerMove,
    handleCanvasPointerUp,
    handleCanvasPointerCancel: cancelCanvasInteraction,
    cancelCanvasInteraction,
    startBoardDrag,
    startGroupDrag,
    zoomIn,
    zoomOut,
    fitToCircuit,
    focusBoard,
    focusSelection,
    clientToWorld,
    wasDragged,
  };
}
