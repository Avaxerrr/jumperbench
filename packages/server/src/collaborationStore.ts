import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { normalizeWiringSpec, SavedLibraryItemSchema } from "@jumperbench/core";
import type { PersistedDiagramState, SavedLibraryItem, WiringSpecInput } from "@jumperbench/core";

export interface SavedDiagramState extends PersistedDiagramState { updatedAt: string; viewRevision?: number }
export interface DiagramChange { source: "user" | "ai" | "import"; label: string }
interface Entry { spec: WiringSpecInput; change: DiagramChange; layout?: { boardPositions?: PersistedDiagramState["boardPositions"] } }
interface RecordState extends Entry {
  revision: number; updatedAt: string; past: Entry[]; future: Entry[]; requests: string[];
}
export interface DiagramSnapshot {
  diagramId: string; spec: WiringSpecInput; revision: number; updatedAt: string;
  change: DiagramChange; canUndo: boolean; canRedo: boolean; undoLabel?: string; redoLabel?: string;
  savedState?: SavedDiagramState;
}
export interface DiagramLayoutEdit {
  positions: NonNullable<PersistedDiagramState["boardPositions"]>;
  previousPositions: PersistedDiagramState["boardPositions"];
  copySource?: DiagramSnapshot;
}
interface StoreFile {
  workspaces?: Record<string, string>;
  version: 1; states: Record<string, SavedDiagramState>; diagrams: Record<string, RecordState>;
  lastSpec?: WiringSpecInput; userLibrary?: SavedLibraryItem[];
  deleted?: Record<string, number>;
  index?: StoreIndex;
}
export const MAX_HISTORY_BYTES = 512 * 1024;
export interface SavedCircuitInfo {
  diagramId: string; title: string; revision: number; updatedAt: string;
  boardCount: number; wireCount: number; bytes: number; historyBytes: number; historyCount: number;
}
interface StoreIndex {
  workspaces?: Record<string, string>;
  version: 2; circuits: Record<string, SavedCircuitInfo & { file: string }>;
  lastDiagramId?: string; userLibrary: SavedLibraryItem[]; deleted: Record<string, number>;
}
export class DeletedCircuit extends Error {
  constructor(public diagramId: string) { super("This saved circuit was deleted. Save your local draft as a new circuit to keep working."); }
}
interface Backend { cache: StoreFile | null; tail: Promise<unknown> }
const backends = new Map<string, Backend>();
const clone = <T>(value: T): T => structuredClone(value);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export class RevisionConflict extends Error {
  constructor(public snapshot: DiagramSnapshot) {
    super(`Diagram ${snapshot.diagramId} changed. Read revision ${snapshot.revision} before retrying.`);
  }
}

