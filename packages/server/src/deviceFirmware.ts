import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { createHash, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import type { FirmwareArtifact, FirmwareDevice, FirmwareJob, FirmwarePlan, FirmwareReply, FirmwareRequest } from "@jumperbench/core";
import type { DiagramStateStore } from "./store.js";
import { FIRMWARE_WORKER } from "./firmwareWorker.js";
import { esp32s3RuntimeAdapter } from "./devices/esp32s3.js";
const { worker: DEVICE_RUNTIME_WORKER, commandSchema: stockCommandSchema, projectSchema: stockProjectSchema } = esp32s3RuntimeAdapter;
import { firmwarePath, acquireFirmwareLock, storageLockKey } from "./firmwareFiles.js";
import { FirmwareRecords } from "./firmwareRecords.js";
export { firmwarePath } from "./firmwareFiles.js";

export const FirmwareRequestSchema = z.object({
  diagramId: z.string().min(1), action: z.enum(["status", "setup", "ports", "packages", "probe", "prepare", "start", "job", "catalog", "stage", "import", "runtime", "history", "backups", "prepare-delete-backup", "delete-backup"]),
  port: z.string().max(256).optional(), operation: z.enum(["backup", "flash"]).optional(),
  packagePath: z.string().max(1024).optional(), backupFirst: z.boolean().optional(), eraseAll: z.boolean().optional(),
  token: z.string().uuid().optional(), jobId: z.string().uuid().optional(),
  releaseId: z.enum(["jb-stock", "micropython", "micropython-octal"]).optional(),
  filename: z.string().max(200).optional(), fileBase64: z.string().max(44739244).optional(),
  runtimeKind: z.enum(["auto", "jb-stock", "micropython", "serial"]).optional(), command: z.record(z.string(), z.unknown()).optional(),
  bootMode: z.enum(["auto", "manual"]).optional(), baud: z.union([z.literal(115200), z.literal(460800)]).optional(),
  historyAction: z.enum(["list", "get"]).optional(), limit: z.number().int().min(1).max(20).optional(), offset: z.number().int().min(0).max(100000).optional(),
  includeLogs: z.boolean().optional(), tailCharacters: z.number().int().min(1).max(12000).optional(), backupId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,120}$/).optional(),
});
const segmentSchema = z.object({ file: z.string(), offset: z.number().int().min(0).max(32 * 1024 * 1024),
  size: z.number().int().positive().max(32 * 1024 * 1024), sha256: z.string().regex(/^[a-f0-9]{64}$/i) });
const packageSchema = z.object({ format: z.literal("jumperbench-firmware-v1"), name: z.string().min(1).max(120),
  chip: z.literal("esp32s3"), board: z.string().min(1).max(160), flashBytes: z.number().int().positive().max(32 * 1024 * 1024),
  sourceMac: z.string().regex(/^(?:[a-f0-9]{2}:){5}[a-f0-9]{2}$/i).optional(),
  requiresErase: z.boolean().optional(),
  version: z.string().min(1).max(80).optional(),
  segments: z.array(segmentSchema).min(1).max(16),
});
const sha = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const toolsRoot = path.join(os.homedir(), ".jumperbench-tools");
export const firmwarePython = path.join(toolsRoot, "esptool-5.7.0", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
export type FirmwareRunner = (python: string, args: string[], input: unknown, emit: (event: Record<string, any>) => void, log: (line: string) => void, onPid?: (pid: number) => void) => Promise<void>;
export const runFirmwareProcess: FirmwareRunner = (python, args, input, emit, log, onPid) => new Promise((resolve, reject) => {
  const child = spawn(python, args, { shell: false, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
  if (child.pid) onPid?.(child.pid);
  let buffer = "", timedOut = false;
  const timeout = args.includes(FIRMWARE_WORKER) || args.includes("pip") || args.includes("venv") ? 30 * 60 * 1000 : args.includes(DEVICE_RUNTIME_WORKER) ? 20000 : 10000;
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, timeout);
  child.stdout.on("data", (chunk: Buffer) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/); buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (line.startsWith("JB_EVENT ")) {
        try { emit(JSON.parse(line.slice(9))); } catch { log("Invalid worker message"); }
      } else log(line);
    }
    if (buffer.length > 65536) { log(buffer.slice(-8192)); buffer = ""; }
  });
  child.stderr.on("data", (bytes: Buffer) => log(bytes.toString().replace(/\x1b\[[0-9;]*[A-Za-z]/g, "")));
  child.on("error", (error) => { clearTimeout(timer); reject(error); });
  child.on("close", (code) => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error(timedOut ? "Operation timed out. Check the board before retrying." : `Flashing tool exited with code ${code ?? "unknown"}.`)); });
  child.stdin.on("error", () => {});
  child.stdin.end(input === undefined ? undefined : JSON.stringify(input));
});

