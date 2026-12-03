import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import type {
  BoardKind,
  BoardSizeMode,
  BoardSpec,
  BoardVisual,
  ComputedDiagram,
  PinRole,
  PinSide,
  Point,
  ThemeMode,
  WiringSpecInput,
} from "@jumperbench/core";
import {
  addBoardToSpec,
  addPinToBoardInSpec,
  addWireToSpec,
  computeDiagram,
  evaluateProposedWire,
  flipBoardPinsInSpec,
  normalizeWiringSpec,
  removeBoardFromSpec,
  removeBoardsFromSpec,
  removePinFromSpec,
  removeWireFromSpec,
  removeWiresFromSpec,
  reorderPinInSpec,
  updateBenchMeta,
  updateBoardInSpec,
  updatePinInSpec,
  updateWireInSpec,
} from "@jumperbench/core";
import { createJumperBenchBridge } from "../bridge/createBridge.js";
import type { PersistedDiagramState } from "../bridge/types.js";
import { useBenchLenses } from "./useBenchLenses.js";
import { useCircuitHistory } from "./useCircuitHistory.js";
import { useUserLibrary } from "./useUserLibrary.js";

export type { BenchLens } from "./useBenchLenses.js";
export type UiPalette = "eda" | "mono" | "warm";

const THEME_STORAGE_KEY = "jumperbench_theme_v1";
const PALETTE_STORAGE_KEY = "jumperbench_palette_v1";

function readSavedTheme(): ThemeMode | null {
  try {
    const val = window.localStorage.getItem(THEME_STORAGE_KEY);
    return val === "light" || val === "dark" ? val : null;
  } catch {
    return null;
  }
}

function readSavedPalette(): UiPalette {
  try {
    const val = window.localStorage.getItem(PALETTE_STORAGE_KEY);
    return val === "eda" || val === "mono" || val === "warm" ? val : "eda";
  } catch {
    return "eda";
  }
}