/** Serialized atomic writes shared by all server transports using this data directory. */
export class DiagramStateStore {
  private readonly filePath: string;
  private readonly backend: Backend;
  constructor(dataDir?: string) {
    this.filePath = path.resolve(dataDir ?? process.env.JUMPERBENCH_DATA_DIR ?? path.join(os.tmpdir(), "jumperbench-data"), "state.json");
    this.backend = backends.get(this.filePath) ?? { cache: null, tail: Promise.resolve() };
    backends.set(this.filePath, this.backend);
  }
  private record(spec: WiringSpecInput, change: DiagramChange): RecordState {
    return { spec: clone(spec), revision: 1, updatedAt: new Date().toISOString(), change, past: [], future: [], requests: [] };
  }
  private async load(): Promise<StoreFile> {
    if (this.backend.cache) return this.backend.cache;
    let data: StoreFile;
    try {
      const parsed = JSON.parse(await fs.readFile(this.filePath, "utf-8")) as StoreFile | StoreIndex;
      if (parsed.version === 2) {
        data = { version: 1, states: {}, diagrams: {}, workspaces: parsed.workspaces, userLibrary: parsed.userLibrary, deleted: parsed.deleted, index: parsed };
        for (const [id, entry] of Object.entries(parsed.circuits)) {
          const saved = await this.readCircuit(entry.file).catch((error) => {
            throw new Error(`Could not read saved circuit ${id}. The index was kept intact.`, { cause: error });
          });
          data.diagrams[id] = saved.record;
          if (saved.state) data.states[id] = saved.state;
        }
        data.lastSpec = parsed.lastDiagramId ? data.diagrams[parsed.lastDiagramId]?.spec : undefined;
      } else data = { ...parsed, version: 1, states: parsed.states ?? {}, diagrams: parsed.diagrams ?? {} };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      data = { version: 1, states: {}, diagrams: {} };
    }
    // Preserve manual work when migrating existing installations.
    for (const spec of [...Object.values(data.states).map((state) => state.specOverride), data.lastSpec]) {
      if (!spec) continue;
      const id = normalizeWiringSpec(spec).id;
      if (!data.diagrams[id] && !data.deleted?.[id]) data.diagrams[id] = this.record({ ...spec, id }, { source: "import", label: "Opened diagram" });
    }
    this.backend.cache = data;
    return data;
  }
  private circuitPath(file: string) {
    if (!/^[a-f0-9]{64}-[a-f0-9-]{36}\.json$/.test(file)) throw new Error("Invalid saved circuit file reference");
    return path.join(path.dirname(this.filePath), "circuits", file);
  }
  private async readCircuit(file: string): Promise<{ record: RecordState; state?: SavedDiagramState }> {
    return JSON.parse(await fs.readFile(this.circuitPath(file), "utf8"));
  }
  private trimHistory(record: RecordState) {
    record.past = record.past.slice(-40);
    record.future = record.future.slice(-40);
    while (record.past.length + record.future.length > 40 || Buffer.byteLength(JSON.stringify({ past: record.past, future: record.future })) > MAX_HISTORY_BYTES) {
      if (record.past.length) record.past.shift();
      else if (record.future.length) record.future.shift();
      else break;
    }
  }
  private async persist(data: StoreFile, before: StoreFile) {
    const folder = path.join(path.dirname(this.filePath), "circuits");
    await fs.mkdir(folder, { recursive: true });
    const index: StoreIndex = { version: 2, circuits: {}, workspaces: data.workspaces, deleted: data.deleted ?? {}, userLibrary: data.userLibrary ?? [],
      lastDiagramId: data.lastSpec ? normalizeWiringSpec(data.lastSpec).id : undefined };
    for (const [id, record] of Object.entries(data.diagrams)) {
      this.trimHistory(record);
      const state = data.states[id] ? { ...data.states[id], specOverride: undefined } : undefined;
      const previous = before.index?.circuits[id];
      if (previous && same(record, before.diagrams[id]) && same(state, before.states[id])) {
        index.circuits[id] = previous; continue;
      }
      const payload = JSON.stringify({ record, state });
      const file = `${createHash("sha256").update(id).digest("hex")}-${randomUUID()}.json`;
      await fs.writeFile(this.circuitPath(file), payload, { encoding: "utf8", flag: "wx" });
      index.circuits[id] = { file, diagramId: id, title: record.spec.title, revision: record.revision,
        updatedAt: state && state.updatedAt > record.updatedAt ? state.updatedAt : record.updatedAt,
        boardCount: record.spec.boards.length, wireCount: record.spec.wires?.length ?? 0,
        bytes: Buffer.byteLength(payload), historyBytes: Buffer.byteLength(JSON.stringify({ past: record.past, future: record.future })),
        historyCount: record.past.length + record.future.length };
    }
    // Publish the index only after all new immutable files exist. A crash before this
    // rename leaves the previous index and its circuits intact, including during v1 migration.
    const temporary = `${this.filePath}.${process.pid}.tmp`;
    await fs.writeFile(temporary, JSON.stringify(index), "utf8");
    await fs.rename(temporary, this.filePath);
    data.index = index;
    // All filenames are validated, and cleanup stays inside the circuits directory.
    const referenced = new Set(Object.values(index.circuits).map((entry) => entry.file));
    for (const file of await fs.readdir(folder).catch(() => [])) {
      if (/^[a-f0-9]{64}-[a-f0-9-]{36}\.json$/.test(file) && !referenced.has(file)) {
        await fs.unlink(this.circuitPath(file)).catch(() => {});
      }
    }
  }
  private snapshot(data: StoreFile, id: string): DiagramSnapshot {
    const record = data.diagrams[id];
    if (!record) throw new Error(`Unknown diagram: ${id}`);
    const state = data.states[id];
    return clone({ diagramId: id, spec: record.spec, revision: record.revision, updatedAt: record.updatedAt,
      change: record.change, canUndo: !!record.past.length, canRedo: !!record.future.length,
      undoLabel: record.past.length ? record.change.label : undefined, redoLabel: record.future.at(-1)?.change.label,
      savedState: state ? { ...state, specOverride: undefined } : undefined });
  }
  // Keep concurrent reads (including mesh fetches) and writes on the same
  // per-directory queue. The lock file is only needed between processes.
  private locked<T>(fn: (data: StoreFile) => Promise<T>): Promise<T> {
    const operation = this.backend.tail.then(async () => {
      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      const release = await this.lock();
      try {
        this.backend.cache = null;
        return await fn(await this.load());
      } finally { await release(); }
    });
    this.backend.tail = operation.catch(() => {});
    return operation;
  }
  private transact<T>(fn: (data: StoreFile) => T | Promise<T>): Promise<T> {
    return this.locked(async before => {
      const data = clone(before);
      const result = await fn(data);
      await this.persist(data, before);
      this.backend.cache = data;
      return clone(result);
    });
  }
  private async lock(): Promise<() => Promise<void>> {
    const lockPath = `${this.filePath}.lock`;
    for (let attempt = 0; attempt < 100; attempt++) {
      try {
        const handle = await fs.open(lockPath, "wx");
        try { await handle.writeFile(String(process.pid)); }
        catch (error) { await handle.close(); await fs.unlink(lockPath); throw error; }
        return async () => { await handle.close(); await fs.unlink(lockPath); };
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        // On Windows a lock file pending deletion can briefly reject exclusive creation.
        if (process.platform === "win32" && code === "EPERM" && attempt < 5) { await delay(20); continue; }
        if (code !== "EEXIST") throw error;
        // Never steal a live writer's lock; recover locks left by exited processes.
        try {
          const owner = Number(await fs.readFile(lockPath, "utf8"));
          if (owner > 0) {
            try { process.kill(owner, 0); }
            catch (processError) { if ((processError as NodeJS.ErrnoException).code === "ESRCH") await fs.unlink(lockPath); }
          }
        } catch { /* A writer may just have released it. */ }
        await delay(20);
      }
    }
    throw new Error("Another JumperBench process is saving. Your edit was not applied; try again.");
  }
  private read(): Promise<StoreFile> {
    return this.locked(async data => data);
  }
  get dataDirectory(): string { return path.dirname(this.filePath); }

