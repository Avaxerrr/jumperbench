import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { afterEach, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { DeviceFirmware, inspectFirmwarePackage, type FirmwareRunner } from "../deviceFirmware.js";
import { DiagramStateStore } from "../store.js";
import { LiveViewerServer } from "../liveServer.js";
import { createJumperBenchMcpServer } from "../mcpServer.js";
import type { FirmwareDevice, FirmwareJob } from "@jumperbench/core";

const cleanups: Array<() => Promise<unknown>> = [];
afterEach(async () => { for (const run of cleanups.splice(0).reverse()) await run(); });
const device: FirmwareDevice = { chip: "esp32s3", mac: "aa:bb:cc:dd:ee:ff", flashBytes: 1048576, description: "ESP32-S3 test fixture" };
const digest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
async function fixture(board = device) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-firmware-"));
  cleanups.push(() => fs.rm(dir, { recursive: true, force: true }));
  const root = path.join(dir, "project"); await fs.mkdir(path.join(root, "firmware"), { recursive: true });
  const image = Buffer.alloc(4096); image[0] = 0xe9; image.writeUInt16LE(9, 12);
  await fs.writeFile(path.join(root, "firmware", "merged.bin"), image);
  const manifest = { format: "jumperbench-firmware-v1", name: "Fixture firmware", chip: "esp32s3", board: "Fixture board", flashBytes: board.flashBytes,
    segments: [{ file: "merged.bin", offset: 0, size: image.length, sha256: digest(image) }] };
  await fs.writeFile(path.join(root, "firmware", "manifest.json"), JSON.stringify(manifest));
  const store = new DiagramStateStore(path.join(dir, "store"));
  await store.openDiagram({ id: "bench", title: "Bench", boards: [], wires: [] }); await store.linkWorkspace("bench", root);
  const runs: any[] = [];
  let failBackup = false, finish: (() => void) | undefined, hold = false;
  const runner: FirmwareRunner = async (_python, args, input: any, emit) => {
    if (!args.includes("-u")) return;
    if (input.action === "ports") { emit({ kind: "ports", ports: [{ path: "COM9", description: "Fixture serial device" }] }); return; }
    runs.push(input); emit({ kind: "device", device: board });
    if (hold) await new Promise<void>(resolve => { finish = resolve; });
    if (input.backupDirectory) {
      if (failBackup) { emit({ kind: "error", message: "Backup verification failed. Flashing was not started." }); throw new Error("backup failed"); }
      await fs.writeFile(path.join(input.backupDirectory, "flash.bin"), image);
      await fs.writeFile(path.join(input.backupDirectory, "manifest.json"), JSON.stringify({ ...manifest, sourceMac: device.mac, segments: [{ ...manifest.segments[0], file: "flash.bin" }] }));
      emit({ kind: "backup", path: input.backupRelative, sha256: digest(image), size: image.length });
    }
    emit({ kind: "complete" });
  };
  const api = new DeviceFirmware(store, runner, "fixture-python", path.join(dir, "locks"));
  const wait = async (job: FirmwareJob) => {
    for (let i = 0; i < 100 && job.status === "running"; i++) await new Promise(resolve => setTimeout(resolve, 5));
    expect(job.status).not.toBe("running"); return job;
  };
  const probe = async () => { const result = await api.request({ action: "probe", diagramId: "bench", port: "COM9" }); await wait(result.job!); };
  return { dir, root, image, manifest, store, api, runner, runs, wait, probe, failBackup: () => { failBackup = true; }, hold: () => { hold = true; }, finish: () => finish?.() };
}

