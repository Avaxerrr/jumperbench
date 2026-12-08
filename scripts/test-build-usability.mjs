/** Independent real-browser Build usability acceptance.
 * Use ONLY a disposable SDK harness: node scripts/test-build-usability.mjs http://127.0.0.1:PORT --test-copy [report-directory]
 * Drives native keyboard events via CDP and public DOM handlers; resets fixture checklists.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { normalizeWiringSpec } from "../packages/core/dist/index.js";

const url = process.argv[2];
assert.match(url ?? "", /^http:\/\/127\.0\.0\.1:\d+$/);
assert.ok(!["55033", "65008", "57592"].includes(new URL(url).port), "Protected user app; use the new disposable test URL");
assert.equal(process.argv[3], "--test-copy", "This test changes checklists: pass --test-copy for a disposable server");
const out = path.resolve(process.argv[4] ?? path.join(os.tmpdir(), "jumperbench-build-usability-results"));
await fs.mkdir(out, { recursive: true });
const driver = spawn(process.execPath, [fileURLToPath(new URL("./test-mcp-app-browser.mjs", import.meta.url)), url], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
const lines = readline.createInterface({ input: driver.stdout });
let nextId = 0, resolveReady, rejectReady;
const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
const pending = new Map();
driver.stderr.on("data", data => process.stderr.write(data));
driver.once("error", rejectReady);
driver.once("exit", code => { rejectReady(new Error(`Driver exited ${code}`)); for (const request of pending.values()) { clearTimeout(request.timer); request.reject(new Error(`Driver exited ${code}`)); } pending.clear(); });
lines.on("line", line => {
  try {
    const value = JSON.parse(line);
    if (value.ready) resolveReady(value);
    else if (value.error) { for (const request of pending.values()) { clearTimeout(request.timer); request.reject(new Error(value.error)); } pending.clear(); }
    else if (pending.has(value.id)) { const request = pending.get(value.id); pending.delete(value.id); clearTimeout(request.timer); request.resolve(value.result); }
  } catch (error) { rejectReady(error); }
});
function send(command) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Driver timed out: ${command.op}`)); }, 25000);
    pending.set(id, { resolve, reject, timer }); driver.stdin.write(JSON.stringify({ ...command, id }) + "\n");
  });
}
const evaluate = expression => send({ op: "evaluate", expression });
const dom = expression => evaluate(`(()=>{const d=document.querySelector('iframe').contentDocument;${expression}})()`);
async function until(expression, label) {
  for (let i = 0; i < 200; i++) { if (await dom(`return ${expression};`)) return; await new Promise(resolve => setTimeout(resolve, 25)); }
  throw new Error(`Timed out waiting for ${label}`);
}
async function tool(name, args) {
  const response = await (await fetch(url + "/call", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, arguments: args }) })).json();
  assert.ok(!response.isError, JSON.stringify(response.content)); return response.structuredContent;
}
const cases = [], screenshots = [];
let keyboardSocket, keyboardSession, context = {};
const keyboardPending = new Map(); let keyboardId = 0;
let nativePointerRetries = 0;
function cdp(method, params = {}, sessionId = keyboardSession) {
  const id = ++keyboardId;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { keyboardPending.delete(id); reject(new Error(`Keyboard CDP timeout: ${method}`)); }, 15000);
    keyboardPending.set(id, { resolve, reject, timer });
    keyboardSocket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
}
async function space(repeats = 0) {
  const key = { key: " ", code: "Space", windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 };
  await cdp("Input.dispatchKeyEvent", { type: "keyDown", ...key });
  for (let i = 0; i < repeats; i++) await cdp("Input.dispatchKeyEvent", { type: "keyDown", ...key, autoRepeat: true });
  await cdp("Input.dispatchKeyEvent", { type: "keyUp", ...key });
}
async function nativeKey(key, code, virtualKey, modifiers = 0) {
  const event = { key, code, windowsVirtualKeyCode: virtualKey, nativeVirtualKeyCode: virtualKey, modifiers };
  // Chromium's native Enter button activation requires the generated keypress.
  await cdp("Input.dispatchKeyEvent", { type: "keyDown", ...event, ...(key === "Enter" ? { text: "\r", unmodifiedText: "\r" } : {}) });
  await cdp("Input.dispatchKeyEvent", { type: "keyUp", ...event });
}
const focusBody = async () => {
  await cdp("Page.bringToFront");
  const focused = await dom("document.querySelector('iframe').focus();d.defaultView.focus();d.body.tabIndex=-1;d.body.focus();return d.hasFocus()&&d.activeElement===d.body;");
  assert.equal(focused, true, "Native keyboard target must be focused inside app iframe");
};
async function state() {
  return dom("return {rows:[...d.querySelectorAll('.jb-wire-card')].map(e=>({id:e.dataset.wireId,group:e.dataset.boardId,checked:e.querySelector('input').checked})),groups:[...d.querySelectorAll('.jb-wire-group-header')].map(e=>({id:e.dataset.boardId,members:JSON.parse(e.dataset.memberIds),count:[...e.querySelectorAll('span')].map(s=>s.textContent.trim()).find(s=>new RegExp('^[0-9]+/[0-9]+$').test(s)),complete:e.dataset.complete})),selected:d.querySelector('.jb-wire-card-selected')?.dataset.wireId,bar:d.querySelector('.jb-build-bar')?.textContent,step:d.querySelector('.jb-build-bar .jb-pill')?.textContent};");
}
function checked(snapshot) { return snapshot.rows.filter(row => row.checked).length; }
function counterOracle(diagram, snapshot) {
  const completed = new Set(snapshot.rows.filter(row => row.checked).map(row => row.id));
  let shared = 0;
  for (const group of snapshot.groups) {
    const members = new Set(group.members);
    const incident = diagram.wires.filter(w => members.has(w.fromBoardId) || members.has(w.toBoardId));
    const done = incident.filter(w => completed.has(w.id)).length;
    assert.equal(group.count, `${done}/${incident.length}`, `Full incident count wrong for ${group.id}`);
    assert.equal(group.complete, String(done === incident.length), `Completion wrong for ${group.id}`);
    const assigned = snapshot.rows.filter(row => row.group === group.id);
    if (incident.length > assigned.length) shared++;
    for (const row of assigned) {
      const wire = diagram.wires.find(w => w.id === row.id);
      assert.ok(members.has(wire.fromBoardId) || members.has(wire.toBoardId), `Task ${group.id} owns unrelated wire ${wire.id}`);
    }
    if (assigned.some(row => row.id === snapshot.selected)) assert.ok(snapshot.bar.includes(`${done}/${incident.length} connections`), "Build bar counter differs from incident oracle");
  }
  if (snapshot.selected) assert.equal(snapshot.step.trim(), `Step ${snapshot.rows.findIndex(row => row.id === snapshot.selected) + 1} / ${snapshot.rows.length}`);
  return shared;
}
async function selectRow(id) { await dom(`d.querySelector('.jb-wire-card[data-wire-id='+${JSON.stringify(JSON.stringify(id))}+']').click();return true;`); }
async function canvasClick(diagram, id, shiftKey = false) {
  const index = diagram.wires.findIndex(w => w.id === id); assert.ok(index >= 0);
  await dom(`const paths=[...d.querySelectorAll('.jb-canvas-svg path[stroke="transparent"][stroke-width="14"]')];if(paths.length!==${diagram.wires.length})throw Error('Wire hit-area count mismatch');paths[${index}].dispatchEvent(new d.defaultView.MouseEvent('click',{bubbles:true,shiftKey:${shiftKey}}));return true;`);
}
async function reset() {
  await dom("d.querySelector('button[title=\"Uncheck all wires\"]')?.click();return true;");
  await until("[...d.querySelectorAll('.jb-wire-card input')].every(e=>!e.checked)", "reset checklist");
}
async function primary() { await dom("d.querySelector('.jb-build-bar .jb-btn-primary,.jb-build-bar .jb-btn-success').click();return true;"); }
async function visibleSelected() { await until("(()=>{const c=d.querySelector('.jb-wire-card-selected')?.getBoundingClientRect(),l=d.querySelector('.jb-wire-list')?.getBoundingClientRect();return c&&l&&c.top>=l.top-1&&c.bottom<=l.bottom+1})()", "selected row scroll visibility"); }
async function savedCount(id, count) {
  for (let i = 0; i < 150; i++) {
    const result = await tool("manage_saved_circuit", { action: "open", diagramId: id });
    if (result.snapshot.savedState?.wiredKeys.length === count) return result.snapshot;
    await new Promise(resolve => setTimeout(resolve, 40));
  }
  throw new Error(`Stored checklist for ${id} did not reach ${count}`);
}
async function show(id) {
  // Genuine tool result is forwarded through the public host SDK, never app state.
  await evaluate(`(async()=>{const args={diagramId:${JSON.stringify(id)}};const result=await(await fetch('/call',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'render_wiring_diagram',arguments:args})})).json();if(result.isError)throw Error(JSON.stringify(result));await window.__MCP_HOST_BRIDGE__.sendToolInput({arguments:args});await window.__MCP_HOST_BRIDGE__.sendToolResult(result);return result.structuredContent;})()`);
  const source = await tool("read_wiring_diagram", { diagramId: id });
  await until(`[...d.querySelectorAll('header button')].some(b=>b.textContent===${JSON.stringify(source.spec.title)})`, "open fixture");
  await dom("[...d.querySelectorAll('button')].find(b=>b.textContent.trim()==='Build').click();return true;");
  await until("Boolean(d.querySelector('.jb-wire-card'))", "Build checklist");
  return normalizeWiringSpec(source.spec);
}
async function partsOracle(diagram, completed) {
  await dom("[...d.querySelectorAll('aside .jb-sidebar-tab')].find(b=>b.textContent.trim().startsWith('Parts (')).click();return true;");
  const parts = await dom("return [...d.querySelectorAll('button.jb-bom-row')].map(e=>({title:e.title,count:e.querySelector('.jb-board-connection-progress')?.textContent.trim()}));");
  assert.equal(parts.length, diagram.boards.length);
  const expected = diagram.boards.map(board => {
    const incident = diagram.wires.filter(w => w.fromBoardId === board.id || w.toBoardId === board.id);
    return { title: `Locate & inspect ${board.name}`, count: `Connections: ${incident.filter(w => completed.has(w.id)).length}/${incident.length}` };
  });
  assert.deepEqual(parts.map(item => JSON.stringify(item)).sort(), expected.map(item => JSON.stringify(item)).sort(), "Per-part counters must include every incident connection regardless of layout order");
  await dom("[...d.querySelectorAll('aside .jb-sidebar-tab')].find(b=>b.textContent.trim().startsWith('Checklist (')).click();return true;");
}
function boardCenterProbe(boardId) {
  return `(()=>{const prefix=${JSON.stringify(boardId + ".")};const pin=[...d.querySelectorAll('.jb-canvas-svg [data-pin-ref]')].find(e=>e.dataset.pinRef.startsWith(prefix));if(!pin)return null;let group=pin.closest('g'),target=group;while(group?.parentElement?.tagName.toLowerCase()==='g'){const parent=group.parentElement,pins=[...parent.querySelectorAll('[data-pin-ref]')];if(!pins.length||pins.some(e=>!e.dataset.pinRef.startsWith(prefix)))break;target=parent;group=parent;}const b=target.getBoundingClientRect(),c=d.querySelector('.jb-canvas-svg').getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;return {centered:x>c.left&&x<c.right&&y>c.top&&y<c.bottom&&Math.abs(x-(c.x+c.width/2))<Math.max(65,b.width*.15)&&Math.abs(y-(c.y+c.height/2))<Math.max(65,b.height*.15),board:{x:b.x,y:b.y,width:b.width,height:b.height},canvas:{x:c.x,y:c.y,width:c.width,height:c.height}};})()`;
}
async function headerNavigation(diagram, modes, phase, onlyBoardIds) {
  const initial = await state(); let checks = 0;
  for (const group of initial.groups.filter(group => !onlyBoardIds || onlyBoardIds.has(group.id))) {
    const selector = `.jb-wire-group-header[data-board-id=${JSON.stringify(group.id)}]`;
    for (const mode of modes) {
      context = { id: diagram.id, phase: `header ${phase} ${mode}`, board: group.id };
      const before = await state(), groupRows = before.rows.filter(row => row.group === group.id);
      const expected = (groupRows.find(row => !row.checked) ?? groupRows[0]).id;
      assert.equal(await dom(`const e=d.querySelector(${JSON.stringify(selector)});return e.tagName==='BUTTON'&&e.type==='button';`), true, "Build heading must be a native non-submit button");
      await cdp("Page.bringToFront");
      if (mode === "pointer") {
        for (let repeat = 0; repeat < 2; repeat++) {
          let activated = false;
          for (let attempt = 0; attempt < 6 && !activated; attempt++) {
            // Pending selection-scroll effects can move the sidebar between a
            // locator read and a native click. Wait two frames, then verify the
            // actual click target; retry misplaced automation, never feature failures.
            const position = await dom(`const e=d.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'center'});return new Promise(resolve=>d.defaultView.requestAnimationFrame(()=>d.defaultView.requestAnimationFrame(()=>{e.scrollIntoView({block:'center'});const b=e.getBoundingClientRect(),f=document.querySelector('iframe').getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,hit=d.elementFromPoint(x,y);resolve({x:f.x+x,y:f.y+y,receivesClick:e===hit||e.contains(hit)});})));`);
            if (!position.receivesClick) { nativePointerRetries++; continue; }
            await dom("d.documentElement.dataset.testClickedHeader='';d.addEventListener('click',event=>{d.documentElement.dataset.testClickedHeader=event.target.closest?.('.jb-wire-group-header')?.dataset.boardId??'other';},{capture:true,once:true});return true;");
            await cdp("Input.dispatchMouseEvent", { type: "mousePressed", x: position.x, y: position.y, button: "left", clickCount: 1 });
            await cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x: position.x, y: position.y, button: "left", clickCount: 1 });
            activated = (await dom("return d.documentElement.dataset.testClickedHeader;")) === group.id;
            if (!activated) nativePointerRetries++;
          }
          assert.ok(activated, `Native pointer could not hit header ${group.id}`);
        }
      } else {
        await dom(`const e=d.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'center'});e.focus();return true;`);
        await dom("d.documentElement.dataset.testClickedHeader='';d.addEventListener('click',event=>{d.documentElement.dataset.testClickedHeader=event.target.closest?.('.jb-wire-group-header')?.dataset.boardId??'other';},{capture:true,once:true});return true;");
        if (mode === "enter") await nativeKey("Enter", "Enter", 13);
        else await space(4);
        assert.equal(await dom("return d.documentElement.dataset.testClickedHeader;"), group.id, `Native ${mode} must activate the heading button`);
      }
      await until(`d.querySelector('.jb-wire-card-selected')?.dataset.wireId===${JSON.stringify(expected)}`, "heading selects first pending connection or completed fallback");
      await until(`(${boardCenterProbe(group.id)})?.centered===true`, "heading centers its board on the canvas");
      const after = await state();
      assert.deepEqual(after.rows.map(row => ({ id: row.id, checked: row.checked })), before.rows.map(row => ({ id: row.id, checked: row.checked })), "Heading activation must not mark or unmark any wire");
      counterOracle(diagram, after); await visibleSelected(); checks++;
    }
  }
  return checks;
}
try {
  const browser = await ready;
  const endpoint = (await fs.readFile(path.join(browser.profile, "DevToolsActivePort"), "utf8")).trim().split(/\r?\n/);
  keyboardSocket = new WebSocket(`ws://127.0.0.1:${endpoint[0]}${endpoint[1]}`);
  await new Promise((resolve, reject) => { keyboardSocket.onopen = resolve; keyboardSocket.onerror = reject; });
  keyboardSocket.onmessage = event => {
    const message = JSON.parse(event.data); const request = keyboardPending.get(message.id);
    if (request) { keyboardPending.delete(message.id); clearTimeout(request.timer); message.error ? request.reject(new Error(JSON.stringify(message.error))) : request.resolve(message.result); }
  };
  keyboardSession = (await cdp("Target.attachToTarget", { targetId: browser.target, flatten: true }, null)).sessionId;
  await send({ op: "resize", width: 1440, height: 900 });
  await until("Boolean(d?.querySelector('header'))", "startup");
  const simple = JSON.parse(await fs.readFile(fileURLToPath(new URL("../examples/simple-uno-led-button.json", import.meta.url)), "utf8"));
  simple.id = "build-usability-simple"; simple.title = "Build usability simple7parts9wires";
  await tool("render_wiring_diagram", { spec: simple });
  const allIds = [simple.id, "manual-complex-01", "manual-complex-03", "manual-complex-06"];
  const requested = process.env.JUMPERBENCH_BUILD_CASES?.split(",").filter(Boolean);
  const ids = requested?.length ? requested : allIds;
  assert.ok(ids.every(id => allIds.includes(id)), "Focused runs may use only the known disposable fixtures");
  let sharedCounterChecks = 0;
  for (const id of ids) {
    context = { id, phase: "opening" };
    const diagram = await show(id); await reset();
    let current = await state(); const rows = current.rows;
    assert.equal(rows.length, diagram.wires.length); assert.equal(new Set(rows.map(row => row.id)).size, rows.length);
    assert.ok(current.groups.length < diagram.boards.length, "Attached parts should reduce the task count");
    assert.ok(current.groups.some(group => group.members.length > 1));
    counterOracle(diagram, current);
    let headerChecks = await headerNavigation(diagram, ["pointer", "enter", "space"], "unstarted");
    await dom("[...d.querySelectorAll('button')].find(e=>e.textContent.trim()==='Fit').click();return true;");
    // Canvas selection and shift-click use the same current-step handlers as checklist.
    const last = rows.at(-1).id;
    await canvasClick(diagram, last);
    await until(`d.querySelector('.jb-wire-card-selected')?.dataset.wireId===${JSON.stringify(last)}`, "canvas selects Build row");
    await visibleSelected(); counterOracle(diagram, await state());
    await canvasClick(diagram, last, true);
    await until(`d.querySelector('.jb-wire-card-selected')?.dataset.wireId===${JSON.stringify(rows[0].id)}`, "canvas quick toggle advances and wraps");
    assert.equal(checked(await state()), 1);
    // Real Chromium input, including repeat flags and native focused controls.
    context = { id, phase: "immediate native Space after canvas quick toggle" };
    await focusBody(); await space(6);
    await until("[...d.querySelectorAll('.jb-wire-card input')].filter(e=>e.checked).length===2", "held Space marks only once");
    const countBeforeNative = checked(await state());
    context = { id, phase: "native focused buttons and manual checkbox" };
    await dom("[...d.querySelectorAll('.jb-build-bar button')].find(b=>b.textContent.trim()==='Next').focus();return true;");
    await space(); assert.equal(checked(await state()), countBeforeNative, "Native Next Space must not mark a wire");
    await dom("d.querySelector('.jb-build-bar .jb-btn-primary,.jb-build-bar .jb-btn-success').focus();return true;");
    await space(); await until(`[...d.querySelectorAll('.jb-wire-card input')].filter(e=>e.checked).length===${countBeforeNative + 1}`, "native mark button activates once");
    current = await state(); const firstUnchecked = current.rows.find(row => !row.checked).id;
    await dom(`d.querySelector('.jb-wire-card[data-wire-id='+${JSON.stringify(JSON.stringify(firstUnchecked))}+'] input').click();return true;`);
    await until(`[...d.querySelectorAll('.jb-wire-card input')].filter(e=>e.checked).length===${countBeforeNative + 2}`, "manual checkbox marks once");
    await dom(`const e=d.querySelector('.jb-wire-card[data-wire-id='+${JSON.stringify(JSON.stringify(firstUnchecked))}+'] input');e.checked=true;e.dispatchEvent(new d.defaultView.Event('change',{bubbles:true}));e.dispatchEvent(new d.defaultView.Event('change',{bubbles:true}));return true;`);
    assert.equal(checked(await state()), countBeforeNative + 2, "Duplicate checked=true must stay idempotent");
    current = await state(); sharedCounterChecks += counterOracle(diagram, current);
    context = { id, phase: "partial group and parts counters" };
    await partsOracle(diagram, new Set(current.rows.filter(row => row.checked).map(row => row.id)));
    // Each multi-wire group now has a checked first row: heading navigation must
    // skip it, while single-wire groups use their completed first-row fallback.
    for (const group of current.groups) {
      const first = current.rows.find(row => row.group === group.id);
      await dom(`const e=d.querySelector('.jb-wire-card[data-wire-id='+${JSON.stringify(JSON.stringify(first.id))}+'] input');if(!e.checked)e.click();return true;`);
    }
    headerChecks += await headerNavigation(diagram, ["pointer"], "mixed progress");
    context = { id, phase: "same-target header reactivation in long partial group" };
    const mixed = await state(), largest = [...mixed.groups].sort((a, b) => mixed.rows.filter(row => row.group === b.id).length - mixed.rows.filter(row => row.group === a.id).length)[0];
    const branchRows = mixed.rows.filter(row => row.group === largest.id);
    const front = branchRows.slice(0, Math.floor(branchRows.length * .75));
    for (const row of front) await dom(`const e=d.querySelector('.jb-wire-card[data-wire-id='+${JSON.stringify(JSON.stringify(row.id))}+'] input');if(!e.checked)e.click();return true;`);
    const partial = await state(), pending = partial.rows.find(row => row.group === largest.id && !row.checked);
    assert.ok(pending); await selectRow(pending.id); await visibleSelected();
    const headerSelector = `.jb-wire-group-header[data-board-id=${JSON.stringify(largest.id)}]`;
    await dom(`const e=d.querySelector(${JSON.stringify(headerSelector)});e.scrollIntoView({block:'center'});e.focus();return true;`);
    await space();
    await until(`d.querySelector('.jb-wire-card-selected')?.dataset.wireId===${JSON.stringify(pending.id)}`, "same target remains selected");
    await visibleSelected();
    assert.deepEqual((await state()).rows.map(row => ({id:row.id,checked:row.checked})),partial.rows.map(row=>({id:row.id,checked:row.checked})),"Same-target header navigation must preserve progress");
    context = { id, phase: "Help overlay owns body-focused keyboard" };
    await focusBody(); const beforeHelp = await state();
    await nativeKey("?", "Slash", 191, 8);
    await until("Boolean(d.querySelector('[role=dialog]'))", "Help opens from keyboard");
    await focusBody(); await space(); await nativeKey("ArrowRight", "ArrowRight", 39); await nativeKey("ArrowLeft", "ArrowLeft", 37);
    const afterHelpKeys = await state();
    assert.deepEqual(afterHelpKeys.rows, beforeHelp.rows, "Help keyboard must not change checklists");
    assert.equal(afterHelpKeys.selected, beforeHelp.selected, "Help keyboard must not move Build step");
    await nativeKey("Escape", "Escape", 27);
    await until("!d.querySelector('[role=dialog]')", "Escape closes Help");
    assert.ok(await dom("return Boolean(d.querySelector('.jb-build-bar'));"), "Escape from Help must retain Build mode");
    // Build intentionally hides filters: entering from a filtered Workbench must restore all wires.
    if (id === simple.id) {
      context = { id, phase: "Workbench filter then Build entry" };
      await reset();
      await dom("[...d.querySelectorAll('button')].find(b=>b.textContent.trim()==='Workbench').click();return true;");
      await until("Boolean(d.querySelector('.jb-float-filter-pill button'))", "Workbench focus filter");
      await dom("d.querySelector('.jb-float-filter-pill button').click();return true;");
      await until("[...d.querySelectorAll('.jb-float-filter-pill button')].some(b=>b.textContent.includes('Power First'))", "focus choices");
      await dom("[...d.querySelectorAll('.jb-float-filter-pill button')].find(b=>b.textContent.includes('Power First')).click();return true;");
      await until("Boolean(d.querySelector('button[aria-label=\"Reset focus back to All\"]'))", "filtered Workbench");
      await dom("[...d.querySelectorAll('button')].find(b=>b.textContent.trim()==='Build').click();return true;");
      await until(`d.querySelectorAll('.jb-wire-card').length===${rows.length}`, "Build restores full circuit");
      assert.ok(!(await state()).bar.includes("All Done!"));
    }
    await reset();
    // Deliberately mark the final task first; all subsequent controls must skip it.
    await selectRow(last); await primary();
    await until(`d.querySelector('.jb-wire-card-selected')?.dataset.wireId===${JSON.stringify(rows[0].id)}`, "out-of-order wrap");
    const sequence = rows.slice(0, -1);
    for (let i = 0; i < sequence.length; i++) {
      context = { id, phase: "following", step: i, wire: sequence[i].id };
      await until(`d.querySelector('.jb-wire-card-selected')?.dataset.wireId===${JSON.stringify(sequence[i].id)}`, "expected next row");
      await visibleSelected();
      current = await state(); sharedCounterChecks += counterOracle(diagram, current);
      assert.ok(await dom("const r=d.querySelector('.jb-canvas-svg').getBoundingClientRect();return r.width>300&&r.height>200;"), "Canvas remains usable beside checklist");
      if (i % 4 === 0) await dom("d.querySelector('.jb-wire-card-selected input').click();return true;");
      else if (i % 4 === 1) await primary();
      else if (i % 4 === 2) { await focusBody(); await space(); }
      else await canvasClick(diagram, sequence[i].id, true);
    }
    await until("d.querySelector('.jb-build-bar').textContent.includes('All Done!')", "full completion");
    context = { id, phase: "completion reopen and persistence" };
    current = await state(); assert.equal(checked(current), rows.length); counterOracle(diagram, current);
    await primary(); assert.equal(checked(await state()), rows.length, "Repeated completion must not uncheck progress");
    await dom("d.querySelector('.jb-wire-card input').focus();return true;");
    await space();
    await until(`d.querySelector('.jb-wire-card-selected')?.dataset.wireId===${JSON.stringify(rows[0].id)}&&!d.querySelector('.jb-build-bar').textContent.includes('All Done!')`, "native checkbox reopens completed connection");
    assert.equal(checked(await state()), rows.length - 1);
    await primary(); await until("d.querySelector('.jb-build-bar').textContent.includes('All Done!')", "recompletion");
    await savedCount(id, rows.length);
    current = await state(); await partsOracle(diagram, new Set(current.rows.filter(row => row.checked).map(row => row.id)));
    headerChecks += await headerNavigation(diagram, ["space", "enter"], "completed fallback");
    const imagePath = path.join(out, id + "-desktop1440.png"); await send({ op: "screenshot", path: imagePath }); screenshots.push(imagePath);
    await send({ op: "resize", width: 1100, height: 760 });
    await until("(()=>{const c=d.querySelector('.jb-canvas-svg').getBoundingClientRect(),s=d.querySelector('aside').getBoundingClientRect();return c.width>500&&c.height>400&&s.width>250})()", "compact canvas and checklist coexist");
    headerChecks += await headerNavigation(diagram, ["pointer", "space"], "compact viewport", new Set([current.groups[0].id, current.groups.at(-1).id]));
    await visibleSelected(); counterOracle(diagram, await state());
    const compactPath = path.join(out, id + "-compact1100.png"); await send({ op: "screenshot", path: compactPath }); screenshots.push(compactPath);
    await send({ op: "resize", width: 1440, height: 900 });
    cases.push({ id, parts: diagram.boards.length, wires: rows.length, taskGroups: current.groups.length, attachedParts: current.groups.reduce((sum, group) => sum + group.members.length - 1, 0), headerActivationChecks: headerChecks, nativeHeadingClickTargetsConfirmed: true, headingsLocateAndSelectWithoutChangingChecks: true, sameTargetHeadingRestoresActiveRow: true, canvasSelectionAndQuickToggle: true, nativeSpaceAndFocusedControls: true, repeatAndDuplicateEventsGuarded: true, helpOwnsKeyboard: true, fullIncidentCountersAndPartsProgress: true, scrollAndPersistence: true, desktopAndCompactVisible: true });
  }
  assert.ok(sharedCounterChecks > 0, "Expected at least one group counter to include connections owned by an earlier group");
  const initializations = await evaluate("window.__MCP_HOST_AUDIT__.initialized");
  context = { phase: "reload and circuit switching" };
  await evaluate("document.querySelector('iframe').contentWindow.location.reload();true");
  await until(`window.__MCP_HOST_AUDIT__.initialized>${initializations}&&Boolean(d?.querySelector('header'))`, "iframe reload and handshake");
  for (const id of new Set([ids.at(-1), ids[0]])) {
    const diagram = await show(id);
    await until(`d.querySelectorAll('.jb-wire-card').length===${diagram.wires.length}&&[...d.querySelectorAll('.jb-wire-card input')].every(e=>e.checked)`, "saved progress after reload/switch");
    const current = await state(); assert.ok(current.bar.includes("All Done!")); counterOracle(diagram, current);
  }
  const events = await send({ op: "events", summary: true });
  assert.equal(events.exceptions, 0);
  const errors = events.noteworthy.filter(event => event.params?.entry?.level === "error" || ["error", "assert"].includes(event.params?.type));
  assert.deepEqual(errors, []);
  const testedViewerBuild = await dom("return d.querySelector('meta[name=\"jumperbench-build\"]')?.content;");
  const boot = await (await fetch(url + "/boot")).json();
  assert.ok(boot.resourceUri.includes(testedViewerBuild), "Loaded document must match this candidate's production resource");
  const report = { testedViewerBuild, testedResourceUri: boot.resourceUri, disposableServer: url, scope: ids.length === allIds.length ? "full" : "focused", headingInputMethod: "Real Chromium pointer and keyboard events; actual click target confirmed for pointer, Enter (including generated keypress), and Space. Only misplaced pointer automation is retried; feature failures are not retried.", cases, nativePointerRetries, sharedIncidentCounterChecks: sharedCounterChecks, enteringBuildClearsWorkbenchFilter: ids.includes(simple.id), filteredCompletionGuard: "Defensive hook behavior covered by unit tests; filters are intentionally hidden in Build UI", reloadAndSwitchPreserveProgress: true, consoleExceptions: 0, appErrors: [], screenshots };
  await fs.writeFile(path.join(out, "report.json"), JSON.stringify(report, null, 2) + "\n"); console.log(JSON.stringify(report, null, 2));
} catch (error) {
  console.error(JSON.stringify({ context, snapshot: await state().catch(() => null), error: String(error) }));
  await send({ op: "screenshot", path: path.join(out, "failure.png") }).catch(() => {});
  throw error;
} finally {
  keyboardSocket?.close();
  for (const request of keyboardPending.values()) clearTimeout(request.timer);
  if (driver.exitCode === null && !driver.stdin.destroyed) { driver.stdin.write(JSON.stringify({ op: "close" }) + "\n"); driver.stdin.end(); }
  await new Promise(resolve => { if (driver.exitCode !== null) resolve(); else driver.once("exit", resolve); }); lines.close();
}