  /** Compare and publish derived data while the circuit revision stays fixed.
   * Do long-running work before entering this section. Never call back into this store. */
  async withLockedSnapshot<T>(id: string, publish: (snapshot: DiagramSnapshot) => Promise<T>): Promise<T> {
    return this.locked(async data => {
      if (!Object.hasOwn(data.diagrams, id)) throw new Error("Open a saved circuit before editing its assembly.");
      return publish(this.snapshot(data, id));
    });
  }

  async getSnapshot(id: string): Promise<DiagramSnapshot | undefined> {
    const data = await this.read();
    return data.diagrams[id] ? this.snapshot(data, id) : undefined;
  }
  async historicalTitles(id: string) {
    const record = (await this.read()).diagrams[id];
    return record ? [...new Set([...record.past, ...record.future].map(entry => entry.spec.title))] : [];
  }
  async listDiagrams(): Promise<SavedCircuitInfo[]> {
    await this.backend.tail;
    let index: StoreIndex | StoreFile;
    try { index = JSON.parse(await fs.readFile(this.filePath, "utf8")); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; return []; }
    if (index.version !== 2) { await this.transact(() => {}); return this.listDiagrams(); }
    return Object.values(index.circuits).map(({ file: _file, ...entry }) => entry).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  async storageSummary() {
    const circuits = await this.listDiagrams();
    const indexBytes = await fs.stat(this.filePath).then((stat) => stat.size).catch(() => 0);
    return { circuits, totalBytes: indexBytes + circuits.reduce((total, circuit) => total + circuit.bytes, 0),
      historyLimitBytes: MAX_HISTORY_BYTES, historyLimitCount: 40 };
  }
  async deletedDiagramIds(ids: string[]) {
    const data = await this.read();
    return ids.filter((id) => data.deleted?.[id] !== undefined);
  }
  private commit(record: RecordState, spec: WiringSpecInput, change: DiagramChange, boardPositions?: PersistedDiagramState["boardPositions"]) {
    record.past = [...record.past, { spec: record.spec, change: record.change, layout: { boardPositions: clone(boardPositions) } }].slice(-40);
    record.future = []; record.spec = clone(spec); record.change = change; record.revision++;
    record.updatedAt = new Date().toISOString();
    this.trimHistory(record);
  }
  async openDiagram(spec: WiringSpecInput, expectedRevision?: number): Promise<DiagramSnapshot> {
    const id = normalizeWiringSpec(spec).id;
    return this.transact((data) => {
      const existing = data.diagrams[id];
      if (data.deleted?.[id]) throw new DeletedCircuit(id);
      const canonical = { ...spec, id };
      if (!existing) data.diagrams[id] = this.record(canonical, { source: "import", label: "Opened diagram" });
      else if (!same(existing.spec, canonical)) {
        if (expectedRevision !== existing.revision) throw new RevisionConflict(this.snapshot(data, id));
        this.commit(existing, canonical, { source: "ai", label: "Replaced diagram" }, data.states[id]?.boardPositions);
      }
      data.lastSpec = data.diagrams[id]!.spec;
      return this.snapshot(data, id);
    });
  }
  async editDiagram(id: string, expectedRevision: number, edit: (spec: WiringSpecInput) => WiringSpecInput,
    change: DiagramChange, layout?: DiagramLayoutEdit): Promise<DiagramSnapshot> {
    return this.transact((data) => {
      const record = data.diagrams[id];
      if (!record) throw new Error(`Unknown diagram: ${id}`);
      if (record.revision !== expectedRevision) throw new RevisionConflict(this.snapshot(data, id));
      const previous = data.states[id];
      // Positions and wire colors may change independently of the circuit revision.
      if (layout && !same(layout.previousPositions ?? {}, previous?.boardPositions ?? {}))
        throw new RevisionConflict(this.snapshot(data, id));
      const source = layout?.copySource;
      if (source) {
        const current = this.snapshot(data, source.diagramId);
        if (current.revision !== source.revision ||
            !same(source.savedState?.boardPositions ?? {}, current.savedState?.boardPositions ?? {}) ||
            !same(source.savedState?.colorOverrides ?? {}, current.savedState?.colorOverrides ?? {}))
          throw new RevisionConflict(current);
      }
      const spec = { ...edit(clone(record.spec)), id };
      normalizeWiringSpec(spec);
      const moved = layout && !same(layout.positions, previous?.boardPositions ?? {});
      if (!same(record.spec, spec) || moved) this.commit(record, spec, change, previous?.boardPositions);
      if (moved) {
        data.states[id] = { wiredKeys: previous?.wiredKeys ?? [], colorOverrides: previous?.colorOverrides ?? {},
          boardPositions: clone(layout.positions), updatedAt: new Date().toISOString(), viewRevision: (previous?.viewRevision ?? 0) + 1 };
      }
      if (data.lastSpec && normalizeWiringSpec(data.lastSpec).id === id) data.lastSpec = record.spec;
      return this.snapshot(data, id);
    });
  }
  async history(id: string, expectedRevision: number, direction: "undo" | "redo", requestId: string): Promise<DiagramSnapshot> {
    return this.transact((data) => {
      const record = data.diagrams[id];
      if (!record) throw new Error(`Unknown diagram: ${id}`);
      if (record.requests.includes(requestId)) return this.snapshot(data, id);
      if (record.revision !== expectedRevision) throw new RevisionConflict(this.snapshot(data, id));
      const from = direction === "undo" ? record.past : record.future;
      const to = direction === "undo" ? record.future : record.past;
      const entry = from.pop();
      if (entry) {
        to.push({ spec: record.spec, change: record.change, layout: { boardPositions: clone(data.states[id]?.boardPositions) } }); record.spec = entry.spec; record.change = entry.change;
        if (entry.layout) {
          const previous = data.states[id];
          data.states[id] = { wiredKeys: previous?.wiredKeys ?? [], colorOverrides: previous?.colorOverrides ?? {},
            boardPositions: clone(entry.layout.boardPositions), updatedAt: new Date().toISOString(), viewRevision: (previous?.viewRevision ?? 0) + 1 };
        }
        record.revision++; record.updatedAt = new Date().toISOString();
      }
      record.requests = [...record.requests, requestId].slice(-40);
      this.trimHistory(record);
      if (data.lastSpec && normalizeWiringSpec(data.lastSpec).id === id) data.lastSpec = record.spec;
      return this.snapshot(data, id);
    });
  }
  async getState(id: string): Promise<SavedDiagramState | undefined> {
    const data = await this.read();
    const state = data.states[id];
    return state ? clone({ ...state, specOverride: data.diagrams[id]?.spec ?? state.specOverride }) : undefined;
  }
  async saveState(id: string, state: PersistedDiagramState, expectedRevision?: number): Promise<DiagramSnapshot | undefined> {
    return this.transact((data) => {
      if (data.deleted?.[id]) throw new DeletedCircuit(id);
      const record = data.diagrams[id];
      if (state.specOverride || state.recordLayoutHistory && record) {
        const spec = { ...(state.specOverride ?? record!.spec), id };
        normalizeWiringSpec(spec);
        if (!record) {
          if (expectedRevision !== 0) throw new Error("Read the diagram before saving circuit changes.");
          data.diagrams[id] = this.record(spec, { source: "user", label: "Created bench" });
        } else if (!same(record.spec, spec) || state.recordLayoutHistory && !same(data.states[id]?.boardPositions ?? {}, state.boardPositions ?? {})) {
          if (expectedRevision !== record.revision) throw new RevisionConflict(this.snapshot(data, id));
          this.commit(record, spec, { source: "user", label: same(record.spec, spec) ? "Moved components" : "Manual circuit edit" }, data.states[id]?.boardPositions);
        }
      }
      const staleViewOnly = !state.recordLayoutHistory && !state.specOverride && expectedRevision !== undefined
        && data.diagrams[id] && expectedRevision !== data.diagrams[id]!.revision;
      data.states[id] = { wiredKeys: [...new Set(state.wiredKeys)], colorOverrides: { ...state.colorOverrides },
        boardPositions: clone(staleViewOnly ? data.states[id]?.boardPositions : state.boardPositions), updatedAt: new Date().toISOString(),
        viewRevision: (data.states[id]?.viewRevision ?? 0) + 1 };
      if (data.lastSpec && normalizeWiringSpec(data.lastSpec).id === id) data.lastSpec = data.diagrams[id]?.spec ?? data.lastSpec;
      return data.diagrams[id] ? this.snapshot(data, id) : undefined;
    });
  }
  /** A manual launch needs an initial canvas even before an agent opens one.
   * Check inside the store lock so simultaneous launches share one bench. */
  async ensureActiveBench(): Promise<void> {
    if (await this.getLastSpec()) return;
    await this.transact(data => {
      if (data.lastSpec) return;
      const recent = Object.values(data.diagrams).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
      if (recent) { data.lastSpec = recent.spec; return; }
      const id = "bench-" + randomUUID();
      const spec = { id, title: "Bench 1", boards: [], wires: [] };
      data.diagrams[id] = this.record(spec, { source: "user", label: "Created bench" });
      data.lastSpec = spec;
    });
  }
  async getLastSpec(): Promise<WiringSpecInput | undefined> {
    const data = await this.read();
    return data.lastSpec ? clone(data.diagrams[normalizeWiringSpec(data.lastSpec).id]?.spec ?? data.lastSpec) : undefined;
  }
  async setLastSpec(spec: WiringSpecInput): Promise<void> { await this.openDiagram(spec); }
  async getUserLibrary(): Promise<SavedLibraryItem[]> { return clone((await this.read()).userLibrary ?? []); }
  async getWorkspace(id: string): Promise<string | undefined> { return (await this.read()).workspaces?.[id]; }
  async linkWorkspace(id: string, root: string) {
    await this.transact((data) => {
      if (!data.diagrams[id]) throw new Error("Open the circuit before linking its workspace");
      data.workspaces = { ...data.workspaces, [id]: root };
    });
  }
  async saveUserLibrary(items: SavedLibraryItem[]): Promise<SavedLibraryItem[]> {
    if (!Array.isArray(items)) throw new Error("Library items must be an array.");
    const stable = clone(items), ids = new Set<string>();
    for (const item of stable) {
      SavedLibraryItemSchema.parse(item);
      if (ids.has(item.id)) throw new Error(`Duplicate library item ID: ${item.id}`);
      ids.add(item.id);
      // Validate effective pins, profile inheritance and every operating mode,
      // while retaining omitted raw fields instead of materializing schema defaults.
      normalizeWiringSpec({ title: item.label, boards: [{ ...item.spec, id: "library-validation" }], wires: [] });
    }
    return this.transact((data) => { data.userLibrary = clone(stable); return clone(stable); });
  }
  async manageCircuit(id: string, expectedRevision: number, action: "rename" | "delete" | "clear-history", title?: string) {
    return this.transact((data) => {
      const record = data.diagrams[id];
      if (!record) throw new Error("Saved circuit not found");
      if (record.revision !== expectedRevision) throw new RevisionConflict(this.snapshot(data, id));
      if (action === "delete") {
        data.deleted = { ...data.deleted, [id]: record.revision + 1 };
        delete data.diagrams[id]; delete data.states[id];
        if (data.workspaces) delete data.workspaces[id];
        if (data.lastSpec && normalizeWiringSpec(data.lastSpec).id === id) {
          data.lastSpec = Object.values(data.diagrams).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]?.spec;
        }
        return { deletedDiagramId: id };
      }
      if (action === "rename") {
        if (!title?.trim()) throw new Error("Circuit name is required");
        this.commit(record, { ...record.spec, title: title.trim() }, { source: "user", label: "Renamed saved circuit" }, data.states[id]?.boardPositions);
      } else {
        record.past = []; record.future = []; record.revision++;
        record.change = { source: "user", label: "Cleared undo history" };
        record.updatedAt = new Date().toISOString();
      }
      if (data.lastSpec && normalizeWiringSpec(data.lastSpec).id === id) data.lastSpec = record.spec;
      return { snapshot: this.snapshot(data, id) };
    });
  }
}
