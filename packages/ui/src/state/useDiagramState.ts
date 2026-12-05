import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import type {
  BoardKind,
  Arrangement,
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
  arrangeBoards,
  addPinToBoardInSpec,
  addWireToSpec,
  computeDiagram,
  evaluateProposedWire,
  flipBoardPinsInSpec,
  canSwapComponentPolarity,
  canFlipBoardPins,
  swapComponentPolarityInSpec,
  normalizeWiringSpec,
  removeBoardFromSpec,
  removeBoardsFromSpec,
  removePinFromSpec,
  removeWireFromSpec,
  removeWiresFromSpec,
  reorderPinInSpec,
  runSafetyChecks,
  updateBenchMeta,
  updateBoardInSpec,
  updatePinInSpec,
  updateWireInSpec,
} from "@jumperbench/core";
import { createJumperBenchBridge } from "../bridge/createBridge.js";
import type { JumperBenchBridge, PersistedDiagramState, SyncStatus } from "../bridge/types.js";
import {
  MAX_TAB_HISTORY,
  createBlankBenchTab,
  createSheetTabId,
  duplicateBenchTab,
  loadPersistedWorkspace,
  savePersistedWorkspace,
} from "./benchTabs.js";
import type { BenchTabRecord, BenchViewport } from "./benchTabs.js";
import { useBenchLenses } from "./useBenchLenses.js";
import { useUserLibrary } from "./useUserLibrary.js";

export type { BenchLens } from "./useBenchLenses.js";
export type { BenchTabRecord, BenchViewport } from "./benchTabs.js";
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

interface WorkspaceState {
  tabs: BenchTabRecord[];
  activeTabId: string;
}

