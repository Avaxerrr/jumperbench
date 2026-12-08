/** Heavy stock/custom circuit acceptance. Build first; writes no user data or hardware.
 * node scripts/test-complex-circuits.mjs [--output report.json]
 * Uses steady-state DC models; does not emulate MCU firmware or peripheral protocols.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import * as core from "../packages/core/dist/index.js";
import { topologyExample } from "../packages/core/dist/parts/examples/topology.example.js";
import { workflowExample } from "../packages/core/dist/parts/examples/workflow.example.js";
import { sourceExample } from "../packages/core/dist/parts/examples/source.example.js";

const args = process.argv.slice(2);
assert.ok(args.length === 0 || args.length === 2 && args[0] === "--output", "Usage: [--output report.json]");
for (const extension of [topologyExample, workflowExample, sourceExample]) core.registerPartPackage(extension);
const stats = { cases: 0, stockCases: 0, customCases: 0, renders: 0, simulationRuns: 0, roundTrips: 0, traceChecks: 0, maxBoards: 0, maxWires: 0 };
const cases = [], failures = [];
const on = core.DEFAULT_SIMULATION_INPUT;
const close = (actual, expected, tolerance, message) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} versus ${expected}`);
const voltage = (sim, a, b) => (sim.pinVoltages[a] ?? 0) - (sim.pinVoltages[b] ?? 0);
const finite = sim => {
  assert.ok(Number.isFinite(sim.totalCurrentMa));
  assert.ok(Object.values(sim.pinVoltages).every(value => value === null || Number.isFinite(value)));
  assert.ok(Object.values(sim.wireStates).every(value => Number.isFinite(value.currentMa)));
};
function simulate(diagram, input = on) { const result = core.simulateDiagram(diagram, input); finite(result); stats.simulationRuns++; return result; }
function catalog(id, boardId) { const item = core.getAllComponentTemplates().find(item => item.templateId === id); assert.ok(item, id); return { ...item.spec, id: boardId, catalogId: id }; }
function connect(graph, a, b) { graph.set(a, [...graph.get(a) ?? [], b]); graph.set(b, [...graph.get(b) ?? [], a]); }
function reachable(graph, start) { const seen = new Set([start]), queue = [start]; for (let i = 0; i < queue.length; i++) for (const next of graph.get(queue[i]) ?? []) if (!seen.has(next)) { seen.add(next); queue.push(next); } return seen; }
function test(label, category, spec, verify = () => {}, inputs = [on]) {
  const start = performance.now();
  try {
    stats.cases++; stats[category === "stock" ? "stockCases" : "customCases"]++;
    stats.maxBoards = Math.max(stats.maxBoards, spec.boards.length); stats.maxWires = Math.max(stats.maxWires, spec.wires.length);
    const diagram = core.normalizeWiringSpec(spec), computed = core.computeDiagram(diagram);
    for (const theme of ["light", "dark"]) { const svg = core.renderDiagramSvg(computed, { theme }); assert.doesNotMatch(svg, /NaN|Infinity/); assert.ok(svg.includes("<svg")); stats.renders++; }
    for (const input of inputs) {
      const sim = simulate(diagram, input), repeat = simulate(diagram, input);
      assert.deepEqual(sim, repeat, "deterministic repeated simulation");
      verify(diagram, sim, input);
    }
    const off = simulate(diagram, { ...on, powered: false }); close(off.totalCurrentMa, 0, 1e-9, "power-off current");
    const restored = core.normalizeWiringSpec(JSON.parse(JSON.stringify({ ...spec, boards: diagram.boards.map(board => ({ id: board.id, ...core.boardToLibrarySpec(board) })) })));
    assert.deepEqual([...restored.pinMap.keys()], [...diagram.pinMap.keys()]);
    assert.deepEqual(core.computePowerBudget(restored, inputs[0]), core.computePowerBudget(diagram, inputs[0])); stats.roundTrips++;
    assert.deepEqual(simulate(restored, inputs[0]), simulate(diagram, inputs[0]), "library round trip preserves simulation");
    const traced = core.traceElectricalNet(diagram, diagram.boards[0].pins[0].ref);
    assert.ok(traced.pinRefs.size > 0); assert.ok([...traced.pinRefs].every(ref => diagram.pinMap.has(ref))); stats.traceChecks++;
    cases.push({ label, category, boards: spec.boards.length, wires: spec.wires.length, inputs: inputs.length, milliseconds: Math.round(performance.now() - start), passed: true });
  } catch (error) { failures.push({ label, message: error.message }); cases.push({ label, category, passed: false }); }
}

for (const name of (await fs.readdir(new URL("../examples/", import.meta.url))).filter(name => name.endsWith(".json"))) {
  const spec = JSON.parse(await fs.readFile(new URL(`../examples/${name}`, import.meta.url), "utf8"));
  const gpioDrive = Object.fromEntries(spec.boards.flatMap(board => ["D13", "GPIO2"].map(pin => [`${board.id}.${pin}`, "high"])));
  test(`stock-example:${name}`, "stock", spec, () => {}, [on, { ...on, gpioDrive }, { ...on, switchClosed: Object.fromEntries(spec.boards.map(board => [board.id, true])) }]);
}

for (let variant = 0; variant < 8; variant++) {
  const count = variant === 7 ? 60 : 4 + variant * 3, boards = [{ id: "s", kind: "battery", voltage: "9V" }], wires = [], ratios = [];
  for (let i = 0; i < count; i++) {
    const upper = 1000 + (i % 5) * 1000, lower = 2000 + (i % 7) * 1000;
    boards.push({ id: `u${i}`, kind: "resistor", value: `${upper}Ω` }, { id: `l${i}`, kind: "resistor", value: `${lower}Ω` });
    wires.push({ from: "s.POS", to: `u${i}.A` }, { from: `u${i}.B`, to: `l${i}.A` }, { from: `l${i}.B`, to: "s.NEG" });
    ratios.push({ i, upper, lower });
  }
  test(`stock-parallel-dividers:${count}`, "stock", { title: "Independent resistor dividers", boards, wires }, (diagram, sim) => {
    assert.equal(sim.shortCircuit, false);
    const supplyV = voltage(sim, "s.POS", "s.NEG");
    for (const { i, upper, lower } of ratios) close(voltage(sim, `l${i}.A`, "s.NEG"), supplyV * lower / (upper + lower), 0.005, `divider${i}`);
    const expectedMa = ratios.reduce((sum, { upper, lower }) => sum + supplyV / (upper + lower) * 1000, 0);
    // Aggregate current is intentionally rounded to one decimal mA by the public API.
    close(sim.totalCurrentMa, expectedMa, 0.051 + expectedMa * 0.002, "parallel-network current");
  });
}

for (const count of [8, 24, 50]) {
  const boards = [{ id: "s", kind: "battery", voltage: "9V" }], wires = [];
  for (let i = 0; i < count; i++) { boards.push({ id: `r${i}`, kind: "resistor", value: "10000Ω" }, { id: `c${i}`, kind: "capacitor", value: "100µF", props: { ratedVoltageV: 16 } }); wires.push({ from: "s.POS", to: `r${i}.A` }, { from: `r${i}.B`, to: `c${i}.POS` }, { from: `c${i}.NEG`, to: "s.NEG" }); }
  test(`stock-steady-state-RC:${count}`, "stock", { title: "DC-open capacitors", boards, wires }, (_diagram, sim) => {
    close(sim.totalCurrentMa, 0, 0.01, "capacitors are open at DC");
    for (let i = 0; i < count; i++) close(voltage(sim, `c${i}.POS`, `c${i}.NEG`), 9, 0.01, `capacitor${i} DC voltage`);
  });
}

for (const count of [64, 120]) {
  const boards = [{ id: "s", kind: "battery", voltage: "5V" }, ...Array.from({ length: count }, (_, i) => ({ id: `r${i}`, kind: "resistor", value: "1000Ω" }))];
  const wires = [{ from: "s.POS", to: "r0.A" }, ...Array.from({ length: count - 1 }, (_, i) => ({ from: `r${i}.B`, to: `r${i + 1}.A` })), { from: `r${count - 1}.B`, to: "s.NEG" }];
  test(`stock-large-series:${count}`, "stock", { title: "Large connected series circuit", boards, wires }, (diagram, sim) => {
    close(sim.totalCurrentMa, 5 / (count * 1000) * 1000, 0.051, "series current (public API rounds to 0.1mA)");
    const trace = core.traceElectricalNet(diagram, "r0.A"); assert.ok(trace.pinRefs.has(`r${count - 1}.B`)); stats.traceChecks++;
    assert.equal(sim.shortCircuit, false);
  });
}

for (let variant = 0; variant < 12; variant++) {
  const count = variant === 11 ? 48 : 5 + variant, loads = [], closed = {}, boards = [{ id: "s", kind: "example-topology-source" }], wires = [];
  for (let i = 0; i < count; i++) {
    closed[`b${i}`] = variant % 3 === 0 || i % 4 !== 2;
    boards.push({ id: `b${i}`, kind: "example-topology-bridge" });
    const upstream = i === 0 ? "s" : `b${Math.floor((i - 1) / 2)}`;
    for (const channel of ["A", "B"]) wires.push({ from: upstream === "s" ? `s.${channel}` : `${upstream}.${channel}_OUT`, to: `b${i}.${channel}_IN` });
    if (i % 2 === 0 || variant === 11) for (const channel of ["A", "B"]) {
      const id = `l${i}${channel}`, ma = 1 + i % 4; loads.push({ id, ma, channel });
      boards.push({ id, kind: "example-workflow-peripheral", props: { drawMa: ma } }); wires.push({ from: `b${i}.${channel}_OUT`, to: `${id}.VCC` }, { from: `${id}.GND`, to: "s.GND" });
    }
  }
  if (variant % 2) for (const channel of ["A", "B"]) wires.push({ from: `b${count - 1}.${channel}_OUT`, to: `b0.${channel}_IN` });
  test(`custom-dual-rail-tree-cycle:${variant}`, "custom", { title: "Custom branched dual-output network", boards, wires }, (diagram, sim, input) => {
    const oracle = new Map();
    for (const wire of wires) if (!wire.from.endsWith(".GND") && !wire.to.endsWith(".GND")) connect(oracle, wire.from, wire.to);
    for (let i = 0; i < count; i++) if (input.switchClosed[`b${i}`] !== false) for (const channel of ["A", "B"]) connect(oracle, `b${i}.${channel}_IN`, `b${i}.${channel}_OUT`);
    const budget = core.computePowerBudget(diagram, input);
    for (const channel of ["A", "B"]) {
      const reached = reachable(oracle, `s.${channel}`), expected = loads.filter(load => reached.has(`${load.id}.VCC`)).reduce((sum, load) => sum + load.ma, 0);
      const rail = budget.rails.find(rail => rail.sourceBoardId === "s" && rail.railId === `pin:${channel}`);
      assert.equal(rail?.loadTypicalMa ?? 0, expected, "independent topology oracle agrees with power budget");
      for (const load of loads.filter(load => load.channel === channel)) assert.equal(sim.boardStates[load.id]?.active ?? false, reached.has(`${load.id}.VCC`), `load ${load.id} activation`);
    }
    assert.equal(sim.shortCircuit, false);
    const traced = core.traceElectricalNet(diagram, "s.A"); assert.equal(traced.pinRefs.has("s.B"), false, "visual trace does not merge independent rails"); stats.traceChecks++;
  }, [{ ...on, switchClosed: closed }, { ...on, switchClosed: Object.fromEntries(Object.keys(closed).map(id => [id, true])) }]);
}

for (const count of [2, 3, 5]) {
  const boards = [...Array.from({ length: count }, (_, i) => ({ id: `s${i}`, kind: "example-source", props: { outputVoltageV: 5 } })), { id: "r", kind: "resistor", value: "10000Ω" }];
  const wires = [...Array.from({ length: count - 1 }, (_, i) => ({ from: `s${i}.POS`, to: `s${i + 1}.NEG` })), { from: `s${count - 1}.POS`, to: "r.A" }, { from: "r.B", to: "s0.NEG" }];
  test(`custom-floating-series:${count}`, "custom", { title: "Floating custom series supplies", boards, wires }, (diagram, sim) => {
    close(voltage(sim, "r.A", "r.B"), count * 5, 0.02, "series supply voltages add");
    assert.equal(sim.shortCircuit, false);
    assert.equal(core.runSafetyChecks(diagram).filter(issue => issue.ruleId === "direct-power-short").length, 0);
  });
}

for (const sourceKind of ["stock", "custom"]) {
  const supply = sourceKind === "stock" ? catalog("bench-psu", "s") : { id: "s", kind: "example-topology-source" };
  const boards = [supply, { id: "uno", template: "arduino/uno-r3" }, { id: "esp", template: "espressif/esp32-devkit-v1" },
    { id: "controller", template: "example/workflow-controller" }, { id: "bridge", kind: "example-topology-bridge" },
    ...Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, kind: "example-workflow-peripheral", props: { drawMa: 2 + i } })),
    { id: "pot", kind: "potentiometer", value: "10kΩ" }];
  const wires = [{ from: "s.USB", to: "uno.USB" }, { from: "s.USB", to: "esp.USB" }, { from: sourceKind === "stock" ? "s.V5" : "s.B", to: "bridge.B_IN" },
    { from: "bridge.B_OUT", to: "controller.VCC" }, { from: "controller.GND", to: "s.GND" },
    { from: "uno.5V", to: "pot.VCC" }, { from: "pot.GND", to: "uno.GND" }, { from: "pot.OUT", to: "uno.A0" }];
  for (let i = 0; i < 12; i++) wires.push({ from: "bridge.B_OUT", to: `p${i}.VCC` }, { from: `p${i}.GND`, to: "s.GND" }, { from: "controller.CS", to: `p${i}.CS` });
  test(`mixed-multicontroller-peripherals:${sourceKind}`, "custom", { title: "Mixed stock and custom workbench", boards, wires }, (_diagram, sim) => {
    assert.equal(sim.boardStates.uno?.active, true); assert.equal(sim.boardStates.esp?.active, true); assert.equal(sim.boardStates.controller?.active, true);
    for (let i = 0; i < 12; i++) assert.equal(sim.boardStates[`p${i}`]?.active, true);
    assert.equal(sim.shortCircuit, false);
  }, [on, { ...on, potPosition: { pot: 0.25 }, gpioDrive: { "controller.CS": "high", "uno.D13": "high" } }]);
}

const report = { scope: "Steady-state DC, topology, rendering, controls, and library persistence; no firmware/protocol emulation or physical hardware", stats, cases, failures };
if (args.length) { await fs.mkdir(path.dirname(path.resolve(args[1])), { recursive: true }); await fs.writeFile(args[1], JSON.stringify(report, null, 2) + "\n"); }
console.log(JSON.stringify(report, null, 2));
if (failures.length) process.exitCode = 1;
