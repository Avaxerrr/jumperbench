/** Run: node scripts/test-mcp-app-browser.mjs <local harness URL>
 * JSON lines on stdin: {"op":"evaluate","expression":"document.title"},
 * {"op":"resize","width":390,"height":844}, {"op":"events"},
 * {"op":"screenshot","path":"/absolute/path.png"}, {"op":"close"}.
 * Set CHROME_PATH when Chrome/Chromium is outside standard installation paths.
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import readline from "node:readline";
const url = process.argv[2];
if (!url || !/^http:\/\/127\.0\.0\.1:\d+$/.test(url)) throw new Error("Provide the local SDK harness URL");
const candidates = process.env.CHROME_PATH ? [process.env.CHROME_PATH] : process.platform === "win32"
  ? [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter(Boolean).map(base => path.join(base, "Google", "Chrome", "Application", "chrome.exe"))
  : process.platform === "darwin" ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"]
    : ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
let executable;
for (const candidate of candidates) { try { await fs.access(candidate); executable = candidate; break; } catch {} }
if (!executable) throw new Error("Chrome/Chromium not found; set CHROME_PATH");
const profile = await fs.mkdtemp(path.join(os.tmpdir(), "jumperbench-cdp-"));
let chrome, ws, context;
try {
chrome = spawn(executable, ["--headless=new", "--no-first-run", "--disable-extensions", "--disable-gpu", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
const endpoint = await new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error("Chrome debugging endpoint timed out")), 20000);
  chrome.stderr.on("data", chunk => { const match = /DevTools listening on (ws:\/\/[^\s]+)/.exec(String(chunk)); if (match) { clearTimeout(timeout); resolve(match[1]); } });
  chrome.once("error", reject);
});
ws = new WebSocket(endpoint);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0; const pending = new Map(), events = [];
ws.onmessage = event => { const data = JSON.parse(event.data); if (data.id) { const promise = pending.get(data.id); if (promise) { pending.delete(data.id); data.error ? promise.reject(data.error) : promise.resolve(data.result); } } else if (/exceptionThrown|consoleAPICalled|Log.entryAdded/.test(data.method)) events.push(data); };
const call = (method, params = {}, sessionId) => new Promise((resolve, reject) => { const requestId = ++id; pending.set(requestId, { resolve, reject }); ws.send(JSON.stringify({ id: requestId, method, params, ...(sessionId ? { sessionId } : {}) })); });
context = await call("Target.createBrowserContext");
const target = await call("Target.createTarget", { url: "about:blank", browserContextId: context.browserContextId });
const { sessionId } = await call("Target.attachToTarget", { targetId: target.targetId, flatten: true });
await call("Page.enable", {}, sessionId); await call("Runtime.enable", {}, sessionId); await call("Log.enable", {}, sessionId);
await call("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false }, sessionId);
await call("Page.navigate", { url }, sessionId);
const evaluate = async expression => {
 const response = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true }, sessionId);
 if (response.exceptionDetails) throw new Error(response.exceptionDetails.text + ": " + JSON.stringify(response.exceptionDetails.exception));
 return response.result.value;
};
console.log(JSON.stringify({ ready: true, url, profile, target: target.targetId }));
const lines = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
const stop = () => lines.close();
process.on("SIGINT", stop); process.on("SIGTERM", stop);
try {
for await (const line of lines) {
 if (!line.trim()) continue;
 try {
  const command = JSON.parse(line); let result;
  if (command.op === "evaluate") result = await evaluate(command.expression);
  else if (command.op === "resize") result = await call("Emulation.setDeviceMetricsOverride", { width: command.width, height: command.height, deviceScaleFactor: 1, mobile: false }, sessionId);
  else if (command.op === "events") {
    const noteworthy = events.filter(event => event.method === "Runtime.exceptionThrown" || ["warning", "error"].includes(event.params?.entry?.level) || ["warning", "error", "assert"].includes(event.params?.type));
    result = command.summary ? { total: events.length, exceptions: events.filter(event => event.method === "Runtime.exceptionThrown").length, noteworthy } : events;
  }
  else if (command.op === "screenshot") { const shot = await call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sessionId); await fs.writeFile(command.path, Buffer.from(shot.data, "base64")); result = { path: command.path }; }
  else if (command.op === "close") break;
  else throw new Error("Unknown command");
  console.log(JSON.stringify({ id: command.id, result }));
 } catch (error) { console.log(JSON.stringify({ error: String(error) })); }
}
} finally {
process.off("SIGINT", stop); process.off("SIGTERM", stop); lines.close();
}
await call("Target.disposeBrowserContext", { browserContextId: context.browserContextId });
await call("Browser.close"); ws.close();
} finally {
ws?.close();
if (chrome && chrome.exitCode === null && chrome.signalCode === null) {
  await new Promise(resolve => { const timeout = setTimeout(() => { chrome.kill(); resolve(); }, 3000); chrome.once("exit", () => { clearTimeout(timeout); resolve(); }); });
}
const resolved = path.resolve(profile);
if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith("jumperbench-cdp-")) throw new Error("Unexpected Chrome profile path");
await fs.rm(resolved, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