it("validates target, image headers, hashes, paths, flash capacity and backup identity", async () => {
  const f = await fixture();
  expect((await inspectFirmwarePackage(f.root, "firmware/manifest.json", device)).segments).toHaveLength(1);
  expect((await inspectFirmwarePackage(f.root, "firmware/merged.bin", device)).segments[0]?.offset).toBe(0);
  await expect(inspectFirmwarePackage(f.root, "firmware/manifest.json", { ...device, flashBytes: 2097152 })).rejects.toThrow("flash size");
  await fs.writeFile(path.join(f.root, "firmware", "manifest.json"), JSON.stringify({ ...f.manifest, sourceMac: "00:00:00:00:00:00" }));
  await expect(inspectFirmwarePackage(f.root, "firmware/manifest.json", device)).rejects.toThrow("another board");
  await fs.writeFile(path.join(f.root, "firmware", "manifest.json"), JSON.stringify({ ...f.manifest, segments: [{ ...f.manifest.segments[0], file: "../secret.bin" }] }));
  await expect(inspectFirmwarePackage(f.root, "firmware/manifest.json", device)).rejects.toThrow("Invalid project firmware path");
  await fs.writeFile(path.join(f.root, "firmware", "manifest.json"), JSON.stringify(f.manifest));
  await fs.writeFile(path.join(f.root, "firmware", "merged.bin"), Buffer.alloc(4096));
  await expect(inspectFirmwarePackage(f.root, "firmware/manifest.json", device)).rejects.toThrow("checksum");
  await expect(inspectFirmwarePackage(f.root, "firmware/merged.bin", device)).rejects.toThrow("bootloader");
});
it("bundles real firmware choices, stages verified images without flashing, and requires clean storage for environment switches", async () => {
  const f = await fixture({ ...device, flashBytes: 16777216 });
  const catalog = await f.api.request({ action: "catalog", diagramId: "bench" });
  expect(catalog.releases?.map(r => r.id)).toEqual(["jb-stock", "micropython", "micropython-octal"]);
  await expect(f.api.request({ action: "stage", diagramId: "bench", port: "COM9", releaseId: "jb-stock" })).rejects.toThrow("Identify");
  await f.probe();
  for (const release of catalog.releases!) {
    const staged = await f.api.request({ action: "stage", diagramId: "bench", port: "COM9", releaseId: release.id });
    const inspected = await inspectFirmwarePackage(f.root, staged.stagedPath!, { ...device, flashBytes: 16777216 });
    expect(inspected.segments[0]?.size).toBeGreaterThan(300000);
    const review = await f.api.request({ action: "prepare", operation: "flash", diagramId: "bench", port: "COM9", packagePath: staged.stagedPath, backupFirst: false, eraseAll: false });
    expect(review.plan).toMatchObject({ backupFirst: false, eraseAll: true });
    if (release.id === "jb-stock") {
      const filename = path.join(f.root, staged.stagedPath!); const original = await fs.readFile(filename, "utf8");
      await fs.writeFile(filename, JSON.stringify({ ...JSON.parse(original), requiresErase: false }, null, 2));
      await expect(f.api.request({ action: "stage", diagramId: "bench", port: "COM9", releaseId: release.id })).rejects.toThrow("edited on disk");
      await fs.writeFile(filename, original);
    }
  }
  expect(f.runs.map(run => run.action)).toEqual(["probe"]);
  const small = await fixture(); await small.probe();
  await expect(small.api.request({ action: "stage", diagramId: "bench", port: "COM9", releaseId: "jb-stock" })).rejects.toThrow("larger flash");
});
it("imports a merged file into the project without flashing and rejects application images", async () => {
  const f = await fixture();
  const request = { action: "import" as const, diagramId: "bench", filename: "../chosen.bin", fileBase64: f.image.toString("base64") };
  const imported = await f.api.request(request);
  expect(imported.stagedPath).toMatch(/^firmware\/imports\/[a-f0-9]+-chosen.bin$/);
  expect(await fs.readFile(path.join(f.root, imported.stagedPath!))).toEqual(f.image);
  expect(await f.api.request(request)).toEqual(imported);
  await expect(f.api.request({ ...request, fileBase64: Buffer.alloc(4096).toString("base64") })).rejects.toThrow("bootloader");
  expect(f.runs).toEqual([]);
});
it("uses runtime commands without a flash probe, validates projects and rejects malformed device state", async () => {
  const f = await fixture(); const commands: unknown[] = [];
  let malformed = false;
  const runtimeRunner: FirmwareRunner = async (python, args, input: any, emit, log, pid) => {
    if (!input?.runtimeKind) return f.runner(python, args, input, emit, log, pid);
    commands.push(input.command);
    emit({ kind: "runtime", runtime: { firmware: "jb-stock", version: "0.1.0", project: malformed ? { pins: "bad" } : { version: 1, autostart: false, pins: [], rules: [] }, values: [] } });
  };
  const api = new DeviceFirmware(f.store, runtimeRunner, "fixture-python", path.join(f.dir, "locks"));
  const base = { action: "runtime" as const, diagramId: "bench", port: "COM9", runtimeKind: "jb-stock" as const };
  expect((await api.request(base)).runtime?.firmware).toBe("jb-stock");
  expect(f.runs).toEqual([]); // no bootloader probe, reset, backup or flash
  await expect(api.request({ ...base, command: { command: "configure", project: { version: 1, autostart: false, pins: [{ pin: 19, mode: "output", value: 1 }], rules: [] } } })).rejects.toThrow("Reserved");
  expect(commands).toHaveLength(1);
  malformed = true;
  await expect(api.request(base)).rejects.toThrow();
  f.hold(); const held = await f.api.request({ action: "probe", diagramId: "bench", port: "COM9" });
  await expect(api.request(base)).rejects.toThrow("already in use");
  f.finish(); await f.wait(held.job!);
});
it("binds manual download mode and conservative transfer speed into the reviewed operation", async () => {
  const f = await fixture();
  const identified = await f.api.request({ action: "probe", diagramId: "bench", port: "COM9", bootMode: "manual", baud: 115200 }); await f.wait(identified.job!);
  expect(f.runs[0]).toMatchObject({ bootMode: "manual", baud: 115200 });
  const review = await f.api.request({ action: "prepare", diagramId: "bench", port: "COM9", operation: "flash", packagePath: "firmware/merged.bin", bootMode: "manual", baud: 115200 });
  expect(review.plan).toMatchObject({ bootMode: "manual", baud: 115200 });
  const started = await f.api.request({ action: "start", diagramId: "bench", token: review.plan!.token, bootMode: "auto", baud: 460800 }); await f.wait(started.job!);
  expect(f.runs.at(-1)).toMatchObject({ bootMode: "manual", baud: 115200 });
});
it("records the exact named/versioned artifact before a failed installation and preserves it in history", async () => {
  const f = await fixture(); await f.probe();
  await fs.writeFile(path.join(f.root, "firmware/manifest.json"), JSON.stringify({ ...f.manifest, version: "2.3.4" }));
  f.failBackup();
  const review = await f.api.request({ diagramId: "bench", action: "prepare", operation: "flash", port: "COM9", packagePath: "firmware/manifest.json" });
  const started = await f.api.request({ diagramId: "bench", action: "start", token: review.plan!.token }); await f.wait(started.job!);
  expect(started.job?.status).toBe("failed");
  const saved = JSON.parse(await fs.readFile(path.join(f.root, `firmware/runs/${started.job!.id}.json`), "utf8"));
  expect(saved).toMatchObject({ port: "COM9", firmware: { name: "Fixture firmware", version: "2.3.4", packagePath: "firmware/manifest.json",
    segments: [{ path: "firmware/merged.bin", offset: 0, size: f.image.length, sha256: digest(f.image) }] } });
  expect(saved.firmware.fingerprint).toHaveLength(64);
  const history = await f.api.request({ diagramId: "bench", action: "history", historyAction: "get", jobId: saved.id });
  expect(history.record?.firmware).toEqual(saved.firmware); expect(history.record?.logs).toBeUndefined();
});
it("rejects project junctions before reading or creating backup data", async () => {
  const f = await fixture(); const outside = path.join(f.dir, "outside"); await fs.mkdir(outside);
  await fs.symlink(outside, path.join(f.root, "firmware", "linked"), process.platform === "win32" ? "junction" : "dir");
  await expect(inspectFirmwarePackage(f.root, "firmware/linked/manifest.json", device)).rejects.toThrow("Linked");
});
it("requires identification and review, defaults to backup first, and persists the backup and run", async () => {
  const f = await fixture();
  await expect(f.api.request({ action: "start", diagramId: "bench" })).rejects.toThrow("Review");
  await expect(f.api.request({ action: "prepare", diagramId: "bench", operation: "flash", port: "COM9", packagePath: "firmware/manifest.json" })).rejects.toThrow("Identify");
  await f.probe();
  const { plan } = await f.api.request({ action: "prepare", diagramId: "bench", operation: "flash", port: "COM9", packagePath: "firmware/manifest.json" });
  expect(plan).toMatchObject({ backupFirst: true, eraseAll: false, device });
  expect(f.runs.map(run => run.action)).toEqual(["probe"]);
  const { job } = await f.api.request({ action: "start", diagramId: "bench", token: plan!.token }); await f.wait(job!);
  expect(job?.status).toBe("succeeded"); expect(job?.backup?.path).toMatch(/^firmware\/backups\/.*\/manifest.json$/);
  expect(JSON.parse(await fs.readFile(path.join(f.root, job!.backup!.path), "utf8"))).toHaveProperty("sourceMac", device.mac);
  expect(f.runs[1]).toMatchObject({ expectedMac: device.mac, flashBytes: device.flashBytes, eraseAll: false });
  expect(JSON.parse(await fs.readFile(path.join(f.root, "firmware", "runs", `${job!.id}.json`), "utf8"))).toHaveProperty("status", "succeeded");
  const retry = await f.api.request({ action: "start", diagramId: "bench", token: plan!.token });
  expect(retry.job?.id).toBe(job?.id); expect(f.runs).toHaveLength(2);
});
it("rejects a changed package between review and start and stops when backup fails", async () => {
  const f = await fixture(); await f.probe();
  const request = { action: "prepare" as const, diagramId: "bench", operation: "flash" as const, port: "COM9", packagePath: "firmware/merged.bin" };
  const { plan } = await f.api.request(request);
  const changed = Buffer.from(f.image); changed[100] = 1;
  await fs.writeFile(path.join(f.root, "firmware", "merged.bin"), changed);
  await expect(f.api.request({ action: "start", diagramId: "bench", token: plan!.token })).rejects.toThrow("changed after review");
  const updated = await f.api.request(request); f.failBackup();
  const { job } = await f.api.request({ action: "start", diagramId: "bench", token: updated.plan!.token }); await f.wait(job!);
  expect(job?.status).toBe("failed"); expect(job?.error).toContain("Backup verification failed"); expect(job?.backup).toBeUndefined();
});
it("locks a selected port across service instances", async () => {
  const f = await fixture(); f.hold();
  const { job } = await f.api.request({ action: "probe", diagramId: "bench", port: "COM9" });
  const other = new DeviceFirmware(f.store, f.runner, "fixture-python", path.join(f.dir, "locks"));
  await expect(other.request({ action: "probe", diagramId: "bench", port: "COM9" })).rejects.toThrow("already in use");
  f.finish(); await f.wait(job!);
});
it("exposes only app-side firmware tools and rejects foreign-origin HTTP operations", async () => {
  const f = await fixture(); const live = new LiveViewerServer({ store: f.store, port: 0 });
  const url = await live.start(); cleanups.push(() => live.stop());
  const response = await fetch(`${url}/api/firmware`, { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://example.com" }, body: JSON.stringify({ diagramId: "bench", action: "setup" }) });
  expect(response.ok).toBe(false);
  const { server } = createJumperBenchMcpServer({ dataDir: path.join(f.dir, "store") });
  const client = new Client({ name: "firmware-test", version: "1" }); const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([client.connect(a), server.connect(b)]); cleanups.push(() => client.close(), () => server.close());
  expect((await client.listTools()).tools.find(tool => tool.name === "device_firmware")?._meta).toMatchObject({ ui: { visibility: ["app"] } });
  expect((await client.listTools()).tools.some(tool => tool.name === "device_runtime")).toBe(true);
});
