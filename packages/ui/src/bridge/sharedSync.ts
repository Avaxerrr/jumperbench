import type { IncomingDiagramPayload, PersistedDiagramState, SyncStatus } from "./types.js";

export interface SharedTransport {
  poll(known: Array<{ diagramId: string; revision?: number; viewRevision?: number }>): Promise<{ snapshots: IncomingDiagramPayload[]; latestDiagramId?: string; savedCount?: number; deletedDiagramIds?: string[] }>;
  save(id: string, state: PersistedDiagramState, expectedRevision: number): Promise<IncomingDiagramPayload>;
  history(id: string, revision: number, direction: "undo" | "redo", requestId: string): Promise<IncomingDiagramPayload>;
}
export class SyncConflict extends Error {
  constructor(public snapshot: IncomingDiagramPayload) { super("Shared circuit changed while you were editing. Your draft is kept locally."); }
}
export class DeletedOnServer extends Error {
  constructor(public diagramId: string) { super("Deleted from saved circuits. Your local copy is retained."); }
}
export interface Pending { state: PersistedDiagramState; expectedRevision: number }
interface Callbacks { onDiagram(payload: IncomingDiagramPayload): void; onSyncStatus?(status: SyncStatus): void; onSavedCount?(count: number): void }
export interface DraftStorage { get(id: string): Pending | null; set(id: string, pending: Pending | null): void }
interface SnapshotVersion { revision?: number; viewRevision?: number }
const versionOf = (snapshot: IncomingDiagramPayload): SnapshotVersion => ({ revision: snapshot.revision, viewRevision: snapshot.savedState?.viewRevision });
function isOlderThan(snapshot: IncomingDiagramPayload, previous?: SnapshotVersion) {
  return snapshot.revision !== undefined && ((previous?.revision ?? 0) > snapshot.revision
    || previous?.revision === snapshot.revision && (previous.viewRevision ?? 0) > (snapshot.savedState?.viewRevision ?? 0));
}

