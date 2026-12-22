import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parseArgs, promisify } from "node:util";
import { getViewerRelease } from "./htmlBuilder.js";
import { LiveViewerServer } from "./liveServer.js";
import { DiagramStateStore } from "./store.js";
import { APP_VERSION } from "./version.js";

const execute = promisify(execFile);

// Keep existing installations on their original state file. New CLI users get
// a persistent directory shared by open, serve and MCP on this computer.
export function cliDataDirectory(explicit?: string, home = os.homedir(), temp = os.tmpdir()) {
  const specified = explicit || process.env.JUMPERBENCH_DATA_DIR;
  if (specified) return path.resolve(specified);
  const legacy = path.join(temp, "jumperbench-data");
  return existsSync(path.join(legacy, "state.json")) ? legacy : path.join(home, ".jumperbench-data");
}

export function configureCad(home = os.homedir()) {
  if (process.env.JUMPERBENCH_CAD_PYTHON) return;
  for (const name of ["cadenv", "cadenv-040"]) {
    const python = path.join(home, ".jumperbench", name, process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
    if (existsSync(python)) {
      process.env.JUMPERBENCH_CAD_PYTHON = python;
      return;
    }
  }
}

export async function startStandalone(directory: string, port?: number) {
  const store = new DiagramStateStore(directory);
  // Match the same browser origin on subsequent launches so local drafts,
  // theme, favorites and recent components survive a server restart.
  await fs.mkdir(store.dataDirectory, { recursive: true });
  const location = await fs.realpath(store.dataDirectory);
  const key = createHash("sha256").update(location).digest().readUInt32BE();
  const release = await getViewerRelease();
  const id = createHash("sha256").update(JSON.stringify([location, APP_VERSION, release.build,
    process.env.JUMPERBENCH_CAD_PYTHON, process.env.JUMPERBENCH_SLICER,
    process.env.JUMPERBENCH_LAUNCHER_VERSION, process.env.JUMPERBENCH_UPDATE_DIR])).digest("hex");
  const ports = port === undefined ? Array.from({ length: 8 }, (_, i) => 16000 + ((key + i * 3571) % 32000)) : [port];

  for (const candidate of ports) {
    const viewer = new LiveViewerServer({ store, port: candidate, standaloneId: id });
    let url: string;
    try {
      url = await viewer.start();
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "EACCES" && port === undefined) continue;
      if (code !== "EADDRINUSE") throw error;
      const existing = "http://127.0.0.1:" + candidate;
      const response = await fetch(existing + "/api/standalone", {
        method: "HEAD", redirect: "error", signal: AbortSignal.timeout(1000),
      }).catch(() => undefined);
      if (response?.ok && response.headers.get("x-jumperbench-instance") === id) {
        await store.ensureActiveBench();
        return { url: existing, viewer: undefined };
      }
      if (port !== undefined) throw Error("Port " + port + " is in use by a different server. Choose another port.");
      continue;
    }
    try {
      await store.ensureActiveBench();
      return { url, viewer };
    } catch (error) {
      await viewer.stop();
      throw error;
    }
  }
  throw Error("No local viewer port available. Try jumperbench open --port 0.");
}

export async function openBrowser(url: string) {
  if (process.platform === "win32") await execute("rundll32.exe", ["url.dll,FileProtocolHandler", url], { windowsHide: true });
  else await execute(process.platform === "darwin" ? "open" : "xdg-open", [url]);
}

// Windows shortcut arguments are passed directly to Node. Keep paths out of
// PowerShell source, including paths containing spaces, apostrophes or '&'.
export async function windowsShortcut(args: string[], output?: string) {
  if (process.platform !== "win32") throw Error("Shortcut creation is available on Windows. Use jumperbench open.");
  const destination = output ? path.resolve(output) : "";
  if (destination && path.extname(destination).toLowerCase() !== ".lnk") throw Error("Choose a .lnk output file.");
  const quoted = args.map(value => {
    if (/["\r\n]/.test(value)) throw Error("Invalid shortcut argument");
    return '"' + value.replace(/(\\+)$/, "$1$1") + '"';
  }).join(" ");
  const script = `
    $ErrorActionPreference = 'Stop'
    [Console]::OutputEncoding = [Text.Encoding]::UTF8
    $dest = $env:JB_LINK
    if (!$dest) { $dest = Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'JumperBench.lnk' }
    if (Test-Path -LiteralPath $dest) { throw "A file already exists at $dest" }
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut($dest)
    $shortcut.TargetPath = $env:JB_NODE
    $shortcut.Arguments = $env:JB_ARGS
    $shortcut.Description = 'Open JumperBench in the default browser'
    $shortcut.WorkingDirectory = $env:USERPROFILE
    $shortcut.Save()
    Write-Output $dest
  `;
  const { stdout } = await execute("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
    windowsHide: true, env: { ...process.env, JB_LINK: destination, JB_NODE: process.execPath, JB_ARGS: quoted },
  });
  return stdout.trim();
}

export async function runStandalone(command: "open" | "shortcut", args: string[]) {
  const { values } = parseArgs({ args, options: {
    "data-dir": { type: "string" }, port: { type: "string" },
    "cad-python": { type: "string" }, slicer: { type: "string" },
    "no-browser": { type: "boolean" }, output: { type: "string" },
  } });
  if (command === "open" && values.output) throw Error("--output is only for shortcut.");
  if (command === "shortcut" && values["no-browser"]) throw Error("--no-browser is only for open.");
  for (const [name, value] of Object.entries(values)) if (value === "") throw Error("Missing value for --" + name);
  const directory = cliDataDirectory(values["data-dir"]);
  const port = values.port === undefined ? undefined : Number(values.port);
  if (port !== undefined && (!/^\d+$/.test(values.port!) || port > 65535)) throw Error("Expected a port from 0 to 65535.");
  if (values["cad-python"]) process.env.JUMPERBENCH_CAD_PYTHON = path.resolve(values["cad-python"]);
  if (values.slicer) process.env.JUMPERBENCH_SLICER = path.resolve(values.slicer);
  if (command === "shortcut") {
    const launch = [path.resolve(process.argv[1]!), "open", "--data-dir", directory];
    if (port !== undefined) launch.push("--port", String(port));
    if (process.env.JUMPERBENCH_CAD_PYTHON) launch.push("--cad-python", process.env.JUMPERBENCH_CAD_PYTHON);
    if (process.env.JUMPERBENCH_SLICER) launch.push("--slicer", process.env.JUMPERBENCH_SLICER);
    console.log("Created", await windowsShortcut(launch, values.output));
    return;
  }
  const { url, viewer } = await startStandalone(directory, port);
  console.log("JumperBench v" + APP_VERSION + (viewer ? " running at " : " already running at ") + url);
  console.log("Data directory:", directory);
  if (viewer) console.log("Keep this terminal open. Press Ctrl+C to stop the viewer.");
  if (!values["no-browser"]) {
    try { await openBrowser(url); }
    catch { console.warn("Could not start your browser. Open " + url + " manually."); }
  }
}
