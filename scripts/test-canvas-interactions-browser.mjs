/** Production-SDK interaction acceptance. Use ONLY a disposable test host.
 * node scripts/test-canvas-interactions-browser.mjs http://127.0.0.1:PORT --test-copy [report-directory]
 * Never points at or restarts the user's active MCP host or manual preview.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const url = process.argv[2];
assert.match(url ?? "", /^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(process.argv[3], "--test-copy", "Explicit disposable-host acknowledgement is required");
assert.ok(!["64430", "54794", "62187", "57072", "55033", "65008", "57592", "58124"].includes(new URL(url).port), "Protected user preview");
const out = path.resolve(process.argv[4] ?? path.join(os.tmpdir(), "jumperbench-canvas-interaction-results"));
await fs.mkdir(out, { recursive: true });
const driver = spawn(process.execPath, [fileURLToPath(new URL("./test-mcp-app-browser.mjs", import.meta.url)), url], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
const lines = readline.createInterface({ input: driver.stdout });
let readyResolve, readyReject, commandId = 0, session, socket, phase = "startup";
const ready = new Promise((resolve, reject) => { readyResolve = resolve; readyReject = reject; });
const commands = new Map(), requests = new Map();
driver.stderr.on("data", data => process.stderr.write(data));
driver.once("error", readyReject);
driver.once("exit", code => { readyReject(Error(`Driver exited ${code}`)); for (const pending of commands.values()) { clearTimeout(pending.timer); pending.reject(Error(`Driver exited ${code}`)); } commands.clear(); });
lines.on("line", line => {
  try {
    const value = JSON.parse(line);
    if (value.ready) readyResolve(value);
    else if (value.error) { for (const pending of commands.values()) { clearTimeout(pending.timer); pending.reject(Error(value.error)); } commands.clear(); }
    else if (commands.has(value.id)) { const pending = commands.get(value.id); commands.delete(value.id); clearTimeout(pending.timer); pending.resolve(value.result); }
  } catch (error) { readyReject(error); }
});
function send(command) {
  const id = ++commandId;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { commands.delete(id); reject(Error(`Driver timeout ${command.op}`)); }, 25000);
    commands.set(id, { resolve, reject, timer }); driver.stdin.write(JSON.stringify({ ...command, id }) + "\n");
  });
}
const evaluate = expression => send({ op: "evaluate", expression });
const dom = expression => evaluate(`(()=>{const d=document.querySelector('iframe').contentDocument;${expression}})()`);
const frame = () => evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))");
async function until(expression, label) {
  for (let i = 0; i < 180; i++) { if (await dom(`return ${expression};`)) return; await new Promise(resolve => setTimeout(resolve, 35)); }
  throw Error(`Timed out: ${label}`);
}
async function tool(name, args = {}) {
  const result = await (await fetch(url + "/call", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, arguments: args }) })).json();
  assert.ok(!result.isError, JSON.stringify(result.content)); return result.structuredContent;
}
const snapshot = () => tool("manage_saved_circuit", { action: "open", diagramId: spec.id }).then(result => result.snapshot);
async function saved(test, label) {
  for (let i = 0; i < 120; i++) { const state = await snapshot(); if (test(state)) { await until(`d.body.innerText.includes('Saved · revision ${state.revision}')`, `${label} acknowledgement`); return state; } await new Promise(resolve => setTimeout(resolve, 50)); }
  throw Error(`Save timeout: ${label}`);
}
const cdp = (method, params = {}, sessionId = session) => new Promise((resolve, reject) => {
  const id = ++commandId;
  const timer = setTimeout(() => { requests.delete(id); reject(Error(`CDP timeout ${method}`)); }, 15000);
  requests.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
});
async function pointer(point, type = "mouseMoved", button = "left", buttons = type === "mouseMoved" ? 0 : undefined, modifiers = 0) {
  await cdp("Input.dispatchMouseEvent", { type, x: point.x, y: point.y, modifiers,
    ...(type === "mouseMoved" ? { buttons } : { button, clickCount: 1 }) });
}
async function elementPoint(selector, xRatio = .5, yRatio = .5) {
  await frame();
  return dom(`const e=d.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing '+${JSON.stringify(selector)});e.scrollIntoView({block:'nearest'});const b=e.getBoundingClientRect(),f=document.querySelector('iframe').getBoundingClientRect();return{x:f.x+b.x+b.width*${xRatio},y:f.y+b.y+b.height*${yRatio}};`);
}
async function click(selector, button = "left", modifiers = 0) {
  const point = await elementPoint(selector); await pointer(point); await pointer(point, "mousePressed", button, undefined, modifiers); await pointer(point, "mouseReleased", button, undefined, modifiers); await frame();
}
async function boardClick(id, button = "left", modifiers = 0) { await click(`g[data-board-id="${id}"]`, button, modifiers); }
async function wirePoint(id) {
  await frame();
  return dom(`const g=d.querySelector('[data-wire-id="${id}"]'),p=g.querySelector('path'),f=document.querySelector('iframe').getBoundingClientRect();for(const fraction of [.5,.3,.7,.2,.8]){const at=p.getPointAtLength(p.getTotalLength()*fraction),q=new d.defaultView.DOMPoint(at.x,at.y).matrixTransform(p.getScreenCTM());if(d.elementFromPoint(q.x,q.y)?.closest('[data-wire-id]')?.dataset.wireId===${JSON.stringify(id)})return{x:f.x+q.x,y:f.y+q.y};}throw Error('No unobscured native hit point on wire '+${JSON.stringify(id)});`);
}
async function pointClick(point, button = "left", modifiers = 0) {
  await pointer(point); await pointer(point, "mousePressed", button, undefined, modifiers); await pointer(point, "mouseReleased", button, undefined, modifiers); await frame();
}
async function key(value, code, vk, modifiers = 0, repeat = false) {
  await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: value, code, windowsVirtualKeyCode: vk, modifiers, autoRepeat: repeat,
    ...(code === "Enter" ? { text: "\r", unmodifiedText: "\r" } : {}) });
  await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: value, code, windowsVirtualKeyCode: vk, modifiers }); await frame();
}
async function canvasFocus() {
  await frame();
  const focused = await dom("document.querySelector('iframe').focus();const svg=d.querySelector('.jb-canvas-svg');svg.setAttribute('tabindex','-1');svg.focus();return d.activeElement===svg;");
  assert.equal(focused, true, "Native keyboard commands need canvas focus");
  await frame();
}
async function menuItem(prefix) {
  const selector = await dom(`const e=[...d.querySelectorAll('[role="menuitem"]')].find(e=>e.textContent.trim().startsWith(${JSON.stringify(prefix)}));if(!e)throw Error('Missing menu item '+${JSON.stringify(prefix)});d.querySelectorAll('[data-acceptance-target]').forEach(item=>item.removeAttribute('data-acceptance-target'));e.dataset.acceptanceTarget='true';return '[data-acceptance-target="true"]';`);
  return selector;
}
async function menuText() { return dom("return [...d.querySelectorAll('[role=menuitem]')].map(e=>e.textContent.trim());"); }
async function menuOpen(selector) { await click(selector, "right"); await until("Boolean(d.querySelector('[role=menu]'))", "context menu"); }
async function dismiss() { await key("Escape", "Escape", 27); await until("!d.querySelector('[role=menu]')&&!d.querySelector('[role=dialog]')", "dismiss overlay"); }
const ids = state => state.spec.wires.map(w => w.id).sort();
async function undoTo(expected, label) { await canvasFocus(); await key("z", "KeyZ", 90, 2); return saved(state => JSON.stringify(ids(state)) === JSON.stringify([...expected].sort()), label); }
async function screenshot(name) { const destination = path.join(out, name + ".png"); await send({ op: "screenshot", path: destination }); screenshots.push(destination); }
async function assertCanvasChrome(label) {
  const layout = await dom("const w=d.documentElement.clientWidth,h=d.documentElement.clientHeight,inside=e=>{const r=e.getBoundingClientRect();return r.x>=-1&&r.y>=-1&&r.right<=w+1&&r.bottom<=h+1;};const menus=[...d.querySelectorAll('[role=menu]')],dock=d.querySelector('.jb-viewport-dock');return{width:w,height:h,menuFits:menus.every(inside),dockFits:!dock||inside(dock),dockOverflow:!!dock&&dock.scrollWidth>dock.clientWidth+1};");
  assert.equal(layout.menuFits, true, `${label}: context menu stays inside viewport`);
  assert.equal(layout.dockFits, true, `${label}: canvas tool dock stays inside viewport`);
  assert.equal(layout.dockOverflow, false, `${label}: canvas tools must not overflow`);
  viewportChecks.push({ label, ...layout });
}

const runId = Date.now().toString(36), screenshots = [], checks = [], viewportChecks = [];
const spec = { id: `canvas-interactions-${runId}`, title: `Canvas interactions ${runId}`, boards: [
  { id: "hub", name: "Controller", kind: "module", pins: { right: ["P0", "P1", "P2"] } },
  { id: "a", name: "Custom module A", kind: "module", pins: { left: ["IN", "GND"], right: ["OUT"] } },
  { id: "b", name: "Custom module B", kind: "module", pins: { left: ["IN", "GND"], right: ["OUT", "DEBUG"] } },
  { id: "r", name: "Resistor", kind: "resistor", value: "1kΩ" },
  { id: "led", name: "Status LED", kind: "led" },
], wires: [
  { id: "external-a", from: "hub.P0", to: "a.IN" }, { id: "external-b", from: "hub.P1", to: "b.GND" },
  { id: "internal-a-b", from: "a.OUT", to: "b.IN" }, { id: "internal-b-a", from: "b.OUT", to: "a.GND" },
  { id: "unrelated-forward", from: "r.B", to: "led.A" }, { id: "unrelated-return", from: "led.K", to: "r.A" },
], canvasGroups: [{ id: "modules", name: "Module pair", color: "#3B82F6", boardIds: ["a", "b"] }] };
const positions = { hub: { x: 0, y: 100 }, a: { x: 430, y: 0 }, b: { x: 430, y: 340 }, r: { x: 870, y: 0 }, led: { x: 870, y: 340 } };
const allIds = spec.wires.map(w => w.id).sort();
let state;
try {
  const browser = await ready;
  const endpoint = (await fs.readFile(path.join(browser.profile, "DevToolsActivePort"), "utf8")).trim().split(/\r?\n/);
  socket = new WebSocket(`ws://127.0.0.1:${endpoint[0]}${endpoint[1]}`);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = event => { const reply = JSON.parse(event.data), request = requests.get(reply.id); if (request) { requests.delete(reply.id); clearTimeout(request.timer); reply.error ? request.reject(Error(JSON.stringify(reply.error))) : request.resolve(reply.result); } };
  session = (await cdp("Target.attachToTarget", { targetId: browser.target, flatten: true }, null)).sessionId;
  await until("Boolean(d?.querySelector('header'))", "SDK initialization");
  await tool("render_wiring_diagram", { spec });
  await tool("save_diagram_state", { diagramId: spec.id, expectedRevision: 1, wiredKeys: [], colorOverrides: {}, boardPositions: positions });
  await evaluate(`(async()=>{const args={spec:${JSON.stringify(spec)}};const result=await(await fetch('/call',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'render_wiring_diagram',arguments:args})})).json();if(result.isError)throw Error(JSON.stringify(result));await window.__MCP_HOST_BRIDGE__.sendToolInput({arguments:args});await window.__MCP_HOST_BRIDGE__.sendToolResult(result);return true})()`);
  await until(`[...d.querySelectorAll('header button')].some(b=>b.textContent===${JSON.stringify(spec.title)})`, "interaction fixture");

  phase = "3D layout and keyboard isolation";
  const beforeLayout = await snapshot();
  await click(".jb-open-assembly");
  await until("Boolean(d.querySelector('.jb-assembly'))", "3D layout opens");
  await click(".jb-assembly-panel nav button:nth-child(2)");
  await click(".jb-assembly-parts button");
  const angle = () => dom("return d.querySelector('.jb-assembly-pane h3 button').textContent;");
  const initialAngle = await angle();
  await key("r", "KeyR", 82);
  assert.notEqual(await angle(), initialAngle);
  await click('.jb-assembly [aria-label="Undo layout change"]');
  assert.equal(await angle(), initialAngle);
  await key("r", "KeyR", 82);
  assert.notEqual(await angle(), initialAngle, "Rotation still works when Undo loses focus");
  await key("z", "KeyZ", 90, 2);
  assert.equal(await angle(), initialAngle);
  await click(".jb-assembly-panel nav button:last-child");
  await until("d.querySelectorAll('.jb-assembly-stats b').length===3", "enclosure clearances");
  await dismiss();
  assert.equal((await snapshot()).revision, beforeLayout.revision, "3D changes leave the circuit alone");
  checks.push("3D part rotation, undo, enclosure checks and circuit isolation");

  phase = "quick search and catalog";
  await canvasFocus(); await key("a", "KeyA", 65);
  await until("Boolean(d.querySelector('.jb-quickadd-input'))", "A opens quick search");
  assert.equal(await dom("return d.activeElement===d.querySelector('.jb-quickadd-input');"), true);
  await dom("const input=d.querySelector('.jb-quickadd-input');input.value='resistor';input.dispatchEvent(new Event('input',{bubbles:true}));return true;");
  await until("d.querySelectorAll('.jb-quickadd-row').length>0", "search results");
  const original = await snapshot();
  await key("Delete", "Delete", 46); await key("k", "KeyK", 75);
  assert.deepEqual(ids(await snapshot()), ids(original), "Editing search text cannot delete project wires");
  assert.equal(await dom("return Boolean(d.querySelector('.jb-quickadd-input'));"), true);
  await screenshot("quick-component-search");
  await key("ArrowDown", "ArrowDown", 40); await key("Enter", "Enter", 13);
  state = await saved(s => s.spec.boards.length === 6, "quick search Enter places a component");
  assert.deepEqual(ids(state), allIds); assert.deepEqual(state.spec.canvasGroups, original.spec.canvasGroups);
  assert.equal(await dom("return Boolean(d.querySelector('.jb-quickadd-input'));"), false, "Placement dismisses quick search");
  await canvasFocus(); await key("z", "KeyZ", 90, 2);
  await saved(s => s.spec.boards.length === 5, "undo keyboard component placement");
  await canvasFocus(); await key("a", "KeyA", 65); await until("Boolean(d.querySelector('.jb-quickadd-input'))", "reopen quick search");
  await dismiss();
  await canvasFocus(); await key("A", "KeyA", 65, 8);
  await until("Boolean(d.querySelector('.jb-modal .jb-search-input'))", "Shift+A opens catalog");
  assert.equal(await dom("return Boolean(d.querySelector('.jb-quickadd-input'));"), false);
  await key("Delete", "Delete", 46); await key("z", "KeyZ", 90, 2);
  assert.deepEqual(ids(await snapshot()), allIds, "Catalog owns keyboard rather than project deletion/history");
  await dismiss(); checks.push("A quick search, arrow/Enter placement and undo, Shift+A full catalog, search typing and dialog ownership");

  phase = "quick favorites, tracing and selection editing";
  await canvasFocus(); await key("a", "KeyA", 65);
  await until("d.querySelector('.jb-quickadd-list')?.textContent.includes('Recently used')", "recent placement");
  await click(".jb-pin-part"); await click(".jb-clear-recent");
  await dismiss(); await canvasFocus(); await key("a", "KeyA", 65);
  await until("Boolean(d.querySelector('.jb-pin-part[aria-pressed=true]'))", "favorite survives clearing recents");
  await dismiss();
  await menuOpen('[data-pin-ref="hub.P0"]');
  await pointer(await elementPoint('[data-menu-action="trace-direct"]'));
  await until("d.querySelector('[data-traced=true]')?.dataset.wireId==='external-a'", "preview direct pin connection");
  await click('[data-menu-action="trace-net"]');
  await until("Boolean(d.querySelector('.jb-trace-bar'))", "start trace from menu");
  await click(".jb-trace-bar button[aria-expanded]");
  await click(".jb-trace-results button:nth-child(2)");
  await click(".jb-trace-bar > button[aria-pressed]");
  await until("d.querySelectorAll('[data-wire-id]').length===1", "isolate one wire");
  await key("Escape", "Escape", 27);
  await until("d.querySelectorAll('[data-wire-id]').length===6", "restore wires");
  await boardClick("a"); await boardClick("b", "left", 8);
  await key("c", "KeyC", 67, 2);
  await click('[aria-label="New blank board tab"]');
  await until("!d.querySelector('g[data-board-id]')", "empty destination tab");
  await key("v", "KeyV", 86, 2);
  await until("d.querySelectorAll('g[data-board-id]').length===2 && d.querySelectorAll('g[data-wire-id]').length===2", "paste only selected parts and internal wires");
  await key("r", "KeyR", 82);
  await until(`d.querySelectorAll('g[data-board-id][transform*="rotate(90)"]').length===2`, "paste restores focus for rotation");
  await key("d", "KeyD", 68, 2);
  await until("d.querySelectorAll('g[data-board-id]').length===4", "duplicate selection");
  await key("x", "KeyX", 88, 2);
  await until("d.querySelectorAll('g[data-board-id]').length===2", "cut copies");
  await key("z", "KeyZ", 90, 2);
  await until("d.querySelectorAll('g[data-board-id]').length===4", "undo cut");
  await dom(`[...d.querySelectorAll('.jb-sheet-tab')].find(t=>t.textContent.includes(${JSON.stringify(spec.title)})).click(); return true;`);
  await until("Boolean(d.querySelector('g[data-board-id=hub]'))", "return to source");
  assert.deepEqual(ids(await snapshot()), allIds);
  checks.push("recent placements and favorites, pin trace preview and isolation, cross-tab paste, rotation, duplication, cut and undo");

  phase = "context menus and bulk component disconnect";
  await menuOpen('g[data-board-id="a"]');
  const componentItem = await menuItem("Disconnect all");
  assert.match((await menuText()).find(text => text.startsWith("Disconnect all")), /3/);
  await pointer(await elementPoint(componentItem));
  await until("d.querySelectorAll('[data-disconnect-preview=true]').length===3", "component disconnect preview");
  assert.deepEqual(await dom("return [...d.querySelectorAll('[data-disconnect-preview=true]')].map(e=>e.dataset.wireId).sort();"), ["external-a", "internal-a-b", "internal-b-a"]);
  await assertCanvasChrome("component menu desktop"); await screenshot("component-disconnect-preview");
  await dismiss(); await send({ op: "resize", width: 1100, height: 850 }); await canvasFocus(); await key("f", "KeyF", 70);
  await menuOpen('g[data-board-id="a"]'); await pointer(await elementPoint(await menuItem("Disconnect all")));
  await until("d.querySelectorAll('[data-disconnect-preview=true]').length===3", "compact component preview");
  await assertCanvasChrome("component menu compact"); await screenshot("component-disconnect-preview-compact");
  await dismiss(); await send({ op: "resize", width: 1440, height: 1000 }); await canvasFocus(); await key("f", "KeyF", 70);
  await menuOpen('g[data-board-id="a"]'); await pointer(await elementPoint(await menuItem("Disconnect all")));
  await key("Home", "Home", 36);
  await until("d.querySelectorAll('[data-disconnect-preview=true]').length===0", "keyboard menu focus clears previous preview");
  const disconnectIndex = (await menuText()).findIndex(text => text.startsWith("Disconnect all"));
  for (let index = 0; index < disconnectIndex; index++) await key("ArrowDown", "ArrowDown", 40);
  await until("d.querySelectorAll('[data-disconnect-preview=true]').length===3", "keyboard focus previews disconnect");
  await key("Enter", "Enter", 13);
  state = await saved(s => s.spec.wires.length === 3, "component disconnect");
  assert.deepEqual(ids(state), ["external-b", "unrelated-forward", "unrelated-return"]);
  assert.deepEqual(state.spec.boards, original.spec.boards);
  assert.deepEqual(state.spec.canvasGroups, original.spec.canvasGroups);
  assert.deepEqual(state.savedState.boardPositions, original.savedState.boardPositions);
  await menuOpen('g[data-board-id="a"]');
  const emptyDisconnect = await menuItem("Disconnect all");
  assert.equal(await dom(`return d.querySelector(${JSON.stringify(emptyDisconnect)}).disabled;`), true, "Disconnected component has disabled zero-count bulk action");
  assert.match((await menuText()).find(text => text.startsWith("Disconnect all")), /0/);
  await dismiss();
  await undoTo(allIds, "undo component bulk disconnect");
  await boardClick("a"); await boardClick("b", "left", 8); await menuOpen('g[data-board-id="a"]');
  assert.match((await menuText()).find(text => text.startsWith("Disconnect all")), /4/, "Explicit multiselection deduplicates internal wires");
  await dismiss(); checks.push("component disconnect counts and disabled zero case, native hover and keyboard preview/activation, multiselection deduplication, settings/membership/positions preserved, single undo");

  phase = "group disconnect scopes";
  const header = '[aria-label="Select group Module pair"]';
  await menuOpen(header);
  assert.match((await menuText()).find(text => text.startsWith("Disconnect external")), /2/);
  assert.match((await menuText()).find(text => text.startsWith("Disconnect all")), /4/);
  await assertCanvasChrome("group menu desktop"); await screenshot("group-context-desktop");
  await dismiss(); await send({ op: "resize", width: 1100, height: 850 }); await canvasFocus(); await key("f", "KeyF", 70);
  await menuOpen(header); await assertCanvasChrome("group menu compact"); await screenshot("group-context-compact");
  assert.equal(await dom("return d.querySelectorAll('[data-menu-action] > .jb-canvas-menu-icon svg').length;"), 7, "Each group action has an icon");
  assert.equal(await dom("return d.querySelector('[data-menu-action=focus] .jb-canvas-menu-label').textContent;"), "Focus selection");
  assert.equal(await dom("return d.querySelector('[data-menu-action=focus] kbd').textContent;"), "Shift+F");
  await key("Home", "Home", 36); await key("ArrowDown", "ArrowDown", 40); await key("ArrowDown", "ArrowDown", 40);
  await key("ArrowRight", "ArrowRight", 39);
  await until("d.activeElement?.dataset.menuAction==='arrange-grid'", "Right arrow opens and focuses arrangement submenu");
  await assertCanvasChrome("arrangement submenu compact"); await screenshot("arrange-submenu-compact");
  await key("ArrowDown", "ArrowDown", 40);
  await until("d.activeElement?.dataset.menuAction==='arrange-row'", "submenu arrow navigation");
  await key("Escape", "Escape", 27);
  await until("d.querySelectorAll('[role=menu]').length===1&&d.activeElement?.dataset.menuAction==='arrange-contents'", "Escape closes only submenu");
  checks.push("icon columns, separate shortcut hints and count badges, compact arrangement submenu and keyboard ownership");
  await dismiss(); await send({ op: "resize", width: 1440, height: 1000 }); await canvasFocus(); await key("f", "KeyF", 70);
  await menuOpen(header);
  const externalItem = await menuItem("Disconnect external"); await pointer(await elementPoint(externalItem));
  await until("d.querySelectorAll('[data-disconnect-preview=true]').length===2", "group external preview");
  await click(externalItem);
  state = await saved(s => s.spec.wires.length === 4, "disconnect external group wires");
  assert.deepEqual(ids(state), ["internal-a-b", "internal-b-a", "unrelated-forward", "unrelated-return"]);
  await undoTo(allIds, "undo group external disconnect");
  await menuOpen(header); await click(await menuItem("Disconnect all"));
  state = await saved(s => s.spec.wires.length === 2, "disconnect every group wire");
  assert.deepEqual(ids(state), ["unrelated-forward", "unrelated-return"]);
  await undoTo(allIds, "undo every group wire disconnect"); checks.push("group external vs all scopes preserve unrelated circuit and undo atomically");

  phase = "group object versus explicit component selection";
  await click(header);
  assert.equal(await dom("return [...d.querySelectorAll('.jb-multiselect-bar button')].some(b=>b.textContent.includes('Align'));"), false, "Selecting a named group must not expose component alignment");
  const before = await snapshot(), point = await elementPoint('g[data-board-id="a"]');
  await pointer(point); await pointer(point, "mousePressed");
  for (let dx = 12; dx <= 72; dx += 12) await pointer({ x: point.x + dx, y: point.y + 24 }, "mouseMoved", "left", 1);
  await pointer({ x: point.x + 72, y: point.y + 24 }, "mouseReleased");
  state = await saved(s => s.savedState.boardPositions.a.x !== before.savedState.boardPositions.a.x, "individual member move");
  assert.deepEqual(state.savedState.boardPositions.b, before.savedState.boardPositions.b, "Dragging a member after selecting its group moves only that member");
  await canvasFocus(); await key("z", "KeyZ", 90, 2);
  await saved(s => s.savedState.boardPositions.a.x === before.savedState.boardPositions.a.x, "undo individual move");
  await click(header); await canvasFocus(); await key("G", "KeyG", 71, 8);
  await saved(s => s.spec.canvasGroups.length === 0, "Shift+G ungroup");
  await canvasFocus(); await key("z", "KeyZ", 90, 2);
  await saved(s => s.spec.canvasGroups.length === 1, "undo ungroup");
  await click(header); await canvasFocus(); await key("Enter", "Enter", 13);
  await until("Boolean(d.querySelector('[aria-label=\"Canvas group\"]'))", "Enter edits selected group");
  await dismiss();
  await menuOpen(header); await click(await menuItem("Arrange contents"));
  await until("Boolean(d.querySelector('[aria-label=\"Arrange contents\"][role=\"menu\"]'))", "arrangement submenu");
  await click(await menuItem("Horizontal row"));
  state = await saved(s => s.savedState.boardPositions.b.x !== before.savedState.boardPositions.b.x, "arrange only group contents");
  assert.equal(state.savedState.boardPositions.a.y, state.savedState.boardPositions.b.y);
  for (const id of ["hub", "r", "led"]) assert.deepEqual(state.savedState.boardPositions[id], before.savedState.boardPositions[id]);
  assert.deepEqual(ids(state), allIds);
  const arranged = await dom("const a=d.querySelector('g[data-board-id=\"a\"]').getBoundingClientRect(),b=d.querySelector('g[data-board-id=\"b\"]').getBoundingClientRect();return{aRight:a.right,bLeft:b.left};");
  assert.ok(arranged.aRight < arranged.bLeft, "Arrange must leave visible space between component artwork and pins");
  await canvasFocus(); await key("z", "KeyZ", 90, 2);
  await saved(s => s.savedState.boardPositions.b.x === before.savedState.boardPositions.b.x, "single undo scoped arrangement");
  await canvasFocus(); await key("Escape", "Escape", 27); await boardClick("a"); await boardClick("b", "left", 8);
  await canvasFocus(); await key("g", "KeyG", 71);
  await until("Boolean(d.querySelector('[aria-label=\"Canvas group\"]'))", "G creates group from explicit multi-selection");
  await dismiss();
  const beforeRetiredKeys = await snapshot();
  await canvasFocus(); await key("Backspace", "Backspace", 8); await key("x", "KeyX", 88);
  assert.deepEqual((await snapshot()).spec, beforeRetiredKeys.spec, "Retired Backspace and mixed X actions must not mutate circuit");
  await key("h", "KeyH", 72); await until("d.querySelector('[aria-label=\"Pan tool\"]')?.getAttribute('aria-pressed')==='true'", "H selects hand");
  await key("v", "KeyV", 86); await until("d.querySelector('[aria-label=\"Lasso select tool\"]')?.getAttribute('aria-pressed')==='true'", "V selects selection tool");
  await key("p", "KeyP", 80); await until("d.querySelector('.jb-sim-power-btn')?.textContent.includes('Power ON')", "P toggles power");
  await key("p", "KeyP", 80, 0, true);
  assert.equal(await dom("return d.querySelector('.jb-sim-power-btn').textContent.includes('Power ON');"), true, "Held toggle must not repeat");
  await key("p", "KeyP", 80); await until("d.querySelector('.jb-sim-power-btn')?.textContent.includes('Power OFF')", "P returns power off");
  checks.push("group selection distinct from component multiselect; independent drag; G/Shift+G/Enter; scoped arrangement with spacing and single undo; V/H; retired X/Backspace");

  phase = "knife preview and cancel";
  await click(header);
  const beforeKnife = await snapshot();
  await canvasFocus(); await key("k", "KeyK", 75);
  await until("d.querySelector('[aria-label=\"Wire cutting tool\"]')?.getAttribute('aria-pressed')==='true'", "K activates knife");
  await click('[data-pin-ref="hub.P2"]'); await click('[data-pin-ref="b.DEBUG"]');
  await frame();
  assert.deepEqual(ids(await snapshot()), allIds, "Cutting tool must not accidentally connect pins");
  assert.equal(await dom(`return d.querySelector(${JSON.stringify(header)}).getAttribute('aria-pressed');`), "true", "Knife clicks must not replace group selection");
  const groupStrokeStart = await elementPoint(header, .3, .5), groupStrokeEnd = { x: groupStrokeStart.x + 25, y: groupStrokeStart.y + 3 };
  await pointer(groupStrokeStart); await pointer(groupStrokeStart, "mousePressed"); await pointer(groupStrokeEnd, "mouseMoved", "left", 1); await pointer(groupStrokeEnd, "mouseReleased");
  assert.deepEqual((await snapshot()).savedState.boardPositions, beforeKnife.savedState.boardPositions, "Cutting over group header must not drag its members");
  const cutLineForWire = () => dom(`const p=d.querySelector('[data-wire-id="external-a"] path');const length=p.getTotalLength(),m=p.getPointAtLength(length*.5),a=p.getPointAtLength(length*.5-5),b=p.getPointAtLength(length*.5+5),matrix=p.getScreenCTM(),f=document.querySelector('iframe').getBoundingClientRect(),dx=b.x-a.x,dy=b.y-a.y,n=Math.hypot(dx,dy)||1;const at=s=>{const q=new d.defaultView.DOMPoint(m.x-dy/n*s,m.y+dx/n*s).matrixTransform(matrix);return{x:f.x+q.x,y:f.y+q.y}};return{start:at(-34),end:at(34)};`);
  let cutLine = await cutLineForWire();
  const stroke = async () => { await pointer(cutLine.start); await pointer(cutLine.start, "mousePressed"); for (let step = 1; step <= 7; step++) await pointer({ x: cutLine.start.x + (cutLine.end.x - cutLine.start.x) * step / 7, y: cutLine.start.y + (cutLine.end.y - cutLine.start.y) * step / 7 }, "mouseMoved", "left", 1); };
  await stroke();
  await until("Boolean(d.querySelector('.jb-knife-trail'))", "knife preview before release");
  assert.deepEqual(ids(await snapshot()), allIds, "Knife preview must not mutate project");
  await assertCanvasChrome("cutting tool desktop"); await screenshot("wire-cut-preview"); await key("Escape", "Escape", 27);
  await pointer(cutLine.end, "mouseReleased");
  assert.deepEqual(ids(await snapshot()), allIds, "Escape then pointer release must not cut");
  assert.equal(await dom("return d.querySelector('[aria-label=\"Wire cutting tool\"]').getAttribute('aria-pressed');"), "true", "First Escape cancels stroke while keeping tool");
  await key("Escape", "Escape", 27);
  assert.equal(await dom("return d.querySelector('[aria-label=\"Wire cutting tool\"]').getAttribute('aria-pressed');"), "false");
  await canvasFocus(); await key("k", "KeyK", 75); await stroke();
  await dom("const svg=d.querySelector('.jb-canvas-svg');svg.dispatchEvent(new d.defaultView.PointerEvent('pointercancel',{bubbles:true,pointerId:1}));return true;");
  await pointer(cutLine.end, "mouseReleased");
  assert.deepEqual(ids(await snapshot()), allIds, "Pointer cancellation must not cut");
  await stroke();
  const crossed = await dom("return [...d.querySelectorAll('[data-knife-preview=true]')].map(g=>g.dataset.wireId).sort();");
  assert.ok(crossed.includes("external-a"), "Target wire must be in visible cutting preview");
  await pointer(cutLine.end, "mouseReleased");
  state = await saved(s => s.spec.wires.length === allIds.length - crossed.length, "knife release commits");
  assert.deepEqual(ids(state), allIds.filter(id => !crossed.includes(id)));
  assert.equal(await dom("return d.querySelector('[aria-label=\"Wire cutting tool\"]').getAttribute('aria-pressed');"), "true", "Knife stays active for repeated strokes");
  await canvasFocus(); await key("v", "KeyV", 86); await undoTo(allIds, "single undo restores entire knife stroke");
  await send({ op: "resize", width: 1100, height: 850 }); await canvasFocus(); await key("f", "KeyF", 70); await key("k", "KeyK", 75);
  cutLine = await cutLineForWire(); await stroke();
  await until("Boolean(d.querySelector('.jb-knife-trail'))", "compact knife preview");
  await assertCanvasChrome("cutting tool compact"); await screenshot("wire-cut-preview-compact");
  await key("Escape", "Escape", 27); await pointer(cutLine.end, "mouseReleased"); await key("v", "KeyV", 86);
  assert.deepEqual(ids(await snapshot()), allIds);
  await send({ op: "resize", width: 1440, height: 1000 }); await canvasFocus(); await key("f", "KeyF", 70);
  checks.push("K preview, Esc cancellation, pointercancel, release-only atomic cut, persistent tool, single undo");

  phase = "cutting and diagnostic tools are exclusive";
  for (const diagnostic of [
    { key: "m", code: "KeyM", vk: 77, selector: 'button[title^="2-Probe Multimeter"]', active: "jb-lens-btn-sim" },
    { key: "t", code: "KeyT", vk: 84, selector: 'button[title^="Trace Net:"]', active: "jb-lens-btn-trace" },
  ]) {
    const assertDiagnosticPinWorks = async () => {
      await click('[data-pin-ref="hub.P2"]');
      if (diagnostic.key === "m") await until("d.querySelector('.jb-probe-red')?.parentElement?.textContent.includes('hub.P2')", "Meter places the red probe after leaving K");
      else await until("d.querySelector('.jb-trace-bar')?.textContent.includes('Traced hub.P2')", "Trace follows the clicked pin after leaving K");
      assert.equal(await dom("return Boolean(d.querySelector('.jb-wiring-banner'));"), false, "Diagnostic pin clicks must not start a wire");
      assert.deepEqual(ids(await snapshot()), allIds);
    };
    for (const route of ["keyboard", "toolbar"]) {
      await canvasFocus(); await key("k", "KeyK", 75);
      if (route === "keyboard") await key(diagnostic.key, diagnostic.code, diagnostic.vk);
      else await click(diagnostic.selector);
      await until("d.querySelector('[aria-label=\"Wire cutting tool\"]')?.getAttribute('aria-pressed')==='false'", `${route} diagnostic exits K`);
      await until(`d.querySelector(${JSON.stringify(diagnostic.selector)})?.classList.contains(${JSON.stringify(diagnostic.active)})`, `${route} diagnostic becomes active`);
      await assertDiagnosticPinWorks();
      if (route === "keyboard") { await canvasFocus(); await key("k", "KeyK", 75); }
      else await click('[aria-label="Wire cutting tool"]');
      await until(`!d.querySelector(${JSON.stringify(diagnostic.selector)})?.classList.contains(${JSON.stringify(diagnostic.active)})`, `${route} cutting activation exits diagnostic`);
      assert.equal(await dom("return d.querySelector('[aria-label=\"Wire cutting tool\"]').getAttribute('aria-pressed');"), "true");
      assert.deepEqual(ids(await snapshot()), allIds);
    }
    // A keyboard tool switch while the mouse is held must discard the preview.
    cutLine = await cutLineForWire(); await stroke();
    await until("Boolean(d.querySelector('.jb-knife-trail'))", "pending cut before diagnostic switch");
    await key(diagnostic.key, diagnostic.code, diagnostic.vk);
    await until("!d.querySelector('.jb-knife-trail')", "diagnostic switch discards pending cut");
    await pointer(cutLine.end, "mouseReleased");
    assert.deepEqual(ids(await snapshot()), allIds, "Releasing after switching tools must never commit the old cut");
    await assertDiagnosticPinWorks();
    await canvasFocus(); await key("v", "KeyV", 86);
  }
  checks.push("K and Meter/Trace exclude each other via keyboard and toolbar; pending cuts cancel and subsequent probe/trace pin clicks work");

  phase = "retired destructive gestures and dialog keyboard";
  await boardClick("a"); await pointClick(await wirePoint("external-a"));
  await canvasFocus(); await key("Delete", "Delete", 46);
  state = await saved(s => s.spec.wires.length === 5, "Delete acts on selected wire");
  assert.equal(state.spec.boards.length, 5, "Selecting a wire after a component must not leave component deletion active");
  assert.ok(state.spec.boards.some(board => board.id === "a"));
  assert.deepEqual(ids(state), allIds.filter(id => id !== "external-a"));
  await undoTo(allIds, "undo selected wire deletion");
  await boardClick("a");
  await pointClick(await wirePoint("external-a"), "left", 1);
  assert.deepEqual(ids(await snapshot()), allIds, "Alt+click no longer deletes wire");
  await pointClick(await wirePoint("external-a"), "right");
  await until("Boolean(d.querySelector('[data-menu-action=edit-wire]'))", "wire context menu");
  await pointer(await elementPoint('[data-menu-action="trace-net"]'));
  await until("d.querySelector('[data-traced=true]')?.dataset.wireId==='external-a'", "wire trace preview");
  await click('[data-menu-action="edit-wire"]');
  await until("Boolean(d.querySelector('[aria-label=\"Wire actions and jumper color\"]'))", "wire-specific actions");
  await dismiss();
  const panStart = await wirePoint("external-a"), panEnd = { x: panStart.x + 50, y: panStart.y + 20 };
  await pointer(panStart); await pointer(panStart, "mousePressed", "right");
  for (let step = 1; step <= 5; step++) await pointer({ x: panStart.x + step * 10, y: panStart.y + step * 4 }, "mouseMoved", "right", 2);
  await pointer(panEnd, "mouseReleased", "right"); await frame();
  assert.equal(await dom("return Boolean(d.querySelector('[role=menu],[role=dialog]'));"), false, "Right-dragging from a wire must pan without opening its actions");
  assert.deepEqual(ids(await snapshot()), allIds);
  await boardClick("a"); await canvasFocus(); await key("A", "KeyA", 65, 8);
  await until("Boolean(d.querySelector('[role=dialog]'))", "catalog overlay");
  await dom("d.querySelector('[role=dialog] button').focus();return true;");
  await key("Delete", "Delete", 46); await key("G", "KeyG", 71, 8); await key("z", "KeyZ", 90, 2);
  assert.deepEqual(ids(await snapshot()), allIds); assert.equal((await snapshot()).spec.boards.length, 5);
  await dismiss(); checks.push("Delete targets selected wire after component selection; retired Alt+click deletion; native wire context actions; right-drag from wire pans without popup; dialogs block destructive shortcuts and history");

  phase = "Build controls and editing restrictions";
  await dom("[...d.querySelectorAll('[role=tab]')].find(b=>b.textContent.trim()==='Build').click();return true;");
  await until("d.querySelectorAll('.jb-wire-card').length===6", "Build checklist");
  await canvasFocus(); await key(" ", "Space", 32);
  await until("[...d.querySelectorAll('.jb-wire-card input')].filter(e=>e.checked).length===1", "Space checks current wire");
  const checked = await dom("return [...d.querySelectorAll('.jb-wire-card input')].map(e=>e.checked);"), selected = await dom("return d.querySelector('.jb-wire-card-selected').dataset.wireId;");
  await key("ArrowRight", "ArrowRight", 39);
  await until(`d.querySelector('.jb-wire-card-selected')?.dataset.wireId!==${JSON.stringify(selected)}`, "Build next shortcut");
  assert.deepEqual(await dom("return [...d.querySelectorAll('.jb-wire-card input')].map(e=>e.checked);"), checked);
  await menuOpen(header); assert.ok((await menuText()).every(text => !/Disconnect|Delete|Arrange|Ungroup/.test(text)), "Build menu must not expose destructive editing");
  await dismiss();
  await pointClick(await wirePoint("external-a"), "right");
  await until("Boolean(d.querySelector('[aria-label=\"Wire actions and jumper color\"]'))", "Build wire details");
  assert.equal(await dom("return [...d.querySelectorAll('[aria-label=\"Wire actions and jumper color\"] button')].some(b=>/Disconnect|Break wire|Delete/.test(b.textContent));"), false, "Build wire details must not expose disconnect");
  await dismiss(); await boardClick("a");
  await dom("d.querySelector('[data-connection-target-type]').focus();return true;");
  await key(" ", "Space", 32);
  assert.deepEqual(await dom("return [...d.querySelectorAll('.jb-wire-card input')].map(e=>e.checked);"), checked, "Space on focused button must not mark another wire");
  await canvasFocus(); await key("Delete", "Delete", 46); await key("k", "KeyK", 75); await key("a", "KeyA", 65);
  assert.equal(await dom("return Boolean(d.querySelector('.jb-quickadd-input'));"), false);
  assert.deepEqual(ids(await snapshot()), allIds);
  await screenshot("build-safe-context"); checks.push("Build Space/arrow controls, focused native buttons, no destructive Workbench shortcuts or menus");

  const boot = await (await fetch(url + "/boot")).json(), events = await send({ op: "events", summary: true });
  assert.equal(events.exceptions, 0);
  // The outer disposable SDK harness intentionally serves no favicon. Do not
  // confuse that browser-generated host request with an app or SDK error.
  const hostFaviconRequests = events.noteworthy.filter(event => event.params?.entry?.source === "network" && event.params?.entry?.url === url + "/favicon.ico");
  const errors = events.noteworthy.filter(event => !hostFaviconRequests.includes(event)
    && (event.params?.entry?.level === "error" || ["error", "assert"].includes(event.params?.type))); assert.deepEqual(errors, []);
  let sourceCommit = null, sourceState = "unknown";
  try {
    const cwd = fileURLToPath(new URL("../", import.meta.url));
    sourceCommit = execFileSync("git", ["rev-parse", "HEAD"], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim();
    sourceState = execFileSync("git", ["status", "--porcelain"], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim() ? "uncommitted" : "clean";
  } catch { /* Disposable source copies may intentionally omit Git metadata. */ }
  const report = { sourceCommit, sourceState, testedResourceUri: boot.resourceUri, circuit: { stockAndCustom: true, boards: 5, wires: 6, groups: 1 }, checks, viewportChecks, runtimeExceptions: 0, consoleErrors: [], ignoredHostFaviconRequests: hostFaviconRequests.length, screenshots };
  await fs.writeFile(path.join(out, "report.json"), JSON.stringify(report, null, 2) + "\n"); console.log(JSON.stringify(report, null, 2));
} catch (error) {
  console.error(JSON.stringify({ phase, error: String(error), body: await dom("return d?.body?.innerText?.slice(-4500);").catch(() => null) }));
  await send({ op: "screenshot", path: path.join(out, "failure.png") }).catch(() => {}); throw error;
} finally {
  socket?.close();
  if (driver.exitCode === null && !driver.stdin.destroyed) { driver.stdin.write(JSON.stringify({ op: "close" }) + "\n"); driver.stdin.end(); }
  await new Promise(resolve => driver.exitCode !== null ? resolve() : driver.once("exit", resolve)); lines.close();
}
