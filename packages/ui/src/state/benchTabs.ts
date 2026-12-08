import type { Point, WiringSpecInput } from "@jumperbench/core";

export const MAX_TAB_HISTORY = 40;
const WORKSPACE_STORAGE_KEY = "jumperbench_workspace_v1";

export interface BenchViewport {
  zoom: number;
  pan: Point;
}

export type BenchHistoryEntry = Pick<BenchTabRecord, "spec" | "boardPositions">;
export function captureBenchHistory(sheet: BenchHistoryEntry): BenchHistoryEntry {
  return { spec: sheet.spec, boardPositions: sheet.boardPositions };
}

export interface BenchTabRecord {
  revision?: number;
  canUndoShared?: boolean;
  canRedoShared?: boolean;
  undoLabel?: string;
  id: string;
  /** Original diagram id from MCP / Live Server / standalone for matching incoming updates */
  sourceDiagramId: string | null;
  /** Original incoming spec (used to compute specOverride for single-diagram bridge sync) */
  originalSpec: WiringSpecInput | null;
  /** Active circuit spec — spec.title is the single source of truth for tab & TopBar title */
  spec: WiringSpecInput;
  parseError: string | null;
  wiredKeys: string[];
  colorOverrides: Record<string, string>;
  boardPositions: Record<string, Point>;
  /** Saved camera viewport; null triggers auto-fit on first mount */
  viewport: BenchViewport | null;
  filterTab: string;
  /** In-memory undo/redo stacks (excluded from localStorage) */
  past: BenchHistoryEntry[];
  future: BenchHistoryEntry[];
}

interface PersistedBenchTab {
  revision?: number;
  id: string;
  sourceDiagramId: string | null;
  originalSpec: WiringSpecInput | null;
  spec: WiringSpecInput;
  wiredKeys: string[];
  colorOverrides: Record<string, string>;
  boardPositions: Record<string, Point>;
  viewport: BenchViewport | null;
  filterTab: string;
}

interface PersistedWorkspace {
  version: 1;
  activeTabId: string;
  tabs: PersistedBenchTab[];
}

export function createSheetTabId(): string {
  return `sheet_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function cloneWiringSpec(spec: WiringSpecInput): WiringSpecInput {
  return JSON.parse(JSON.stringify(spec)) as WiringSpecInput;
}

export function nextBlankBenchTitle(existingTitles: readonly string[]): string {
  const taken = new Set(existingTitles.map((t) => t.trim().toLowerCase()));
  let n = 1;
  while (taken.has(`bench ${n}`)) n++;
  return `Bench ${n}`;
}

export function createBlankBenchSpec(existingTitles: readonly string[]): WiringSpecInput {
  const title = nextBlankBenchTitle(existingTitles);
  return {
    version: "1.0",
    id: `bench-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    boards: [],
    wires: [],
  };
}

export function createBlankBenchTab(existingTitles: readonly string[]): BenchTabRecord {
  const spec = createBlankBenchSpec(existingTitles);
  return {
    id: createSheetTabId(),
    sourceDiagramId: null,
    originalSpec: null,
    spec,
    parseError: null,
    wiredKeys: [],
    colorOverrides: {},
    boardPositions: {},
    viewport: null,
    filterTab: "All",
    past: [],
    future: [],
  };
}

