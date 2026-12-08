/** Production MCP Apps SDK icon acceptance. Mutates ONLY a disposable test copy.
 * node scripts/test-part-icons-browser.mjs http://127.0.0.1:PORT --test-copy [report-directory]
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { PART_ICONS, PART_ICON_IDS, PART_CATEGORIES, getAllComponentTemplates, normalizeWiringSpec } from "../packages/core/dist/index.js";

const url = process.argv[2];
assert.match(url ?? "", /^http:\/\/127\.0\.0\.1:\d+$/);
assert.ok(!["55033", "65008", "57592", "58124"].includes(new URL(url).port), "Protected user app");
assert.equal(process.argv[3], "--test-copy");
const out = path.resolve(process.argv[4] ?? path.join(os.tmpdir(), "jumperbench-icon-browser-results"));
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
async function parts() { await dom("[...d.querySelectorAll('aside .jb-sidebar-tab')].find(b=>b.textContent.trim().startsWith('Parts (')).click();return true;"); }
async function chooseIcon(label) {
  await dom("const scope=d.querySelector('[aria-label=\"Add part or board to bench\"]')??d;scope.querySelector('button[aria-label=\"Component icon\"]').click();return true;");
  await until("Boolean(d.querySelector('button[role=\"option\"]'))", "icon options");
  await dom(`[...d.querySelectorAll('button[role="option"]')].find(b=>b.textContent.trim()===${JSON.stringify(label)}).click();return true;`);
}
async function setTheme(mode) {
  await dom("const button=d.querySelector('button[aria-label=\"Appearance and theme presets\"]');if(button.getAttribute('aria-expanded')!=='true')button.click();return true;");
  await until(`[...d.querySelectorAll('[role="menuitem"]')].some(b=>b.textContent.includes(${JSON.stringify('Switch to ' + mode + ' Mode')}))`, `${mode} theme choice`);
  await dom(`[...d.querySelectorAll('[role="menuitem"]')].find(b=>b.textContent.includes(${JSON.stringify('Switch to ' + mode + ' Mode')})).click();return true;`);
  const opposite = mode === "Light" ? "Dark" : "Light";
  await until(`[...d.querySelectorAll('[role="menuitem"]')].some(b=>b.textContent.includes(${JSON.stringify('Switch to ' + opposite + ' Mode')}))`, `${mode} theme applied`);
  await dom("const button=d.querySelector('button[aria-label=\"Appearance and theme presets\"]');if(button.getAttribute('aria-expanded')==='true')button.click();return true;");
}
const signature = icon => [...icon.paths];
const snapshots = [];
const runId = Date.now().toString(36);
const libraryLabel = `Icon custom roundtrip ${runId}`;
let rowChecks = 0, categoryChecks = 0, catalogChecks = 0;
try {
  await ready; await until("Boolean(d?.querySelector('header'))", "app startup");
  const templates = getAllComponentTemplates();
  const kinds = PART_ICON_IDS.filter(id => !["connector", "transistor-pnp"].includes(id));
  const boards = kinds.map(kind => ({ ...(templates.find(t => t.spec.kind === kind)?.spec ?? { kind, ...(kind === "module" ? { pins: { left: ["P"] } } : {}) }), id: kind, name: `Icon ${kind}` }));
  boards.push({ id: "pnp", kind: "transistor", name: "Icon PNP", value: "2N3906", props: { polarity: "PNP" } },
    { id: "chosen", kind: "module", name: "Icon custom sensor", iconId: "sensor", pins: { left: ["P"] } },
    { id: "future", kind: "module", name: "Icon future fallback", iconId: "future-icon", pins: { left: ["P"] } },
    { id: "connector", kind: "module", name: "Icon connector", iconId: "connector", pins: { left: ["P"] } });
  const spec = { id: `icon-browser-${runId}`, title: `Icon acceptance gallery ${runId}`, boards, wires: [] };
  normalizeWiringSpec(spec);
  phase = "all component rows"; await show(spec); await parts();
  const rendered = await dom("return [...d.querySelectorAll('button.jb-bom-row')].map(b=>{const g=b.querySelector('g[data-part-icon]'),s=g?.closest('svg');return {title:b.title,paths:[...g.querySelectorAll('path')].map(p=>p.getAttribute('d')),width:s.getAttribute('width'),height:s.getAttribute('height'),box:s.getAttribute('viewBox'),stroke:s.getAttribute('stroke-width'),hidden:s.getAttribute('aria-hidden')}});");
  assert.equal(rendered.length, boards.length);
  const expected = [...kinds, "transistor-pnp", "sensor", "module", "connector"];
  rendered.forEach(row => { const index = boards.findIndex(board => row.title === `Locate & inspect ${board.name}`); assert.ok(index >= 0, row.title); assert.deepEqual(row.paths, signature(PART_ICONS[expected[index]])); assert.equal(row.width, "16"); assert.equal(row.height, "16"); assert.equal(row.box, "0 0 24 24"); assert.equal(row.stroke, "1.9"); assert.equal(row.hidden, "true"); rowChecks++; });
  for (const [id, expectedIcon] of [["led", "led"], ["pnp", "transistor-pnp"], ["potentiometer", "potentiometer"]]) {
    phase = `inspector ${id}`; await parts();
    await dom(`d.querySelector('button[title='+${JSON.stringify(JSON.stringify('Locate & inspect ' + boards.find(b => b.id === id).name))}+']').click();return true;`);
    await until("Boolean(d.querySelector('.jb-insp-card-head g[data-part-icon]'))", "inspector icon");
    assert.deepEqual(await dom("return [...d.querySelectorAll('.jb-insp-card-head g[data-part-icon] path')].map(p=>p.getAttribute('d'));"), signature(PART_ICONS[expectedIcon]));
    assert.equal(await dom("return d.querySelector('.jb-insp-card-head g[data-part-icon]').closest('svg').getAttribute('width');"), "16");
    await dom("d.querySelector('button[aria-label=\"View datasheet or component guide\"]').click();return true;");
    await until("Boolean(d.querySelector('[role=\"dialog\"] .jb-part-icon-box g[data-part-icon]'))", "detail icon");
    assert.equal(await dom("return d.querySelector('[role=\"dialog\"] .jb-part-icon-box g[data-part-icon]').closest('svg').getAttribute('width');"), "18");
    await dom("d.querySelector('[role=\"dialog\"] button[aria-label=\"Close\"]').click();return true;");
  }
  phase = "catalog and category icons";
  await dom("d.activeElement?.blur();d.defaultView.dispatchEvent(new d.defaultView.KeyboardEvent('keydown',{key:'A',code:'KeyA',shiftKey:true,bubbles:true,cancelable:true}));return true;");
  await until("Boolean(d.querySelector('[aria-label=\"Add part or board to bench\"]'))", "catalog");
  const categories = await dom("return [...d.querySelectorAll('.jb-modal-tabbar .jb-tab')].filter(b=>b.querySelector('g[data-part-icon]')).map(b=>({label:b.textContent.trim(),width:b.querySelector('g[data-part-icon]').closest('svg').getAttribute('width'),paths:[...b.querySelectorAll('g[data-part-icon] path')].map(p=>p.getAttribute('d'))}));");
  for (const row of categories) {
    assert.equal(row.width, "12"); const category = PART_CATEGORIES.find(c => c.label === row.label);
    assert.deepEqual(row.paths, signature(category?.icon ?? PART_ICONS.module)); categoryChecks++;
  }
  for (const [label, icon] of [["MCUs", "mcu"], ["Sensors", "sensor"], ["Displays", "display"]]) {
    await dom(`[...d.querySelectorAll('.jb-tab')].find(b=>b.textContent.trim()===${JSON.stringify(label)}).click();return true;`);
    const cards = await dom("return [...d.querySelectorAll('.jb-template-card')].map(b=>({width:b.querySelector('g[data-part-icon]').closest('svg').getAttribute('width'),paths:[...b.querySelectorAll('g[data-part-icon] path')].map(p=>p.getAttribute('d'))}));");
    assert.ok(cards.length); for (const card of cards) { assert.equal(card.width, "16"); assert.deepEqual(card.paths, signature(PART_ICONS[icon])); catalogChecks++; }
  }
  phase = "custom creation and My Library";
  await dom("[...d.querySelectorAll('.jb-tab')].find(b=>b.textContent.trim()==='Custom').click();return true;");
  await until("Boolean(d.querySelector('#jb-custom-board-form'))", "custom form");
  await dom(`const f=d.querySelector('#jb-custom-board-form');const name=[...f.querySelectorAll('.jb-field')].find(e=>e.querySelector('label')?.textContent==='Board / Module Name').querySelector('input');name.value=${JSON.stringify(libraryLabel)};name.dispatchEvent(new d.defaultView.Event('input',{bubbles:true}));return true;`);
  await chooseIcon("Sensor");
  await send({ op: "screenshot", path: path.join(out, "custom-icon-picker.png") }); snapshots.push(path.join(out, "custom-icon-picker.png"));
  const submitted = await dom("const f=d.querySelector('#jb-custom-board-form'),b=d.querySelector('button[data-local-submit][form=\"jb-custom-board-form\"]');let submitEvents=0;f.addEventListener('submit',()=>submitEvents++,{once:true});const fields=[...f.querySelectorAll('input')].map(i=>({value:i.value,valid:i.checkValidity(),message:i.validationMessage}));b.click();return {owner:b.form?.id,valid:f.checkValidity(),fields,submitEvents};");
  assert.ok(submitted.valid && submitted.submitEvents === 1, JSON.stringify(submitted));
  await until("!d.querySelector('[aria-label=\"Add part or board to bench\"]')", "custom added");
  let library;
  for (let i = 0; i < 150; i++) { library = (await tool("get_jumperbench_reference", { topic: "components", query: libraryLabel })).userLibrary?.find(item => item.label === libraryLabel); if (library) break; await new Promise(resolve => setTimeout(resolve, 30)); }
  assert.equal(library?.spec.iconId, "sensor"); assert.equal(library.spec.kind, "module");
  const reused = { id: `icon-reused-${runId}`, title: `Reused custom sensor icon ${runId}`, boards: [{ ...library.spec, id: "custom" }, { id: "hub", kind: "module", name: "Hub", pins: { left: ["P1", "P2"] } }], wires: [{ from: "hub.P1", to: "custom.VCC" }, { from: "hub.P2", to: "custom.GND" }] };
  phase = "reused custom heading"; await show(reused);
  await dom("[...d.querySelectorAll('header button')].find(b=>b.textContent.trim()==='Build').click();return true;");
  await until("Boolean(d.querySelector('.jb-wire-group-header[data-board-id=\"custom\"]'))", "custom heading");
  assert.deepEqual(await dom("return [...d.querySelectorAll('.jb-wire-group-header[data-board-id=\"custom\"] g[data-part-icon] path')].map(p=>p.getAttribute('d'));"), signature(PART_ICONS.sensor));
  assert.equal(await dom("return d.querySelector('.jb-wire-group-header g[data-part-icon]').closest('svg').getAttribute('width');"), "16");
  await dom("d.querySelector('.jb-wire-group-header').click();return true;");
  assert.equal(await dom("return [...d.querySelectorAll('.jb-wire-card input')].filter(i=>i.checked).length;"), 0);
  await send({ op: "screenshot", path: path.join(out, "checklist-icons-dark.png") }); snapshots.push(path.join(out, "checklist-icons-dark.png"));
  await setTheme("Light");
  await send({ op: "screenshot", path: path.join(out, "checklist-icons-light.png") }); snapshots.push(path.join(out, "checklist-icons-light.png"));
  await setTheme("Dark");
  phase = "quick add library reuse";
  await dom("[...d.querySelectorAll('header button')].find(b=>b.textContent.trim()==='Workbench').click();return true;");
  await until("!d.querySelector('.jb-build-bar')", "Workbench");
  await dom("const svg=d.querySelector('.jb-canvas-svg'),r=svg.getBoundingClientRect();svg.dispatchEvent(new d.defaultView.MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+40,clientY:r.top+40}));return true;");
  await until("Boolean(d.querySelector('.jb-quickadd-popover'))", "Quick Add");
  const quick = await dom(`return [...d.querySelectorAll('.jb-quickadd-popover button')].filter(b=>b.textContent.includes(${JSON.stringify(libraryLabel)})).map(b=>({width:b.querySelector('g[data-part-icon]').closest('svg').getAttribute('width'),paths:[...b.querySelectorAll('g[data-part-icon] path')].map(p=>p.getAttribute('d'))}));`);
  assert.equal(quick.length, 1); assert.equal(quick[0].width, "16"); assert.deepEqual(quick[0].paths, signature(PART_ICONS.sensor));
  await dom("d.defaultView.dispatchEvent(new d.defaultView.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));return true;");
  phase = "reload"; const initializations = await evaluate("window.__MCP_HOST_AUDIT__.initialized");
  await evaluate("document.querySelector('iframe').contentWindow.location.reload();true");
  await until(`window.__MCP_HOST_AUDIT__.initialized>${initializations}&&Boolean(d?.querySelector('header'))`, "reload");
  const saved = await tool("read_wiring_diagram", { diagramId: reused.id }); assert.equal(saved.spec.boards[0].iconId, "sensor");
  const events = await send({ op: "events", summary: true }); assert.equal(events.exceptions, 0);
  const errors = events.noteworthy.filter(e => e.params?.entry?.level === "error" || ["error", "assert"].includes(e.params?.type)); assert.deepEqual(errors, []);
  const boot = await (await fetch(url + "/boot")).json();
  const report = { testedResourceUri: boot.resourceUri, componentRows: rowChecks, categoryTabs: categoryChecks, catalogRows: catalogChecks, rowSize: 16, detailSize: 18,
    categorySize: 12, customChoiceSavedAndReused: true, unknownFutureFallback: true, pnpAndRefinedSymbols: true, quickAddLibraryIcon: true, darkAndLightTheme: true,
    checklistNavigationPreservesChecks: true, reloadPreservesIcon: true, runtimeExceptions: 0, consoleErrors: [], screenshots: snapshots };
  await fs.writeFile(path.join(out, "report.json"), JSON.stringify(report, null, 2) + "\n"); console.log(JSON.stringify(report, null, 2));
} catch (error) {
  console.error(JSON.stringify({ phase, error: String(error), body: await dom("return d?.body?.innerText?.slice(-2500);").catch(() => null) }));
  await send({ op: "screenshot", path: path.join(out, "failure.png") }).catch(() => {}); throw error;
} finally {
  if (driver.exitCode === null && !driver.stdin.destroyed) { driver.stdin.write(JSON.stringify({ op: "close" }) + "\n"); driver.stdin.end(); }
  await new Promise(resolve => driver.exitCode !== null ? resolve() : driver.once("exit", resolve)); lines.close();
}
