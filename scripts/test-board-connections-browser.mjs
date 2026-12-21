/** Production SDK board connection and canvas frame acceptance. Mutates ONLY a disposable test copy.
 * node scripts/test-board-connections-browser.mjs http://127.0.0.1:PORT --test-copy [report-directory]
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { computeDiagram, normalizeWiringSpec } from "../packages/core/dist/index.js";

const url = process.argv[2];
assert.match(url ?? "", /^http:\/\/127\.0\.0\.1:\d+$/);
assert.ok(!["55033", "65008", "57592", "58124", "57072"].includes(new URL(url).port), "Protected user app");
assert.equal(process.argv[3], "--test-copy");
const out = path.resolve(process.argv[4] ?? path.join(os.tmpdir(), "jumperbench-connections-browser-results"));
await fs.mkdir(out, { recursive: true });
const driver = spawn(process.execPath, [fileURLToPath(new URL("./test-mcp-app-browser.mjs", import.meta.url)), url], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
const lines = readline.createInterface({ input: driver.stdout });
const pending = new Map(); let nextId = 0, resolveReady, rejectReady, phase = "startup";
const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
driver.stderr.on("data", data => process.stderr.write(data));
driver.once("error", rejectReady);
driver.once("exit", code => { rejectReady(Error(`Driver exit ${code}`)); for (const p of pending.values()) { clearTimeout(p.timer); p.reject(Error(`Driver exit ${code}`)); } pending.clear(); });
lines.on("line", line => {
  try { const value = JSON.parse(line);
    if (value.ready) resolveReady(value);
    else if (value.error) { for (const p of pending.values()) { clearTimeout(p.timer); p.reject(Error(value.error)); } pending.clear(); }
    else if (pending.has(value.id)) { const p = pending.get(value.id); pending.delete(value.id); clearTimeout(p.timer); p.resolve(value.result); }
  } catch (error) { rejectReady(error); }
});
function send(command) { const id = ++nextId; return new Promise((resolve, reject) => { const timer = setTimeout(() => { pending.delete(id); reject(Error(`Timeout: ${command.op}`)); }, 25000); pending.set(id, { resolve, reject, timer }); driver.stdin.write(JSON.stringify({ ...command, id }) + "\n"); }); }
const evaluate = expression => send({ op: "evaluate", expression });
const dom = expression => evaluate(`(()=>{const d=document.querySelector('iframe').contentDocument;${expression}})()`);
async function until(expression, label) { for (let i = 0; i < 200; i++) { if (await dom(`return ${expression};`)) return; await new Promise(resolve => setTimeout(resolve, 25)); } throw Error(`Timed out: ${label}`); }
async function tool(name, args = {}) { const result = await (await fetch(url + "/call", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, arguments: args }) })).json(); assert.ok(!result.isError, JSON.stringify(result.content)); return result.structuredContent; }
async function show(spec) {
  await evaluate(`(async()=>{const args={spec:${JSON.stringify(spec)}};const result=await(await fetch('/call',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'render_wiring_diagram',arguments:args})})).json();if(result.isError)throw Error(JSON.stringify(result));await window.__MCP_HOST_BRIDGE__.sendToolInput({arguments:args});await window.__MCP_HOST_BRIDGE__.sendToolResult(result);return true})()`);
  await until(`[...d.querySelectorAll('header button')].some(b=>b.textContent===${JSON.stringify(spec.title)})`, "fixture title");
}
let socket, session, commandId = 0;
const requests = new Map();
const cdp = (method, params = {}, sessionId = session) => new Promise((resolve, reject) => {
  const id = ++commandId;
  const timer = setTimeout(() => { requests.delete(id); reject(Error(`CDP timeout ${method}`)); }, 15000);
  requests.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
});
async function pointer(x, y, type = "mouseMoved", modifiers = 0) {
  await cdp("Input.dispatchMouseEvent", { type, x, y, modifiers, ...(type === "mouseMoved" ? { buttons: 1 } : { button: "left", clickCount: 1 }) });
}
async function nativeClick(selector, modifiers = 0) {
  await evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))");
  const point = await dom(`const element=d.querySelector(${JSON.stringify(selector)});if(!element)throw Error('Missing click target');element.scrollIntoView({block:'nearest'});const b=element.getBoundingClientRect(),f=document.querySelector('iframe').getBoundingClientRect();return{x:f.x+b.x+b.width/2,y:f.y+b.y+b.height/2};`);
  await pointer(point.x, point.y); await pointer(point.x, point.y, "mousePressed", modifiers); await pointer(point.x, point.y, "mouseReleased", modifiers);
}
async function boardClick(id, modifiers = 0) {
  await evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))");
  // A point inside the board body, away from pin holes and title-bar controls.
  const point = await dom(`const g=d.querySelector('g[data-board-id="${id}"]'),b=g.getBoundingClientRect(),f=document.querySelector('iframe').getBoundingClientRect(),x=b.x+b.width*.48,y=b.y+b.height*.6;return{x:f.x+x,y:f.y+y,hit:d.elementFromPoint(x,y)?.closest('g[data-board-id]')?.dataset.boardId};`);
  assert.equal(point.hit, id, "Native pointer must hit the board body");
  await pointer(point.x, point.y); await pointer(point.x, point.y, "mousePressed", modifiers); await pointer(point.x, point.y, "mouseReleased", modifiers);
}
const clickText = (text, scope = "button") => dom(`const b=[...d.querySelectorAll(${JSON.stringify(scope)})].find(b=>b.textContent.trim()===${JSON.stringify(text)});if(!b)throw Error('Missing button '+${JSON.stringify(text)});b.click();return true;`);
async function assertGroupModalLayout() {
  const layout = await dom(`const dialog=d.querySelector('[aria-label="Canvas group"]'),overlay=dialog.parentElement,r=dialog.getBoundingClientRect(),w=d.documentElement.clientWidth,h=d.documentElement.clientHeight;return {position:d.defaultView.getComputedStyle(overlay).position,inside:r.x>=0&&r.y>=0&&r.right<=w+1&&r.bottom<=h+1,centered:Math.abs(r.x+r.width/2-w/2)<2&&Math.abs(r.y+r.height/2-h/2)<2,coversFooter:d.elementFromPoint(8,h-8)===overlay};`);
  assert.equal(layout.position, "fixed", "Group editor must overlay the canvas rather than enter the page layout");
  assert.equal(layout.inside, true, "Group editor must fit inside the viewport");
  assert.equal(layout.centered, true, "Group editor must be centered");
  assert.equal(layout.coversFooter, true, "Modal backdrop must cover the sheet tab bar");
}
async function key(value, code, vk, modifiers = 0) {
  await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: value, code, windowsVirtualKeyCode: vk, modifiers });
  await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: value, code, windowsVirtualKeyCode: vk, modifiers });
}
const focusBody = () => dom("document.querySelector('iframe').focus();d.body.tabIndex=-1;d.body.focus();return true;");
const highlights = () => dom("return [...d.querySelectorAll('.jb-canvas-svg [data-connection-highlighted=true]')].map(g=>g.dataset.wireId).sort();");
const snapshot = id => tool("manage_saved_circuit", { action: "open", diagramId: id }).then(result => result.snapshot);
async function saved(id, test, label) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const value = await snapshot(id); if (test(value)) return value;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw Error(`Save timeout: ${label}`);
}
const screenshots = [], runId = Date.now().toString(36);
const spec = { id: `connections-frames-${runId}`, title: `Connections and frames ${runId}`, boards: [
  { id: "hub", name: "Controller", kind: "module", pins: { right: ["P0", "P1", "P2", "P3"] } },
  { id: "a", name: "Custom sensor A", kind: "module", pins: { left: ["IN", "GND"] } },
  { id: "b", name: "Custom sensor B", kind: "module", pins: { left: ["IN", "GND"] } },
  { id: "r", name: "Resistor", kind: "resistor", value: "1kΩ" }, { id: "led", name: "Status LED", kind: "led" },
], wires: [{ id: "a-in", from: "hub.P0", to: "a.IN" }, { id: "a-return", from: "a.GND", to: "hub.P1" },
  { id: "b-in", from: "hub.P2", to: "b.IN" }, { id: "b-return", from: "b.GND", to: "hub.P3" },
  { id: "r-led", from: "r.B", to: "led.A" }, { id: "led-r", from: "led.K", to: "r.A" }] };
const initialPositions = { hub: { x: 0, y: 0 }, a: { x: 447, y: 30 }, b: { x: 447, y: 360 }, r: { x: 800, y: 60 }, led: { x: 800, y: 400 } };
try {
  const browser = await ready;
  const endpoint = (await fs.readFile(path.join(browser.profile, "DevToolsActivePort"), "utf8")).trim().split(/\r?\n/);
  socket = new WebSocket(`ws://127.0.0.1:${endpoint[0]}${endpoint[1]}`);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = event => { const reply = JSON.parse(event.data), pending = requests.get(reply.id); if (pending) { requests.delete(reply.id); clearTimeout(pending.timer); reply.error ? pending.reject(Error(JSON.stringify(reply.error))) : pending.resolve(reply.result); } };
  session = (await cdp("Target.attachToTarget", { targetId: browser.target, flatten: true }, null)).sessionId;
  await until("Boolean(d?.querySelector('header'))", "startup");
  await tool("render_wiring_diagram", { spec });
  await tool("save_diagram_state", { diagramId: spec.id, expectedRevision: 1, wiredKeys: [], colorOverrides: {}, boardPositions: initialPositions });
  await show(spec);
  phase = "board connections";
  await boardClick("hub");
  await until("d.querySelectorAll('[data-connection-highlighted=true]').length===4", "all direct wires highlighted");
  assert.deepEqual(await highlights(), ["a-in", "a-return", "b-in", "b-return"]);
  assert.equal(await dom("return d.querySelectorAll('[data-connection-wire-id]').length;"), 4);
  await dom("d.querySelector('[data-connection-wire-id=\"a-return\"]').click();return true;");
  await until("d.querySelector('[data-connection-wire-id=\"a-return\"]')?.getAttribute('aria-pressed')==='true'", "specific wire selected");
  assert.equal(await dom("return d.querySelector('[data-wire-id=\"a-return\"]').style.opacity;"), "1");
  await boardClick("hub"); await until("d.querySelectorAll('[data-connection-highlighted=true]').length===4", "restore all connections");
  await send({ op: "screenshot", path: path.join(out, "connections-workbench.png") }); screenshots.push(path.join(out, "connections-workbench.png"));

  phase = "trace from the pin grouping in the inspector";
  await nativeClick('button[title="Trace hub.P0"]');
  await until("d.querySelector('[data-traced=true]')?.dataset.wireId==='a-in'", "trace from inspector");
  await nativeClick('[aria-label="Exit Trace Net tool"]');
  await boardClick("hub");
  await until("d.querySelectorAll('[data-connection-highlighted=true]').length===4", "restore board after trace");

  phase = "create group";
  await boardClick("a", 8); // Shift adds a board without moving it.
  await until("Boolean([...d.querySelectorAll('button')].find(b=>b.textContent.trim()==='Create group'))", "group selection action");
  await clickText("Create group");
  await until("Boolean(d.querySelector('[aria-label=\"Group name\"]'))", "group editor");
  await assertGroupModalLayout();
  await send({ op: "screenshot", path: path.join(out, "group-editor-modal-desktop.png") }); screenshots.push(path.join(out, "group-editor-modal-desktop.png"));
  await dom("const input=d.querySelector('[aria-label=\"Group name\"]');input.value='Controller and sensors';input.dispatchEvent(new Event('input',{bubbles:true}));return true;");
  await nativeClick('[aria-label="Canvas group"] button[data-local-submit]');
  let state = await saved(spec.id, s => s.spec.canvasGroups?.length === 1, "create frame");
  const frameId = state.spec.canvasGroups[0].id;
  assert.deepEqual(state.spec.canvasGroups[0].boardIds.sort(), ["a", "hub"]);
  await until("d.querySelectorAll('[data-canvas-group-id]').length===1", "visible frame");

  phase = "native group drag";
  const before = structuredClone(state.savedState.boardPositions);
  const header = `[aria-label="Select group Controller and sensors"]`;
  const point = await dom(`const element=d.querySelector(${JSON.stringify(header)}),b=element.getBoundingClientRect(),f=document.querySelector('iframe').getBoundingClientRect();return{x:f.x+b.x+25,y:f.y+b.y+b.height/2};`);
  await pointer(point.x, point.y); await pointer(point.x, point.y, "mousePressed");
  for (let offset = 10; offset <= 80; offset += 10) await pointer(point.x + offset, point.y + offset * .4);
  await pointer(point.x + 80, point.y + 32, "mouseReleased");
  state = await saved(spec.id, s => s.savedState?.boardPositions?.hub?.x !== before.hub.x, "group movement");
  const moved = structuredClone(state.savedState.boardPositions);
  const dx = moved.hub.x - before.hub.x, dy = moved.hub.y - before.hub.y;
  assert.notEqual(dx, 0); assert.equal(moved.a.x - before.a.x, dx); assert.equal(moved.a.y - before.a.y, dy);
  assert.equal(moved.a.x - moved.hub.x, before.a.x - before.hub.x, "Group spacing must survive non-grid origins");
  assert.deepEqual(moved.b, before.b); assert.deepEqual(moved.r, before.r);

  phase = "shared undo redo";
  await focusBody(); await key("z", "KeyZ", 90, 2);
  const undone = await saved(spec.id, s => s.savedState?.boardPositions?.hub?.x === before.hub.x, "undo group movement");
  await until(`d.body.innerText.includes('Saved · revision ${undone.revision}')`, "undo acknowledgement");
  await focusBody(); await key("y", "KeyY", 89, 2);
  const redone = await saved(spec.id, s => s.savedState?.boardPositions?.hub?.x === moved.hub.x, "redo group movement");
  await until(`d.body.innerText.includes('Saved · revision ${redone.revision}')`, "redo acknowledgement");

  phase = "edit membership";
  await nativeClick('[aria-label="Edit group Controller and sensors"]');
  await until("Boolean(d.querySelector('[aria-label=\"Include Custom sensor B\"]'))", "edit frame");
  await send({ op: "resize", width: 1100, height: 800 });
  await assertGroupModalLayout();
  await send({ op: "screenshot", path: path.join(out, "group-editor-modal-compact.png") }); screenshots.push(path.join(out, "group-editor-modal-compact.png"));
  await dom("d.querySelector('[aria-label=\"Include Custom sensor B\"]').click();return true;");
  await clickText("Save group");
  await saved(spec.id, s => s.spec.canvasGroups?.[0]?.boardIds.length === 3, "membership saved");
  await send({ op: "resize", width: 1440, height: 1000 });
  await send({ op: "screenshot", path: path.join(out, "canvas-group-workbench.png") }); screenshots.push(path.join(out, "canvas-group-workbench.png"));

  phase = "Build view";
  await clickText("Build", '[role="tab"]');
  await until("Boolean(d.querySelector('.jb-wire-card-selected'))", "Build ready");
  const selected = await dom("return d.querySelector('.jb-wire-card-selected').dataset.wireId;");
  const checkedBefore = await dom("return [...d.querySelectorAll('.jb-wire-card input')].map(input=>input.checked);");
  await boardClick("hub");
  await dom("[...d.querySelectorAll('.jb-build-bar button')].find(b=>b.textContent.startsWith('Show all connections')).click();return true;");
  await until("d.querySelectorAll('[data-connection-highlighted=true]').length===4", "Build connection view");
  assert.equal(await dom("return d.querySelector('.jb-wire-card-selected').dataset.wireId;"), selected);
  assert.deepEqual(await dom("return [...d.querySelectorAll('.jb-wire-card input')].map(input=>input.checked);"), checkedBefore);
  assert.equal(await dom("return d.querySelectorAll('[aria-label^=\"Edit group \" ]').length;"), 0);
  await send({ op: "screenshot", path: path.join(out, "connections-build.png") }); screenshots.push(path.join(out, "connections-build.png"));
  phase = "Build group connections";
  await dom("d.querySelector('.jb-canvas-svg [data-wire-id=\"r-led\"]').dispatchEvent(new d.defaultView.MouseEvent('click',{bubbles:true}));return true;");
  await until("d.querySelector('.jb-wire-card-selected')?.dataset.wireId==='r-led'", "active step outside group");
  const groupOrder = await dom("return [...d.querySelectorAll('.jb-wire-card')].map(row=>row.dataset.wireId);");
  await nativeClick('[aria-label="Select group Controller and sensors"]');
  await until("d.querySelector('[data-connection-target-type=\"group\"]')?.getAttribute('aria-pressed')==='false'", "explicit group target");
  assert.equal(await dom("return d.querySelector('.jb-wire-card-selected').dataset.wireId;"), "r-led");
  await dom("d.querySelector('[data-connection-target-type=\"group\"]').click();return true;");
  await until("d.querySelectorAll('[data-connection-highlighted=true]').length===4", "all group connections");
  assert.deepEqual(await highlights(), ["a-in", "a-return", "b-in", "b-return"]);
  assert.equal(await dom("return d.querySelector('[data-wire-id=\"r-led\"]').style.opacity;"), "1");
  assert.equal(await dom("return d.querySelector('g[data-board-id=\"r\"]').style.opacity;"), "1");
  assert.deepEqual(await dom("return [...d.querySelectorAll('.jb-wire-card input')].map(input=>input.checked);"), checkedBefore);
  await dom("d.querySelector('.jb-build-bar .jb-btn-primary,.jb-build-bar .jb-btn-success').click();return true;");
  await until("d.querySelector('.jb-wire-card-selected')?.dataset.wireId!=='r-led'", "normal next step during group inspection");
  assert.equal(await dom("return [...d.querySelectorAll('.jb-wire-card input')].filter(input=>input.checked).length;"), 1);
  assert.equal(await dom("return d.querySelector('[data-connection-target-type=\"group\"]').getAttribute('aria-pressed');"), "true");
  let groupSnapshot = await saved(spec.id, s => s.savedState.wiredKeys.length === 1, "normal Build progress with group overview");
  const fullGroup = groupSnapshot.spec.canvasGroups[0];
  await tool("edit_wiring_diagram", { diagramId: spec.id, expectedRevision: groupSnapshot.revision,
    canvasGroups: [{ ...fullGroup, name: "Updated sensor group", boardIds: ["a"] }] });
  await until("d.querySelector('[data-connection-target-type=\"group\"]')?.textContent.includes('Updated sensor group')&&d.querySelectorAll('[data-connection-highlighted=true]').length===2", "live group membership and name update");
  assert.deepEqual(await highlights(), ["a-in", "a-return"]);
  groupSnapshot = await snapshot(spec.id);
  await tool("edit_wiring_diagram", { diagramId: spec.id, expectedRevision: groupSnapshot.revision, canvasGroups: [] });
  await until("!d.querySelector('[data-connection-target-type=\"group\"]')&&d.querySelectorAll('[data-connection-highlighted=true]').length===0", "deleted group clears its view");
  groupSnapshot = await snapshot(spec.id);
  await tool("edit_wiring_diagram", { diagramId: spec.id, expectedRevision: groupSnapshot.revision, canvasGroups: [fullGroup] });
  await until("Boolean(d.querySelector('[aria-label=\"Select group Controller and sensors\"]'))", "frame restored");
  assert.deepEqual(await highlights(), [], "Restored frame must not reactivate an old group overview");
  assert.deepEqual(await dom("return [...d.querySelectorAll('.jb-wire-card')].map(row=>row.dataset.wireId);"), groupOrder);
  await nativeClick('[aria-label="Select group Controller and sensors"]');
  await dom("d.querySelector('[data-connection-target-type=\"group\"]').click();return true;");
  await until("d.querySelectorAll('[data-connection-highlighted=true]').length===4", "group toggle after restoration");
  await until("[...d.querySelectorAll('[data-connection-highlighted=true]')].every(g=>Number(d.defaultView.getComputedStyle(g).opacity)>.99)", "group wire highlight transition completes");
  await send({ op: "screenshot", path: path.join(out, "group-connections-build.png") }); screenshots.push(path.join(out, "group-connections-build.png"));
  await focusBody(); await key("Escape", "Escape", 27);
  await until("d.querySelectorAll('[data-connection-highlighted=true]').length===0&&Boolean(d.querySelector('.jb-build-bar'))", "Escape clears connections before leaving Build");
  await dom("[...d.querySelectorAll('.jb-build-bar button')].find(b=>b.textContent.trim()==='Exit').click();return true;");

  phase = "reload and ungroup";
  const initializations = await evaluate("window.__MCP_HOST_AUDIT__.initialized");
  await evaluate("document.querySelector('iframe').contentWindow.location.reload();true");
  await until(`window.__MCP_HOST_AUDIT__.initialized>${initializations}&&Boolean(d?.querySelector('header'))`, "reload handshake");
  // The SDK host replays its original tool result on reconnect. Reopen the retained project tab.
  await dom(`[...d.querySelectorAll('.jb-sheet-tab')].find(tab=>tab.querySelector('.jb-sheet-tab-label')?.textContent===${JSON.stringify(spec.title)}).click();return true;`);
  await until("Boolean(d.querySelector('[data-canvas-group-id]'))", "reload frame");
  state = await snapshot(spec.id);
  assert.equal(state.spec.canvasGroups[0].boardIds.length, 3); assert.deepEqual(state.savedState.boardPositions, moved);
  await nativeClick('[aria-label="Edit group Controller and sensors"]');
  await until("Boolean(d.querySelector('[aria-label=\"Canvas group\"]'))", "editor after reload");
  await clickText("Ungroup components");
  state = await saved(spec.id, s => s.spec.canvasGroups?.length === 0, "ungroup");
  assert.equal(state.spec.boards.length, spec.boards.length); assert.equal(state.spec.wires.length, spec.wires.length);
  phase = "complex framed circuit";
  const boot = await (await fetch(url + "/boot")).json();
  // The standard SDK harness does not ship the private manual fixture.
  const fixture = boot.fixtureSpecs?.["manual-complex-06"];
  const complex = fixture ? structuredClone(fixture)
    : JSON.parse(await fs.readFile(new URL("../examples/group-token-benchmark.json", import.meta.url), "utf8"));
  if (!fixture) for (const board of complex.boards) board.name += " " + board.id;
  complex.id = `complex-frames-${runId}`; complex.title = `Complex frames ${runId}`;
  const layout = computeDiagram(normalizeWiringSpec(complex));
  const sortedIds = layout.boards.toSorted((a,b) => a.rect.x - b.rect.x || a.rect.y - b.rect.y).map(board => board.board.id);
  const chunk = Math.ceil(sortedIds.length / 3);
  complex.canvasGroups = [0, 1, 2].map(index => ({ id: `section-${index}`, name: `Circuit section ${index + 1}`, color: ["#3B82F6", "#10B981", "#F59E0B"][index], boardIds: sortedIds.slice(index * chunk, (index + 1) * chunk) }));
  await show(complex);
  await until("d.querySelectorAll('[data-canvas-group-id]').length===3", "three complex frames");
  const normalized = normalizeWiringSpec(complex);
  const target = normalized.boards.toSorted((a,b) => {
    const degree = id => normalized.wires.filter(w => w.fromBoardId === id || w.toBoardId === id).length;
    return degree(b.id) - degree(a.id);
  })[0];
  const expected = normalized.wires.filter(w => w.fromBoardId === target.id || w.toBoardId === target.id).map(w => w.id).sort();
  await dom("[...d.querySelectorAll('aside .jb-sidebar-tab')].find(b=>b.textContent.startsWith('Parts (')).click();return true;");
  await dom(`d.querySelector(${JSON.stringify(`button[title="Locate & inspect ${target.name}"]`)}).click();return true;`);
  await until(`d.querySelectorAll('[data-connection-highlighted=true]').length===${expected.length}`, "complex board direct connections");
  assert.deepEqual(await highlights(), expected);
  await clickText("Build", '[role="tab"]');
  await until(`d.querySelectorAll('.jb-wire-card').length===${normalized.wires.length}`, "complete complex checklist");
  const order = await dom("return [...d.querySelectorAll('.jb-wire-card')].map(row=>row.dataset.wireId);");
  await dom("[...d.querySelectorAll('.jb-build-bar button')].find(b=>b.textContent.startsWith('Show all connections')).click();return true;");
  assert.deepEqual(await dom("return [...d.querySelectorAll('.jb-wire-card')].map(row=>row.dataset.wireId);"), order);
  await send({ op: "resize", width: 1100, height: 900 });
  await until("d.querySelectorAll('[data-canvas-group-id]').length===3", "compact complex frame view");
  await send({ op: "screenshot", path: path.join(out, "complex-groups-build-compact.png") }); screenshots.push(path.join(out, "complex-groups-build-compact.png"));
  const events = await send({ op: "events", summary: true }); assert.equal(events.exceptions, 0);
  const errors = events.noteworthy.filter(e => e.params?.entry?.level === "error" || ["error", "assert"].includes(e.params?.type)); assert.deepEqual(errors, []);
  const report = { testedResourceUri: boot.resourceUri, directConnections: 4, nativeBoardSelection: true,
    nativeGroupDrag: true, exactRelativeSpacing: true, sharedUndoRedo: true, editableMembership: true, groupEditorCenteredModal: true, modalCoversTabBar: true, modalFitsDesktopAndCompact: true,
    buildSelectionAndProgressPreserved: true, buildFramesReadOnly: true, escapeKeepsBuildOpen: true,
    buildGroupConnections: true, activeStepOutsideGroupVisible: true, markAndNextDuringGroupOverview: true,
    groupMembershipUpdatesLive: true, deletedGroupClearsOverview: true, restoredGroupDoesNotReactivateOverview: true,
    reloadPreservesGroupsAndPositions: true, ungroupPreservesCircuit: true,
    complexCircuit: { fixture: fixture ? "manual-complex-06" : "group-token-benchmark", boards: normalized.boards.length, wires: normalized.wires.length, groups: 3, directConnections: expected.length, checklistOrderPreserved: true, compactViewport: true },
    runtimeExceptions: 0, consoleErrors: [], screenshots };
  await fs.writeFile(path.join(out, "report.json"), JSON.stringify(report, null, 2) + "\n"); console.log(JSON.stringify(report, null, 2));
} catch (error) {
  console.error(JSON.stringify({ phase, error: String(error), body: await dom("return d?.body?.innerText?.slice(-3500);").catch(() => null) }));
  await send({ op: "screenshot", path: path.join(out, "failure.png") }).catch(() => {}); throw error;
} finally {
  socket?.close();
  if (driver.exitCode === null && !driver.stdin.destroyed) { driver.stdin.write(JSON.stringify({ op: "close" }) + "\n"); driver.stdin.end(); }
  await new Promise(resolve => driver.exitCode !== null ? resolve() : driver.once("exit", resolve)); lines.close();
}
