import { useEffect, useRef, useState } from "preact/hooks";
import type { JumperBenchBridge, SavedCircuitInfo, SavedCircuitList, SavedCircuitRequest } from "../bridge/types.js";
import { IconX } from "./Icons.js";
import { handleLocalFormKeyDown, submitLocalForm } from "./localForm.js";

export function formatStorageBytes(bytes: number): string {
  return bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
interface Props {
  bridge: JumperBenchBridge;
  openDiagramIds: string[];
  busyDiagramIds: string[];
  onClose(): void;
  onDeleted(id: string): void;
  onCount(count: number): void;
}
export function SavedCircuitsPanel({ bridge, openDiagramIds, busyDiagramIds, onClose, onDeleted, onCount }: Props) {
  const [list, setList] = useState<SavedCircuitList | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [rename, setRename] = useState<{ circuit: SavedCircuitInfo; title: string } | null>(null);
  const [confirm, setConfirm] = useState<{ circuit: SavedCircuitInfo; action: "delete" | "clear-history" } | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const actionPanel = useRef<HTMLDivElement | HTMLFormElement>(null);
  const alive = useRef(true);
  const refresh = async () => {
    if (!bridge.listSavedCircuits) return;
    const next = await bridge.listSavedCircuits();
    if (alive.current) { setList(next); onCount(next.circuits.length); }
  };
  useEffect(() => {
    alive.current = true;
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    void refresh().catch((cause) => { if (alive.current) setError(cause instanceof Error ? cause.message : "Could not load saved circuits"); });
    return () => { alive.current = false; previous?.focus(); };
  }, []);
  useEffect(() => {
    if (!rename && !confirm) return;
    actionPanel.current?.scrollIntoView({ block: "nearest" });
    actionPanel.current?.querySelector<HTMLElement>("input, button")?.focus();
  }, [rename?.circuit.diagramId, confirm?.circuit.diagramId, confirm?.action]);

  const run = async (request: SavedCircuitRequest) => {
    if (!bridge.manageSavedCircuit || busy) return;
    if (["delete", "rename", "clear-history"].includes(request.action) && busyDiagramIds.includes(request.diagramId)) {
      setError("This circuit has an unconfirmed local edit. Wait for Saved or resolve its draft before changing stored data."); return;
    }
    setBusy(true); setError("");
    try {
      const result = await bridge.manageSavedCircuit(request);
      if (request.action === "export" && result.snapshot) {
        const blob = new Blob([JSON.stringify(result.snapshot.spec, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a"); link.href = url;
        link.download = `${result.snapshot.spec.title.replace(/[^a-z0-9_-]+/gi, "-") || "circuit"}.json`;
        link.click(); URL.revokeObjectURL(url);
      }
      if (result.deletedDiagramId) onDeleted(result.deletedDiagramId);
      if (request.action === "open") { onClose(); return; }
      setRename(null); setConfirm(null); await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update the saved circuit");
      // Refresh revision information after conflicts; never retry a destructive operation automatically.
      setConfirm(null); setRename(null);
      await refresh().catch(() => {});
    } finally { if (alive.current) setBusy(false); }
  };
  const button = (circuit: SavedCircuitInfo, action: SavedCircuitRequest["action"], label: string) => (
    <button type="button" class="jb-btn jb-btn-ghost" disabled={busy} aria-label={`${label} ${circuit.title}`}
      onClick={() => action === "rename" ? setRename({ circuit, title: circuit.title })
        : action === "delete" || action === "clear-history" ? setConfirm({ circuit, action })
          : void run({ diagramId: circuit.diagramId, expectedRevision: circuit.revision, action })}>{label}</button>
  );
  return (
    <div class="jb-popover-backdrop" onClick={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <div class="jb-modal jb-modal-lg jb-saved-circuits" role="dialog" aria-modal="true" aria-label="Saved Circuits" ref={dialog} tabIndex={-1}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape" && !busy) { if (confirm || rename) { setConfirm(null); setRename(null); } else onClose(); }
          if (event.key === "Tab") {
            const controls = [...(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)') ?? [])];
            const first = controls[0], last = controls.at(-1);
            if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last?.focus(); }
            else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { event.preventDefault(); first?.focus(); }
          }
        }}>
        <div class="jb-modal-header"><strong>Saved Circuits{list ? ` · ${list.circuits.length}` : ""}</strong>
          <button type="button" class="jb-btn jb-btn-ghost" aria-label="Close Saved Circuits" disabled={busy} onClick={onClose}><IconX size={16} /></button></div>
        <div class="jb-modal-body">
          <p>Saved on this computer. Closing a tab keeps its saved circuit. Delete removes it from storage.</p>
          {list && <p class="jb-muted">{formatStorageBytes(list.totalBytes)} total · Undo history: up to {list.historyLimitCount} changes or {formatStorageBytes(list.historyLimitBytes)} per circuit.</p>}
          <div class="jb-saved-toolbar"><input class="jb-input" aria-label="Search saved circuits" placeholder="Find a circuit…" value={search} onInput={(event) => setSearch(event.currentTarget.value)} />
            <button type="button" class="jb-btn jb-btn-ghost" disabled={busy} onClick={() => { setError(""); void refresh().catch((cause) => setError(String(cause))); }}>Refresh</button></div>
          {error && <p role="alert" class="jb-text-danger">{error}</p>}
          {!list && !error && <p role="status">Loading saved circuits…</p>}
          {list?.circuits.length === 0 && <p>No saved circuits yet. Circuits appear here after their first confirmed save.</p>}
          {!!list?.circuits.length && !list.circuits.some((circuit) => circuit.title.toLowerCase().includes(search.toLowerCase())) && <p>No circuits match your search.</p>}
          {list?.circuits.filter((circuit) => circuit.title.toLowerCase().includes(search.toLowerCase())).map((circuit) => (
            <article key={circuit.diagramId} class="jb-saved-circuit">
              <div class="jb-saved-circuit-heading"><strong>{circuit.title}</strong><span>{formatStorageBytes(circuit.bytes)}</span></div>
              <div class="jb-muted">{openDiagramIds.includes(circuit.diagramId) ? "Open in a tab · " : ""}{circuit.boardCount} parts · {circuit.wireCount} wires · Updated {new Date(circuit.updatedAt).toLocaleString()}</div>
              <div class="jb-muted">Undo history: {circuit.historyCount} changes · {formatStorageBytes(circuit.historyBytes)}</div>
              <div class="jb-saved-actions">{button(circuit, "open", "Open")}{button(circuit, "rename", "Rename")}{button(circuit, "export", "Export")}
                {circuit.historyCount > 0 && button(circuit, "clear-history", "Clear history")}{button(circuit, "delete", "Delete")}</div>
            </article>
          ))}
          {rename && <form ref={(node) => { actionPanel.current = node; }} class="jb-saved-confirm" onKeyDown={handleLocalFormKeyDown} onSubmit={(event) => { event.preventDefault(); void run({ diagramId: rename.circuit.diagramId, expectedRevision: rename.circuit.revision, action: "rename", title: rename.title }); }}>
            <label>New circuit name<input class="jb-input" aria-label="New circuit name" value={rename.title} onInput={(event) => setRename({ ...rename, title: event.currentTarget.value })} /></label>
            <button type="button" data-local-submit class="jb-btn" onClick={event => submitLocalForm(event.currentTarget.form)} disabled={busy || !rename.title.trim()}>Save name</button><button type="button" class="jb-btn jb-btn-ghost" disabled={busy} onClick={() => setRename(null)}>Cancel</button>
          </form>}
          {confirm && <div ref={(node) => { actionPanel.current = node; }} class="jb-saved-confirm" role="group" aria-label="Confirm saved circuit action">
            <strong>{confirm.action === "delete" ? `Delete “${confirm.circuit.title}” from saved storage?` : `Clear undo history for “${confirm.circuit.title}”?`}</strong>
            <p>{confirm.action === "delete" ? "This removes the saved circuit and its history. Export it first if you want a backup. Closing a tab instead keeps it saved."
              : "The circuit and wiring stay saved. Existing undo and redo history will be removed."}</p>
            <button type="button" class="jb-btn" disabled={busy} onClick={() => void run({ diagramId: confirm.circuit.diagramId, expectedRevision: confirm.circuit.revision, action: confirm.action })}>
              {busy ? "Working…" : confirm.action === "delete" ? "Delete saved circuit" : "Clear undo history"}</button>
            <button type="button" class="jb-btn jb-btn-ghost" disabled={busy} onClick={() => setConfirm(null)}>Cancel</button>
          </div>}
        </div>
      </div>
    </div>
  );
}