export async function inspectFirmwarePackage(root: string, relative: string, device: FirmwareDevice) {
  if (relative.startsWith("firmware/") && relative.endsWith(".bin") && !relative.startsWith("firmware/backups/")) {
    const filename = await firmwarePath(root, relative);
    const stat = await fs.stat(filename);
    if (!stat.isFile() || stat.size < 24 || stat.size > device.flashBytes) throw new Error("The merged image is empty, incomplete or too large for this board");
    const data = await fs.readFile(filename);
    if (data[0] !== 0xe9 || data.readUInt16LE(12) !== 9) throw new Error("Choose a merged ESP32-S3 image with its bootloader at offset zero");
    const checksum = sha(data);
    return { pkg: { name: path.basename(relative), version: undefined, board: "User-supplied merged ESP32-S3 image", sourceMac: undefined, flashBytes: device.flashBytes, requiresErase: false },
      segments: [{ filename, offset: 0, size: data.length, sha256: checksum }], fingerprint: checksum };
  }
  if (!relative.startsWith("firmware/") || !relative.endsWith(".json")) throw new Error("Choose a package manifest inside the project's firmware folder");
  const filename = await firmwarePath(root, relative);
  if ((await fs.stat(filename)).size > 65536) throw new Error("Firmware manifest is too large");
  const raw = await fs.readFile(filename, "utf8");
  const pkg = packageSchema.parse(JSON.parse(raw));
  if (pkg.flashBytes !== device.flashBytes) throw new Error("Package flash size does not match the detected board");
  if (pkg.sourceMac && pkg.sourceMac.toLowerCase() !== device.mac.toLowerCase()) throw new Error("This backup belongs to another board. Restore it to its original board.");
  let previousEnd = 0, sectorEnd = 0;
  const segments = [];
  for (const part of [...pkg.segments].sort((a, b) => a.offset - b.offset)) {
    if (part.offset % 4096 !== 0 || part.offset < previousEnd || part.offset < sectorEnd || part.offset + part.size > pkg.flashBytes) throw new Error("Firmware segments overlap, are unaligned, or exceed flash capacity");
    const fileRelative = `${path.posix.dirname(relative)}/${part.file}`;
    const binary = await firmwarePath(root, fileRelative);
    const stat = await fs.stat(binary);
    if (!stat.isFile() || stat.size !== part.size) throw new Error("Firmware binary size does not match its manifest");
    const bytes = await fs.readFile(binary);
    if (sha(bytes) !== part.sha256.toLowerCase()) throw new Error("Firmware checksum mismatch. Nothing was flashed.");
    // Simple install packages include an ESP32-S3 boot image at offset zero.
    if (part.offset === 0 && !pkg.sourceMac && (bytes.length < 24 || bytes[0] !== 0xe9 || bytes.readUInt16LE(12) !== 9)) throw new Error("The package does not contain an ESP32-S3 boot image");
    segments.push({ filename: binary, offset: part.offset, size: part.size, sha256: part.sha256.toLowerCase() });
    previousEnd = part.offset + part.size; sectorEnd = Math.ceil(previousEnd / 4096) * 4096;
  }
  if (segments[0]?.offset !== 0) throw new Error("Simple install packages must include a boot image at offset zero");
  return { pkg, segments, fingerprint: sha(raw + segments.map(part => part.sha256).join("")) };
}