export function duplicateBenchTab(
  source: BenchTabRecord,
  existingTitles: readonly string[],
): BenchTabRecord {
  const baseTitle = source.spec.title.replace(/\s+\(Copy(?:\s+\d+)?\)$/i, "").trim() || "Bench";
  const taken = new Set(existingTitles.map((t) => t.trim().toLowerCase()));
  let copyTitle = `${baseTitle} (Copy)`;
  let n = 2;
  while (taken.has(copyTitle.toLowerCase())) {
    copyTitle = `${baseTitle} (Copy ${n})`;
    n++;
  }

  const clonedSpec = cloneWiringSpec(source.spec);
  clonedSpec.title = copyTitle;
  clonedSpec.id = `bench-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const clonedPositions: Record<string, Point> = {};
  for (const [k, pt] of Object.entries(source.boardPositions)) {
    clonedPositions[k] = { x: pt.x, y: pt.y };
  }

  return {
    id: createSheetTabId(),
    sourceDiagramId: null,
    originalSpec: null,
    spec: clonedSpec,
    parseError: null,
    wiredKeys: [...source.wiredKeys],
    colorOverrides: { ...source.colorOverrides },
    boardPositions: clonedPositions,
    viewport: source.viewport
      ? { zoom: source.viewport.zoom, pan: { ...source.viewport.pan } }
      : null,
    filterTab: source.filterTab,
    past: [],
    future: [],
  };
}

function isValidPoint(val: unknown): val is Point {
  return (
    Boolean(val) &&
    typeof val === "object" &&
    typeof (val as Point).x === "number" &&
    Number.isFinite((val as Point).x) &&
    typeof (val as Point).y === "number" &&
    Number.isFinite((val as Point).y)
  );
}

function isValidViewport(val: unknown): val is BenchViewport {
  if (!val || typeof val !== "object") return false;
  const v = val as BenchViewport;
  return (
    typeof v.zoom === "number" &&
    Number.isFinite(v.zoom) &&
    v.zoom > 0 &&
    isValidPoint(v.pan)
  );
}

export function loadPersistedWorkspace(): {
  activeTabId: string;
  tabs: BenchTabRecord[];
} | null {
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspace>;
    if (parsed.version !== 1 || !Array.isArray(parsed.tabs) || parsed.tabs.length === 0) {
      return null;
    }

    const tabs: BenchTabRecord[] = [];
    for (const item of parsed.tabs) {
      if (!item || typeof item !== "object" || !item.spec || typeof item.spec.title !== "string") {
        continue;
      }
      const boardPositions: Record<string, Point> = {};
      if (item.boardPositions && typeof item.boardPositions === "object") {
        for (const [k, pt] of Object.entries(item.boardPositions)) {
          if (isValidPoint(pt)) boardPositions[k] = { x: pt.x, y: pt.y };
        }
      }

      tabs.push({
        revision: item.revision,
        id: typeof item.id === "string" && item.id ? item.id : createSheetTabId(),
        sourceDiagramId: typeof item.sourceDiagramId === "string" ? item.sourceDiagramId : null,
        originalSpec:
          item.originalSpec && typeof item.originalSpec === "object" ? item.originalSpec : null,
        spec: item.spec,
        parseError: null,
        wiredKeys: Array.isArray(item.wiredKeys)
          ? item.wiredKeys.filter((k): k is string => typeof k === "string")
          : [],
        colorOverrides:
          item.colorOverrides && typeof item.colorOverrides === "object"
            ? { ...item.colorOverrides }
            : {},
        boardPositions,
        viewport: isValidViewport(item.viewport)
          ? { zoom: item.viewport.zoom, pan: { ...item.viewport.pan } }
          : null,
        filterTab: typeof item.filterTab === "string" && item.filterTab ? item.filterTab : "All",
        past: [],
        future: [],
      });
    }

    if (tabs.length === 0) return null;
    const activeTabId =
      typeof parsed.activeTabId === "string" && tabs.some((t) => t.id === parsed.activeTabId)
        ? parsed.activeTabId
        : tabs[0]!.id;

    return { activeTabId, tabs };
  } catch {
    return null;
  }
}

export function savePersistedWorkspace(
  activeTabId: string,
  tabs: readonly BenchTabRecord[],
): void {
  if (tabs.length === 0) return;
  try {
    const payload: PersistedWorkspace = {
      version: 1,
      activeTabId,
      tabs: tabs.map((t) => ({
        revision: t.revision,
        id: t.id,
        sourceDiagramId: t.sourceDiagramId,
        originalSpec: t.originalSpec,
        spec: t.spec,
        wiredKeys: t.wiredKeys,
        colorOverrides: t.colorOverrides,
        boardPositions: t.boardPositions,
        viewport: t.viewport,
        filterTab: t.filterTab,
      })),
    };
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or sandboxed iframe restrictions
  }
}