/** Synchronization never calls the model. Unconfirmed edits remain durable local drafts. */
export class SharedSync {
  private known = new Map<string, { revision?: number; viewRevision?: number }>();
  private pending = new Map<string, Pending>();
  private busy = new Set<string>();
  private conflicts = new Map<string, IncomingDiagramPayload>();
  private deleted = new Set<string>();
  private callbacks?: Callbacks;
  private timer?: ReturnType<typeof setTimeout>;
  private polling = false;
  private stopped = false;
  private latest?: string;
  private lastStatus = new Map<string, SyncStatus>();
  constructor(private transport: SharedTransport, private drafts: DraftStorage) {}
  start(callbacks: Callbacks) {
    this.callbacks = callbacks; this.stopped = false;
    this.lastStatus.clear();
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", this.onVisible);
    if (typeof window !== "undefined") window.addEventListener?.("online", this.onVisible);
    void this.refresh();
  }
  stop() {
    this.stopped = true; clearTimeout(this.timer);
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", this.onVisible);
    if (typeof window !== "undefined") window.removeEventListener?.("online", this.onVisible);
  }
  private onVisible = () => { if (!document.hidden) void this.refresh(); };
  watch(diagrams: Array<{ diagramId: string; revision?: number }>) {
    for (const item of diagrams) {
      if (this.deleted.has(item.diagramId)) continue;
      if (!this.known.has(item.diagramId)) {
        // Always hydrate once after reopening; workspace snapshots can be older than the server.
        this.known.set(item.diagramId, {});
        const draft = this.drafts.get(item.diagramId);
        if (draft) { this.restoreDraft(item.diagramId, draft); }
      }
    }
  }
  private status(diagramId: string | undefined, state: SyncStatus["state"], message?: string) {
    const key = diagramId ?? "";
    const previous = this.lastStatus.get(key);
    if (previous?.state === state && previous.message === message) return;
    const next = { diagramId, state, message };
    this.lastStatus.set(key, next);
    this.callbacks?.onSyncStatus?.(next);
  }
  private restoreDraft(id: string, draft: Pending) {
    this.pending.set(id, draft);
    if (draft.state.specOverride) this.callbacks?.onDiagram({ diagramId: id, spec: draft.state.specOverride,
      savedState: draft.state, revision: draft.expectedRevision, activate: false });
    this.status(id, "saving", "Restored an unconfirmed local draft.");
  }
  private isOutdated(id: string, snapshot: IncomingDiagramPayload) {
    const conflict = this.conflicts.get(id);
    return isOlderThan(snapshot, this.known.get(id)) || isOlderThan(snapshot, conflict ? versionOf(conflict) : undefined);
  }
  private rememberConflict(id: string, snapshot: IncomingDiagramPayload, message: string) {
    if (this.isOutdated(id, snapshot)) return;
    this.conflicts.set(id, snapshot); this.status(id, "conflict", message);
  }
  accept(snapshot: IncomingDiagramPayload, activate = false) {
    const id = snapshot.diagramId ?? snapshot.spec.id;
    if (!id || snapshot.revision === undefined) return;
    if (this.deleted.has(id)) return;
    if (this.isOutdated(id, snapshot)) return;
    const draft = this.pending.get(id) ?? this.drafts.get(id);
    if (draft) {
      if (!this.pending.has(id)) this.restoreDraft(id, draft);
      this.pending.set(id, draft);
      if (draft.expectedRevision !== snapshot.revision && (draft.state.recordLayoutHistory
        || draft.state.specOverride && JSON.stringify(draft.state.specOverride) !== JSON.stringify(snapshot.spec))) {
        this.rememberConflict(id, snapshot, "The shared circuit changed. Your draft is preserved."); return;
      }
      if (!this.busy.has(id)) void this.flush(id);
      return;
    }
    this.known.set(id, { revision: snapshot.revision, viewRevision: snapshot.savedState?.viewRevision });
    this.callbacks?.onDiagram({ ...snapshot, activate });
    this.status(id, "saved");
  }
  hasUnconfirmedEdits() { return this.pending.size > 0 || this.busy.size > 0; }
  async refresh() {
    clearTimeout(this.timer);
    if (this.polling || this.stopped || (typeof document !== "undefined" && document.hidden)) return;
    this.polling = true;
    try {
      const result = await this.transport.poll([...this.known].map(([diagramId, known]) => ({ diagramId, ...known })));
      if (this.stopped) return;
      if (result.savedCount !== undefined) this.callbacks?.onSavedCount?.(result.savedCount);
      for (const id of result.deletedDiagramIds ?? []) this.markDeleted(id);
      const changedLatest = this.latest !== result.latestDiagramId;
      this.latest = result.latestDiagramId;
      for (const snapshot of result.snapshots) {
        const id = snapshot.diagramId ?? snapshot.spec.id;
        if (id && !this.busy.has(id)) this.accept(snapshot, changedLatest && id === result.latestDiagramId && !this.known.has(id));
      }
      for (const [id] of this.pending) if (!this.conflicts.has(id) && !this.deleted.has(id)) void this.flush(id);
      this.status(undefined, "saved");
      for (const [id, known] of this.known) if (known.revision !== undefined && !this.pending.has(id) && !this.busy.has(id)) this.status(id, "saved");
    } catch { this.status(undefined, "disconnected", "Server unavailable. Local edits are retained."); }
    finally {
      this.polling = false;
      if (!this.stopped) this.timer = setTimeout(() => void this.refresh(), 2500);
    }
  }
  save(id: string, state: PersistedDiagramState) {
    const existing = this.pending.get(id);
    const nextState = structuredClone(state);
    if (existing?.state.recordLayoutHistory) nextState.recordLayoutHistory = true;
    const pending = { state: nextState, expectedRevision: existing?.expectedRevision ?? this.known.get(id)?.revision ?? 0 };
    this.pending.set(id, pending); this.drafts.set(id, pending);
    this.status(id, this.deleted.has(id) ? "deleted" : this.conflicts.has(id) ? "conflict" : "saving");
    void this.flush(id);
  }
  private async flush(id: string) {
    if (this.busy.has(id) || this.conflicts.has(id) || this.deleted.has(id)) return;
    const pending = this.pending.get(id);
    if (!pending) return;
    this.busy.add(id);
    try {
      const snapshot = await this.transport.save(id, pending.state, pending.expectedRevision);
      // A deletion observed while this request was in flight wins over an older save response.
      if (this.deleted.has(id)) return;
      if (snapshot.revision === undefined) throw new Error("Server did not acknowledge a revision");
      const newest = this.pending.get(id);
      // Conflict resolution may have accepted a newer snapshot while this save
      // was in flight. Its obsolete acknowledgement cannot rebase later edits.
      const obsolete = !newest || this.conflicts.has(id) || this.isOutdated(id, snapshot);
      if (this.conflicts.has(id)) this.rememberConflict(id, snapshot, "The shared circuit changed. Your draft is preserved.");
      if (!obsolete) {
        this.known.set(id, { revision: snapshot.revision, viewRevision: snapshot.savedState?.viewRevision });
        if (newest === pending) {
          this.pending.delete(id); this.drafts.set(id, null);
          this.callbacks?.onDiagram({ ...snapshot, activate: false }); this.status(id, "saved");
        } else if (newest) {
          newest.expectedRevision = snapshot.revision; this.drafts.set(id, newest);
        }
      }
    } catch (error) {
      if (this.deleted.has(id)) return;
      if (error instanceof DeletedOnServer) this.markDeleted(id);
      else if (error instanceof SyncConflict) {
        const newest = this.pending.get(id), known = this.known.get(id);
        const reviewed = known?.revision !== undefined && error.snapshot.revision !== undefined
          && (known.revision > error.snapshot.revision || known.revision === error.snapshot.revision
            && (known.viewRevision ?? 0) >= (error.snapshot.savedState?.viewRevision ?? 0));
        if (!newest) this.accept(error.snapshot);
        else if (!(newest !== pending && reviewed && newest.expectedRevision === known?.revision)) {
          this.rememberConflict(id, error.snapshot, error.message);
        }
      } else if (this.pending.has(id) && !this.conflicts.has(id)) this.status(id, "disconnected", "Save not confirmed. Your draft is kept locally and will retry on reconnect.");
    } finally { this.busy.delete(id); }
    if (this.pending.get(id) !== pending && !this.conflicts.has(id) && !this.deleted.has(id)) void this.flush(id);
  }
  async history(id: string, direction: "undo" | "redo") {
    if (this.deleted.has(id)) return;
    if (this.pending.has(id) || this.busy.has(id) || this.conflicts.has(id)) {
      this.status(id, this.conflicts.has(id) ? "conflict" : "saving", "Wait for the current edit to save before using shared undo."); return;
    }
    const revision = this.known.get(id)?.revision;
    if (!revision) return;
    this.busy.add(id); this.status(id, "saving");
    try {
      const snapshot = await this.transport.history(id, revision, direction, crypto.randomUUID());
      if (this.deleted.has(id) || this.isOutdated(id, snapshot)) return;
      if (snapshot.revision === undefined) throw new Error("Server did not acknowledge a revision");
      const pending = this.pending.get(id);
      if (this.conflicts.has(id) || pending?.state.specOverride || pending?.state.recordLayoutHistory) {
        // A semantic edit made during Undo/Redo must be reviewed against the
        // resulting circuit, rather than silently undoing the history action.
        this.rememberConflict(id, snapshot, "The circuit changed during shared history. Your draft is preserved.");
      } else if (pending) {
        // Our own history acknowledgement can safely rebase view-only edits.
        // Publish its circuit with the latest queued desk state, keeping the
        // durable draft until the following save is acknowledged.
        this.known.set(id, versionOf(snapshot));
        pending.expectedRevision = snapshot.revision;
        this.drafts.set(id, pending);
        this.callbacks?.onDiagram({ ...snapshot, savedState: { ...snapshot.savedState, ...pending.state }, activate: false });
      } else this.accept(snapshot);
    } catch (error) {
      if (this.deleted.has(id)) return;
      if (error instanceof DeletedOnServer) this.markDeleted(id);
      else if (error instanceof SyncConflict) {
        if (this.pending.has(id) || this.conflicts.has(id)) this.rememberConflict(id, error.snapshot, error.message);
        else if (!this.isOutdated(id, error.snapshot)) {
          this.accept(error.snapshot);
          this.status(id, "saved", "The circuit changed. Review it before undoing.");
        }
      } else if (!this.conflicts.has(id)) this.status(id, "disconnected", "History response not confirmed. Reconnect before trying again.");
    } finally {
      this.busy.delete(id);
      if (this.pending.has(id) && !this.conflicts.has(id) && !this.deleted.has(id)) void this.flush(id);
    }
  }
  resolve(id: string) {
    if (this.deleted.has(id)) {
      this.pending.delete(id); this.drafts.set(id, null); return;
    }
    const snapshot = this.conflicts.get(id);
    if (!snapshot) return;
    this.conflicts.delete(id); this.pending.delete(id); this.drafts.set(id, null);
    this.accept(snapshot);
  }
  markDeleted(id: string) {
    this.deleted.add(id); this.known.delete(id);
    this.status(id, "deleted", "Deleted from saved circuits. Save a new copy to keep this local canvas.");
  }
}
