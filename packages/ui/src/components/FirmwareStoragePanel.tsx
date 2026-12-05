import { useEffect, useRef, useState } from "preact/hooks";
import type { FirmwareHistoryItem, FirmwareReply, FirmwareRequest, FirmwareStorage } from "@jumperbench/core";

const size = (bytes: number) => bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MiB` : `${(bytes / 1024).toFixed(1)} KiB`;
const date = (value?: string) => value && !Number.isNaN(Date.parse(value)) ? new Date(value).toLocaleString() : "Date not recorded";
export function FirmwareStoragePanel({ request, disabled, revision, onRemoved }: {
  request: (args: Omit<FirmwareRequest, "diagramId">) => Promise<FirmwareReply>; disabled: boolean; revision: string; onRemoved(): Promise<void>;
}) {
  const [storage, setStorage] = useState<FirmwareStorage | null>(null);
  const [history, setHistory] = useState<NonNullable<FirmwareReply["history"]> | null>(null);
  const [record, setRecord] = useState<FirmwareReply["record"]>();
  const [review, setReview] = useState<FirmwareReply["deletePlan"]>();
  const [acknowledged, setAcknowledged] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [working, setWorking] = useState(false);
  const active = useRef(true), pending = useRef(false);
  const busy = disabled || working;
  const run = async (action: () => Promise<void>) => {
    if (pending.current || disabled) return;
    pending.current = true; setWorking(true); setError("");
    try { await action(); } catch (cause) { if (active.current) setError(cause instanceof Error ? cause.message : String(cause)); }
    finally { pending.current = false; if (active.current) setWorking(false); }
  };
  const refresh = async () => {
    const results = await Promise.allSettled([request({ action: "backups", limit: 5 }), request({ action: "history", historyAction: "list", limit: 5 })]);
    if (!active.current) return;
    const [backups, runs] = results;
    if (backups.status === "fulfilled") setStorage(backups.value.storage ?? null);
    if (runs.status === "fulfilled") setHistory(runs.value.history ?? null);
    const failed = results.find(result => result.status === "rejected");
    if (failed?.status === "rejected") throw failed.reason;
  };
  useEffect(() => {
    active.current = true;
    if (!disabled) void run(refresh);
    return () => { active.current = false; };
  }, [revision, disabled]);
  const openRecord = async (item: FirmwareHistoryItem) => {
    const reply = await request({ action: "history", historyAction: "get", jobId: item.id, includeLogs: true, tailCharacters: 2000 });
    if (active.current) setRecord(reply.record);
  };
  return <details class="jb-device-step jb-firmware-storage" aria-label="Firmware history and saved backups">
    <summary>Saved backups & history{storage ? ` · ${storage.totalCount} backup${storage.totalCount === 1 ? "" : "s"} · ${storage.sizeIncomplete ? "at least " : ""}${size(storage.totalBytes)}` : ""}</summary>
    <button class="jb-btn jb-btn-ghost" disabled={busy} onClick={() => void run(refresh)}>Refresh storage</button>
    <p>{storage ? `${storage.totalCount} saved backup${storage.totalCount === 1 ? "" : "s"} · ${size(storage.totalBytes)} in this project` : "Loading backup storage…"}</p>
    <p class="jb-muted">Full backups stay in firmware/backups until you remove them. Removing a backup frees its files permanently; it does not change the connected board.</p>
    {storage?.sizeIncomplete && <p>Some linked, nested or inaccessible files are excluded from the reported size. Those folders cannot be removed here.</p>}
    {storage && !storage.totalCount && <p>No saved backups in this project yet.</p>}
    {storage?.backups.map(backup => <article key={backup.id} class="jb-firmware-storage-item">
      <strong>{backup.board ?? "Unidentified backup"}</strong><span>{backup.sizeIncomplete ? "At least " : ""}{size(backup.bytes)} · {backup.status === "ready" ? "Ready" : backup.status === "incomplete" ? "Incomplete" : "Invalid metadata"}</span>
      <p>{date(backup.createdAt)}{backup.mac ? ` · ${backup.mac}` : ""}</p><code>{backup.id}</code>
      {backup.problem && <p>{backup.problem}</p>}
      <button class="jb-btn jb-btn-ghost" disabled={busy || !backup.canDelete} onClick={() => void run(async () => {
        const reply = await request({ action: "prepare-delete-backup", backupId: backup.id });
        if (active.current) { setReview(reply.deletePlan); setAcknowledged(false); setNotice(""); }
      })}>Remove backup…</button>
    </article>)}
    {storage && <div class="jb-device-row">
      {storage.offset > 0 && <button class="jb-btn jb-btn-ghost" disabled={busy} onClick={() => void run(async () => { const reply = await request({ action: "backups", limit: 5, offset: Math.max(0, storage.offset - 5) }); if (active.current) setStorage(reply.storage ?? null); })}>Previous backups</button>}
      {storage.nextOffset !== undefined && <button class="jb-btn jb-btn-ghost" disabled={busy} onClick={() => void run(async () => { const reply = await request({ action: "backups", limit: 5, offset: storage.nextOffset }); if (active.current) setStorage(reply.storage ?? null); })}>More backups</button>}
    </div>}
    {review && <div class="jb-device-review" role="group" aria-label="Confirm backup removal">
      <h4>Permanently remove this backup?</h4><code>{review.backup.id}</code>
      <p>{review.backup.board ?? "Unidentified board"}{review.backup.mac ? ` · ${review.backup.mac}` : ""}<br />{date(review.backup.createdAt)} · {size(review.backup.bytes)}</p>
      <p>This removes its binary and manifest from the project. You will lose this restore point. Other backups and the installed firmware stay in place.</p>
      <label class="jb-device-checkbox"><input type="checkbox" checked={acknowledged} disabled={busy} onChange={event => setAcknowledged(event.currentTarget.checked)} />I understand this backup cannot be recovered through JumperBench.</label>
      <div class="jb-device-row"><button class="jb-btn" disabled={busy || !acknowledged} onClick={() => void run(async () => {
        const result = await request({ action: "delete-backup", token: review.token });
        if (active.current && result.deletedBackupId) { setReview(undefined); setAcknowledged(false); setNotice("Backup removed. The connected board was not changed."); }
        await refresh(); await onRemoved();
      })}>Permanently delete backup</button>
        <button class="jb-btn jb-btn-ghost" disabled={busy} onClick={() => { setReview(undefined); setAcknowledged(false); }}>Cancel removal</button></div>
    </div>}
    {notice && <p role="status">{notice}</p>}
    <h4>Recent firmware operations</h4>
    <p class="jb-muted">Summaries load first. Open an operation for its recorded artifact and last 2,000 log characters. Older runs may not have firmware identity recorded.</p>
    {history?.items.map(item => <article key={item.id} class="jb-firmware-storage-item">
      <strong>{item.action} · {item.status === "unknown" ? "Completion unknown" : item.status}</strong><span>{date(item.startedAt)}</span>
      <p>{item.phase}{item.device ? ` · ${item.device.description}` : ""}</p>
      {item.action === "flash" && <p>{item.firmware ? `${item.firmware.name} · ${item.firmware.version ?? "Version not provided"}` : "Firmware identity not recorded"}</p>}
      {item.error && <p>{item.error}</p>}
      <button class="jb-btn jb-btn-ghost" disabled={busy} onClick={() => void run(() => openRecord(item))}>View operation details</button>
    </article>)}
    {history && !history.items.length && <p>No recorded firmware operations yet.</p>}
    {!!history?.skipped && <p>{history.skipped} invalid or unavailable operation records were skipped.</p>}
    {history && <div class="jb-device-row">
      {history.offset > 0 && <button class="jb-btn jb-btn-ghost" disabled={busy} onClick={() => void run(async () => { const reply = await request({ action: "history", historyAction: "list", limit: 5, offset: Math.max(0, history.offset - 5) }); if (active.current) setHistory(reply.history ?? null); })}>Previous operations</button>}
      {history.nextOffset !== undefined && <button class="jb-btn jb-btn-ghost" disabled={busy} onClick={() => void run(async () => { const reply = await request({ action: "history", historyAction: "list", limit: 5, offset: history.nextOffset }); if (active.current) setHistory(reply.history ?? null); })}>More operations</button>}
    </div>}
    {record && <div class="jb-device-review" role="region" aria-label="Operation details">
      <div class="jb-device-row"><h4>{record.action} · {record.status}</h4><button class="jb-btn jb-btn-ghost" onClick={() => setRecord(undefined)}>Close operation details</button></div>
      <p>{date(record.startedAt)}{record.port ? ` · ${record.port}` : ""}{record.device ? ` · ${record.device.mac}` : ""}</p><code>{record.id}</code>
      {record.firmware ? <><p><strong>{record.firmware.name}</strong> · {record.firmware.version ?? "Version not provided"}</p>
        <p>Package: <code>{record.firmware.packagePath}</code><br />Package fingerprint: <code>{record.firmware.fingerprint}</code></p>
        {record.firmware.segments.map(segment => <p key={segment.path}><code>{segment.path}</code> · offset {segment.offset} · {size(segment.size)}<br />SHA-256: <code>{segment.sha256}</code></p>)}</> : record.action === "flash" && <p>Firmware identity was not recorded by this older operation.</p>}
      {record.error && <p>{record.error}</p>}
      <pre>{record.logs || "No diagnostic log was recorded."}</pre>
      {record.logsTruncated && <p>Showing the last 2,000 of {record.logCharacters} stored log characters.</p>}
    </div>}
    {error && <p role="alert" class="jb-device-error">{error}</p>}
  </details>;
}