interface PlanRecord { diagramId: string; root: string; plan: FirmwarePlan; packagePath?: string; fingerprint?: string; expires: number; jobId?: string }
interface JobRecord { diagramId: string; root?: string; job: FirmwareJob }
const releaseRoot = fileURLToPath(new URL("../firmware/", import.meta.url));
const releaseSchema = z.object({ id: z.string(), name: z.string(), board: z.string(), version: z.string(), minFlashBytes: z.number().int(),
  file: z.string().regex(/^[a-z-]+\.bin$/), sha256: z.string().regex(/^[a-f0-9]{64}$/), source: z.string(), eraseAll: z.boolean() });
async function releases() {
  const result = [];
  for (const id of ["jb-stock", "micropython", "micropython-octal"]) {
    try { const release = releaseSchema.parse(JSON.parse(await fs.readFile(path.join(releaseRoot, `${id}.json`), "utf8"))); if (release.id === id) result.push(release); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  }
  return result;
}
export class DeviceFirmware {
  private jobs = new Map<string, JobRecord>();
  private plans = new Map<string, PlanRecord>();
  private devices = new Map<string, { device: FirmwareDevice; at: number }>();
  private setupRunning?: string;
  private records: FirmwareRecords;
  constructor(private store: DiagramStateStore, private runner: FirmwareRunner = runFirmwareProcess, private python = firmwarePython, private lockRoot = path.join(toolsRoot, "locks")) {
    this.records = new FirmwareRecords(lockRoot, (root, id) => { const record = this.jobs.get(id); return record?.root === root ? record.job : undefined; });
  }
  private async root(id: string) {
    const linked = await this.store.getWorkspace(id);
    if (!linked) throw new Error("Link this circuit to a project folder before backing up or flashing firmware.");
    return fs.realpath(linked);
  }
  private async executable(exe: string, args: string[]) {
    try { await this.runner(exe, args, undefined, () => {}, () => {}); return true; } catch { return false; }
  }
  private newJob(diagramId: string, action: string, root?: string) {
    for (const [id, record] of this.jobs) if (record.job.status !== "running" && this.jobs.size >= 50) this.jobs.delete(id);
    if ([...this.jobs.values()].filter(r => r.job.status === "running").length >= 4) throw new Error("Wait for an active operation to finish");
    const job: FirmwareJob = { id: randomUUID(), action, status: "running", phase: "Starting", startedAt: new Date().toISOString(), logs: "" };
    this.jobs.set(job.id, { diagramId, root, job }); return job;
  }
  private log(job: FirmwareJob, text: string) { job.logs = `${job.logs}${text}\n`.slice(-12000); }
  private async journal(root: string | undefined, job: FirmwareJob) {
    if (!root) return;
    const dir = await firmwarePath(root, "firmware/runs", true);
    const tmp = path.join(dir, `${job.id}.tmp`), final = path.join(dir, `${job.id}.json`);
    await fs.writeFile(tmp, JSON.stringify(job, null, 2)); await fs.rename(tmp, final);
  }
  private async lock(port: string) {
    return acquireFirmwareLock(this.lockRoot, port);
  }
  private async ports() {
    let ports: NonNullable<FirmwareReply["ports"]> = [];
    await this.runner(this.python, ["-u", "-c", FIRMWARE_WORKER], { action: "ports" }, event => { if (event.kind === "ports") ports = event.ports; }, () => {});
    return ports;
  }
  private async begin(diagramId: string, action: "probe" | "backup" | "flash", port: string, root: string, info?: { plan: FirmwarePlan; segments?: any[]; firmware?: FirmwareArtifact }, connection?: { bootMode?: "auto" | "manual"; baud?: 115200 | 460800 }) {
    if (!(await this.ports()).some(item => item.path === port)) throw new Error("The selected port is no longer connected. Refresh ports and identify the board again.");
    const lock = await this.lock(port);
    let storage: Awaited<ReturnType<typeof acquireFirmwareLock>> | undefined;
    let job: FirmwareJob;
    try {
      if (action !== "probe") storage = await this.lock(storageLockKey(root));
      job = this.newJob(diagramId, action, root); job.port = port;
      if (info?.firmware) job.firmware = info.firmware;
      await this.journal(root, job);
    } catch (error) { await storage?.release(); await lock.release(); throw error; }
    const run = async () => {
      let outcome: FirmwareJob["status"] = "failed";
      try {
        let backupDirectory: string | undefined, backupRelative: string | undefined;
        if (info?.plan.backupFirst || action === "backup") {
          backupRelative = `firmware/backups/${job.startedAt.replace(/[:.]/g, "-")}-${job.id.slice(0, 8)}`;
          backupDirectory = await firmwarePath(root, backupRelative, true);
        }
        let complete = false;
        await this.runner(this.python, ["-u", "-c", FIRMWARE_WORKER], {
          action, port, expectedMac: info?.plan.device.mac, flashBytes: info?.plan.device.flashBytes,
          segments: info?.segments ?? [], backupDirectory, backupRelative, createdAt: job.startedAt, eraseAll: info?.plan.eraseAll ?? false,
          bootMode: info?.plan.bootMode ?? connection?.bootMode ?? "auto", baud: info?.plan.baud ?? connection?.baud ?? 460800,
        }, event => {
          if (event.kind === "phase") { job.phase = event.phase; delete job.percent; }
          if (event.kind === "progress") job.percent = event.percent;
          if (event.kind === "device") job.device = event.device;
          if (event.kind === "backup") job.backup = { path: `${event.path}/manifest.json`, sha256: event.sha256, size: event.size };
          if (event.kind === "error") job.error = event.message;
          if (event.kind === "complete") complete = true;
        }, text => this.log(job, text), pid => { lock.pid(pid); storage?.pid(pid); });
        if (!complete || job.error) throw new Error(job.error ?? "The device did not confirm completion");
        if (job.device) this.devices.set(`${diagramId}:${port}`, { device: job.device, at: Date.now() });
        outcome = "succeeded"; job.phase = action === "probe" ? "Board identified" : action === "backup" ? "Backup saved and verified" : "Firmware written and verified";
      } catch (error) { job.error ??= error instanceof Error ? error.message : String(error); job.phase = "Operation stopped"; }
      finally {
        const completed: FirmwareJob = { ...job, status: outcome, finishedAt: new Date().toISOString() };
        try { await this.journal(root, completed); }
        catch (error) { completed.status = "failed"; completed.error = `Could not save the operation record: ${error}`; }
        try { await lock.release(); }
        catch (error) { completed.status = "failed"; completed.error = `Could not release the device port: ${error}`; }
        try { await storage?.release(); }
        catch (error) { completed.status = "failed"; completed.error = `Could not release backup storage: ${error}`; }
        Object.assign(job, completed);
      }
    };
    void run(); return { job };
  }
  async request(input: FirmwareRequest): Promise<FirmwareReply> {
    const req = FirmwareRequestSchema.parse(input);
    for (const [key, value] of this.plans) if (value.expires < Date.now() && (!value.jobId || this.jobs.get(value.jobId)?.job.status !== "running")) this.plans.delete(key);
    if (req.action === "status") return { workspace: await this.store.getWorkspace(req.diagramId) ?? undefined,
      ready: await this.executable(this.python, ["-c", "import esptool; assert esptool.__version__ == '5.7.0'"]),
      pythonAvailable: await this.executable(process.env.JUMPERBENCH_PYTHON ?? (process.platform === "win32" ? "python" : "python3"), ["--version"]) };
    if (req.action === "setup") {
      if (this.setupRunning && this.jobs.get(this.setupRunning)?.job.status === "running") {
        const existing = this.jobs.get(this.setupRunning)!;
        if (existing.diagramId !== req.diagramId) throw new Error("Flashing tools are already being set up in another view");
        return { job: existing.job };
      }
      const setupLock = await this.lock("tool-setup");
      let job: FirmwareJob;
      try { job = this.newJob(req.diagramId, "setup"); } catch (error) { await setupLock.release(); throw error; }
      this.setupRunning = job.id;
      void (async () => {
        try {
          job.phase = "Creating local flashing tools";
          const base = path.dirname(path.dirname(this.python));
          await this.runner(process.env.JUMPERBENCH_PYTHON ?? (process.platform === "win32" ? "python" : "python3"), ["-m", "venv", base], undefined, () => {}, text => this.log(job, text));
          job.phase = "Installing esptool 5.7.0";
          await this.runner(this.python, ["-m", "pip", "install", "--disable-pip-version-check", "esptool==5.7.0"], undefined, () => {}, text => this.log(job, text));
          job.status = "succeeded"; job.phase = "Flashing tools ready";
        } catch (error) { job.status = "failed"; job.error = String(error); }
        finally { job.finishedAt = new Date().toISOString(); await setupLock.release(); }
      })(); return { job };
    }
    if (req.action === "job") {
      const record = req.jobId && this.jobs.get(req.jobId);
      if (record && record.diagramId === req.diagramId) return { job: record.job };
      if (!req.jobId) throw new Error("Missing operation ID");
      const root = await this.root(req.diagramId);
      const saved = JSON.parse(await fs.readFile(await firmwarePath(root, `firmware/runs/${req.jobId}.json`), "utf8")) as FirmwareJob;
      if (saved.status === "running") { saved.status = "failed"; saved.error = "The server restarted during this operation. Completion is unknown; inspect the board before retrying."; }
      return { job: saved };
    }
    if (req.action === "ports") return { ports: await this.ports() };
    const root = await this.root(req.diagramId);
    if (["history", "backups", "prepare-delete-backup", "delete-backup"].includes(req.action)) return this.records.request(root, req);
    if (req.action === "catalog") return { releases: (await releases()).map(({ file, sha256, ...release }) => release) };
    if (req.action === "import") {
      if (!req.filename?.toLowerCase().endsWith(".bin") || !req.fileBase64 || !/^[A-Za-z0-9+/]*={0,2}$/.test(req.fileBase64)) throw new Error("Choose a merged ESP32-S3 .bin file");
      const bytes = Buffer.from(req.fileBase64, "base64");
      if (bytes.length < 24 || bytes.length > 32 * 1048576 || bytes[0] !== 0xe9 || bytes.readUInt16LE(12) !== 9) throw new Error("Choose a merged ESP32-S3 image with its bootloader at offset zero (up to 32 MB)");
      const filename = path.basename(req.filename.replace(/\\/g, "/")).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100);
      const relative = `firmware/imports/${sha(bytes).slice(0, 16)}-${filename}`;
      const directory = await firmwarePath(root, "firmware/imports", true);
      const target = path.join(directory, path.posix.basename(relative));
      try { await fs.writeFile(target, bytes, { flag: "wx" }); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; if (sha(await fs.readFile(await firmwarePath(root, relative))) !== sha(bytes)) throw new Error("An imported image changed on disk"); }
      return { stagedPath: relative };
    }
    if (req.action === "stage") {
      const detected = this.devices.get(`${req.diagramId}:${req.port}`);
      if (!detected || Date.now() - detected.at > 600000) throw new Error("Identify the board before preparing a firmware release");
      const release = (await releases()).find(r => r.id === req.releaseId);
      if (!release) throw new Error("This firmware release is not bundled in this installation");
      if (detected.device.flashBytes < release.minFlashBytes) throw new Error("This firmware needs a larger flash chip");
      const bytes = await fs.readFile(path.join(releaseRoot, release.file));
      if (sha(bytes) !== release.sha256 || bytes.length > detected.device.flashBytes || bytes[0] !== 0xe9 || bytes.readUInt16LE(12) !== 9) throw new Error("Bundled firmware verification failed");
      // Content-addressed stage folders preserve reviewed packages across firmware upgrades.
      const relative = `firmware/releases/${release.id}-${release.version}-${release.sha256.slice(0, 12)}-${detected.device.flashBytes}-meta2`;
      const directory = await firmwarePath(root, relative, true);
      const manifest = { format: "jumperbench-firmware-v1", name: release.name, version: release.version, chip: "esp32s3", board: release.board,
        flashBytes: detected.device.flashBytes, requiresErase: release.eraseAll,
        segments: [{ file: "merged.bin", offset: 0, size: bytes.length, sha256: release.sha256 }] };
      for (const [filename, content] of [["merged.bin", bytes], ["manifest.json", Buffer.from(JSON.stringify(manifest, null, 2))]] as const) {
        try { await fs.writeFile(path.join(directory, filename), content, { flag: "wx" }); }
        catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
      }
      const stagedManifest = await firmwarePath(root, `${relative}/manifest.json`);
      if (await fs.readFile(stagedManifest, "utf8") !== JSON.stringify(manifest, null, 2)) throw new Error("This staged release was edited on disk. Import it as custom firmware or restore the original staged files.");
      await inspectFirmwarePackage(root, `${relative}/manifest.json`, detected.device);
      return { stagedPath: `${relative}/manifest.json` };
    }
    if (req.action === "runtime") {
      if (!req.port || !req.runtimeKind) throw new Error("Select a port and installed firmware type");
      if (!(await this.ports()).some(p => p.path === req.port)) throw new Error("The selected port is no longer connected");
      let command: Record<string, unknown> | undefined;
      if (req.runtimeKind === "jb-stock") command = stockCommandSchema.parse(req.command ?? { command: "hello" });
      else if (req.runtimeKind === "micropython") command = z.object({ code: z.string().min(1).max(8192).optional() }).strict().parse(req.command ?? {});
      else if (req.command && Object.keys(req.command).length) throw new Error("Serial observation does not send commands");
      const lock = await this.lock(req.port);
      try {
        let runtime: FirmwareReply["runtime"], failure: string | undefined;
        await this.runner(this.python, ["-u", "-c", DEVICE_RUNTIME_WORKER], { port: req.port, runtimeKind: req.runtimeKind, command }, event => {
          if (event.kind === "runtime") {
            if (event.runtime?.firmware === "jb-stock") {
              if (event.runtime?.project !== undefined) stockProjectSchema.parse(event.runtime.project);
              if (event.runtime?.values !== undefined) z.array(z.object({ pin: z.number().int().min(0).max(48), mode: z.enum(["input", "analog", "output", "pwm"]), value: z.number().int().min(0).max(4095) })).max(12).parse(event.runtime.values);
            }
            runtime = event.runtime;
          }
          if (event.kind === "error") failure = event.message;
        }, () => {}, lock.pid).catch(error => { throw new Error(failure ?? String(error)); });
        if (!runtime) throw new Error(failure ?? "The runtime did not return a result");
        return { runtime };
      } finally { await lock.release(); }
    }
    if (req.action === "packages") {
      const packages: NonNullable<FirmwareReply["packages"]> = [];
      let visited = 0;
      const walk = async (relative: string, depth: number) => {
        if (depth > 5 || packages.length >= 100 || visited > 1500) return;
        let dir: string;
        try { dir = await firmwarePath(root, relative); } catch { return; }
        for (const entry of (await fs.readdir(dir, { withFileTypes: true })).slice(0, 400)) {
          if (++visited > 1500 || packages.length >= 100) break;
          if (entry.isSymbolicLink() || entry.name.startsWith(".")) continue;
          const child = `${relative}/${entry.name}`;
          if (entry.isDirectory() && child !== "firmware/runs") await walk(child, depth + 1);
          if (entry.isFile() && entry.name.endsWith(".bin") && !child.startsWith("firmware/backups/") && !child.startsWith("firmware/releases/")) {
            packages.push({ path: child, name: entry.name, board: "Merged ESP32-S3 binary (offset zero)", backup: false });
          }
          if (entry.isFile() && entry.name.endsWith(".json")) try {
            const filename = await firmwarePath(root, child);
            if ((await fs.stat(filename)).size > 65536) continue;
            const pkg = packageSchema.parse(JSON.parse(await fs.readFile(filename, "utf8")));
            packages.push({ path: child, name: pkg.name, board: pkg.board, backup: !!pkg.sourceMac });
          } catch { /* Only valid package manifests appear in the picker. */ }
        }
      };
      await walk("firmware", 0); return { packages };
    }
    if (req.action === "probe") {
      if (!req.port) throw new Error("Select a device port first");
      return this.begin(req.diagramId, "probe", req.port, root, undefined, req);
    }
    if (req.action === "prepare") {
      const detected = this.devices.get(`${req.diagramId}:${req.port}`);
      if (!detected || Date.now() - detected.at > 10 * 60 * 1000) throw new Error("Identify the selected board before continuing");
      if (!req.operation || !req.port) throw new Error("Select an operation and port");
      const pkg = req.operation === "flash" ? await inspectFirmwarePackage(root, req.packagePath ?? "", detected.device) : undefined;
      const plan: FirmwarePlan = { token: randomUUID(), action: req.operation, port: req.port, device: detected.device,
        packageName: pkg?.pkg.name, board: pkg?.pkg.board, backupFirst: req.operation === "backup" || req.backupFirst !== false,
        eraseAll: req.operation === "flash" && (req.eraseAll === true || pkg?.pkg.requiresErase === true), backupFolder: path.join(root, "firmware", "backups"),
        bytes: pkg?.segments.reduce((sum, part) => sum + part.size, 0), sameBoardRestore: !!pkg?.pkg.sourceMac,
        bootMode: req.bootMode ?? "auto", baud: req.baud ?? 460800 };
      this.plans.set(plan.token, { diagramId: req.diagramId, root, plan, packagePath: req.packagePath, fingerprint: pkg?.fingerprint, expires: Date.now() + 5 * 60 * 1000 });
      return { plan };
    }
    if (req.action === "start") {
      const record = req.token && this.plans.get(req.token);
      if (!record || record.diagramId !== req.diagramId || record.root !== root) throw new Error("Review the operation again");
      if (record.jobId) return { job: this.jobs.get(record.jobId)!.job };
      if (record.expires < Date.now()) throw new Error("The review expired. Identify and review again.");
      const pkg = record.plan.action === "flash" ? await inspectFirmwarePackage(root, record.packagePath!, record.plan.device) : undefined;
      if (pkg?.fingerprint !== record.fingerprint) throw new Error("The firmware package changed after review");
      const firmware: FirmwareArtifact | undefined = pkg ? { name: pkg.pkg.name, version: pkg.pkg.version, packagePath: record.packagePath!, fingerprint: pkg.fingerprint,
        segments: pkg.segments.map(segment => ({ path: path.relative(root, segment.filename).split(path.sep).join("/"), offset: segment.offset, size: segment.size, sha256: segment.sha256 })) } : undefined;
      const result = await this.begin(req.diagramId, record.plan.action, record.plan.port, root, { plan: record.plan, segments: pkg?.segments, firmware });
      record.jobId = result.job.id; return result;
    }
    throw new Error("Unsupported firmware request");
  }
}
