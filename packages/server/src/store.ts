import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { PersistedDiagramState, SavedLibraryItem, WiringSpecInput } from "@jumperbench/core";

export interface SavedDiagramState extends PersistedDiagramState {
  updatedAt: string;
}

interface StoreFileShape {
  version: 1;
  states: Record<string, SavedDiagramState>;
  lastSpec?: WiringSpecInput;
  userLibrary?: SavedLibraryItem[];
}

/**
 * Simple JSON-file persistence layer for maker desk state (wired checklist + color overrides).
 * Abstracted behind a small class so future backends (SQLite, cloud sync) can drop in cleanly.
 */
export class DiagramStateStore {
  private readonly filePath: string;
  private cache: StoreFileShape | null = null;

  constructor(dataDir?: string) {
    const baseDir =
      dataDir ?? process.env.JUMPERBENCH_DATA_DIR ?? path.join(os.tmpdir(), "jumperbench-data");
    this.filePath = path.join(baseDir, "state.json");
  }

  private async load(): Promise<StoreFileShape> {
    if (this.cache) return this.cache;
    try {
      const raw = await fs.readFile(this.filePath, "utf-8");
      const parsed = JSON.parse(raw) as Partial<StoreFileShape>;
      this.cache = {
        version: 1,
        states: parsed.states && typeof parsed.states === "object" ? parsed.states : {},
        lastSpec: parsed.lastSpec,
        userLibrary: Array.isArray(parsed.userLibrary) ? parsed.userLibrary : [],
      };
    } catch {
      this.cache = { version: 1, states: {}, userLibrary: [] };
    }
    return this.cache;
  }

  private async flush(data: StoreFileShape): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    const tmpPath = `${this.filePath}.${process.pid}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), "utf-8");
    await fs.rename(tmpPath, this.filePath);
  }

  async getState(diagramId: string): Promise<SavedDiagramState | undefined> {
    const data = await this.load();
    return data.states[diagramId];
  }

  async saveState(
    diagramId: string,
    state: PersistedDiagramState,
  ): Promise<SavedDiagramState> {
    const data = await this.load();
    const record: SavedDiagramState = {
      wiredKeys: [...new Set(state.wiredKeys)],
      colorOverrides: { ...state.colorOverrides },
      boardPositions: state.boardPositions ? { ...state.boardPositions } : undefined,
      specOverride: state.specOverride,
      updatedAt: new Date().toISOString(),
    };
    data.states[diagramId] = record;
    await this.flush(data);
    return record;
  }

  async getLastSpec(): Promise<WiringSpecInput | undefined> {
    const data = await this.load();
    return data.lastSpec;
  }

  async setLastSpec(spec: WiringSpecInput): Promise<void> {
    const data = await this.load();
    data.lastSpec = spec;
    await this.flush(data);
  }

  async getUserLibrary(): Promise<SavedLibraryItem[]> {
    const data = await this.load();
    return data.userLibrary ?? [];
  }

  async saveUserLibrary(items: SavedLibraryItem[]): Promise<SavedLibraryItem[]> {
    const data = await this.load();
    data.userLibrary = items;
    await this.flush(data);
    return items;
  }
}
