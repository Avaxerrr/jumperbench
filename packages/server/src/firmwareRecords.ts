import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { FirmwareBackupInfo, FirmwareHistoryItem, FirmwareJob, FirmwareReply, FirmwareRequest } from "@jumperbench/core";
import { acquireFirmwareLock, firmwarePath, storageLockKey } from "./firmwareFiles.js";

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const backupId = /^[A-Za-z0-9][A-Za-z0-9_-]{0,120}$/;
const hash = (data: string) => createHash("sha256").update(data).digest("hex");
const artifactSchema = z.object({ name: z.string().max(200), version: z.string().max(80).optional(), packagePath: z.string().max(1024), fingerprint: z.string().max(64),
  segments: z.array(z.object({ path: z.string().max(1024), offset: z.number().int().nonnegative(), size: z.number().int().nonnegative(), sha256: z.string().regex(/^[a-f0-9]{64}$/i) })).max(16) });
const recordSchema = z.object({ id: z.string().uuid(), action: z.string().max(40), status: z.enum(["running", "succeeded", "failed"]),
  phase: z.string().max(500), startedAt: z.string().max(80), finishedAt: z.string().max(80).optional(), port: z.string().max(256).optional(),
  logs: z.string().max(12000), error: z.string().max(12000).optional(), firmware: artifactSchema.optional(),
  device: z.object({ chip: z.literal("esp32s3"), mac: z.string().max(32), flashBytes: z.number().int().positive(), description: z.string().max(200) }).optional(),
  backup: z.object({ path: z.string().max(1024), sha256: z.string().max(64), size: z.number().int().nonnegative() }).optional() });
const backupSchema = z.object({ format: z.literal("jumperbench-firmware-v1"), chip: z.literal("esp32s3"),
  board: z.string().min(1).max(200), sourceMac: z.string().regex(/^(?:[a-f0-9]{2}:){5}[a-f0-9]{2}$/i),
  createdAt: z.string().max(80).optional(), flashBytes: z.number().int().positive().max(32 * 1048576),
  segments: z.array(z.object({ file: z.literal("flash.bin"), offset: z.literal(0), size: z.number().int().positive(), sha256: z.string().regex(/^[a-f0-9]{64}$/i) })).length(1) });

async function directory(root: string, relative: string) {
  try { return await firmwarePath(root, relative); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined; throw error; }
}
async function jsonFile(root: string, relative: string, maxBytes: number) {
  const filename = await firmwarePath(root, relative);
  if ((await fs.stat(filename)).size > maxBytes) throw new Error("Metadata file exceeds its size limit");
  return fs.readFile(filename, "utf8");
}
interface DeleteReview { root: string; diagramId: string; backup: FirmwareBackupInfo; fingerprint: string; expires: number; deleted?: boolean }
export class FirmwareRecords {
  private deletions = new Map<string, DeleteReview>();
  constructor(private lockRoot: string, private liveJob: (root: string, id: string) => FirmwareJob | undefined = () => undefined) {}

