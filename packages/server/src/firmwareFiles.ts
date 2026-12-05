import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

/** Confine firmware files to the linked project, rejecting symlinks/junctions. */
export async function firmwarePath(root: string, relative: string, createDirectories = false): Promise<string> {
  const parts = relative.split("/");
  if (!relative || path.isAbsolute(relative) || relative.includes("\\") || parts.some(part => !part || part === ".." || part.startsWith(".") || part.includes(":"))) throw new Error("Invalid project firmware path");
  let current = root;
  for (const [index, part] of parts.entries()) {
    current = path.join(current, part);
    if (createDirectories) await fs.mkdir(current).catch((error) => { if (error.code !== "EEXIST") throw error; });
    const stat = await fs.lstat(current);
    if (stat.isSymbolicLink() || ((index < parts.length - 1 || createDirectories) && !stat.isDirectory())) throw new Error("Linked or invalid firmware directories are not supported");
    const rel = path.relative(root, await fs.realpath(current));
    if (rel.startsWith("..") || path.isAbsolute(rel)) throw new Error("Firmware path escaped the project folder");
  }
  return current;
}

export const storageLockKey = (root: string) => `firmware-storage:${process.platform === "win32" ? root.toLowerCase() : root}`;
export async function acquireFirmwareLock(lockRoot: string, key: string) {
  await fs.mkdir(lockRoot, { recursive: true });
  const filename = path.join(lockRoot, `${createHash("sha256").update(key.toLowerCase()).digest("hex")}.lock`);
  try {
    const existing = JSON.parse(await fs.readFile(filename, "utf8"));
    let alive = false;
    for (const pid of [existing.pid, existing.workerPid].filter(pid => pid !== undefined)) {
      if (!Number.isInteger(pid) || pid <= 0) throw new Error("Invalid firmware lock owner");
      try { process.kill(pid, 0); alive = true; }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error; }
    }
    if (alive) throw new Error(key.startsWith("firmware-storage:") ? "Backup storage is in use by another firmware operation. Try again when it finishes." : "This port is already in use by a JumperBench firmware operation");
    await fs.unlink(filename);
  } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  const handle = await fs.open(filename, "wx");
  await handle.writeFile(JSON.stringify({ pid: process.pid }));
  let writing = Promise.resolve();
  return {
    release: async () => { await writing; await handle.close(); await fs.unlink(filename).catch(() => {}); },
    pid: (workerPid: number) => { writing = writing.then(() => fs.writeFile(filename, JSON.stringify({ pid: process.pid, workerPid }))).catch(() => {}); },
  };
}
