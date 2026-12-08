/** Run after npm run build. Uses isolated in-process registration and no user data or hardware. */
import assert from "node:assert/strict";
import * as core from "../packages/core/dist/index.js";
import { topologyExample } from "../packages/core/dist/parts/examples/topology.example.js";
import { workflowExample } from "../packages/core/dist/parts/examples/workflow.example.js";
import { componentExample } from "../packages/core/dist/parts/examples/component.example.js";
import { moduleExample } from "../packages/core/dist/parts/examples/module.example.js";
import { boardExample } from "../packages/core/dist/parts/examples/board.example.js";
import { sourceExample } from "../packages/core/dist/parts/examples/source.example.js";
import { variantExample } from "../packages/core/dist/parts/examples/variant.example.js";

for (const part of [topologyExample, workflowExample, componentExample, moduleExample, boardExample, sourceExample, variantExample]) core.registerPartPackage(part);
const stats = { catalogCases: 0, graphCases: 0, renders: 0, simulationRuns: 0, resets: 0, roundTrips: 0 };
const failures = [];
function check(label, run) { try { run(); } catch (error) { failures.push({ label, message: error.message }); } }
function finite(simulation) {
  assert.ok(Number.isFinite(simulation.totalCurrentMa));
  assert.ok(Object.values(simulation.pinVoltages).every(value => value === null || Number.isFinite(value)));
  assert.ok(Object.values(simulation.wireStates).every(value => Number.isFinite(value.currentMa)));
}
function render(diagram) {
  const computed = core.computeDiagram(diagram);
  for (const theme of ["light", "dark"]) {
    assert.doesNotMatch(core.renderDiagramSvg(computed, { theme }), /NaN|Infinity/);
    stats.renders++;
  }
}
function reopen(spec, diagram) {
  stats.roundTrips++;
  return core.normalizeWiringSpec(JSON.parse(JSON.stringify({ ...spec, boards: diagram.boards.map(board => ({ id: board.id, ...core.boardToLibrarySpec(board) })) })));
}

for (const template of core.getAllComponentTemplates()) check(`catalog:${template.templateId}`, () => {
  stats.catalogCases++;
  const spec = { title: template.templateId, boards: [{ ...template.spec, id: "part", catalogId: template.templateId }], wires: [] };
  const diagram = core.normalizeWiringSpec(spec);
  render(diagram);
  for (const input of [core.DEFAULT_SIMULATION_INPUT, { ...core.DEFAULT_SIMULATION_INPUT, powered: false },
    { ...core.DEFAULT_SIMULATION_INPUT, switchClosed: { part: true }, potPosition: { part: 0 } },
    { ...core.DEFAULT_SIMULATION_INPUT, switchClosed: { part: false }, potPosition: { part: 1 } }]) {
    const first = core.simulateDiagram(diagram, input), second = core.simulateDiagram(diagram, input);
    finite(first); assert.deepEqual(second, first); stats.simulationRuns += 2;
  }
  const saved = reopen(spec, diagram);
  assert.deepEqual([...saved.pinMap.keys()], [...diagram.pinMap.keys()]);
  const defaults = core.resolveComponentProps(diagram.boards[0]);
  assert.deepEqual(core.resolveComponentProps(saved.boards[0]), defaults);
  const reset = core.normalizeWiringSpec(core.updateBoardInSpec(spec, "part", core.getDefaultComponentSettings(diagram.boards[0])));
  assert.deepEqual(core.resolveComponentProps(reset.boards[0]), defaults); stats.resets++;
});

let seed = 20261208;
const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
function connect(graph, a, b) { graph.set(a, [...(graph.get(a) ?? []), b]); graph.set(b, [...(graph.get(b) ?? []), a]); }
function reachable(graph, start) {
  const seen = new Set([start]), queue = [start];
  for (let i = 0; i < queue.length; i++) for (const next of graph.get(queue[i]) ?? []) if (!seen.has(next)) { seen.add(next); queue.push(next); }
  return seen;
}
for (let count = 1; count <= 12; count++) for (let variant = 0; variant < 6; variant++) check(`graph:${count}:${variant}`, () => {
  stats.graphCases++;
  const boards = [{ id: "s", kind: "example-topology-source" }, ...Array.from({ length: count }, (_, i) => ({ id: `b${i}`, kind: "example-topology-bridge" }))];
  const wires = [{ from: "s.A", to: "b0.A_IN" }, { from: "s.B", to: "b0.B_IN" }], closed = {}, loads = [];
  for (let i = 0; i < count; i++) {
    closed[`b${i}`] = variant < 2 || random() > 0.3;
    if (i < count - 1) for (const channel of ["A", "B"]) wires.push({ from: `b${i}.${channel}_OUT`, to: `b${i + 1}.${channel}_IN` });
  }
  if (variant % 2 === 1 && count > 1) for (const channel of ["A", "B"]) wires.push({ from: `b${count - 1}.${channel}_OUT`, to: `b0.${channel}_IN` });
  for (let i = 0; i < Math.min(8, count + 2); i++) {
    const id = `l${i}`, channel = i % 2 === 0 ? "A" : "B", ma = 1 + Math.floor(random() * 199), location = Math.floor(random() * count);
    boards.push({ id, kind: "example-workflow-peripheral", props: { drawMa: ma } }); loads.push({ id, ma });
    wires.push({ from: `b${location}.${channel}_OUT`, to: `${id}.VCC` }, { from: `${id}.GND`, to: "s.GND" });
  }
  const spec = { title: "Seeded topology stress", boards, wires }, diagram = core.normalizeWiringSpec(spec), input = { ...core.DEFAULT_SIMULATION_INPUT, switchClosed: closed };
  const oracle = new Map();
  for (const wire of wires) if (!wire.from.endsWith(".GND") && !wire.to.endsWith(".GND")) connect(oracle, wire.from, wire.to);
  for (let i = 0; i < count; i++) if (closed[`b${i}`]) for (const channel of ["A", "B"]) connect(oracle, `b${i}.${channel}_IN`, `b${i}.${channel}_OUT`);
  const budget = core.computePowerBudget(diagram, input);
  for (const [channel, limit] of [["A", 100], ["B", 1000]]) {
    const refs = reachable(oracle, `s.${channel}`), expected = loads.filter(load => refs.has(`${load.id}.VCC`)).reduce((sum, load) => sum + load.ma, 0);
    const rail = budget.rails.find(value => value.sourceBoardId === "s" && value.railId === `pin:${channel}`);
    assert.equal(rail?.loadTypicalMa ?? 0, expected);
    if (rail) assert.equal(rail.overloadedTypical, expected > limit);
  }
  for (const controls of [input, { ...input, powered: false }]) { finite(core.simulateDiagram(diagram, controls)); stats.simulationRuns++; }
  render(diagram); assert.deepEqual(core.computePowerBudget(reopen(spec, diagram), input), budget);
});
assert.deepEqual(core.validatePartCatalog(), []);
console.log(JSON.stringify({ stats, failures }, null, 2));
if (failures.length) process.exitCode = 1;