export function useDiagramState() {
  const bridgeRef = useRef(createJumperBenchBridge());
  const bridge = bridgeRef.current;

  const [baseDiagramId, setBaseDiagramId] = useState<string | null>(null);
  const [originalSpec, setOriginalSpec] = useState<WiringSpecInput | null>(null);

  const [theme, setThemeState] = useState<ThemeMode>(() => readSavedTheme() ?? "dark");
  const [palette, setPaletteState] = useState<UiPalette>(() => readSavedPalette());
  const [activeTab, setActiveTab] = useState<string>("All");
  const [hoveredTab, setHoveredTab] = useState<string | null>(null);
  const [hoveredWireId, setHoveredWireId] = useState<string | null>(null);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [colorPickerWireId, setColorPickerWireId] = useState<string | null>(null);
  const [editingBoardId, setEditingBoardId] = useState<string | null>(null);
  const [editingPinRef, setEditingPinRef] = useState<{
    boardId: string;
    pinId: string;
  } | null>(null);
  const [addPartOpen, setAddPartOpen] = useState<boolean>(false);

  const [checklistOpen, setChecklistOpen] = useState<boolean>(true);
  const [sidebarTab, setSidebarTab] = useState<"checklist" | "bom">("checklist");
  const [safetyExpanded, setSafetyExpanded] = useState<boolean>(true);
  const [layoutLocked, setLayoutLocked] = useState<boolean>(false);
  const [allowUnsafeWiring, setAllowUnsafeWiring] = useState<boolean>(false);

  const [wiredKeys, setWiredKeys] = useState<Set<string>>(() => new Set());
  const [colorOverrides, setColorOverrides] = useState<Record<string, string>>({});
  const [boardPositions, setBoardPositions] = useState<Record<string, Point>>({});

  const [caps, setCaps] = useState({
    canSendMessage: bridge.canSendMessage,
    canUpdateContext: bridge.canUpdateContext,
  });
  const [toast, setToast] = useState<string | null>(null);

  const setTheme = useCallback(
    (updater: ThemeMode | ((prev: ThemeMode) => ThemeMode)) => {
      setThemeState((prev) => {
        const next = typeof updater === "function" ? updater(prev) : updater;
        try {
          window.localStorage.setItem(THEME_STORAGE_KEY, next);
        } catch {
          // Ignore storage errors in sandboxed iframes
        }
        return next;
      });
    },
    [],
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const library = useUserLibrary(bridge, showToast);

  // Ref holds the latest persist callback so useCircuitHistory doesn't depend on computed
  const persistRef = useRef<
    (params: {
      wired?: Set<string>;
      colors?: Record<string, string>;
      positions?: Record<string, Point>;
      nextSpec?: WiringSpecInput | null;
    }) => void
  >(() => {});

  const history = useCircuitHistory({
    onCommitted: ({ nextSpec, tabs, positions, toastMsg }) => {
      setActiveTab((prev) => (tabs.includes(prev) ? prev : "All"));
      if (positions) setBoardPositions(positions);
      persistRef.current({ nextSpec, positions });
      if (toastMsg) showToast(toastMsg);
    },
    onUndoRedo: (nextSpec, toastMsg) => {
      persistRef.current({ nextSpec });
      showToast(toastMsg);
    },
    onError: showToast,
  });

  const { spec, parseError, canUndo, canRedo, resetHistory, commitSpec, undo, redo } = history;

  const setPalette = useCallback((next: UiPalette) => {
    setPaletteState(next);
    try {
      window.localStorage.setItem(PALETTE_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Sync theme & palette attributes to document root
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.setAttribute("data-palette", palette);
  }, [palette, theme]);

  // Connect to host bridge on mount
  useEffect(() => {
    void bridge.start({
      onTheme: (nextTheme) => {
        if (bridge.mode === "mcp-app") {
          setThemeState(nextTheme);
        } else if (!readSavedTheme()) {
          setThemeState(nextTheme);
        }
      },
      onCapabilitiesChange: (nextCaps) => setCaps(nextCaps),
      onDiagram: ({ spec: incomingSpec, savedState, userLibrary }) => {
        library.hydrateLibrary(userLibrary);
        setOriginalSpec(incomingSpec);
        try {
          const baseNormalized = normalizeWiringSpec(incomingSpec);
          setBaseDiagramId(baseNormalized.id);

          const local = bridge.loadLocalState(baseNormalized.id);
          const effectiveSpec =
            savedState?.specOverride ?? local?.specOverride ?? incomingSpec;

          const effectiveNormalized = normalizeWiringSpec(effectiveSpec);
          resetHistory(effectiveSpec, null);

          setWiredKeys(
            new Set<string>([
              ...(local?.wiredKeys ?? []),
              ...(savedState?.wiredKeys ?? []),
            ]),
          );
          setColorOverrides({
            ...(local?.colorOverrides ?? {}),
            ...(savedState?.colorOverrides ?? {}),
          });
          setBoardPositions({
            ...(local?.boardPositions ?? {}),
            ...(savedState?.boardPositions ?? {}),
          });
          setActiveTab((prev) =>
            effectiveNormalized.tabs.includes(prev) ? prev : "All",
          );
        } catch (err) {
          resetHistory(
            incomingSpec,
            err instanceof Error ? err.message : String(err),
          );
        }
      },
    });
  }, [bridge, library.hydrateLibrary, resetHistory]);

  const computed: ComputedDiagram | null = useMemo(() => {
    if (!spec) return null;
    try {
      const normalized = normalizeWiringSpec(spec);
      return computeDiagram(normalized, { boardPositionOverrides: boardPositions });
    } catch {
      return null;
    }
  }, [spec, boardPositions]);

  const persistAll = useCallback(
    (params: {
      wired?: Set<string>;
      colors?: Record<string, string>;
      positions?: Record<string, Point>;
      nextSpec?: WiringSpecInput | null;
    }) => {
      const id = baseDiagramId ?? computed?.diagram.id;
      if (!id) return;
      const nextWired = params.wired ?? wiredKeys;
      const nextColors = params.colors ?? colorOverrides;
      const nextPositions = params.positions ?? boardPositions;
      const nextSpecVal = params.nextSpec !== undefined ? params.nextSpec : spec;

      const payload: PersistedDiagramState = {
        wiredKeys: Array.from(nextWired),
        colorOverrides: nextColors,
        boardPositions:
          Object.keys(nextPositions).length > 0 ? nextPositions : undefined,
        specOverride:
          nextSpecVal &&
          originalSpec &&
          JSON.stringify(nextSpecVal) !== JSON.stringify(originalSpec)
            ? nextSpecVal
            : undefined,
      };
      void bridge.saveState(id, payload);
    },
    [baseDiagramId, boardPositions, bridge, colorOverrides, computed, originalSpec, spec, wiredKeys],
  );
  persistRef.current = persistAll;

  const toggleWireChecked = useCallback(
    (stableKey: string) => {
      setWiredKeys((prev) => {
        const next = new Set(prev);
        if (next.has(stableKey)) next.delete(stableKey);
        else next.add(stableKey);
        persistAll({ wired: next });
        return next;
      });
    },
    [persistAll],
  );

  const setWireColorOverride = useCallback(
    (stableKey: string, colorValue: string | null) => {
      setColorOverrides((prev) => {
        const next = { ...prev };
        if (!colorValue) delete next[stableKey];
        else next[stableKey] = colorValue;
        persistAll({ colors: next });
        return next;
      });
    },
    [persistAll],
  );

  const clearChecklist = useCallback(() => {
    const empty = new Set<string>();
    setWiredKeys(empty);
    persistAll({ wired: empty });
  }, [persistAll]);

  // Bench editing actions
  const editBenchTitle = useCallback(
    (title: string, description?: string) => {
      commitSpec((s) => updateBenchMeta(s, { title, description }), {
        toastMsg: "Updated bench title",
      });
    },
    [commitSpec],
  );

  const addPart = useCallback(
    (board: Omit<BoardSpec, "id"> & { id?: string }, preferredPos?: Point) => {
      if (!spec) return;
      const { spec: nextSpec, boardId } = addBoardToSpec(spec, board);
      const nextPositions = { ...boardPositions };
      if (preferredPos) {
        nextPositions[boardId] = {
          x: Math.max(40, Math.round(preferredPos.x / 10) * 10),
          y: Math.max(40, Math.round(preferredPos.y / 10) * 10),
        };
      } else if (computed) {
        let maxX = 80;
        let minY = 80;
        for (const pb of computed.boards) {
          maxX = Math.max(maxX, pb.rect.x + pb.rect.width);
          minY = Math.min(minY, pb.rect.y);
        }
        nextPositions[boardId] = {
          x: Math.round((maxX + 90) / 10) * 10,
          y: Math.round(minY / 10) * 10,
        };
      }
      commitSpec(() => nextSpec, {
        positions: nextPositions,
        toastMsg: `Added "${board.name ?? board.kind ?? "Part"}"`,
      });
    },
    [boardPositions, commitSpec, computed, spec],
  );

  const editBoard = useCallback(
    (
      boardId: string,
      patch: {
        name?: string;
        subtitle?: string;
        kind?: BoardKind;
        visual?: BoardVisual;
        sizeMode?: BoardSizeMode;
        width?: number;
        height?: number;
        voltage?: string;
        value?: string;
        polarized?: boolean;
        color?: string;
      },
    ) => {
      commitSpec((s) => updateBoardInSpec(s, boardId, patch), {
        toastMsg: "Updated part",
      });
    },
    [commitSpec],
  );

  const deleteBoard = useCallback(
    (boardId: string) => {
      const nextPositions = { ...boardPositions };
      delete nextPositions[boardId];
      setEditingBoardId(null);
      setSelectedWireId(null);
      commitSpec((s) => removeBoardFromSpec(s, boardId), {
        positions: nextPositions,
        toastMsg: "Removed part and attached wires",
      });
    },
    [boardPositions, commitSpec],
  );

  const deleteBoards = useCallback(
    (boardIds: readonly string[]) => {
      if (!spec || boardIds.length === 0) return;
      const removable =
        boardIds.length >= spec.boards.length ? boardIds.slice(0, spec.boards.length - 1) : boardIds;
      if (removable.length === 0) {
        showToast("Bench must keep at least 1 part");
        return;
      }
      const nextPositions = { ...boardPositions };
      for (const id of removable) delete nextPositions[id];
      setEditingBoardId(null);
      setSelectedWireId(null);
      commitSpec((s) => removeBoardsFromSpec(s, removable), {
        positions: nextPositions,
        toastMsg:
          removable.length === 1
            ? "Removed 1 part"
            : `Removed ${removable.length} parts (Ctrl+Z to undo)`,
      });
    },
    [boardPositions, commitSpec, showToast, spec],
  );

  const flipBoard = useCallback(
    (boardId: string) => {
      commitSpec((s) => flipBoardPinsInSpec(s, boardId), {
        toastMsg: "Flipped left & right pins",
      });
    },
    [commitSpec],
  );

  const addPin = useCallback(
    (
      boardId: string,
      side: PinSide,
      pin: { label: string; role?: PinRole; voltage?: string; row?: string; unused?: boolean; note?: string },
    ) => {
      commitSpec((s) => addPinToBoardInSpec(s, boardId, side, pin), {
        toastMsg: `Added pin "${pin.label}"`,
      });
    },
    [commitSpec],
  );

  const editPin = useCallback(
    (
      boardId: string,
      pinId: string,
      patch: {
        label?: string;
        role?: PinRole;
        voltage?: string;
        row?: string;
        unused?: boolean;
        note?: string;
        side?: PinSide;
      },
    ) => {
      commitSpec((s) => updatePinInSpec(s, boardId, pinId, patch), {
        toastMsg: "Updated pin",
      });
    },
    [commitSpec],
  );

  const deletePin = useCallback(
    (boardId: string, pinId: string) => {
      setEditingPinRef(null);
      commitSpec((s) => removePinFromSpec(s, boardId, pinId), {
        toastMsg: "Removed pin",
      });
    },
    [commitSpec],
  );

  const reorderPin = useCallback(
    (boardId: string, pinId: string, targetSide: PinSide, targetIndex?: number) => {
      commitSpec((s) => reorderPinInSpec(s, boardId, pinId, targetSide, targetIndex), {
        toastMsg: `Moved pin to ${targetSide} edge`,
      });
    },
    [commitSpec],
  );

  const connectPins = useCallback(
    (fromRef: string, toRef: string): boolean => {
      if (!spec || !computed) return false;
      const verdict = evaluateProposedWire(computed.diagram, fromRef, toRef);
      if (verdict.status === "block") {
        const isStructural =
          verdict.ruleId === "self-pin" || verdict.ruleId === "duplicate-wire";
        if (isStructural || !allowUnsafeWiring) {
          showToast(
            verdict.title
              ? `Blocked: ${verdict.title}${verdict.message ? ` — ${verdict.message}` : ""}`
              : "Connection blocked by safety guardrails",
          );
          return false;
        }
      }
      const result = addWireToSpec(spec, { from: fromRef, to: toRef });
      if (!result.added) {
        showToast(
          fromRef === toRef
            ? "Pick a different pin to connect"
            : "Wire already exists between those pins",
        );
        return false;
      }
      commitSpec(() => result.spec, {
        toastMsg:
          verdict.status === "warn" || verdict.status === "block"
            ? `Connected with warning: ${verdict.title}`
            : `Connected ${fromRef} → ${toRef}`,
      });
      return true;
    },
    [allowUnsafeWiring, commitSpec, computed, showToast, spec],
  );

  const breakWire = useCallback(
    (wireId: string) => {
      setSelectedWireId((curr) => (curr === wireId ? null : curr));
      setColorPickerWireId((curr) => (curr === wireId ? null : curr));
      commitSpec((s) => removeWireFromSpec(s, wireId), {
        toastMsg: "Disconnected wire (Ctrl+Z to undo)",
      });
    },
    [commitSpec],
  );

  const breakWires = useCallback(
    (wireIds: readonly string[]) => {
      if (wireIds.length === 0) return;
      const drop = new Set(wireIds);
      setSelectedWireId((curr) => (curr && drop.has(curr) ? null : curr));
      setColorPickerWireId((curr) => (curr && drop.has(curr) ? null : curr));
      commitSpec((s) => removeWiresFromSpec(s, wireIds), {
        toastMsg:
          wireIds.length === 1
            ? "Sliced 1 wire (Ctrl+Z to undo)"
            : `Sliced ${wireIds.length} wires (Ctrl+Z to undo)`,
      });
    },
    [commitSpec],
  );

  const editWireNote = useCallback(
    (wireId: string, note: string) => {
      commitSpec((s) => updateWireInSpec(s, wireId, { note }));
    },
    [commitSpec],
  );

  const moveBoard = useCallback(
    (boardId: string, pos: Point, persistNow = true) => {
      const snapped = {
        x: Math.max(40, Math.round(pos.x / 10) * 10),
        y: Math.max(40, Math.round(pos.y / 10) * 10),
      };
      setBoardPositions((prev) => {
        const next = { ...prev, [boardId]: snapped };
        if (persistNow) persistAll({ positions: next });
        return next;
      });
    },
    [persistAll],
  );

  const moveBoards = useCallback(
    (moves: Record<string, Point>, persistNow = true) => {
      setBoardPositions((prev) => {
        const next = { ...prev };
        for (const [id, pos] of Object.entries(moves)) {
          next[id] = {
            x: Math.max(40, Math.round(pos.x / 10) * 10),
            y: Math.max(40, Math.round(pos.y / 10) * 10),
          };
        }
        if (persistNow) persistAll({ positions: next });
        return next;
      });
    },
    [persistAll],
  );

  const resetLayout = useCallback(() => {
    setBoardPositions({});
    persistAll({ positions: {} });
    showToast("Reset boards to auto-layout");
  }, [persistAll, showToast]);

  const importSpecJson = useCallback(
    (rawJson: string) => {
      try {
        const parsed = JSON.parse(rawJson) as WiringSpecInput;
        normalizeWiringSpec(parsed);
        setBoardPositions({});
        commitSpec(() => parsed, {
          positions: {},
          toastMsg: `Imported "${parsed.title}"`,
        });
        return true;
      } catch (err) {
        showToast(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
        return false;
      }
    },
    [commitSpec, showToast],
  );

  const computeTabWireIds = useCallback(
    (tab: string) => {
      if (!computed) return new Set<string>();
      const set = new Set<string>();
      for (const rw of computed.wires) {
        if (tab === "All") {
          set.add(rw.wire.id);
        } else if (tab === "Power First") {
          if (rw.wire.isPower) set.add(rw.wire.id);
        } else if (
          rw.wire.groups.some((g) => g.toLowerCase() === tab.toLowerCase())
        ) {
          set.add(rw.wire.id);
        }
      }
      return set;
    },
    [computed],
  );

  // Checklist follows locked activeTab; canvas smoothly previews hoveredTab on hover without clicking!
  const visibleWireIds = useMemo(
    () => computeTabWireIds(activeTab),
    [activeTab, computeTabWireIds],
  );
  const canvasActiveTab = hoveredTab ?? activeTab;
  const canvasVisibleWireIds = useMemo(
    () => computeTabWireIds(canvasActiveTab),
    [canvasActiveTab, computeTabWireIds],
  );

  const clearSelection = useCallback(() => setSelectedWireId(null), []);
  const resetTabToAll = useCallback(() => setActiveTab("All"), []);

  const lenses = useBenchLenses({
    computed,
    wiredKeys,
    toggleWireChecked,
    onClearSelection: clearSelection,
    onResetTabToAll: resetTabToAll,
    showToast,
  });

  return {
    bridge,
    spec,
    computed,
    parseError,
    theme,
    setTheme,
    palette,
    setPalette,
    ...lenses,
    activeTab,
    setActiveTab,
    hoveredTab,
    setHoveredTab,
    canvasActiveTab,
    canvasVisibleWireIds,
    hoveredWireId,
    setHoveredWireId,
    selectedWireId,
    setSelectedWireId,
    colorPickerWireId,
    setColorPickerWireId,
    editingBoardId,
    setEditingBoardId,
    editingPinRef,
    setEditingPinRef,
    addPartOpen,
    setAddPartOpen,
    checklistOpen,
    setChecklistOpen,
    sidebarTab,
    setSidebarTab,
    safetyExpanded,
    setSafetyExpanded,
    layoutLocked,
    setLayoutLocked,
    allowUnsafeWiring,
    setAllowUnsafeWiring,
    hasCustomLayout: Object.keys(boardPositions).length > 0,
    wiredKeys,
    toggleWireChecked,
    clearChecklist,
    colorOverrides,
    setWireColorOverride,
    visibleWireIds,
    canUndo,
    canRedo,
    undo,
    redo,
    editBenchTitle,
    addPart,
    editBoard,
    flipBoard,
    deleteBoard,
    deleteBoards,
    addPin,
    editPin,
    deletePin,
    reorderPin,
    connectPins,
    breakWire,
    breakWires,
    editWireNote,
    moveBoard,
    moveBoards,
    resetLayout,
    importSpecJson,
    caps,
    toast,
    showToast,
    userLibrary: library.userLibrary,
    saveBoardSpecToLibrary: library.saveBoardSpecToLibrary,
    saveNormalizedBoardToLibrary: library.saveNormalizedBoardToLibrary,
    deleteLibraryItem: library.deleteLibraryItem,
    importLibraryJson: library.importLibraryJson,
  };
}
