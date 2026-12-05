import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { afterEach, expect, it } from "vitest";
import { FIRMWARE_WORKER } from "../firmwareWorker.js";
const python = process.env.JUMPERBENCH_PYTHON ?? (process.platform === "win32" ? "python" : "python3");
const available = spawnSync(python, ["--version"], { windowsHide: true }).status === 0;
const folders: string[] = [];
afterEach(async () => { for (const folder of folders.splice(0)) await fs.rm(folder, { recursive: true, force: true }); });
const harness = String.raw`
import sys, types, json, hashlib, os
trace = []
class Esp:
    secure_download_mode = False
    def __enter__(self): return self
    def __exit__(self, *args): pass
    def get_secure_boot_enabled(self): return False
    def get_flash_encryption_enabled(self): return False
    def read_mac(self): return bytes.fromhex("aabbccddeeff")
    def get_chip_description(self): return "ESP32-S3 fixture"
    def parse_flash_size_arg(self, text): return 0
    def change_baud(self, baud): pass
    def read_flash(self, start, size, progress):
        trace.append("read"); progress(size, size, 0); return b"x" * size
    def flash_md5sum(self, start, size):
        trace.append("verify-backup")
        return "bad" if os.environ.get("JB_BAD_BACKUP") else hashlib.md5(b"x" * size).hexdigest()
esp = Esp()
tool = types.ModuleType("esptool"); tool.__version__ = "5.7.0"
tool.flash_size_bytes = lambda text: 64 if os.environ.get("JB_BAD_SIZE") else int(text[:-2]) * 1024 * 1024
cmds = types.ModuleType("esptool.cmds")
def connect(**args):
    if os.environ.get("JB_EXPECT_MANUAL") and (args.get("before") != "no-reset" or args.get("initial_baud") != 115200):
        raise RuntimeError("Incorrect manual connection settings")
    if os.environ.get("JB_FAIL_CONNECT"):
        raise RuntimeError("Invalid head of packet (0x65)")
    return esp
cmds.connect_esp = connect
cmds.attach_flash = lambda e: None
cmds.run_stub = lambda e: e
cmds.detect_flash_size = lambda e: "1MB"
cmds.reset_chip = lambda e, mode: trace.append("reset")
cmds.erase_flash = lambda e: trace.append("erase")
cmds.write_flash = lambda e, data, **args: trace.append("write")
cmds.verify_flash = lambda e, data, **args: trace.append("verify-write")
sys.modules["esptool"] = tool; sys.modules["esptool.cmds"] = cmds
serial = types.ModuleType("serial"); tools = types.ModuleType("serial.tools"); tools.list_ports = types.SimpleNamespace(comports=lambda: [])
sys.modules["serial"] = serial; sys.modules["serial.tools"] = tools
try:
    exec(WORKER)
except SystemExit:
    pass
finally:
    sys.__stdout__.write("TRACE " + json.dumps(trace) + "\n")
`;
it.skipIf(!available)("verifies and saves a complete backup before any erase/write, and stops on a bad readback", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-worker-")); folders.push(root);
  const binary = path.join(root, "image.bin"); await fs.writeFile(binary, Buffer.alloc(4096, 1));
  const request = { action: "flash", port: "COM9", expectedMac: "aa:bb:cc:dd:ee:ff", flashBytes: 1048576,
    segments: [{ filename: binary, offset: 0, size: 4096, sha256: createHash("sha256").update(Buffer.alloc(4096, 1)).digest("hex") }],
    backupDirectory: path.join(root, "good"), backupRelative: "firmware/backups/good", createdAt: new Date().toISOString(), eraseAll: true };
  await fs.mkdir(request.backupDirectory);
  const code = `WORKER = ${JSON.stringify(FIRMWARE_WORKER)}\n${harness}`;
  const good = spawnSync(python, ["-c", code], { input: JSON.stringify(request), encoding: "utf8", windowsHide: true });
  expect(good.stdout).toContain('TRACE ["read", "verify-backup", "erase", "write", "verify-write", "reset"]');
  expect((await fs.stat(path.join(request.backupDirectory, "flash.bin"))).size).toBe(1048576);
  const manifest = JSON.parse(await fs.readFile(path.join(request.backupDirectory, "manifest.json"), "utf8"));
  expect(manifest).toMatchObject({ sourceMac: "aa:bb:cc:dd:ee:ff", flashBytes: 1048576 });
  expect(manifest.segments[0].sha256).toBe(createHash("sha256").update(Buffer.alloc(1048576, "x")).digest("hex"));
  request.backupDirectory = path.join(root, "bad"); await fs.mkdir(request.backupDirectory);
  const bad = spawnSync(python, ["-c", code], { input: JSON.stringify(request), encoding: "utf8", windowsHide: true, env: { ...process.env, JB_BAD_BACKUP: "1" } });
  expect(bad.stdout).toContain("Backup verification failed");
  expect(bad.stdout).toContain('TRACE ["read", "verify-backup"]');
  expect(await fs.readdir(request.backupDirectory)).toEqual([]);
  request.expectedMac = "00:00:00:00:00:00";
  const swapped = spawnSync(python, ["-c", code], { input: JSON.stringify(request), encoding: "utf8", windowsHide: true });
  expect(swapped.stdout).toContain("connected board changed"); expect(swapped.stdout).toContain("TRACE []");
  request.expectedMac = "aa:bb:cc:dd:ee:ff";
  const invalidSize = spawnSync(python, ["-c", code], { input: JSON.stringify(request), encoding: "utf8", windowsHide: true, env: { ...process.env, JB_BAD_SIZE: "1" } });
  expect(invalidSize.stdout).toContain("Could not determine a supported flash size");
  expect(invalidSize.stdout).toContain("TRACE []");
  const failedConnect = spawnSync(python, ["-c", code], { input: JSON.stringify(request), encoding: "utf8", windowsHide: true, env: { ...process.env, JB_FAIL_CONNECT: "1" } });
  expect(failedConnect.stdout).toContain("Nothing was erased or written");
  expect(failedConnect.stdout).toContain("COM number may change");
  expect(failedConnect.stdout).toContain("TRACE []");
  const manual = spawnSync(python, ["-c", code], { input: JSON.stringify({ action: "probe", port: "COM9", bootMode: "manual", baud: 115200 }), encoding: "utf8", windowsHide: true, env: { ...process.env, JB_EXPECT_MANUAL: "1" } });
  expect(manual.stdout).toContain('"kind": "complete"');
  expect(manual.stdout).toContain("TRACE []"); // Keep manual download mode ready for the next backup/flash.
});
