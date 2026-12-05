import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { DeviceFirmware } from "../deviceFirmware.js";
import { DiagramStateStore } from "../store.js";
import { acquireFirmwareLock, storageLockKey } from "../firmwareFiles.js";
import { createJumperBenchMcpServer } from "../mcpServer.js";

const cleanups: Array<() => Promise<unknown>> = [];
afterEach(async () => { vi.restoreAllMocks(); for (const cleanup of cleanups.splice(0).reverse()) await cleanup(); });
async function fixture() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-records-"));
  cleanups.push(() => fs.rm(dir, { recursive: true, force: true }));
  const root = path.join(dir, "project"), dataDir = path.join(dir, "store"), lockRoot = path.join(dir, "locks");
  await fs.mkdir(path.join(root, "firmware/runs"), { recursive: true });
  const store = new DiagramStateStore(dataDir); await store.openDiagram({ id: "bench", title: "Fixture", boards: [], wires: [] }); await store.linkWorkspace("bench", root);
  const runner = vi.fn(async () => { throw new Error("Storage requests must not touch a device"); });
  const api = new DeviceFirmware(store, runner, "unused-python", lockRoot);
  const request = (args: Omit<Parameters<typeof api.request>[0], "diagramId">) => api.request({ diagramId: "bench", ...args });
  const addBackup = async (id = "2026-12-05T00-00-00-000Z-fixture") => {
    const folder = path.join(root, "firmware/backups", id); await fs.mkdir(folder, { recursive: true });
    const image = Buffer.alloc(1048576, 1), sha256 = createHash("sha256").update(image).digest("hex");
    const manifest = { format: "jumperbench-firmware-v1", chip: "esp32s3", board: "Fixture board", sourceMac: "aa:bb:cc:dd:ee:ff", createdAt: "2026-12-05T00:00:00Z", flashBytes: image.length, segments: [{ file: "flash.bin", offset: 0, size: image.length, sha256 }] };
    await fs.writeFile(path.join(folder, "flash.bin"), image); await fs.writeFile(path.join(folder, "manifest.json"), JSON.stringify(manifest));
    return { id, folder, manifest, image };
  };
  const addRun = async (overrides = {}, modified = Date.now()) => {
    const id = randomUUID(), record = { id, action: "flash", status: "succeeded", phase: "Firmware written and verified", startedAt: "2026-12-05T00:00:00Z", logs: "x".repeat(3000) + "TAIL-MARKER", ...overrides };
    const filename = path.join(root, "firmware/runs", `${id}.json`); await fs.writeFile(filename, JSON.stringify(record)); await fs.utimes(filename, modified / 1000, modified / 1000);
    return record;
  };
  return { dir, root, store, dataDir, lockRoot, runner, request, addBackup, addRun };
}
it("paginates compact history, excludes logs by default and exposes only a bounded requested log tail", async () => {
  const f = await fixture(); const first = await f.addRun({}, 1000); const latest = await f.addRun({ status: "failed", error: "failure ".repeat(100) }, 2000);
  const page = await f.request({ action: "history", limit: 1 });
  expect(page.history?.items.map(item => item.id)).toEqual([latest.id]);
  expect(page.history?.items[0]?.error?.length).toBe(300); expect(JSON.stringify(page)).not.toContain("TAIL-MARKER");
  const second = await f.request({ action: "history", offset: page.history!.nextOffset, limit: 1 });
  expect(second.history?.items[0]?.id).toBe(first.id);
  expect((await f.request({ action: "history", historyAction: "get", jobId: first.id })).record?.logs).toBeUndefined();
  const detail = await f.request({ action: "history", historyAction: "get", jobId: first.id, includeLogs: true, tailCharacters: 32 });
  expect(detail.record?.logs).toHaveLength(32); expect(detail.record?.logs).toContain("TAIL-MARKER"); expect(detail.record?.logsTruncated).toBe(true);
  expect(detail.record?.firmware).toBeUndefined(); // Never invent identity for historical files.
  expect(f.runner).not.toHaveBeenCalled();
});
it("handles corrupt and unfinished records, path attacks and linked metadata safely", async () => {
  const f = await fixture(); const running = await f.addRun({ status: "running" });
  const broken = path.join(f.root, "firmware/runs", `${randomUUID()}.json`); await fs.writeFile(broken, "broken");
  const page = await f.request({ action: "history" }); expect(page.history?.skipped).toBe(1); expect(page.history?.items[0]?.status).toBe("unknown");
  await expect(f.request({ action: "history", historyAction: "get", jobId: "../escape" })).rejects.toThrow();
  await expect(f.request({ action: "prepare-delete-backup", backupId: "../escape" })).rejects.toThrow();
  const original = path.join(f.root, "firmware/runs"); const outside = path.join(f.dir, "outside-runs"); await fs.rename(original, outside); await fs.symlink(outside, original, process.platform === "win32" ? "junction" : "dir");
  await expect(f.request({ action: "history", historyAction: "get", jobId: running.id })).rejects.toThrow("Linked");
});
it("counts backup bytes and requires a fresh, scoped deletion review; successful repeats are idempotent", async () => {
  const f = await fixture(); const backup = await f.addBackup(); const keep = await f.addBackup("keep");
  const inventory = await f.request({ action: "backups", limit: 1 });
  expect(inventory.storage?.totalCount).toBe(2); expect(inventory.storage?.totalBytes).toBeGreaterThan(2 * 1048576); expect(inventory.storage?.nextOffset).toBe(1);
  expect(inventory.storage?.backups[0]).toMatchObject({ mac: "aa:bb:cc:dd:ee:ff", status: "ready", canDelete: true });
  await expect(f.request({ action: "delete-backup" })).rejects.toThrow("Review");
  const review = await f.request({ action: "prepare-delete-backup", backupId: backup.id });
  await fs.writeFile(path.join(backup.folder, "manifest.json"), JSON.stringify({ ...backup.manifest, board: "Edited" }));
  await expect(f.request({ action: "delete-backup", token: review.deletePlan!.token })).rejects.toThrow("changed after review");
  expect(await fs.readFile(path.join(backup.folder, "flash.bin"))).toEqual(backup.image);
  const fresh = await f.request({ action: "prepare-delete-backup", backupId: backup.id });
  expect(await f.request({ action: "delete-backup", token: fresh.deletePlan!.token })).toEqual({ deletedBackupId: backup.id });
  expect(await f.request({ action: "delete-backup", token: fresh.deletePlan!.token })).toEqual({ deletedBackupId: backup.id });
  await expect(fs.access(backup.folder)).rejects.toThrow(); expect((await fs.stat(path.join(keep.folder, "flash.bin"))).size).toBe(1048576);
  expect((await f.request({ action: "backups" })).storage?.totalCount).toBe(1); expect(f.runner).not.toHaveBeenCalled();
});
it("rejects expired/cross-project reviews, unexpected files and junctions; serializes removal with firmware storage", async () => {
  const f = await fixture(); const backup = await f.addBackup();
  const review = await f.request({ action: "prepare-delete-backup", backupId: backup.id });
  const lock = await acquireFirmwareLock(f.lockRoot, storageLockKey(await fs.realpath(f.root)));
  await expect(f.request({ action: "delete-backup", token: review.deletePlan!.token })).rejects.toThrow("storage is in use"); await lock.release();
  await f.store.openDiagram({ id: "other", title: "Other", boards: [], wires: [] }); await f.store.linkWorkspace("other", f.root);
  const other = new DeviceFirmware(f.store, f.runner, "unused-python", f.lockRoot);
  await expect(other.request({ diagramId: "other", action: "delete-backup", token: review.deletePlan!.token })).rejects.toThrow("Review");
  const future = Date.now() + 6 * 60000; vi.spyOn(Date, "now").mockReturnValue(future);
  await expect(f.request({ action: "delete-backup", token: review.deletePlan!.token })).rejects.toThrow("Review"); vi.restoreAllMocks();
  await fs.writeFile(path.join(backup.folder, "user-note.txt"), "Keep this");
  await expect(f.request({ action: "prepare-delete-backup", backupId: backup.id })).rejects.toThrow("unexpected files");
  const linked = path.join(f.root, "firmware/backups/linked"); await fs.symlink(backup.folder, linked, process.platform === "win32" ? "junction" : "dir");
  const inventory = await f.request({ action: "backups" });
  expect(inventory.storage?.backups.find(item => item.id === "linked")).toMatchObject({ canDelete: false, sizeIncomplete: true });
  await expect(f.request({ action: "prepare-delete-backup", backupId: "linked" })).rejects.toThrow("Linked");
});
it("exposes summaries and optional log tails through the read-only MCP tool, without deletion access", async () => {
  const f = await fixture(); const run = await f.addRun(); await f.addBackup();
  const { server } = createJumperBenchMcpServer({ dataDir: f.dataDir }); const client = new Client({ name: "history-test", version: "1" }); const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([client.connect(a), server.connect(b)]); cleanups.push(() => client.close(), () => server.close());
  expect((await client.listTools()).tools.find(tool => tool.name === "device_history")?.annotations?.readOnlyHint).toBe(true);
  const summaries = await client.callTool({ name: "device_history", arguments: { diagramId: "bench", action: "list" } });
  expect(summaries.isError).not.toBe(true); expect(JSON.stringify(summaries)).not.toContain("TAIL-MARKER");
  const detail = await client.callTool({ name: "device_history", arguments: { diagramId: "bench", action: "get", jobId: run.id, includeLogs: true, tailCharacters: 32 } });
  expect(JSON.stringify(detail)).toContain("TAIL-MARKER");
  const rejected = await client.callTool({ name: "device_history", arguments: { diagramId: "bench", action: "delete-backup" } });
  expect(rejected.isError).toBe(true); expect((await f.request({ action: "backups" })).storage?.totalCount).toBe(1);
});
