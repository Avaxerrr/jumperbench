import { createSharedBridge } from "./sharedBridge.js";
import type { ThemeMode, WiringSpecInput } from "@jumperbench/core";
import type {
  PersistedDiagramState,
  SavedLibraryItem,
  JumperBenchBridge,
} from "./types.js";

declare global {
  interface Window {
    __JUMPERBENCH_SPEC__?: WiringSpecInput;
    __JUMPERBENCH_SAVED_STATE__?: PersistedDiagramState;
    __JUMPERBENCH_LIVE_SERVER__?: boolean;
  }
}

const STORAGE_PREFIX = "jumperbench_state_v1:";
const LIBRARY_STORAGE_KEY = "jumperbench_user_library_v1";

function readLocalLibrary(): SavedLibraryItem[] {
  try {
    const raw = window.localStorage.getItem(LIBRARY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedLibraryItem[]) : [];
  } catch {
    return [];
  }
}

function writeLocalLibrary(items: SavedLibraryItem[]): void {
  try {
    window.localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota or sandboxed iframe restrictions
  }
}

function readLocalStorage(diagramId: string): PersistedDiagramState | null {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${diagramId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedDiagramState>;
    return {
      wiredKeys: Array.isArray(parsed.wiredKeys) ? parsed.wiredKeys : [],
      colorOverrides:
        parsed.colorOverrides && typeof parsed.colorOverrides === "object"
          ? parsed.colorOverrides
          : {},
      boardPositions:
        parsed.boardPositions && typeof parsed.boardPositions === "object"
          ? parsed.boardPositions
          : undefined,
      specOverride:
        parsed.specOverride && typeof parsed.specOverride === "object"
          ? parsed.specOverride
          : undefined,
    };
  } catch {
    return null;
  }
}

function writeLocalStorage(diagramId: string, state: PersistedDiagramState): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${diagramId}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota or sandboxed opaque-origin security errors
  }
}

/**
 * Automatically selects the appropriate host bridge:
 * 1. Live local web viewer (when served by `jumperbench serve`)
 * 2. Standalone HTML file (when `window.__JUMPERBENCH_SPEC__` is injected)
 * 3. Native MCP Apps iframe bridge (`@modelcontextprotocol/ext-apps`)
 */
export function createJumperBenchBridge(): JumperBenchBridge {
  if (typeof window !== "undefined" && window.__JUMPERBENCH_LIVE_SERVER__) {
    return createLiveServerBridge();
  }
  if (typeof window !== "undefined" && window.__JUMPERBENCH_SPEC__) {
    return createStandaloneBridge(window.__JUMPERBENCH_SPEC__, window.__JUMPERBENCH_SAVED_STATE__);
  }
  const inIframe = typeof window !== "undefined" && window.parent !== window;
  if (inIframe) {
    return createMcpAppBridge();
  }
  return createStandaloneBridge({ version: "1.0", id: "standalone-bench", title: "Bench 1", boards: [], wires: [] });
}

function createStandaloneBridge(
  initialSpec: WiringSpecInput,
  initialSavedState?: PersistedDiagramState,
): JumperBenchBridge {
  return {
    mode: "standalone",
    canSendMessage: false,
    canUpdateContext: false,
    async start({ onDiagram, onTheme }) {
      const prefersDark =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-color-scheme: dark)").matches;
      onTheme(prefersDark ? "dark" : "light");
      onDiagram({ spec: initialSpec, savedState: initialSavedState });
    },
    async saveState(diagramId, state) {
      writeLocalStorage(diagramId, state);
    },
    loadLocalState(diagramId) {
      return readLocalStorage(diagramId);
    },
    async saveUserLibrary(items) {
      writeLocalLibrary(items);
    },
    loadLocalLibrary() {
      return readLocalLibrary();
    },
    async askAi() {
      return false;
    },
    async syncContextToAi() {
      return false;
    },
  };
}

const local = {
  readState: readLocalStorage, writeState: writeLocalStorage,
  readLibrary: readLocalLibrary, writeLibrary: writeLocalLibrary,
};
function createLiveServerBridge(): JumperBenchBridge { return createSharedBridge("live-server", local); }
function createMcpAppBridge(): JumperBenchBridge { return createSharedBridge("mcp-app", local); }
