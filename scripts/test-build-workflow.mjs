/** Browser regression for board-grouped Build progress. Use a disposable copy only:
 * node scripts/test-build-workflow.mjs http://127.0.0.1:PORT --test-copy [report-directory]
 * Requires manual-complex-01/03/06 fixtures and the public SDK acceptance host.
 * Resets and completes their checklists; never point this at a user's active store.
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
assert.ok(!["http://127.0.0.1:55033", "http://127.0.0.1:65008"].includes(url), "Do not mutate the user's existing preview");
assert.equal(process.argv[3], "--test-copy", "This test changes checklists: pass --test-copy for a disposable server");
const out = path.resolve(process.argv[4] ?? path.join(os.tmpdir(), "jumperbench-build-browser-results"));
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
let context = {};
try {
  await ready;
  await until("Boolean(d?.querySelector('header'))", "app startup");
  for (const id of ["manual-complex-06", "manual-complex-03", "manual-complex-01"]) {
    context = { circuit: id, phase: "opening" };
    const snapshot = await tool("read_wiring_diagram", { diagramId: id });
    await evaluate(`window.__MCP_HOST_SWITCH__(${JSON.stringify(id)})`);
    await until(`[...d.querySelectorAll('header button')].some(b=>b.textContent===${JSON.stringify(snapshot.spec.title)})`, "circuit switch");
    await dom("[...d.querySelectorAll('button')].find(b=>b.textContent.trim()==='Build').click();return true;");
    await until("Boolean(d.querySelector('.jb-wire-card'))", "build checklist");
    await dom("d.querySelector('button[title=\"Uncheck all wires\"]')?.click();return true;");
    await until("[...d.querySelectorAll('.jb-wire-card input')].every(e=>!e.checked)", "reset test progress");
    const rows = await dom("return [...d.querySelectorAll('.jb-wire-card')].map(e=>({id:e.dataset.wireId,board:e.dataset.boardId}));");
    const normalized = normalizeWiringSpec(snapshot.spec), byId = new Map(normalized.wires.map(w => [w.id, w]));
    const headers = await dom("return [...d.querySelectorAll('.jb-wire-group-header')].map(e=>({board:e.dataset.boardId,members:JSON.parse(e.dataset.memberIds)}));");
    const members = new Map(headers.map(header => [header.board, new Set(header.members)]));
    assert.equal(rows.length, normalized.wires.length);
    assert.equal(new Set(rows.map(row => row.id)).size, rows.length);
    const completedBoards = new Set(), finishedMembers = new Set(); let currentBoard;
    for (const row of rows) {
      if (row.board !== currentBoard) { if (currentBoard) { completedBoards.add(currentBoard); for (const id of members.get(currentBoard)) finishedMembers.add(id); } assert.ok(!completedBoards.has(row.board), "A board task reappeared later"); currentBoard = row.board; }
      const wire = byId.get(row.id); assert.ok(wire);
      assert.ok(members.get(row.board)?.has(wire.fromBoardId) || members.get(row.board)?.has(wire.toBoardId), "Every task wire touches its board or attached parts");
      assert.ok(!finishedMembers.has(wire.fromBoardId) && !finishedMembers.has(wire.toBoardId), "A later task returns to a previously finished board or attached part");
    }
    // Start at the end with earlier gaps: this must wrap, not report All Done.
    await dom("[...d.querySelectorAll('.jb-wire-card')].at(-1).click();return true;");
    await dom("d.querySelector('.jb-build-bar .jb-btn-primary,.jb-build-bar .jb-btn-success').click();return true;");
    await until(`d.querySelector('.jb-wire-card-selected')?.dataset.wireId===${JSON.stringify(rows[0].id)}`, "unfinished earlier connection");
    assert.equal(await dom("return d.querySelector('.jb-build-bar').textContent.includes('All Done!');"), false);
    // Complete another row manually, then return to the beginning.
    await dom("d.querySelectorAll('.jb-wire-card')[2].querySelector('input').click();return true;");
    await dom("d.querySelector('.jb-wire-card').click();return true;");
    const sequence = rows.filter((_, i) => i !== 2 && i !== rows.length - 1);
    for (let i = 0; i < sequence.length; i++) {
      const expected = sequence[i];
      context = { circuit: id, phase: "following", index: i, expected };
      await until(`d.querySelector('.jb-wire-card-selected')?.dataset.wireId===${JSON.stringify(expected.id)}`, "matching checklist step");
      await until("(()=>{const c=d.querySelector('.jb-wire-card-selected')?.getBoundingClientRect(),l=d.querySelector('.jb-wire-list')?.getBoundingClientRect();return c&&l&&c.top>=l.top-1&&c.bottom<=l.bottom+1})()", "visible active checklist row");
      const visible = await dom("const r=d.querySelector('.jb-canvas-svg').getBoundingClientRect();return r.width>300&&r.height>300;");
      assert.ok(visible, "Canvas must remain visible alongside checklist");
      if (i % 3 === 0) await dom("d.querySelector('.jb-wire-card-selected input').click();return true;");
      else if (i % 3 === 1) await dom("d.querySelector('.jb-build-bar .jb-btn-primary,.jb-build-bar .jb-btn-success').click();return true;");
      else await dom("d.defaultView.dispatchEvent(new d.defaultView.KeyboardEvent('keydown',{code:'Space',key:' ',bubbles:true}));return true;");
    }
    await until("d.querySelector('.jb-build-bar').textContent.includes('All Done!')", "actual completion");
    assert.equal(await dom("return [...d.querySelectorAll('.jb-wire-card input')].filter(e=>e.checked).length;"), rows.length);
    // Unchecking from either view must reopen the task rather than remain complete.
    await dom("d.querySelector('.jb-wire-card input').click();return true;");
    await until(`d.querySelector('.jb-wire-card-selected')?.dataset.wireId===${JSON.stringify(rows[0].id)}&&!d.querySelector('.jb-build-bar').textContent.includes('All Done!')`, "reopened task");
    await dom("d.querySelector('.jb-build-bar .jb-btn-primary,.jb-build-bar .jb-btn-success').click();return true;");
    await until("d.querySelector('.jb-sync-status')?.textContent.includes('Saved')||d.body.innerText.includes('Saved · revision')", "confirmed save");
    let stored;
    for (let attempt = 0; attempt < 100; attempt++) { stored = await tool("manage_saved_circuit", { action: "open", diagramId: id }); if (stored.snapshot.savedState?.wiredKeys.length === rows.length) break; await new Promise(resolve => setTimeout(resolve, 50)); }
    assert.equal(stored.snapshot.savedState.wiredKeys.length, rows.length);
    const filename = path.join(out, id + ".png"); await send({ op: "screenshot", path: filename }); screenshots.push(filename);
    cases.push({ id, parts: snapshot.spec.boards.length, wires: rows.length, groups: new Set(rows.map(row => row.board)).size, checkboxButtonAndSpaceAgree: true, activeRowStaysVisible: true, completionAndSaveConfirmed: true });
  }
  const events = await send({ op: "events", summary: true });
  assert.equal(events.exceptions, 0);
  const errors = events.noteworthy.filter(event => event.params?.entry?.level === "error" || ["error", "assert"].includes(event.params?.type));
  assert.deepEqual(errors, []);
  const report = { cases, consoleExceptions: events.exceptions, appErrors: errors, screenshots };
  await fs.writeFile(path.join(out, "report.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  const state = await dom("return {title:[...d.querySelectorAll('header button')].map(b=>b.textContent),bar:d.querySelector('.jb-build-bar')?.textContent,selected:d.querySelector('.jb-wire-card-selected')?.dataset.wireId,checked:[...d.querySelectorAll('.jb-wire-card')].filter(e=>e.querySelector('input')?.checked).map(e=>e.dataset.wireId),rows:d.querySelectorAll('.jb-wire-card').length};").catch(() => null);
  console.error(JSON.stringify({ context, state, error: String(error) }));
  await send({ op: "screenshot", path: path.join(out, "failure.png") }).catch(() => {});
  throw error;
} finally {
  if (driver.exitCode === null && !driver.stdin.destroyed) { driver.stdin.write(JSON.stringify({ op: "close" }) + "\n"); driver.stdin.end(); }
  await new Promise(resolve => { if (driver.exitCode !== null) resolve(); else driver.once("exit", resolve); });
  lines.close();
}
