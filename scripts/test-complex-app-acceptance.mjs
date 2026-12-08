/** Browser acceptance for test-complex-app-harness.mjs. Runs only against its local URL.
 * node scripts/test-complex-app-acceptance.mjs http://127.0.0.1:PORT [report-directory]
 * Starts its own isolated Chrome driver; screenshots/report persist, browser is closed.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const url = process.argv[2];
assert.match(url ?? "", /^http:\/\/127\.0\.0\.1:\d+$/);
const out = path.resolve(process.argv[3] ?? path.join(os.tmpdir(), "jumperbench-complex-browser-results"));
await fs.mkdir(out, { recursive: true });
const driver = spawn(process.execPath, [fileURLToPath(new URL("./test-mcp-app-browser.mjs", import.meta.url)), url], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
const lines = readline.createInterface({ input: driver.stdout });
let resolveReady, rejectReady, nextId = 0;
const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
const pending = new Map(), checks = [], screenshots = [];
driver.stderr.on("data", data => process.stderr.write(data));
driver.once("error", rejectReady);
driver.once("exit", code => { rejectReady(new Error(`Driver exited ${code} before startup`)); for (const item of pending.values()) { clearTimeout(item.timer); item.reject(new Error(`Driver exited ${code}`)); } pending.clear(); });
lines.on("line", line => {
  try {
    const message = JSON.parse(line);
    if (message.ready) resolveReady(message);
    else if (message.error) { for (const item of pending.values()) { clearTimeout(item.timer); item.reject(new Error(message.error)); } pending.clear(); }
    else if (pending.has(message.id)) { const item = pending.get(message.id); pending.delete(message.id); clearTimeout(item.timer); item.resolve(message.result); }
  } catch (error) { rejectReady(error); }
});
function send(command) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Driver request timed out: ${command.op}`)); }, 25000);
    pending.set(id, { resolve, reject, timer }); driver.stdin.write(JSON.stringify({ ...command, id }) + "\n");
  });
}
const evaluate = expression => send({ op: "evaluate", expression });
const dom = expression => evaluate(`(()=>{const d=document.querySelector('iframe').contentDocument;${expression}})()`);
const pause = () => new Promise(resolve => setTimeout(resolve, 100));
async function until(expression, label) {
  for (let i = 0; i < 150; i++) { if (await evaluate(expression)) return; await pause(); }
  throw new Error(`Timed out waiting for ${label}`);
}
async function click(text) { await dom(`const button=[...d.querySelectorAll('button')].find(b=>b.innerText.trim()===${JSON.stringify(text)});if(!button)throw Error('Missing button '+${JSON.stringify(text)});button.click();return true;`); }
async function tool(name, args) { const result = await (await fetch(url + "/call", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, arguments: args }) })).json(); assert.ok(!result.isError, JSON.stringify(result)); return result.structuredContent; }
async function select(caption, frameless = false) {
  await dom(`const t=[...d.querySelectorAll('svg text')].find(e=>e.textContent.includes(${JSON.stringify(caption)}));if(!t)throw Error('Missing part');const target=${frameless ? "t.closest('.jb-frameless-part').querySelector('rect[fill=\"transparent\"]')" : "t.parentElement"},b=t.getBoundingClientRect(),options={bubbles:true,button:0,buttons:1,pointerId:1,clientX:b.x+b.width/2,clientY:b.y+b.height/2};target.dispatchEvent(new d.defaultView.PointerEvent('pointerdown',options));d.defaultView.dispatchEvent(new d.defaultView.PointerEvent('pointerup',{...options,buttons:0}));return true;`);
}
async function input(label, value) { await dom(`const e=d.querySelector('input[aria-label='+${JSON.stringify(JSON.stringify(label))}+']');if(!e)throw Error('Missing field');e.value=${JSON.stringify(String(value))};e.dispatchEvent(new d.defaultView.Event('input',{bubbles:true}));return true;`); }
async function screenshot(name) { const target = path.join(out, name + ".png"); await send({ op: "screenshot", path: target }); screenshots.push(target); }

let report;
try {
  await ready;
  await until("document.querySelector('iframe').contentDocument?.body.innerText.includes('Complex stock acceptance')", "stock circuit");
  let stock = await tool("read_wiring_diagram", { diagramId: "complex-browser-stock" });
  assert.equal(stock.spec.boards.length, 13); assert.equal(stock.spec.wires.length, 27);
  await click("Fit"); await select("Stock bank resistor 0", true);
  await until("!!document.querySelector('iframe').contentDocument.querySelector('input[aria-label=\"Resistance (Ω)\"]')", "stock resistor inspector");
  await input("Resistance (Ω)", 2200);
  await until("document.querySelector('iframe').contentDocument.body.innerText.includes('Saved · revision 2')", "stock save");
  stock = await tool("read_wiring_diagram", { diagramId: "complex-browser-stock" });
  assert.equal(stock.spec.boards.find(board => board.id === "bankr0").props.resistanceOhms, 2200);
  await click("Power OFF");
  const stockPower = await dom("return [...d.querySelectorAll('button')].find(b=>b.innerText.startsWith('Power ON'))?.innerText;");
  assert.ok(Number.parseFloat(stockPower.replace("Power ON", "")) > 0, `Expected powered stock circuit, got ${stockPower}`);
  await click("Meter");
  await dom("d.querySelector('[data-pin-ref=\"stock-source.POS\"]').dispatchEvent(new d.defaultView.MouseEvent('click',{bubbles:true}));return true;");
  await dom("d.querySelector('[data-pin-ref=\"stock-source.NEG\"]').dispatchEvent(new d.defaultView.MouseEvent('click',{bubbles:true}));return true;");
  await until("document.querySelector('iframe').contentDocument.body.innerText.includes('3.30 V')", "stock3.3V meter reading");
  await click("Meter");
  await click("Trace"); await dom("d.querySelector('[data-pin-ref=\"esp32.3V3\"]').dispatchEvent(new d.defaultView.MouseEvent('click',{bubbles:true}));return true;");
  await until("document.querySelector('iframe').contentDocument.body.innerText.includes('Traced esp32.3V3:')", "stock trace");
  await click("Trace"); await click("Inspector"); await click("Fit"); await screenshot("complex-stock-powered");
  checks.push("stock13parts27wires rendered; actual inspector edit saved; modeled power current positive; meter3.30V, trace and Fit work");

  await evaluate("window.__MCP_HOST_SWITCH__('custom')");
  await until("document.querySelector('iframe').contentDocument.body.innerText.includes('Complex custom acceptance')", "custom circuit");
  let custom = await tool("read_wiring_diagram", { diagramId: "complex-browser-custom" });
  assert.equal(custom.spec.boards.length, 11); assert.equal(custom.spec.wires.length, 25);
  await click("Add Part");
  await dom("const e=d.querySelector('input.jb-search-input');e.value='example workflow peripheral';e.dispatchEvent(new d.defaultView.Event('input',{bubbles:true}));return true;");
  await until("document.querySelector('iframe').contentDocument.querySelector('[role=dialog]')?.innerText.includes('Example workflow peripheral')", "custom catalog entry");
  await dom("d.querySelector('[role=dialog] button[aria-label=Close]').click();return true;");
  await click("Inspector"); await select("Custom bank load 0");
  await until("!!document.querySelector('iframe').contentDocument.querySelector('input[aria-label=\"Rated current (mA)\"]')", "custom property inspector");
  await input("Rated current (mA)", 12);
  await until("document.querySelector('iframe').contentDocument.body.innerText.includes('Saved · revision 2')", "custom save");
  custom = await tool("read_wiring_diagram", { diagramId: "complex-browser-custom" });
  assert.equal(custom.spec.boards.find(board => board.id === "load0").props.drawMa, 12);
  let edited = await tool("edit_wiring_diagram", { diagramId: custom.diagramId, expectedRevision: custom.revision, updateBoards: [{ id: "load0", name: "Externally updated custom load" }] });
  await until("document.querySelector('iframe').contentDocument.body.innerText.includes('Externally updated custom load')", "external edit sync");
  const conflict = await tool("edit_wiring_diagram", { diagramId: custom.diagramId, expectedRevision: edited.revision, addWires: [{ from: "controller.CS", to: "load1.CS" }] });
  assert.ok(conflict.issues.some(issue => issue.ruleId === "spi-cs-conflict"));
  await until("document.querySelector('iframe').contentDocument.body.innerText.includes('SPI Chip-Select (CS) Pin Conflict')", "unsafe wiring diagnostic");
  edited = await tool("change_diagram_history", { diagramId: custom.diagramId, expectedRevision: conflict.revision, direction: "undo", requestId: "browser-conflict-undo" });
  await until("!document.querySelector('iframe').contentDocument.body.innerText.includes('SPI Chip-Select (CS) Pin Conflict')", "undo clears diagnostic");
  const customPower = await dom("return [...d.querySelectorAll('button')].find(b=>b.innerText.startsWith('Power ON'))?.innerText;");
  assert.ok(Number.parseFloat(customPower.replace("Power ON", "")) > 20);
  await click("Inspector"); await click("Fit"); await screenshot("complex-custom-powered");
  checks.push("custom11parts25wires rendered; registered property edit saved; external MCP edit synced; deliberate CS conflict displayed and undo clears it; powered source/load simulation active");

  await evaluate("window.__MCP_HOST_SWITCH__('stock')");
  await until("document.querySelector('iframe').contentDocument.body.innerText.includes('Complex stock acceptance')", "stock tab return");
  stock = await tool("read_wiring_diagram", { diagramId: "complex-browser-stock" });
  assert.equal(stock.spec.boards.find(board => board.id === "bankr0").props.resistanceOhms, 2200);
  await evaluate("window.__MCP_HOST_SWITCH__('custom')");
  await evaluate("document.querySelector('iframe').contentWindow.location.reload();true");
  await until("window.__MCP_HOST_AUDIT__.initialized>=2 && document.querySelector('iframe').contentDocument.body.innerText.includes('Externally updated custom load')", "iframe reconnect and persistence");
  custom = await tool("read_wiring_diagram", { diagramId: "complex-browser-custom" });
  assert.equal(custom.revision, edited.revision);
  assert.equal(custom.spec.boards.find(board => board.id === "load0").props.drawMa, 12);
  checks.push("stock/custom circuit switching and real iframe reload preserve both circuits and saved edits");
  const host = await evaluate("({initialized:window.__MCP_HOST_AUDIT__.initialized,errors:window.__MCP_HOST_AUDIT__.errors,failed:window.__MCP_HOST_AUDIT__.requests.filter(r=>r.isError)})");
  assert.deepEqual(host.errors, []); assert.deepEqual(host.failed, []);
  const events = await send({ op: "events", summary: true });
  assert.equal(events.exceptions, 0);
  const errors = events.noteworthy.filter(event => event.params?.entry?.level === "error" || ["error", "assert"].includes(event.params?.type));
  assert.deepEqual(errors, []);
  report = { checks, stock: { parts: 13, wires: 27, power: stockPower }, custom: { parts: 11, wires: 25, power: customPower }, host, console: events, screenshots };
  await fs.writeFile(path.join(out, "report.json"), JSON.stringify(report, null, 2) + "\n");
  const initializationWarnings = events.noteworthy.filter(event => (event.params?.args ?? []).some(arg => /before connect\(\) completed/.test(arg.value ?? "")));
  assert.deepEqual(initializationWarnings, [], "App tool calls must wait for the ui/initialize handshake");
  console.log(JSON.stringify(report, null, 2));
} finally {
  if (driver.exitCode === null && !driver.stdin.destroyed) { driver.stdin.write(JSON.stringify({ op: "close" }) + "\n"); driver.stdin.end(); }
  await new Promise(resolve => { if (driver.exitCode !== null) resolve(); else driver.once("exit", resolve); });
  lines.close();
}
