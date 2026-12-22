import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

type WorkerName = "worker" | "manufacturing" | "engineering" | "reconstruct";
const limit = 32 * 1024 * 1024;
const binaryExtensions = new Set([".stl", ".step", ".3mf", ".png", ".zip"]);
export type CadFile = { id: string; token: string; file: string };
export const sha = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");

export async function atomicWrite(filename: string, bytes: string | Buffer) {
  const temp = filename + "." + randomUUID() + ".tmp";
  try {
    await fs.writeFile(temp, bytes, { flag: "wx" });
    await fs.rename(temp, filename);
  } finally { await fs.rm(temp, { force: true }); }
}

export async function readStep(root: string | undefined, relative: string) {
  if (!root || !/\.st(?:e)?p$/i.test(relative) || path.isAbsolute(relative) ||
      relative.split("/").some(piece => !piece || piece.startsWith(".") || /[\\:]/.test(piece)))
    throw Error("Supply a relative .step or .stp file inside the circuit's linked workspace.");
  let file = await fs.realpath(root);
  for (const piece of relative.split("/")) {
    file = path.join(file, piece);
    if ((await fs.lstat(file)).isSymbolicLink()) throw Error("STEP links are unsupported.");
  }
  const stat = await fs.stat(file);
  if (!stat.isFile() || stat.size > limit) throw Error("STEP files must be regular files under 32 MiB.");
  return fs.readFile(file);
}

export function artifactPath(root: string, file: CadFile) {
  if (!/^[a-f0-9]{64}$/.test(file.token)) throw Error("Invalid CAD token.");
  const ext = path.extname(file.file).toLowerCase();
  if (!binaryExtensions.has(ext)) throw Error("Unknown CAD artifact type.");
  return path.join(root, file.token + ext);
}

let running = 0;
export function invokeCadWorker(cwd: string, request: object, worker: WorkerName) {
  const script = fileURLToPath(new URL("../cad/" + worker + ".py", import.meta.url));
  const python = process.env.JUMPERBENCH_CAD_PYTHON || (process.platform === "win32" ? "python" : "python3");
  return new Promise<string>((resolve, reject) => {
    const child = execFile(python, ["-I", "-B", script], {
      cwd, timeout: 110000, maxBuffer: 8 * 1024 * 1024, windowsHide: true, encoding: "utf8",
    }, (err, stdout, stderr) => {
      if (!err) return resolve(stdout);
      if (err.killed) return reject(Error("CAD exceeded the worker time or output limit. Simplify the model and retry."));
      if (err.code === "ENOENT" || /ModuleNotFoundError|No module named/.test(stderr))
        return reject(Error("Install cad/requirements.txt and set JUMPERBENCH_CAD_PYTHON to that environment's Python executable."));
      reject(Error("CAD worker failed. " + (stderr.trim().split(/\r?\n/).at(-1) ?? "").slice(0, 500)));
    });
    child.stdin?.on("error", () => { /* execFile reports early process exits. */ });
    child.stdin?.end(JSON.stringify(request));
  });
}

/** The worker accepts only validated design data. It runs in a new output directory
 * and cannot receive a script, command, environment or output path from the client. */
export async function runCad(root: string, request: object, worker: WorkerName = "worker") {
  if (running >= 2) throw Error("CAD workers are busy. Retry after the current operation finishes.");
  running++;
  let cwd: string | undefined;
  try {
    await fs.mkdir(root, { recursive: true });
    cwd = await fs.mkdtemp(path.join(root, "job-"));
    const report: Record<string, unknown> = JSON.parse(await invokeCadWorker(cwd, request, worker));
    if (report.error) throw Error(String(report.error));
    const files: CadFile[] = [];
    let image: { data: string; mimeType: string } | undefined;
    let total = 0;
    if (Array.isArray(report.files)) for (const item of report.files) {
      if (typeof item.id !== "string" || typeof item.file !== "string" ||
          path.basename(item.file) !== item.file || !/^[a-z0-9_.-]+$/i.test(item.file))
        throw Error("Invalid CAD output.");
      const source = path.join(cwd, item.file);
      const stat = await fs.lstat(source);
      total += stat.size;
      if (!stat.isFile() || stat.size > limit || total > 4 * limit) throw Error("CAD output exceeds the file size limit.");
      const bytes = await fs.readFile(source);
      if (item.file === "assembly.png") {
        image = { mimeType: "image/png", data: bytes.toString("base64") };
        continue;
      }
      const label = item.id.replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 80);
      const output = { id: item.id, file: label + "-" + item.file, token: sha(bytes) };
      await atomicWrite(artifactPath(root, output), bytes);
      files.push(output);
    }
    delete report.files;
    return { report, files, image };
  } finally {
    running--;
    if (cwd) await fs.rm(cwd, { recursive: true, force: true, maxRetries: 3 });
  }
}