  private summary(root: string, job: FirmwareJob): FirmwareHistoryItem {
    return { id: job.id, action: job.action, status: job.status === "running" && !this.liveJob(root, job.id) ? "unknown" : job.status,
      phase: job.phase, startedAt: job.startedAt, finishedAt: job.finishedAt, port: job.port, device: job.device,
      error: job.error?.slice(0, 300), backup: job.backup,
      firmware: job.firmware ? { name: job.firmware.name, version: job.firmware.version, fingerprint: job.firmware.fingerprint } : undefined };
  }
  private async record(root: string, id: string) {
    if (!uuid.test(id)) throw new Error("Invalid operation ID");
    // Read the confined file first, so an ID from a different project cannot use the live-job cache.
    const saved = recordSchema.parse(JSON.parse(await jsonFile(root, `firmware/runs/${id}.json`, 128 * 1024)));
    if (saved.id !== id) throw new Error("Operation ID does not match its record");
    return this.liveJob(root, id) ?? saved;
  }
  private async history(root: string, req: FirmwareRequest): Promise<FirmwareReply> {
    if (req.historyAction === "get") {
      const job = await this.record(root, req.jobId ?? "");
      const summary = this.summary(root, job);
      const logs = job.logs.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "");
      const count = req.tailCharacters ?? 2000;
      return { record: { ...summary, error: job.error?.slice(0, 2000), firmware: job.firmware,
        ...(req.includeLogs ? { logs: logs.slice(-count), logCharacters: logs.length, logsTruncated: logs.length > count } : {}) } };
    }
    const dir = await directory(root, "firmware/runs");
    if (!dir) return { history: { items: [], totalCount: 0, offset: 0, skipped: 0 } };
    const names = (await fs.readdir(dir, { withFileTypes: true })).filter(entry => entry.isFile() && uuid.test(entry.name.replace(/\.json$/, "")) && entry.name.endsWith(".json"));
    if (names.length > 10000) throw new Error("History exceeds 10,000 records; archive older operation records in the project before browsing.");
    const candidates = await Promise.all(names.map(async entry => ({ id: entry.name.slice(0, -5), modified: (await fs.stat(await firmwarePath(root, `firmware/runs/${entry.name}`))).mtimeMs })));
    candidates.sort((a, b) => b.modified - a.modified || b.id.localeCompare(a.id));
    const offset = req.offset ?? 0, limit = req.limit ?? 5;
    const items: FirmwareHistoryItem[] = []; let cursor = offset, skipped = 0;
    while (cursor < candidates.length && items.length < limit) {
      const candidate = candidates[cursor++]!;
      try { items.push(this.summary(root, await this.record(root, candidate.id))); } catch { skipped++; }
    }
    return { history: { items, totalCount: candidates.length, offset, ...(cursor < candidates.length ? { nextOffset: cursor } : {}), skipped } };
  }
  private async inspectBackup(root: string, id: string): Promise<{ info: FirmwareBackupInfo; fingerprint: string; files: string[] }> {
    if (!backupId.test(id)) throw new Error("Invalid backup ID");
    const relative = `firmware/backups/${id}`;
    const info: FirmwareBackupInfo = { id, path: `${relative}/manifest.json`, bytes: 0, status: "incomplete", canDelete: true };
    const dir = await firmwarePath(root, relative);
    if (!(await fs.stat(dir)).isDirectory()) throw new Error("Backup is not a directory");
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const identities = []; const files: string[] = [];
    let manifest = "", binaryBytes: number | undefined;
    for (const entry of entries) {
      if (entry.isSymbolicLink() || !entry.isFile()) {
        info.canDelete = false; info.sizeIncomplete = true; info.problem = "Contains linked or nested files; manage this folder manually."; continue;
      }
      const filename = await firmwarePath(root, `${relative}/${entry.name}`), stat = await fs.lstat(filename);
      info.bytes += stat.size;
      if (!["flash.bin", "manifest.json"].includes(entry.name)) { info.canDelete = false; info.problem = "Contains unexpected files; manage this folder manually."; continue; }
      files.push(entry.name);
      identities.push({ name: entry.name, size: stat.size, ino: stat.ino, dev: stat.dev, modified: stat.mtimeMs, changed: stat.ctimeMs });
      if (entry.name === "flash.bin") binaryBytes = stat.size;
      if (entry.name === "manifest.json") {
        try { manifest = await jsonFile(root, `${relative}/manifest.json`, 65536); }
        catch { info.status = "invalid"; info.problem ??= "Manifest exceeds its size limit."; }
      }
    }
    if (manifest) {
      try {
        const metadata = backupSchema.parse(JSON.parse(manifest));
        info.board = metadata.board; info.mac = metadata.sourceMac; info.createdAt = metadata.createdAt;
        if (metadata.flashBytes === binaryBytes && metadata.segments[0]?.size === binaryBytes) info.status = "ready";
        else info.problem ??= "Backup binary is missing or its size differs from the manifest.";
      } catch { info.status = "invalid"; info.problem ??= "Backup manifest is invalid."; }
    } else info.problem ??= "Backup manifest is missing.";
    identities.sort((a, b) => a.name.localeCompare(b.name));
    return { info, fingerprint: hash(JSON.stringify(identities) + manifest + String(info.canDelete)), files };
  }
  private async backups(root: string, req: FirmwareRequest): Promise<FirmwareReply> {
    const dir = await directory(root, "firmware/backups");
    const names = dir ? (await fs.readdir(dir, { withFileTypes: true })).filter(entry => (entry.isDirectory() || entry.isSymbolicLink()) && backupId.test(entry.name)).map(entry => entry.name).sort().reverse() : [];
    const offset = req.offset ?? 0, limit = req.limit ?? 10;
    const page: FirmwareBackupInfo[] = []; let totalBytes = 0, sizeIncomplete = false;
    // Read file metadata only; do not hash/load full flash images to show storage sizes.
    for (const [index, id] of names.entries()) {
      let info: FirmwareBackupInfo;
      try { info = (await this.inspectBackup(root, id)).info; }
      catch { info = { id, path: `firmware/backups/${id}/manifest.json`, bytes: 0, status: "invalid", canDelete: false, sizeIncomplete: true, problem: "Linked or inaccessible backup folder." }; }
      totalBytes += info.bytes;
      sizeIncomplete ||= info.sizeIncomplete === true;
      if (index >= offset && index < offset + limit) page.push(info);
    }
    return { storage: { backups: page, totalBytes, totalCount: names.length, offset, ...(sizeIncomplete ? { sizeIncomplete: true } : {}), ...(offset + limit < names.length ? { nextOffset: offset + limit } : {}) } };
  }
  async request(root: string, req: FirmwareRequest): Promise<FirmwareReply> {
    if (req.action === "history") return this.history(root, req);
    if (req.action === "backups") return this.backups(root, req);
    for (const [token, review] of this.deletions) if (review.expires < Date.now()) this.deletions.delete(token);
    if (req.action === "prepare-delete-backup") {
      const inspected = await this.inspectBackup(root, req.backupId ?? "");
      if (!inspected.info.canDelete) throw new Error(inspected.info.problem);
      if (this.deletions.size >= 50) throw new Error("Too many pending backup removal reviews");
      const token = randomUUID(), expires = Date.now() + 5 * 60000;
      this.deletions.set(token, { root, diagramId: req.diagramId, backup: inspected.info, fingerprint: inspected.fingerprint, expires });
      return { deletePlan: { token, backup: inspected.info, expiresAt: new Date(expires).toISOString() } };
    }
    if (req.action !== "delete-backup") throw new Error("Unsupported storage request");
    const review = req.token && this.deletions.get(req.token);
    if (!review || review.root !== root || review.diagramId !== req.diagramId || review.expires < Date.now()) throw new Error("Review this backup removal again");
    if (review.deleted) return { deletedBackupId: review.backup.id };
    const lock = await acquireFirmwareLock(this.lockRoot, storageLockKey(root));
    try {
      const inspected = await this.inspectBackup(root, review.backup.id);
      if (!inspected.info.canDelete || inspected.fingerprint !== review.fingerprint) throw new Error("Backup changed after review. Review removal again.");
      const dir = await firmwarePath(root, `firmware/backups/${review.backup.id}`);
      // Only the individually validated files are removed; never recursively delete a computed path.
      for (const name of inspected.files) await fs.unlink(await firmwarePath(root, `firmware/backups/${review.backup.id}/${name}`));
      await fs.rmdir(dir);
      review.deleted = true;
      return { deletedBackupId: review.backup.id };
    } finally { await lock.release(); }
  }
}
