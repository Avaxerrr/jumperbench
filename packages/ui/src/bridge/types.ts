import type {
  PersistedDiagramState,
  SavedLibraryItem,
  ThemeMode,
  WiringSpecInput,
} from "@jumperbench/core";

export type { PersistedDiagramState, SavedLibraryItem };

export interface IncomingDiagramPayload {
  spec: WiringSpecInput;
  savedState?: PersistedDiagramState;
  userLibrary?: SavedLibraryItem[];
}

export interface JumperBenchBridge {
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
  }): Promise<void>;
  saveState(diagramId: string, state: PersistedDiagramState): Promise<void>;
  loadLocalState(diagramId: string): PersistedDiagramState | null;
  saveUserLibrary(items: SavedLibraryItem[]): Promise<void>;
  loadLocalLibrary(): SavedLibraryItem[];
  askAi(prompt: string): Promise<boolean>;
  syncContextToAi(summaryText: string): Promise<boolean>;
}
