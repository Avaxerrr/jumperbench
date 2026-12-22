/** Heavy reference-to-circuit acceptance using the production stdio MCP server.
 * Build first, then: node scripts/test-reference-circuits.mjs [--output report.json]
 * Reads terminal IDs from AI-facing references; never inspects source pinouts.
 * Extension definitions supply fictional teaching parts and declared ratings.
 * All circuits, exports, user-library fixtures and server processes are isolated.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import * as core from "../packages/core/dist/index.js";

const args = process.argv.slice(2);
assert.ok(args.length === 0 || args.length === 2 && args[0] === "--output", "Usage: test-reference-circuits.mjs [--output report.json]");
const root = fileURLToPath(new URL("../", import.meta.url));
const tempRoot = path.resolve(os.tmpdir());
const dataDir = await fs.mkdtemp(path.join(tempRoot, "jumperbench-reference-circuits-"));
const preload = path.join(dataDir, "extensions.mjs");
const url = relative => pathToFileURL(path.join(root, relative)).href;
await fs.writeFile(preload, `import {registerPartPackage} from ${JSON.stringify(url("packages/core/dist/index.js"))};
${["board", "module", "workflow", "topology"].map(name => `import {${name}Example} from ${JSON.stringify(url(`packages/core/dist/parts/examples/${name}.example.js`))};registerPartPackage(${name}Example);`).join("\n")}`);
let client, fullReference, stderr = "";
const stats = { referenceQueries: 0, complexCircuits: 0, boards: 0, wires: 0, exportedHtml: 0, exportedSvg: 0,
  edits: 0, historyOperations: 0, atomicRejections: 0, targetedReads: 0, restoredCircuits: 0, savedLibraryParts: 0, retainedSafetyErrors: 0, retainedSafetyDiagnostics: 0 };
const cases = [], references = new Map();
async function connect() {
  const transport = new StdioClientTransport({ command: process.execPath, args: ["--import", pathToFileURL(preload).href,
    path.join(root, "packages/server/dist/cli.js"), "mcp", "--data-dir", path.join(dataDir, "saved")], cwd: root, stderr: "pipe" });
  transport.stderr?.on("data", data => { stderr += String(data); });
  client = new Client({ name: "reference-to-circuit-acceptance", version: "1" });
  await client.connect(transport);
}
async function call(name, argumentsForTool = {}) {
  const result = await client.callTool({ name, arguments: argumentsForTool });
  assert.ok(!result.isError, `${name}: ${JSON.stringify(result.content)}`);
  if (name === "get_jumperbench_reference") stats.referenceQueries++;
  return result;
}
const text = result => result.content.filter(item => item.type === "text").map(item => item.text).join("\n");
function idsFrom(result, id) {
  const data = result.structuredContent;
  const selected = [...data.components, ...data.boardTemplates].find(item => item.templateId === id || item.template === id);
  const pins = selected?.pinIds ?? selected?.pins;
  if (Array.isArray(pins) && pins.length) return pins.map(pin => typeof pin === "string" ? pin : pin.id);
  const line = text(result).split("\n").find(line => line.includes(id) && line.includes("pins:"));
  return line ? line.split("pins:")[1].split(",").map(value => value.trim()).filter(Boolean) : [];
}
async function discover(id) {
  if (references.has(id)) return references.get(id);
  const result = await call("get_jumperbench_reference", { topic: "components", query: id });
  const template = result.structuredContent.boardTemplates.find(item => item.template === id);
  // A manufacturer board may be represented by a historical palette variant ID.
  const component = result.structuredContent.components.find(item => item.templateId === id)
    ?? (template && result.structuredContent.components.find(item => item.label === template.model || item.label === `${template.manufacturer} ${template.model}`))
    ?? (template && result.structuredContent.components.length === 1 ? result.structuredContent.components[0] : undefined);
  assert.ok(component || template, `No discoverable entry for ${id}`);
  const pinIds = idsFrom(result, id);
  assert.ok(pinIds.length > 0, `Reference lacks discoverable effective terminal IDs for ${id}; wiring cannot use hidden source pinouts`);
  assert.ok(component?.capabilities?.wiring, `Missing capability metadata for ${id}`);
  const { pinIds: _detail, manufacturer, datasheetUrl, ...metadata } = component;
  if (manufacturer || datasheetUrl) {
    assert.ok(manufacturer && new URL(datasheetUrl).protocol === "https:", `Invalid reference for ${id}`);
    if (template) assert.equal(manufacturer, template.manufacturer);
  }
  const rows = fullReference.structuredContent.components.filter(item =>
    (item.variants ?? [item.templateId]).includes(component.templateId));
  assert.equal(rows.length, 1, `Expected one catalog card for ${id}`);
  let expected = rows[0];
  if (expected.variants) {
    // Verify expanded preset metadata independently. Terminal IDs for wiring
    // still come exclusively from the reference returned by the MCP server.
    const preset = core.getAllComponentTemplates().find(t => t.templateId === component.templateId);
    assert.ok(preset, `Unknown preset ${id}`);
    const options = core.getCatalogOptions(preset);
    const [instance] = core.normalizeWiringSpec({ title: "Preset", boards: [{ ...preset.spec, id: "part", catalogId: preset.templateId }] }).boards;
    expected = { templateId: preset.templateId, kind: preset.spec.kind, label: preset.label,
      defaultValue: preset.defaultValue ?? null, capabilities: core.getPartCapabilities(instance) };
    if (options.length) expected.props = Object.fromEntries(options.map(field => [field.key,
      field.type === "color" ? [...field.options, "#RRGGBB"] : field.options ?? [field.min, field.max]]));
  }
  assert.deepEqual(metadata, expected, `Filtered lookup changed ${id} metadata`);
  if (template) assert.deepEqual(template, fullReference.structuredContent.boardTemplates.find(item => item.template === id));
  const entry = { id, pinIds, component, template, result };
  references.set(id, entry); return entry;
}
async function part(id, catalog, extra = {}) {
  const entry = await discover(catalog);
  return { id, ...(entry.template ? { template: catalog } : { kind: entry.component.kind, catalogId: catalog }), ...extra };
}
function pin(board, catalog, terminal) {
  assert.ok(references.get(catalog)?.pinIds.includes(terminal), `Terminal ${catalog}.${terminal} was not provided by the reference`);
  return `${board}.${terminal}`;
}
function wire(from, to) { return { from, to }; }
async function leds(boards, wires, supply, ground, count, prefix = "") {
  for (let i = 0; i < count; i++) {
    const r = `${prefix}r${i}`, led = `${prefix}led${i}`;
    boards.push(await part(r, "resistor-10k", { value: "10000Ω" }), await part(led, "led-red"));
    wires.push(wire(supply, pin(r, "resistor-10k", "A")), wire(pin(r, "resistor-10k", "B"), pin(led, "led-red", "A")), wire(pin(led, "led-red", "K"), ground));
  }
}
async function stockEsp() {
  const mcu = "espressif/esp32-devkit-v1", imu = "invensense/mpu6050-gy521", tft = "sitronix/st7789-tft-13", oled = "solomon/ssd1306-oled-096", env = "bosch/bme280-breakout";
  const boards = [await part("esp", mcu), await part("imu", imu), await part("tft", tft), await part("oled", oled), await part("env", env)];
  const P = terminal => pin("esp", mcu, terminal), wires = [];
  for (const [id, catalog] of [["imu", imu], ["oled", oled], ["env", env]]) wires.push(wire(P("3V3"), pin(id, catalog, "VCC")), wire(P("GND"), pin(id, catalog, "GND")), wire(P("GPIO21"), pin(id, catalog, "SDA")), wire(P("GPIO22"), pin(id, catalog, "SCL")));
  for (const [from, to] of [["3V3", "VCC"], ["GND", "GND"], ["GPIO18", "SCL"], ["GPIO23", "SDA"], ["GPIO2", "DC"], ["GPIO4", "RES"], ["3V3", "BLK"]]) wires.push(wire(P(from), pin("tft", tft, to)));
  await leds(boards, wires, P("3V3"), P("GND"), 12);
  return { id: "reference-stock-esp", title: "Reference-driven ESP32 I2C SPI bench", boards, wires };
}
async function stockPico() {
  const mcu = "raspberrypi/pico", sensor = "bosch/bme280-breakout", oled = "solomon/ssd1306-oled-096";
  const boards = [await part("pico", mcu)], wires = [];
  for (let i = 0; i < 4; i++) {
    const catalog = i % 2 ? sensor : oled, id = `bus${i}`;
    boards.push(await part(id, catalog));
    for (const [from, to] of [["3V3", "VCC"], ["GND", "GND"], ["GP4", "SDA"], ["GP5", "SCL"]]) wires.push(wire(pin("pico", mcu, from), pin(id, catalog, to)));
  }
  await leds(boards, wires, pin("pico", mcu, "3V3"), pin("pico", mcu, "GND"), 16);
  return { id: "reference-stock-pico", title: "Reference-driven Pico multi-bus bench", boards, wires };
}
async function customChain(count, loads) {
  const source = "example-topology-source", bridge = "example-topology-bridge", controller = "example/workflow-controller", peripheral = "example-workflow-peripheral";
  const boards = [await part("source", source), await part("controller", controller)], wires = [];
  for (let i = 0; i < count; i++) {
    boards.push(await part(`bridge${i}`, bridge));
    for (const channel of ["A", "B"]) wires.push(wire(i ? pin(`bridge${i - 1}`, bridge, `${channel}_OUT`) : pin("source", source, channel), pin(`bridge${i}`, bridge, `${channel}_IN`)));
  }
  wires.push(wire(pin(`bridge${count - 1}`, bridge, "A_OUT"), pin("controller", controller, "VCC")), wire(pin("source", source, "GND"), pin("controller", controller, "GND")));
  for (let i = 0; i < loads; i++) {
    boards.push(await part(`load${i}`, peripheral, { props: { drawMa: 2 } }));
    wires.push(wire(pin(`bridge${i % count}`, bridge, "B_OUT"), pin(`load${i}`, peripheral, "VCC")), wire(pin("source", source, "GND"), pin(`load${i}`, peripheral, "GND")), wire(pin("controller", controller, "SDA"), pin(`load${i}`, peripheral, "SDA")));
    // Only the first endpoint is selected by the fictional controller's sole CS pin.
    if (i === 0) wires.push(wire(pin("controller", controller, "CS"), pin(`load${i}`, peripheral, "CS")));
  }
  return { id: `reference-custom-${count}-${loads}`, title: `Reference-driven custom ${count}-bridge ${loads}-load bench`, boards, wires };
}
async function savedMixed(items) {
  const board = "example/dev-board", sensor = "example/i2c-sensor";
  const boards = [await part("custom", board), await part("sensor", sensor)], wires = [];
  for (const [from, to] of [["3V3", "VCC"], ["GND", "GND"]]) wires.push(wire(pin("custom", board, from), pin("sensor", sensor, to)));
  for (let i = 0; i < 8; i++) {
    const item = items[i], id = `saved${i}`, exposed = (await call("get_jumperbench_reference", { topic: "components", query: item.label })).structuredContent.userLibrary.find(found => found.id === item.id);
    assert.deepEqual(exposed, item);
    const suppliedPins = Object.values(exposed.spec.pins).flat().map(pin => typeof pin === "string" ? pin : pin.id);
    for (const required of ["VCC", "GND", "SDA", "SCL"]) assert.ok(suppliedPins.includes(required));
    boards.push({ ...exposed.spec, id });
    wires.push(wire(pin("custom", board, "3V3"), `${id}.VCC`), wire(pin("custom", board, "GND"), `${id}.GND`), wire(pin("sensor", sensor, "SDA"), `${id}.SDA`), wire(pin("sensor", sensor, "SCL"), `${id}.SCL`));
  }
  await leds(boards, wires, pin("custom", board, "3V3"), pin("custom", board, "GND"), 8);
  return { id: "reference-saved-custom-mixed", title: "Reference-driven saved custom parts and registered board", boards, wires };
}

try {
  await connect();
  const originalLibrary = Array.from({ length: 64 }, (_, i) => ({ id: `reference-saved-${i}`, label: `Reference saved module ${String(i).padStart(3, "0")}`,
    description: "Fictional user-provided 3.3V I2C module", savedAt: "2026-12-08T00:00:00.000Z", spec: { name: `Saved module ${i}`, kind: "module", voltage: "3.3V",
      pins: { left: [{ id: "VCC", role: "power_3v3", voltage: "3.3V" }, { id: "GND", role: "gnd" }], right: [{ id: "SDA", role: "i2c_sda" }, { id: "SCL", role: "i2c_scl" }] } } }));
  const library = (await call("save_user_library", { items: originalLibrary })).structuredContent.items;
  for (const original of originalLibrary) {
    const saved = library.find(item => item.id === original.id);
    for (const [key, value] of Object.entries(original.spec)) assert.deepEqual(saved.spec[key], value);
  }
  stats.savedLibraryParts = library.length;
  const full = await call("get_jumperbench_reference", { topic: "all" }); fullReference = full;
  assert.equal(full.structuredContent.userLibrary.length, library.length);
  for (const topic of ["workflow", "colors"]) {
    const selected = await call("get_jumperbench_reference", { topic });
    for (const key of ["boardTemplates", "components", "userLibrary"]) assert.deepEqual(selected.structuredContent[key], []);
    assert.ok(text(selected).length > 100);
  }
  const specs = [await stockEsp(), await stockPico(), await savedMixed(library), await customChain(3, 8), await customChain(12, 24), await customChain(24, 48)];
  for (const spec of specs) {
    const html = path.join(dataDir, `${spec.id}.html`), svg = path.join(dataDir, `${spec.id}.svg`);
    const validated = await call("render_wiring_diagram", { spec, dryRun: true });
    assert.equal(validated.structuredContent.summary.boardCount, spec.boards.length);
    assert.equal(validated.structuredContent.summary.errorCount, 0, `Positive fixture ${spec.id} has a safety error`);
    for (const issue of validated.structuredContent.issues) assert.ok(text(validated).includes(issue.message), `Safety detail ${issue.ruleId} was lost`);
    stats.retainedSafetyDiagnostics += validated.structuredContent.issues.length;
    const opened = await call("render_wiring_diagram", { spec, outputHtmlPath: html, outputSvgPath: svg, theme: "dark" });
    assert.equal(opened.structuredContent.revision, 1);
    assert.equal(opened.structuredContent.summary.wireCount, spec.wires.length);
    assert.ok((await fs.readFile(html, "utf8")).includes("jumperbench-build"));
    const svgText = await fs.readFile(svg, "utf8"); assert.ok(svgText.includes("<svg")); assert.doesNotMatch(svgText, /NaN|Infinity/);
    stats.exportedHtml++; stats.exportedSvg++;
    const saved = (await call("read_wiring_diagram", { diagramId: spec.id })).structuredContent;
    assert.equal(saved.spec.boards.length, spec.boards.length);
    for (const inputBoard of spec.boards) {
      const savedBoard = saved.spec.boards.find(board => board.id === inputBoard.id);
      for (const [key, value] of Object.entries(inputBoard)) assert.deepEqual(savedBoard[key], value, `Saved board ${inputBoard.id}.${key} changed`);
    }
    assert.equal(saved.spec.wires.length, spec.wires.length);
    const focusedId = spec.boards.at(-1).id;
    const focused = (await call("read_wiring_diagram", { diagramId: spec.id, boardIds: [focusedId] })).structuredContent;
    assert.equal(focused.spec.boards.length, 1); assert.equal(focused.spec.boards[0].id, focusedId);
    assert.deepEqual(focused.spec.wires.map(({ from, to }) => ({ from, to })), spec.wires.filter(wire => wire.from.startsWith(`${focusedId}.`) || wire.to.startsWith(`${focusedId}.`)), "Targeted read lost attached wiring context");
    stats.targetedReads++;
    await call("edit_wiring_diagram", { diagramId: spec.id, expectedRevision: 1, title: `${spec.title} edited`, updateBoards: [{ id: focusedId, name: "Reference edit preserved" }] }); stats.edits++;
    const invalid = await client.callTool({ name: "edit_wiring_diagram", arguments: { diagramId: spec.id, expectedRevision: 2, title: "Must not persist", addWires: [{ from: `${focusedId}.NOT_A_PIN`, to: spec.wires[0].from }] } });
    assert.ok(invalid.isError); stats.atomicRejections++;
    const unchanged = (await call("read_wiring_diagram", { diagramId: spec.id })).structuredContent;
    assert.equal(unchanged.revision, 2); assert.equal(unchanged.spec.title, `${spec.title} edited`);
    await call("change_diagram_history", { diagramId: spec.id, expectedRevision: 2, direction: "undo", requestId: `undo-${spec.id}` });
    await call("change_diagram_history", { diagramId: spec.id, expectedRevision: 3, direction: "redo", requestId: `redo-${spec.id}` }); stats.historyOperations += 2;
    cases.push({ id: spec.id, boardCount: spec.boards.length, wireCount: spec.wires.length, warnings: validated.structuredContent.summary.warningCount, errors: validated.structuredContent.summary.errorCount,
      diagnosticRules: validated.structuredContent.issues.map(issue => issue.ruleId) });
    stats.complexCircuits++; stats.boards += spec.boards.length; stats.wires += spec.wires.length;
  }
  const fault = structuredClone(specs[3]);
  fault.id = "reference-shared-cs-diagnostic";
  fault.wires.push(wire(pin("controller", "example/workflow-controller", "CS"), pin("load1", "example-workflow-peripheral", "CS")));
  const unsafe = await call("render_wiring_diagram", { spec: fault, dryRun: true });
  assert.equal(unsafe.structuredContent.valid, false);
  const conflict = unsafe.structuredContent.issues.find(issue => issue.ruleId === "spi-cs-conflict");
  assert.ok(conflict && text(unsafe).includes(conflict.message)); stats.retainedSafetyErrors++;
  const invalidPin = await client.callTool({ name: "render_wiring_diagram", arguments: { dryRun: true, spec: { id: "wrong-pin-discovery", title: "Diagnostic acceptance", boards: [await part("pico", "raspberrypi/pico")], wires: [{ from: "pico.NOT_A_PIN", to: pin("pico", "raspberrypi/pico", "GND") }] } } });
  assert.ok(invalidPin.isError); assert.ok(text(invalidPin).includes("NOT_A_PIN"));
  await client.close(); client = undefined; await connect();
  for (const item of cases) {
    const restored = (await call("read_wiring_diagram", { diagramId: item.id })).structuredContent;
    assert.equal(restored.revision, 4); assert.equal(restored.spec.boards.length, item.boardCount); assert.equal(restored.spec.wires.length, item.wireCount); stats.restoredCircuits++;
  }
  assert.deepEqual((await call("get_jumperbench_reference", { topic: "components", query: "Reference saved module" })).structuredContent.userLibrary, library);
  const report = { stats, cases, terminalDiscovery: [...references.values()].map(entry => ({ id: entry.id, pinIds: entry.pinIds })),
    limitations: "Tests wiring/state/export/information sufficiency, not peripheral firmware or physical devices. Duplicate I2C addresses intentionally exercise retained safety warnings." };
  if (args.length) { await fs.mkdir(path.dirname(path.resolve(args[1])), { recursive: true }); await fs.writeFile(args[1], JSON.stringify(report, null, 2) + "\n"); }
  console.log(JSON.stringify(report, null, 2));
} catch (error) { if (stderr.trim()) console.error(stderr); throw error; }
finally {
  await client?.close().catch(() => {});
  const resolved = path.resolve(dataDir); assert.equal(path.dirname(resolved), tempRoot); assert.ok(path.basename(resolved).startsWith("jumperbench-reference-circuits-"));
  await fs.rm(resolved, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
