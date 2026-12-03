import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";
import type { ThemeMode, WiringSpecInput } from "@jumperbench/core";
import type {
  IncomingDiagramPayload,
  PersistedDiagramState,
  SavedLibraryItem,
  JumperBenchBridge,
} from "./types.js";
import { DEMO_WIRING_SPEC } from "./demoSpec.js";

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

function extractPayloadFromStructured(structured: unknown): IncomingDiagramPayload | null {
  if (!structured || typeof structured !== "object") return null;
  const obj = structured as Record<string, unknown>;
  if (obj.spec && typeof obj.spec === "object") {
    return {
      spec: obj.spec as WiringSpecInput,
      savedState: obj.savedState as PersistedDiagramState | undefined,
      userLibrary: Array.isArray(obj.userLibrary)
        ? (obj.userLibrary as SavedLibraryItem[])
        : undefined,
    };
  }
  if (Array.isArray(obj.boards) && typeof obj.title === "string") {
    return { spec: obj as unknown as WiringSpecInput };
  }
  return null;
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
  return createStandaloneBridge(DEMO_WIRING_SPEC);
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

function createLiveServerBridge(): JumperBenchBridge {
  return {
    mode: "live-server",
    canSendMessage: false,
    canUpdateContext: false,
    async start({ onDiagram, onTheme }) {
      const prefersDark =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-color-scheme: dark)").matches;
      onTheme(prefersDark ? "dark" : "light");

      const loadCurrent = async () => {
        try {
          const res = await fetch("/api/diagram");
          if (!res.ok) return;
          const data = (await res.json()) as IncomingDiagramPayload;
          if (data.spec) onDiagram(data);
        } catch {
          // Ignore transient reconnect errors
        }
      };

      await loadCurrent();

      if (typeof EventSource !== "undefined") {
        const es = new EventSource("/api/events");
        es.addEventListener("diagram", () => {
          void loadCurrent();
        });
      }
    },
    async saveState(diagramId, state) {
      writeLocalStorage(diagramId, state);
      try {
        await fetch(`/api/state/${encodeURIComponent(diagramId)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(state),
        });
      } catch {
        // Fallback to localStorage only if server stopped
      }
    },
    loadLocalState(diagramId) {
      return readLocalStorage(diagramId);
    },
    async saveUserLibrary(items) {
      writeLocalLibrary(items);
      try {
        await fetch("/api/library", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items }),
        });
      } catch {
        // Fallback to localStorage
      }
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

function createMcpAppBridge(): JumperBenchBridge {
  const app = new App({ name: "JumperBench", version: "0.1.0" }, {});
  let connected = false;
  let canSendMessage = false;
  let canUpdateContext = false;
  let canCallServerTools = false;

  const bridge: JumperBenchBridge = {
    mode: "mcp-app",
    get canSendMessage() {
      return canSendMessage;
    },
    get canUpdateContext() {
      return canUpdateContext;
    },
    async start({ onDiagram, onTheme, onCapabilitiesChange }) {
      // Register handlers BEFORE app.connect() so no initial notification is missed
      app.ontoolinput = (params) => {
        const args = params?.arguments as Record<string, unknown> | undefined;
        if (!args) return;
        const payload = extractPayloadFromStructured(args.spec ? { spec: args.spec } : args);
        if (payload) onDiagram(payload);
      };

      app.ontoolresult = (result) => {
        const payload = extractPayloadFromStructured(result?.structuredContent);
        if (payload) onDiagram(payload);
      };

      app.onhostcontextchanged = (ctx) => {
        if (ctx?.theme) {
          applyDocumentTheme(ctx.theme);
          onTheme(ctx.theme === "dark" ? "dark" : "light");
        }
        if (ctx?.styles?.variables) {
          applyHostStyleVariables(ctx.styles.variables);
        }
      };

      try {
        await app.connect();
        connected = true;

        const ctx = app.getHostContext();
        if (ctx?.theme) {
          applyDocumentTheme(ctx.theme);
          onTheme(ctx.theme === "dark" ? "dark" : "light");
        }
        if (ctx?.styles?.variables) {
          applyHostStyleVariables(ctx.styles.variables);
        }

        const caps = app.getHostCapabilities();
        canSendMessage = Boolean(caps?.message);
        canUpdateContext = Boolean(caps?.updateModelContext);
        canCallServerTools = Boolean(caps?.serverTools);
        onCapabilitiesChange?.({ canSendMessage, canUpdateContext });
      } catch {
        // Fallback if loaded inside a generic non-MCP iframe
        onDiagram({ spec: DEMO_WIRING_SPEC });
      }
    },
    async saveState(diagramId, state) {
      writeLocalStorage(diagramId, state);
      if (connected && canCallServerTools) {
        try {
          await app.callServerTool({
            name: "save_diagram_state",
            arguments: {
              diagramId,
              wiredKeys: state.wiredKeys,
              colorOverrides: state.colorOverrides,
              boardPositions: state.boardPositions,
              specOverride: state.specOverride,
            },
          });
        } catch {
          // Ignore aborted calls on view close
        }
      }
    },
    loadLocalState(diagramId) {
      return readLocalStorage(diagramId);
    },
    async saveUserLibrary(items) {
      writeLocalLibrary(items);
      if (connected && canCallServerTools) {
        try {
          await app.callServerTool({
            name: "save_user_library",
            arguments: { items },
          });
        } catch {
          // Ignore aborted calls on view close
        }
      }
    },
    loadLocalLibrary() {
      return readLocalLibrary();
    },
    async askAi(prompt) {
      if (!connected || !canSendMessage) return false;
      try {
        await app.sendMessage({
          role: "user",
          content: [{ type: "text", text: prompt }],
        });
        return true;
      } catch {
        return false;
      }
    },
    async syncContextToAi(summaryText) {
      if (!connected || !canUpdateContext) return false;
      try {
        await app.updateModelContext({
          content: [{ type: "text", text: summaryText }],
        });
        return true;
      } catch {
        return false;
      }
    },
  };

  return bridge;
}
