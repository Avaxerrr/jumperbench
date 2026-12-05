import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
const root = path.dirname(fileURLToPath(import.meta.url));
const pythonAt = name => path.join(os.homedir(), ".jumperbench-tools", name, process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const run = (exe, args) => {
  const result = spawnSync(exe, args, { stdio: "inherit", shell: false, windowsHide: true });
  if (result.status !== 0) throw result.error ?? new Error(`Firmware build failed (${result.status})`);
};
run(process.env.JUMPERBENCH_BUILD_PYTHON ?? pythonAt("firmware-build"), ["-m", "platformio", "run", "-d", path.join(root, "jb-stock")]);
const build = path.join(root, "jb-stock/.pio/build/esp32s3");
const output = path.join(root, "../packages/server/firmware"); await fs.mkdir(output, { recursive: true });
const sourceOutput = path.join(output, "source/jb-stock"); await fs.mkdir(path.join(sourceOutput, "src"), { recursive: true });
await fs.copyFile(path.join(root, "jb-stock/src/main.cpp"), path.join(sourceOutput, "src/main.cpp"));
await fs.copyFile(path.join(root, "jb-stock/platformio.ini"), path.join(sourceOutput, "platformio.ini"));
const packages = path.join(process.env.PLATFORMIO_CORE_DIR ?? path.join(os.homedir(), ".platformio"), "packages");
let boot;
for (const name of await fs.readdir(packages)) {
  if (!name.startsWith("framework-arduinoespressif32")) continue;
  try {
    const pkg = JSON.parse(await fs.readFile(path.join(packages, name, "package.json"), "utf8"));
    if (!pkg.version.startsWith("3.20017.")) continue;
    const candidate = path.join(packages, name, "tools/partitions/boot_app0.bin");
    await fs.access(candidate); boot = candidate; break;
  } catch { /* Ignore other installed framework versions. */ }
}
if (!boot) throw new Error("Pinned Arduino ESP32 2.0.17 boot_app0 image not found");
run(process.env.JUMPERBENCH_ESPTOOL_PYTHON ?? pythonAt("esptool-5.7.0"), ["-m", "esptool", "--chip", "esp32s3", "merge-bin", "-o", path.join(output, "jb-stock.bin"),
  "--flash-mode", "dio", "--flash-freq", "80m", "--flash-size", "8MB", "0x0", path.join(build, "bootloader.bin"), "0x8000", path.join(build, "partitions.bin"),
  "0xe000", boot, "0x10000", path.join(build, "firmware.bin")]);
const bytes = await fs.readFile(path.join(output, "jb-stock.bin"));
const sha256 = createHash("sha256").update(bytes).digest("hex");
await fs.writeFile(path.join(output, "jb-stock.json"), JSON.stringify({ id: "jb-stock", name: "JB stock 0.1.0", version: "0.1.0",
  board: "ESP32-S3 DevKit · native USB · DIO flash · no PSRAM required", minFlashBytes: 8388608, file: "jb-stock.bin", sha256,
  source: "firmware/jb-stock/src/main.cpp (MIT); Arduino ESP32 2.0.17 / ESP-IDF 4.4.7", eraseAll: true }, null, 2) + "\n");
console.log(`Bundled JB stock: ${bytes.length} bytes, SHA-256 ${sha256}`);