export function useDiagramState() {
  const bridgeRef = useRef<JumperBenchBridge | null>(null);
  if (!bridgeRef.current) bridgeRef.current = createJumperBenchBridge();
  const bridge = bridgeRef.current;

  const [workspace, setWorkspace] = useState<WorkspaceState>(() => {
    const saved = loadPersistedWorkspace();
    return saved ? { tabs: saved.tabs, activeTabId: saved.activeTabId } : { tabs: [], activeTabId: "" };
  });

  const [theme, setThemeState] = useState<ThemeMode>(() => readSavedTheme() ?? "dark");
  const [palette, setPaletteState] = useState<UiPalette>(() => readSavedPalette());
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
  const [sidebarTab, setSidebarTab] = useState<"primary" | "bom">("primary");
  const [selectedBoardIds, setSelectedBoardIds] = useState<Set<string>>(() => new Set());
  const [safetyExpanded, setSafetyExpanded] = useState<boolean>(true);
  const [layoutLocked, setLayoutLocked] = useState<boolean>(false);
  const [allowUnsafeWiring, setAllowUnsafeWiring] = useState<boolean>(false);

  const [caps, setCaps] = useState({
    canSendMessage: bridge.canSendMessage,
    canUpdateContext: bridge.canUpdateContext,
  });
  const [toast, setToast] = useState<string | null>(null);
  const [syncStatuses, setSyncStatuses] = useState<Record<string, SyncStatus>>({});
  const [connectionStatus, setConnectionStatus] = useState<SyncStatus>({ state: bridge.mode === "standalone" ? "saved" : "saving" });
  const [savedCircuitCount, setSavedCircuitCount] = useState<number | undefined>();

  const activeSheet: BenchTabRecord | null = useMemo(() => {
    if (workspace.tabs.length === 0) return null;
    return (
      workspace.tabs.find((t) => t.id === workspace.activeTabId) ??
      workspace.tabs[0] ??
      null
    );
  }, [workspace]);

  const spec = activeSheet?.spec ?? null;
  const parseError = activeSheet?.parseError ?? null;
  const activeTab = activeSheet?.filterTab ?? "All";
  const colorOverrides = activeSheet?.colorOverrides ?? {};
  const boardPositions = activeSheet?.boardPositions ?? {};
  const wiredKeys = useMemo(
    () => new Set<string>(activeSheet?.wiredKeys ?? []),
    [activeSheet?.wiredKeys],
  );
  const activeDiagramId = activeSheet?.sourceDiagramId ?? activeSheet?.spec.id ?? "";
  const localStatus = syncStatuses[activeDiagramId];
  const syncStatus = localStatus?.state === "conflict" || localStatus?.state === "deleted" ? localStatus
    : connectionStatus.state === "disconnected" ? connectionStatus : localStatus ?? connectionStatus;
  const sharedHistory = bridge.mode !== "standalone" && activeSheet?.revision !== undefined;
  const canUndo = sharedHistory ? !!activeSheet?.canUndoShared && syncStatus.state === "saved" : (activeSheet?.past.length ?? 0) > 0;
  const canRedo = sharedHistory ? !!activeSheet?.canRedoShared && syncStatus.state === "saved" : (activeSheet?.future.length ?? 0) > 0;

  // Keep latest workspace in a ref for clean beforeunload persistence
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;

  // Persist workspace to localStorage whenever tabs or activeTabId change (debounced lightly for smooth pan/zoom)
  useEffect(() => {
    if (workspace.tabs.length === 0) return;
    const timer = window.setTimeout(() => {
      savePersistedWorkspace(workspace.activeTabId, workspace.tabs);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [workspace]);

  useEffect(() => {
    const flush = () => {
      const curr = workspaceRef.current;
      if (curr.tabs.length > 0) {
        savePersistedWorkspace(curr.activeTabId, curr.tabs);
      }
    };
    window.addEventListener("beforeunload", flush);
    return () => window.removeEventListener("beforeunload", flush);
  }, []);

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

  const clearTransientSelection = useCallback(() => {
    setHoveredTab(null);
    setHoveredWireId(null);
    setSelectedWireId(null);
    setSelectedBoardIds(new Set());
    setColorPickerWireId(null);
    setEditingBoardId(null);
    setEditingPinRef(null);
  }, []);

  // Sync a single sheet's desk state back to the host bridge (MCP / Live Server / legacy localStorage)
  const syncSheetToBridge = useCallback(
    (sheet: BenchTabRecord) => {
      let diagramId = sheet.sourceDiagramId;
      if (!diagramId) {
        try {
          diagramId = normalizeWiringSpec(sheet.spec).id;
        } catch {
          diagramId = sheet.spec.id ?? null;
        }
      }
      if (!diagramId) return;

      const payload: PersistedDiagramState = {
        wiredKeys: [...sheet.wiredKeys],
        colorOverrides: sheet.colorOverrides,
        boardPositions:
          Object.keys(sheet.boardPositions).length > 0 ? sheet.boardPositions : undefined,
        specOverride:
          (!sheet.originalSpec || JSON.stringify(sheet.spec) !== JSON.stringify(sheet.originalSpec))
            ? sheet.spec
            : undefined,
      };
      void bridge.saveState(diagramId, payload).catch(() => {
        setSyncStatuses((prev) => ({ ...prev, [diagramId]: { diagramId, state: "disconnected", message: "Save failed. Keep this view open and export your draft." } }));
      });
    },
    [bridge],
  );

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
      onSavedCount: setSavedCircuitCount,
      onSyncStatus: (status) => {
        if (status.diagramId) {
          setSyncStatuses((prev) => ({ ...prev, [status.diagramId!]: status }));
          if (status.state === "saved") setConnectionStatus({ state: "saved" });
        }
        else setConnectionStatus(status);
      },
      onDiagram: ({ spec: incomingSpec, savedState, userLibrary, revision, canUndo: undoShared, canRedo: redoShared, undoLabel, activate }) => {
        library.hydrateLibrary(userLibrary);

        let baseId: string;
        let parseErr: string | null = null;
        try {
          baseId = normalizeWiringSpec(incomingSpec).id;
        } catch (err) {
          baseId = incomingSpec.id ?? "invalid-diagram";
          parseErr = err instanceof Error ? err.message : String(err);
        }

        const local = bridge.loadLocalState(baseId);
        const effectiveSpec = revision !== undefined ? incomingSpec : savedState?.specOverride ?? local?.specOverride ?? incomingSpec;

        let effectiveTabs: string[] = ["All"];
        if (!parseErr) {
          try {
            effectiveTabs = normalizeWiringSpec(effectiveSpec).tabs;
          } catch (err) {
            parseErr = err instanceof Error ? err.message : String(err);
          }
        }

        const mergedWiredKeys = revision !== undefined && savedState ? savedState.wiredKeys : Array.from(
          new Set<string>([
            ...(local?.wiredKeys ?? []),
            ...(savedState?.wiredKeys ?? []),
          ]),
        );
        const mergedColors = {
          ...((revision === undefined || !savedState) ? local?.colorOverrides ?? {} : {}),
          ...(savedState?.colorOverrides ?? {}),
        };
        const mergedPositions = {
          ...((revision === undefined || !savedState) ? local?.boardPositions ?? {} : {}),
          ...(savedState?.boardPositions ?? {}),
        };

        setWorkspace((prev) => {
          const existingIdx = prev.tabs.findIndex((t) => t.sourceDiagramId === baseId || t.spec.id === baseId);

          if (existingIdx >= 0) {
            const existing = prev.tabs[existingIdx]!;
            const sameOriginal =
              existing.originalSpec !== null &&
              JSON.stringify(existing.originalSpec) === JSON.stringify(incomingSpec);

            // On standalone reload with the same base spec and no new server savedState,
            // keep the user's restored localStorage workspace & active tab untouched.
            if (sameOriginal && bridge.mode === "standalone" && !savedState) {
              return prev;
            }

            // If MCP/Live-server sent a fresh or updated diagram for this tab, update it in place.
            const nextSpec =
              revision === undefined && sameOriginal && !savedState?.specOverride ? existing.spec : effectiveSpec;
            const nextWired = revision === undefined && sameOriginal
              ? Array.from(new Set([...existing.wiredKeys, ...(savedState?.wiredKeys ?? [])]))
              : mergedWiredKeys;
            const nextColors = revision === undefined && sameOriginal
              ? { ...existing.colorOverrides, ...(savedState?.colorOverrides ?? {}) }
              : mergedColors;
            const nextPositions = revision === undefined && sameOriginal
              ? { ...existing.boardPositions, ...(savedState?.boardPositions ?? {}) }
              : mergedPositions;

            const updated: BenchTabRecord = {
              ...existing,
              sourceDiagramId: baseId,
              revision,
              canUndoShared: undoShared,
              canRedoShared: redoShared,
              undoLabel,
              originalSpec: incomingSpec,
              spec: nextSpec,
              parseError: parseErr,
              wiredKeys: nextWired,
              colorOverrides: nextColors,
              boardPositions: nextPositions,
              filterTab: effectiveTabs.includes(existing.filterTab)
                ? existing.filterTab
                : "All",
              viewport: revision !== undefined || sameOriginal ? existing.viewport : null,
              past: sameOriginal ? existing.past : [],
              future: sameOriginal ? existing.future : [],
            };

            const nextTabs = [...prev.tabs];
            nextTabs[existingIdx] = updated;
            return {
              tabs: nextTabs,
              activeTabId: activate === false ? prev.activeTabId : updated.id,
            };
          }

          // No matching tab yet: open in a new tab without wiping user scratch tabs!
          const newTab: BenchTabRecord = {
            revision,
            canUndoShared: undoShared,
            canRedoShared: redoShared,
            undoLabel,
            id: createSheetTabId(),
            sourceDiagramId: baseId,
            originalSpec: incomingSpec,
            spec: effectiveSpec,
            parseError: parseErr,
            wiredKeys: mergedWiredKeys,
            colorOverrides: mergedColors,
            boardPositions: mergedPositions,
            viewport: null,
            filterTab: "All",
            past: [],
            future: [],
          };

          return {
            tabs: [...prev.tabs, newTab],
            activeTabId: activate === false && prev.activeTabId ? prev.activeTabId : newTab.id,
          };
        });
      },
    });
    return () => bridge.stop?.();
  }, [bridge, library.hydrateLibrary]);

  useEffect(() => {
    bridge.watchDiagrams?.(workspace.tabs.map((tab) => ({ diagramId: tab.sourceDiagramId ?? tab.spec.id ?? tab.id, revision: tab.revision })));
  }, [bridge, workspace.tabs]);

  useEffect(() => {
    if (!caps.canUpdateContext || !activeDiagramId) return;
    const timer = window.setTimeout(() => {
      void bridge.syncContextToAi(JSON.stringify({ app: "JumperBench", diagramId: activeDiagramId,
        revision: activeSheet?.revision, title: activeSheet?.spec.title,
        selectedBoardIds: [...selectedBoardIds].slice(0, 8), sync: syncStatus.state,
        instruction: "Read this diagram at its latest revision before editing. Keep edits in the existing canvas." }));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [bridge, caps.canUpdateContext, activeDiagramId, activeSheet?.revision, activeSheet?.spec.title, selectedBoardIds, syncStatus.state]);

  const normalizedAndIssues = useMemo(() => {
    if (!spec) return null;
    try {
      const normalized = normalizeWiringSpec(spec);
      const issues = runSafetyChecks(normalized);
      return { normalized, issues };
    } catch {
      return null;
    }
  }, [spec]);

  const computed: ComputedDiagram | null = useMemo(() => {
    if (!normalizedAndIssues) return null;
    try {
      return computeDiagram(normalizedAndIssues.normalized, {
        boardPositionOverrides: boardPositions,
        precomputedIssues: normalizedAndIssues.issues,
      });
    } catch {
      return null;
    }
  }, [normalizedAndIssues, boardPositions]);

  // Helper to update the currently active sheet atomically
  const updateActiveSheet = useCallback(
    (
      updater: (sheet: BenchTabRecord) => BenchTabRecord | null,
      options?: { syncBridge?: boolean },
    ) => {
      setWorkspace((prev) => {
        const idx = prev.tabs.findIndex((t) => t.id === prev.activeTabId);
        if (idx < 0) return prev;
        const curr = prev.tabs[idx]!;
        const next = updater(curr);
        if (!next || next === curr) return prev;
        const nextTabs = [...prev.tabs];
        nextTabs[idx] = next;
        if (options?.syncBridge) {
          syncSheetToBridge(next);
        }
        return { ...prev, tabs: nextTabs };
      });
    },
    [syncSheetToBridge],
  );

  const setActiveTab = useCallback(
    (updater: string | ((prev: string) => string)) => {
      updateActiveSheet((sheet) => {
        const nextFilter =
          typeof updater === "function" ? updater(sheet.filterTab) : updater;
        if (nextFilter === sheet.filterTab) return null;
        return { ...sheet, filterTab: nextFilter };
      });
    },
    [updateActiveSheet],
  );

  const setActiveViewport = useCallback(
    (viewport: BenchViewport) => {
      updateActiveSheet((sheet) => {
        if (
          sheet.viewport &&
          Math.abs(sheet.viewport.zoom - viewport.zoom) < 1e-4 &&
          Math.abs(sheet.viewport.pan.x - viewport.pan.x) < 0.25 &&
          Math.abs(sheet.viewport.pan.y - viewport.pan.y) < 0.25
        ) {
          return null;
        }
        return {
          ...sheet,
          viewport: { zoom: viewport.zoom, pan: { x: viewport.pan.x, y: viewport.pan.y } },
        };
      });
    },
    [updateActiveSheet],
  );

  const commitSpec = useCallback(
    (
      updater: (curr: WiringSpecInput) => WiringSpecInput,
      options?: { positions?: Record<string, Point>; toastMsg?: string },
    ) => {
      let errorMsg: string | null = null;
      let committed = false;

      updateActiveSheet(
        (sheet) => {
          const nextSpec = updater(sheet.spec);
          if (nextSpec === sheet.spec) return null;
          try {
            const normalized = normalizeWiringSpec(nextSpec);
            committed = true;
            return {
              ...sheet,
              spec: nextSpec,
              parseError: null,
              past: [...sheet.past.slice(-(MAX_TAB_HISTORY - 1)), sheet.spec],
              future: [],
              boardPositions: options?.positions ?? sheet.boardPositions,
              filterTab: normalized.tabs.includes(sheet.filterTab)
                ? sheet.filterTab
                : "All",
            };
          } catch (err) {
            errorMsg = err instanceof Error ? err.message : "Could not apply edit";
            return null;
          }
        },
        { syncBridge: true },
      );

      if (errorMsg) {
        showToast(errorMsg);
      } else if (committed && options?.toastMsg) {
        showToast(options.toastMsg);
      }
    },
    [showToast, updateActiveSheet],
  );

  const undo = useCallback(() => {
    if (sharedHistory && bridge.changeHistory) { void bridge.changeHistory(activeDiagramId, "undo"); return; }
    let didUndo = false;
    updateActiveSheet(
      (sheet) => {
        if (sheet.past.length === 0) return null;
        const previous = sheet.past[sheet.past.length - 1]!;
        didUndo = true;
        return {
          ...sheet,
          spec: previous,
          parseError: null,
          past: sheet.past.slice(0, -1),
          future: [sheet.spec, ...sheet.future.slice(0, MAX_TAB_HISTORY - 1)],
        };
      },
      { syncBridge: true },
    );
    if (didUndo) showToast("Undid last change");
  }, [showToast, updateActiveSheet, sharedHistory, bridge, activeDiagramId]);

  const redo = useCallback(() => {
    if (sharedHistory && bridge.changeHistory) { void bridge.changeHistory(activeDiagramId, "redo"); return; }
    let didRedo = false;
    updateActiveSheet(
      (sheet) => {
        if (sheet.future.length === 0) return null;
        const next = sheet.future[0]!;
        didRedo = true;
        return {
          ...sheet,
          spec: next,
          parseError: null,
          past: [...sheet.past.slice(-(MAX_TAB_HISTORY - 1)), sheet.spec],
          future: sheet.future.slice(1),
        };
      },
      { syncBridge: true },
    );
    if (didRedo) showToast("Redid change");
  }, [showToast, updateActiveSheet, sharedHistory, bridge, activeDiagramId]);

  // Global Ctrl+Z / Ctrl+Y keyboard shortcuts (scoped to active sheet tab)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [redo, undo]);

  // Sheet tab actions
  const selectSheetTab = useCallback(
    (tabId: string) => {
      setWorkspace((prev) => {
        if (prev.activeTabId === tabId) return prev;
        if (!prev.tabs.some((t) => t.id === tabId)) return prev;
        return { ...prev, activeTabId: tabId };
      });
      clearTransientSelection();
    },
    [clearTransientSelection],
  );

  const createBlankTab = useCallback(() => {
    let createdTitle = "Bench";
    setWorkspace((prev) => {
      const newTab = createBlankBenchTab(prev.tabs.map((t) => t.spec.title));
      createdTitle = newTab.spec.title;
      syncSheetToBridge(newTab);
      return {
        tabs: [...prev.tabs, newTab],
        activeTabId: newTab.id,
      };
    });
    clearTransientSelection();
    showToast(`Created "${createdTitle}"`);
  }, [clearTransientSelection, showToast, syncSheetToBridge]);

  const renameSheetTab = useCallback(
    (tabId: string, rawTitle: string) => {
      const trimmed = rawTitle.trim();
      if (!trimmed) return;
      setWorkspace((prev) => {
        const idx = prev.tabs.findIndex((t) => t.id === tabId);
        if (idx < 0) return prev;
        const curr = prev.tabs[idx]!;
        if (curr.spec.title === trimmed) return prev;
        const nextSpec = updateBenchMeta(curr.spec, { title: trimmed });
        const updated: BenchTabRecord = {
          ...curr,
          spec: nextSpec,
          past: [...curr.past.slice(-(MAX_TAB_HISTORY - 1)), curr.spec],
          future: [],
        };
        const nextTabs = [...prev.tabs];
        nextTabs[idx] = updated;
        syncSheetToBridge(updated);
        return { ...prev, tabs: nextTabs };
      });
    },
    [syncSheetToBridge],
  );

  const duplicateSheetTab = useCallback(
    (tabId: string) => {
      let dupTitle = "";
      setWorkspace((prev) => {
        const idx = prev.tabs.findIndex((t) => t.id === tabId);
        if (idx < 0) return prev;
        const source = prev.tabs[idx]!;
        const copy = duplicateBenchTab(
          source,
          prev.tabs.map((t) => t.spec.title),
        );
        dupTitle = copy.spec.title;
        syncSheetToBridge(copy);
        const nextTabs = [...prev.tabs];
        nextTabs.splice(idx + 1, 0, copy);
        return {
          tabs: nextTabs,
          activeTabId: copy.id,
        };
      });
      clearTransientSelection();
      if (dupTitle) showToast(`Duplicated as "${dupTitle}"`);
    },
    [clearTransientSelection, showToast, syncSheetToBridge],
  );

  const closeSheetTab = useCallback(
    (tabId: string) => {
      let closed = false;
      setWorkspace((prev) => {
        if (prev.tabs.length <= 1) return prev;
        const idx = prev.tabs.findIndex((t) => t.id === tabId);
        if (idx < 0) return prev;
        closed = true;
        const nextTabs = prev.tabs.filter((t) => t.id !== tabId);
        const nextActiveId =
          prev.activeTabId === tabId
            ? nextTabs[Math.min(idx, nextTabs.length - 1)]!.id
            : prev.activeTabId;
        return {
          tabs: nextTabs,
          activeTabId: nextActiveId,
        };
      });
      if (closed) {
        clearTransientSelection();
      } else {
        showToast("At least 1 bench tab must remain open");
      }
    },
    [clearTransientSelection, showToast],
  );

  const toggleWireChecked = useCallback(
    (stableKey: string) => {
      updateActiveSheet(
        (sheet) => {
          const next = new Set(sheet.wiredKeys);
          if (next.has(stableKey)) next.delete(stableKey);
          else next.add(stableKey);
          return { ...sheet, wiredKeys: Array.from(next) };
        },
        { syncBridge: true },
      );
    },
    [updateActiveSheet],
  );

  const setWireColorOverride = useCallback(
    (stableKey: string, colorValue: string | null) => {
      updateActiveSheet(
        (sheet) => {
          const next = { ...sheet.colorOverrides };
          if (!colorValue) delete next[stableKey];
          else next[stableKey] = colorValue;
          return { ...sheet, colorOverrides: next };
        },
        { syncBridge: true },
      );
    },
    [updateActiveSheet],
  );

  const clearChecklist = useCallback(() => {
    updateActiveSheet((sheet) => ({ ...sheet, wiredKeys: [] }), { syncBridge: true });
  }, [updateActiveSheet]);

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
          x: Math.round(preferredPos.x / 10) * 10,
          y: Math.round(preferredPos.y / 10) * 10,
        };
      } else if (computed && computed.boards.length > 0) {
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
        props?: Record<string, string | number | boolean>;
        polarized?: boolean;
        color?: string;
      },
      options?: { silent?: boolean },
    ) => {
      commitSpec((s) => updateBoardInSpec(s, boardId, patch), {
        toastMsg: options?.silent ? undefined : "Updated part",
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
      const nextPositions = { ...boardPositions };
      for (const id of boardIds) delete nextPositions[id];
      setEditingBoardId(null);
      setSelectedWireId(null);
      commitSpec((s) => removeBoardsFromSpec(s, boardIds), {
        positions: nextPositions,
        toastMsg:
          boardIds.length === 1
            ? "Removed 1 part"
            : `Removed ${boardIds.length} parts (Ctrl+Z to undo)`,
      });
    },
    [boardPositions, commitSpec, spec],
  );

  const flipBoard = useCallback(
    (boardId: string) => {
      const board = computed?.diagram.boardMap.get(boardId);
      const polarity = board && canSwapComponentPolarity(board);
      if (!board || (!polarity && !canFlipBoardPins(board))) return;
      commitSpec((s) => polarity ? swapComponentPolarityInSpec(s, boardId) : flipBoardPinsInSpec(s, boardId), {
        toastMsg: polarity ? "Swapped polarity orientation" : "Flipped left & right pins",
      });
    },
    [commitSpec, computed],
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
        x: Math.round(pos.x / 10) * 10,
        y: Math.round(pos.y / 10) * 10,
      };
      updateActiveSheet(
        (sheet) => ({
          ...sheet,
          boardPositions: { ...sheet.boardPositions, [boardId]: snapped },
        }),
        { syncBridge: persistNow },
      );
    },
    [updateActiveSheet],
  );

  const moveBoards = useCallback(
    (moves: Record<string, Point>, persistNow = true) => {
      updateActiveSheet(
        (sheet) => {
          const next = { ...sheet.boardPositions };
          for (const [id, pos] of Object.entries(moves)) {
            next[id] = {
              x: Math.round(pos.x / 10) * 10,
              y: Math.round(pos.y / 10) * 10,
            };
          }
          return { ...sheet, boardPositions: next };
        },
        { syncBridge: persistNow },
      );
    },
    [updateActiveSheet],
  );

  const resetLayout = useCallback((mode: Arrangement = "auto") => {
    if (!computed) return;
    const positions = mode === "auto" ? {} : arrangeBoards(computed.boards, mode);
    updateActiveSheet((sheet) => ({ ...sheet, boardPositions: positions, viewport: null }), { syncBridge: true });
    showToast(mode === "auto" ? "Reset boards to connected auto-layout" : `Arranged parts in a ${mode}`);
  }, [computed, showToast, updateActiveSheet]);

  const importSpecJson = useCallback(
    (rawJson: string) => {
      try {
        const parsed = JSON.parse(rawJson) as WiringSpecInput;
        normalizeWiringSpec(parsed);
        // Import into a new shared identity; never replace a server circuit by matching a file ID.
        parsed.id = `import-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

        setWorkspace((prev) => {
          const activeIdx = prev.tabs.findIndex((t) => t.id === prev.activeTabId);
          const active = activeIdx >= 0 ? (prev.tabs[activeIdx] ?? null) : null;
          const isBlankActive =
            active !== null &&
            active.spec.boards.length === 0 &&
            (active.spec.wires?.length ?? 0) === 0;

          if (isBlankActive && active) {
            const updated: BenchTabRecord = {
              ...active,
              sourceDiagramId: null,
              originalSpec: null,
              revision: undefined,
              spec: parsed,
              parseError: null,
              boardPositions: {},
              wiredKeys: [],
              colorOverrides: {},
              viewport: null,
              filterTab: "All",
              past: [...active.past.slice(-(MAX_TAB_HISTORY - 1)), active.spec],
              future: [],
            };
            const nextTabs = [...prev.tabs];
            nextTabs[activeIdx] = updated;
            syncSheetToBridge(updated);
            return { ...prev, tabs: nextTabs };
          }

          const newTab: BenchTabRecord = {
            id: createSheetTabId(),
            sourceDiagramId: null,
            originalSpec: null,
            spec: parsed,
            parseError: null,
            wiredKeys: [],
            colorOverrides: {},
            boardPositions: {},
            viewport: null,
            filterTab: "All",
            past: [],
            future: [],
          };
          syncSheetToBridge(newTab);
          return {
            tabs: [...prev.tabs, newTab],
            activeTabId: newTab.id,
          };
        });

        clearTransientSelection();
        showToast(`Imported "${parsed.title}"`);
        return true;
      } catch (err) {
        showToast(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
        return false;
      }
    },
    [clearTransientSelection, showToast, syncSheetToBridge],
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

  const clearSelection = useCallback(() => {
    setSelectedWireId(null);
    setSelectedBoardIds(new Set());
  }, []);
  const resetTabToAll = useCallback(() => setActiveTab("All"), [setActiveTab]);
  const handleEnterBuild = useCallback(() => {
    setSidebarTab("primary");
    setChecklistOpen(true);
  }, []);

  const lenses = useBenchLenses({
    computed,
    wiredKeys,
    toggleWireChecked,
    onClearSelection: clearSelection,
    onResetTabToAll: resetTabToAll,
    onEnterBuild: handleEnterBuild,
    showToast,
  });

  // Reset Build/Trace modes cleanly when switching sheet tabs
  const prevSheetIdRef = useRef<string>(workspace.activeTabId);
  useEffect(() => {
    if (prevSheetIdRef.current !== workspace.activeTabId) {
      prevSheetIdRef.current = workspace.activeTabId;
      lenses.exitTraceMode();
      if (lenses.lens !== "workbench") {
        lenses.setLens("workbench");
      }
    }
  }, [lenses, workspace.activeTabId]);

  return {
    bridge,
    savedCircuitCount,
    setSavedCircuitCount,
    busySavedDiagramIds: workspace.tabs.filter((tab) => {
      const status = syncStatuses[tab.sourceDiagramId ?? tab.spec.id ?? ""];
      return connectionStatus.state === "disconnected" || (status && status.state !== "saved" && status.state !== "deleted");
    }).map((tab) => tab.sourceDiagramId ?? tab.spec.id ?? ""),
    removeDeletedCircuitTabs: (diagramId: string) => {
      setWorkspace((prev) => {
        const tabs = prev.tabs.filter((tab) => (tab.sourceDiagramId ?? tab.spec.id) !== diagramId);
        // A local blank view is not automatically saved just because another circuit was deleted.
        if (!tabs.length) tabs.push(createBlankBenchTab([]));
        return { tabs, activeTabId: tabs.some((tab) => tab.id === prev.activeTabId) ? prev.activeTabId : tabs[0]!.id };
      });
      clearTransientSelection();
    },
    syncStatus,
    sharedHistory,
    activeRevision: activeSheet?.revision,
    undoLabel: activeSheet?.undoLabel,
    keepConflictDraft: () => {
      const sheet = workspaceRef.current.tabs.find((tab) => tab.id === workspaceRef.current.activeTabId);
      if (!sheet || !activeDiagramId) return;
      const recovered = duplicateBenchTab(sheet, workspaceRef.current.tabs.map((tab) => tab.spec.title));
      recovered.spec.title = `${sheet.spec.title} (Recovered draft)`;
      setWorkspace((prev) => ({ ...prev, tabs: [...prev.tabs, recovered] }));
      syncSheetToBridge(recovered);
      bridge.resolveConflict?.(activeDiagramId);
      if (syncStatus.state === "deleted") setWorkspace((prev) => ({ tabs: prev.tabs.filter((tab) => tab.id !== sheet.id), activeTabId: recovered.id }));
      showToast(syncStatus.state === "deleted" ? "Saved your local canvas as a new circuit" : "Kept your draft in a separate tab and loaded the shared circuit");
    },
    sheetTabs: workspace.tabs,
    activeSheetId: activeSheet?.id ?? "",
    activeViewport: activeSheet?.viewport ?? null,
    setActiveViewport,
    selectSheetTab,
    createBlankTab,
    renameSheetTab,
    duplicateSheetTab,
    closeSheetTab,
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
    selectedBoardIds,
    setSelectedBoardIds,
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
