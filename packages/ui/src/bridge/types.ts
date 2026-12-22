import type {
  PersistedDiagramState,
  SavedLibraryItem,
  ThemeMode,
  WiringSpecInput,
} from "@jumperbench/core";

export type { PersistedDiagramState, SavedLibraryItem };

export interface IncomingDiagramPayload {
  spec: WiringSpecInput;
  userLibrary?: SavedLibraryItem[];
  diagramId?: string;
  revision?: number;
  canUndo?: boolean;
  canRedo?: boolean;
  undoLabel?: string;
  redoLabel?: string;
  change?: { source: string; label: string };
  activate?: boolean;
  savedState?: PersistedDiagramState & { viewRevision?: number };
}

export interface SyncStatus {
  diagramId?: string;
  state: "saved" | "saving" | "disconnected" | "conflict" | "deleted";
  message?: string;
}
export interface SavedCircuitInfo {
  diagramId: string; title: string; revision: number; updatedAt: string;
  boardCount: number; wireCount: number; bytes: number; historyBytes: number; historyCount: number;
}
export interface SavedCircuitList {
  circuits: SavedCircuitInfo[]; totalBytes: number; historyLimitBytes: number; historyLimitCount: number;
}
export interface SavedCircuitRequest {
  diagramId: string; action: "open" | "export" | "rename" | "delete" | "clear-history";
  expectedRevision?: number; title?: string;
}

export interface ViewerRelease { build: string; version: string; html?: string }
export interface JumperBenchBridge {
  viewerGuide?: (acknowledge?: boolean) => Promise<"welcome" | "news" | "none">;
  software?: (request: import("@jumperbench/core").SoftwareRequest) => Promise<import("@jumperbench/core").SoftwareStatus>;
  // Return undefined synchronously to let the browser follow the anchor.
  openLink?: (url: string) => Promise<boolean> | undefined;
  cad?: import("../assembly/cad.js").CadTransport;
  deviceFirmware?: (request: import("@jumperbench/core").FirmwareRequest) => Promise<import("@jumperbench/core").FirmwareReply>;
  viewerRelease?: () => Promise<ViewerRelease>;
  refreshViewer?: () => Promise<void>;
  reconnect?: () => Promise<void>;
  workspaceFiles?: (request: { diagramId: string; action: "tree" | "read" | "save"; path?: string; content?: string; expectedVersion?: string }) => Promise<WorkspaceReply>;
  readonly mode: "mcp-app" | "live-server" | "standalone";
  readonly canSendMessage: boolean;
  readonly canUpdateContext: boolean;
  start(callbacks: {
    onDiagram: (payload: IncomingDiagramPayload) => void;
    onTheme: (theme: ThemeMode) => void;
    onCapabilitiesChange?: (caps: {
      canSendMessage: boolean;
      canUpdateContext: boolean;
    }) => void;
    onSyncStatus?: (status: SyncStatus) => void;
    onSavedCount?: (count: number) => void;
  }): Promise<void>;
  saveState(diagramId: string, state: PersistedDiagramState): Promise<void>;
  loadLocalState(diagramId: string): PersistedDiagramState | null;
  saveUserLibrary(items: SavedLibraryItem[]): Promise<void>;
  loadLocalLibrary(): SavedLibraryItem[];
  askAi(prompt: string): Promise<boolean>;
  syncContextToAi(summaryText: string): Promise<boolean>;
  watchDiagrams?: (diagrams: Array<{ diagramId: string; revision?: number }>) => void;
  changeHistory?: (diagramId: string, direction: "undo" | "redo") => Promise<void>;
  resolveConflict?: (diagramId: string) => void;
  stop?: () => void;
  listSavedCircuits?: () => Promise<SavedCircuitList>;
  manageSavedCircuit?: (request: SavedCircuitRequest) => Promise<{ snapshot?: IncomingDiagramPayload; deletedDiagramId?: string }>;
}

export interface WorkspaceReply {
  linked: boolean; root?: string; path?: string; content?: string; version?: string; truncated?: boolean;
  entries?: Array<{ name: string; path: string; directory: boolean }>;
}
