import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { unzipSync } from "fflate";
import { z } from "zod";
import type { SoftwareRequest, SoftwareStatus } from "@jumperbench/core";
import { APP_VERSION } from "./version.js";

const repo = "Avaxerrr/jumperbench";
const latestUrl = "https://api.github.com/repos/" + repo + "/releases/latest";
const day = 86400000;
const version = z.string().regex(/^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/);
const sha = z.string().regex(/^[a-f0-9]{64}$/);
const releaseSchema = z.object({ version, notes: z.string(), digest: sha.optional() });
type Release = z.infer<typeof releaseSchema>;
const settings = z.object({
  automatic: z.boolean().optional(), checkedAt: z.number().optional(), release: releaseSchema.optional(),
  skipped: version.optional(), later: version.optional(), until: z.number().optional(), failedAt: z.number().optional(),
});
const selection = z.object({ active: version, previous: version.optional() });
export const updateRequest = z.union([
  z.strictObject({ action: z.enum(["status", "check"]) }),
  z.strictObject({ action: z.literal("automatic"), enabled: z.boolean() }),
  z.strictObject({ action: z.enum(["skip", "later", "rollback"]), version }),
  z.strictObject({ action: z.literal("install"), version, digest: sha }),
]);

export function newer(candidate: string, current: string) {
  const a = version.parse(candidate).split(".").map(Number);
  const b = version.parse(current).split(".").map(Number);
  return (a[0]! - b[0]! || a[1]! - b[1]! || a[2]! - b[2]!) > 0;
}

export const updateHome = () => path.resolve(process.env.JUMPERBENCH_UPDATE_DIR || path.join(os.homedir(), ".jumperbench", "updates"));
const assetName = (v: string) => "jumperbench-" + version.parse(v) + ".zip";

async function read(file: string) {
  try { return JSON.parse(await fs.readFile(file, "utf8")); }
  catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; return undefined; }
}
async function write(file: string, value: unknown) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temp = file + "." + randomUUID();
  try {
    await fs.writeFile(temp, JSON.stringify(value), { flag: "wx", mode: 0o600 });
    await fs.rename(temp, file);
  } finally { await fs.rm(temp, { force: true }); }
}

async function bytes(response: Response, limit: number) {
  if (!response.ok || !response.body) throw Error("GitHub returned " + response.status + ". Try again later.");
  const reader = response.body.getReader();
  const pieces: Buffer[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw Error("Release download exceeds its size limit.");
      pieces.push(Buffer.from(value));
    }
    return Buffer.concat(pieces);
  } finally { await reader.cancel(); }
}

async function latest(request: typeof fetch): Promise<Release | undefined> {
  const response = await request(latestUrl, { headers: { Accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(7000) });
  if (response.status === 404) return undefined;
  const data = JSON.parse((await bytes(response, 1024 * 1024)).toString("utf8"));
  if (data.draft !== false || data.prerelease !== false) throw Error("Expected a published stable release.");
  const v = version.parse(String(data.tag_name).replace(/^v/, ""));
  if (data.tag_name !== "v" + v) throw Error("Expected a vX.Y.Z release tag.");
  const asset = data.assets?.find((a: { name: string }) => a.name === assetName(v));
  const digest = /^sha256:[a-f0-9]{64}$/.test(asset?.digest) ? asset.digest.slice(7) : undefined;
  return { version: v, notes: String(data.body ?? "").slice(0, 8000), digest };
}

export async function verifyRuntime(directory: string, v: string) {
  const pkg = await read(path.join(directory, "package.json"));
  if (pkg?.name !== "jumperbench" || pkg.version !== v || pkg.jumperbenchLauncher !== 1 ||
      !Number.isInteger(pkg.minNodeMajor) || Number(process.versions.node.split(".")[0]) < pkg.minNodeMajor)
    throw Error("Incompatible release. Check Node.js and the launcher version.");
  const { stdout } = await promisify(execFile)(process.execPath,
    [path.join(directory, "dist", "cli.js"), "doctor", "--verify-release"], {
      cwd: directory, windowsHide: true, timeout: 20000, env: { ...process.env, JUMPERBENCH_APP_HTML: "" },
    });
  if (stdout.trim() !== v) throw Error("Release failed startup verification.");
}

async function extract(data: Buffer, target: string) {
  let total = 0, count = 0;
  const archive = unzipSync(data, { filter(file) {
    const segments = file.name.split("/");
    if (segments.some(s => !s || s === "." || s === ".." || /[\\:\0]/.test(s)) ||
        ++count > 25000 || (total += file.originalSize) > 192 * 1024 * 1024)
      throw Error("Invalid file or size in release archive.");
    return true;
  } });
  const folders = new Set<string>();
  for (const [name, contents] of Object.entries(archive)) {
    const file = path.resolve(target, name);
    const dir = path.dirname(file);
    if (!file.startsWith(target + path.sep)) throw Error("File outside release directory.");
    if (!folders.has(dir)) { await fs.mkdir(dir, { recursive: true }); folders.add(dir); }
    await fs.writeFile(file, contents, { flag: "wx" });
  }
}

/** The base launcher never replaces itself. A new global npm install starts its own selection. */
export class SoftwareUpdates {
  readonly folder: string;
  private readonly prefs: string;
  private readonly pointer: string;
  constructor(private readonly base = process.env.JUMPERBENCH_LAUNCHER_VERSION,
      private readonly home = updateHome(), private readonly request: typeof fetch = fetch,
      private readonly verify = verifyRuntime, private readonly running = APP_VERSION) {
    this.folder = path.join(home, base ? version.parse(base) : "source");
    this.prefs = path.join(home, base ? "settings.json" : "source-settings.json");
    this.pointer = path.join(this.folder, "selection.json");
  }

  async selected() {
    return selection.parse(await read(this.pointer) ?? { active: this.base ?? this.running });
  }

  async run(input: SoftwareRequest): Promise<SoftwareStatus> {
    const req = updateRequest.parse(input);
    if (req.action === "install" || req.action === "rollback") {
      if (!this.base) throw Error("Source checkout. Use the installed JumperBench launcher for managed updates.");
      await fs.mkdir(this.folder, { recursive: true });
      const lock = path.join(this.folder, "busy");
      try { await fs.mkdir(lock); } catch { throw Error("Another update may be running. Check jumperbench doctor."); }
      try {
        const state = await this.selected();
        if (req.action === "rollback") {
          if (req.version !== state.previous) throw Error("Previous version changed. Check again.");
          if (req.version !== this.base) await this.verify(path.join(this.folder, req.version), req.version);
        } else if (req.action === "install") {
          if (state.active !== this.running || !newer(req.version, state.active)) throw Error("Restart the server or check for a newer version.");
          // Pin the exact reviewed artifact. A changed asset or tag requires fresh consent.
          const release = await latest(this.request);
          if (release?.version !== req.version || release.digest !== req.digest) throw Error("Release changed. Review the latest version again.");
          await this.install(req.version, req.digest);
        }
        await write(this.pointer, { active: req.version, previous: state.active });
      } finally { await fs.rmdir(lock); }
    }
    const state = await this.selected();
    const prefs = settings.parse(await read(this.prefs) ?? {});
    const now = Date.now();
    let warning: string | undefined;
    const automatic = prefs.automatic ?? Boolean(this.base);
    if (req.action === "automatic") prefs.automatic = req.enabled;
    if (req.action === "skip") prefs.skipped = req.version;
    if (req.action === "later") { prefs.later = req.version; prefs.until = now + day; }
    const due = now - (prefs.checkedAt ?? 0) >= day && now - (prefs.failedAt ?? 0) >= 3600000;
    if (req.action === "check" || (req.action === "status" && automatic && due)) {
      try {
        prefs.release = await latest(this.request);
        prefs.checkedAt = now;
        delete prefs.failedAt;
      } catch {
        prefs.failedAt = now;
        warning = "Could not check GitHub. Any previous results are cached.";
      }
      // Keep preferences changed from another window during the request.
      const saved = settings.parse(await read(this.prefs) ?? {});
      for (const key of ["automatic", "skipped", "later", "until"] as const)
        Object.assign(prefs, { [key]: saved[key] });
      await write(this.prefs, prefs);
    } else if (["automatic", "skip", "later"].includes(req.action)) await write(this.prefs, prefs);
    const v = prefs.release?.version;
    return { running: this.running, next: state.active, previous: state.previous, managed: !!this.base,
      available: !!v && newer(v, state.active),
      automatic: prefs.automatic ?? automatic, checkedAt: prefs.checkedAt, release: prefs.release, warning,
      notify: !!v && newer(v, state.active) && state.active === this.running && prefs.skipped !== v &&
        !(prefs.later === v && now < (prefs.until ?? 0)) };
  }

  private async install(v: string, digest: string) {
    const dest = path.join(this.folder, v);
    const existing = await read(path.join(dest, "receipt.json"));
    if (existing?.digest === digest) return this.verify(dest, v);
    if (existing) throw Error("A different package is already installed for this version.");
    const url = "https://github.com/" + repo + "/releases/download/v" + v + "/" + assetName(v);
    const data = await bytes(await this.request(url, { signal: AbortSignal.timeout(90000) }), 64 * 1024 * 1024);
    if (createHash("sha256").update(data).digest("hex") !== digest) throw Error("Download integrity check failed. Current installation unchanged.");
    const temp = await fs.mkdtemp(path.join(this.folder, "stage-"));
    try {
      await extract(data, temp);
      await this.verify(temp, v);
      await fs.writeFile(path.join(temp, "receipt.json"), JSON.stringify({ version: v, digest }), { flag: "wx" });
      await fs.rename(temp, dest);
    } finally { await fs.rm(temp, { recursive: true, force: true, maxRetries: 3 }); }
  }
}
