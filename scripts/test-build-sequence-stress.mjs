/** Guided Build grouping invariants, independent of rendering and simulation.
 * Run after the isolated candidate's core build: node scripts/test-build-sequence-stress.mjs [--output report.json]
 * Transpiles only buildSequence.ts in memory; writes no generated source or user data.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import ts from "typescript";
import * as core from "../packages/core/dist/index.js";

const args = process.argv.slice(2);
assert.ok(args.length === 0 || args.length === 2 && args[0] === "--output", "Usage: [--output report.json]");
const source = await fs.readFile(new URL("../packages/ui/src/state/buildSequence.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  .replace(/(["'])@jumperbench\/core\1/g, JSON.stringify(import.meta.resolve("@jumperbench/core")));
const { groupBuildWires, getBuildGroupProgress } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);
assert.equal(typeof getBuildGroupProgress, "function", "Candidate must expose its connection-based progress helper");
core.registerPartPackage({ components: [
  { kind: "build-stress-inline", label: "Inline custom part", frameless: true,
    defaultPins: { left: [{ id: "IN", role: "other" }], right: [{ id: "OUT", role: "other" }] } },
  { kind: "build-stress-controller", label: "Two-pin custom controller", frameless: true, controller: true,
    defaultPins: { left: [{ id: "GND", role: "gnd" }], right: [{ id: "IO", role: "gpio" }] } },
  { kind: "build-stress-source", label: "Two-pin custom source", frameless: true,
    defaultPins: { left: [{ id: "NEG", role: "gnd" }], right: [{ id: "POS", role: "power_vcc" }] },
    power: { sources: () => [{ pinId: "POS", voltageV: 5, maxCurrentMa: 500 }] } },
  { kind: "build-stress-zero-source", label: "Declared zero-volt custom source", frameless: true,
    defaultPins: { left: [{ id: "NEG", role: "gnd" }], right: [{ id: "POS", role: "power_vcc" }] },
    power: { sources: () => [{ pinId: "POS", voltageV: 0, maxCurrentMa: 500, enabled: false }] } },
  { kind: "build-stress-muted-source", label: "Declared source with no currently active outputs", frameless: true,
    defaultPins: { left: [{ id: "NEG", role: "gnd" }], right: [{ id: "POS", role: "power_vcc" }] },
    power: { sources: () => [] } },
] });
const stats = { cases: 0, physicalWiresChecked: 0, groupsChecked: 0, progressChecks: 0, groupsWithEarlierConnections: 0, maxBoards: 0, maxWires: 0 };
const failures = [], cases = [];
const ids = wires => wires.map(wire => wire.wire.id);
function anchor(id, kind = "module", count = 12) {
  return { id, name: id, kind, pins: { left: Array.from({ length: count }, (_, i) => ({ id: `P${i}`, role: "gpio" })) } };
}
function check(label, spec, extra = () => {}) {
  stats.cases++; stats.maxBoards = Math.max(stats.maxBoards, spec.boards.length); stats.maxWires = Math.max(stats.maxWires, spec.wires.length);
  try {
    const computed = core.computeDiagram(core.normalizeWiringSpec(spec));
    const groups = groupBuildWires(computed), again = groupBuildWires(computed);
    assert.deepEqual(groups.map(g => ({ anchor: g.board.id, members: g.members.map(b => b.id), tasks: ids(g.wires), connections: ids(g.connections) })),
      again.map(g => ({ anchor: g.board.id, members: g.members.map(b => b.id), tasks: ids(g.wires), connections: ids(g.connections) })), "grouping is deterministic");
    assert.deepEqual([...ids(groups.flatMap(group => group.wires))].sort(), [...ids(computed.wires)].sort(), "each physical wire is assigned exactly once");
    assert.equal(new Set(ids(groups.flatMap(group => group.wires))).size, computed.wires.length, "task IDs are unique");
    const owners = new Map(), assigned = new Set(), position = new Map(computed.wires.map((wire, index) => [wire.wire.id, index]));
    for (const group of groups) {
      assert.ok(group.wires.length > 0);
      const members = new Set(group.members.map(board => board.id));
      assert.ok(members.has(group.board.id), "group anchor is a member");
      for (const member of members) { assert.ok(computed.diagram.boardMap.has(member)); assert.ok(!owners.has(member), "member belongs to at most one returned group"); owners.set(member, group.board.id); }
      const incident = computed.wires.filter(routed => members.has(routed.wire.fromBoardId) || members.has(routed.wire.toBoardId));
      assert.deepEqual(ids(group.connections), ids(incident), "counter includes every member connection, exactly once, in authored order");
      const remaining = incident.filter(routed => !assigned.has(routed.wire.id));
      assert.deepEqual(ids(group.wires), ids(remaining), "one group finishes all its remaining member connections");
      const firstUnassigned = computed.wires.find(routed => !assigned.has(routed.wire.id));
      assert.ok(group.wires.includes(firstUnassigned), "next group owns the first unassigned authored connection");
      assert.ok(group.wires.every((wire, i) => i === 0 || position.get(group.wires[i - 1].wire.id) < position.get(wire.wire.id)), "task order preserves wire order");
      if (incident.some(routed => assigned.has(routed.wire.id))) stats.groupsWithEarlierConnections++;
      const masks = [new Set(), new Set(computed.wires.filter((_wire, i) => i % 2 === 0).map(wire => wire.wire.stableKey)),
        new Set(computed.wires.filter(wire => assigned.has(wire.wire.id)).map(wire => wire.wire.stableKey)), new Set(computed.wires.map(wire => wire.wire.stableKey))];
      for (const mask of masks) {
        const actual = getBuildGroupProgress(group, mask), expected = incident.filter(wire => mask.has(wire.wire.stableKey)).length;
        assert.equal(actual.total, incident.length, "progress total counts connections, not just assigned tasks");
        assert.equal(actual.completed, expected, "progress includes completed earlier-group connections"); stats.progressChecks++;
        assert.equal(actual.complete, expected === incident.length, "completion flag follows every incident connection");
      }
      for (const wire of group.wires) assigned.add(wire.wire.id);
      stats.groupsChecked++;
    }
    assert.equal(assigned.size, computed.wires.length); stats.physicalWiresChecked += computed.wires.length;
    extra(groups, computed);
    cases.push({ label, boards: spec.boards.length, wires: computed.wires.length, groups: groups.length, passed: true });
  } catch (error) { failures.push({ label, message: error.message }); cases.push({ label, passed: false }); }
}

check("empty circuit", { title: "Empty", boards: [], wires: [] });
check("unconnected boards", { title: "No tasks", boards: [anchor("mcu", "mcu"), anchor("sensor")], wires: [] });
check("same-board physical jumpers", { title: "Self jumpers", boards: [anchor("a")], wires: [{ from: "a.P0", to: "a.P1" }, { from: "a.P2", to: "a.P3" }] });
check("shared inter-board connections retain both board counters", { title: "Earlier connections", boards: [anchor("a"), anchor("b"), anchor("c"), anchor("d")], wires: [
  { from: "a.P0", to: "b.P0" }, { from: "b.P1", to: "c.P0" }, { from: "a.P1", to: "c.P1" }, { from: "b.P2", to: "d.P0" }, { from: "c.P2", to: "d.P1" },
] });
for (const kind of ["mcu", "module"]) check(`authored first connection wins over board order:${kind}`, { title: "Authored order", boards: [anchor("early"), anchor("hub", kind), anchor("first")], wires: [
  { from: "hub.P0", to: "first.P0" }, { from: "hub.P1", to: "early.P0" }, { from: "hub.P2", to: "first.P1" }, { from: "hub.P3", to: "early.P1" },
] }, groups => assert.equal(groups[0].board.id, "first"));
check("controller may legitimately be the first local task", { title: "Controller first", boards: [anchor("a"), anchor("b"), anchor("controller", "mcu")], wires: [
  { from: "controller.P0", to: "a.P0" }, { from: "a.P1", to: "b.P0" }, { from: "a.P2", to: "b.P1" }, { from: "a.P3", to: "b.P2" }, { from: "controller.P1", to: "b.P3" },
] }, groups => assert.equal(groups[0].board.id, "controller", "no blanket controller-last rule"));
check("source may legitimately be the first local task", { title: "Source first", boards: [anchor("device"), { id: "controller", kind: "build-stress-controller" }, { id: "s", kind: "build-stress-source" }], wires: [
  { from: "s.POS", to: "controller.IO" }, { from: "controller.IO", to: "device.P0" }, { from: "controller.GND", to: "device.P1" },
] }, groups => assert.equal(groups[0].board.id, "s", "no blanket source-last rule"));

for (const count of [1, 2, 5, 12, 24]) for (const reverseBoards of [false, true]) {
  const boards = [anchor("hub", "mcu", count * 4 + 4)], wires = [], branches = [];
  for (let i = 0; i < count; i++) {
    const id = `board${i}`, resistor = `r${i}`, led = `led${i}`, inline = `inline${i}`;
    boards.push(anchor(id), { id: resistor, kind: "resistor" }, { id: led, kind: "led" }, { id: inline, kind: "build-stress-inline" });
    branches.push([id, resistor, led, inline]);
    wires.push({ from: `hub.P${i * 4}`, to: `${id}.P0` }, { from: `${id}.P1`, to: `${resistor}.A` }, { from: `${resistor}.B`, to: `${led}.A` }, { from: `${led}.K`, to: `${inline}.IN` }, { from: `${inline}.OUT`, to: `hub.P${i * 4 + 1}` }, { from: `hub.P${i * 4 + 2}`, to: `${id}.P2` });
  }
  const interleaved = Array.from({ length: 6 }, (_, pin) => Array.from({ length: count }, (_, board) => wires[board * 6 + pin])).flat();
  if (reverseBoards) boards.reverse();
  check(`inline branch attachment:${count}:${reverseBoards}`, { title: "Attached small parts", boards, wires: interleaved }, groups => {
    for (const branch of branches) {
      const containing = groups.find(group => group.members.some(member => member.id === branch[1]));
      assert.ok(containing, "inline branch has one owning group");
      for (const member of branch.slice(1)) assert.ok(containing.members.some(board => board.id === member), "whole connected inline branch stays together");
      if (count > 1) assert.equal(containing.board.id, branch[0], "local device beats the shared high-degree hub");
    }
    assert.ok(groups.length <= count + 1, "inline parts do not inflate the task group count");
  });
}

check("passive-only disconnected islands and closed cycles", { title: "Passive islands", boards: Array.from({ length: 8 }, (_, i) => ({ id: `r${i}`, kind: "resistor" })), wires: [
  ...Array.from({ length: 3 }, (_, i) => ({ from: `r${i}.B`, to: `r${(i + 1) % 3}.A` })),
  ...Array.from({ length: 3 }, (_, i) => ({ from: `r${i + 4}.B`, to: `r${4 + (i + 1) % 3}.A` })),
] }, groups => assert.equal(groups.length, 2));

for (const sourceKind of ["battery", "build-stress-source", "build-stress-zero-source", "build-stress-muted-source"]) check(`small sources and custom controllers remain anchors:${sourceKind}`, { title: "Anchor policies", boards: [
  { id: "s", kind: sourceKind }, { id: "controller", kind: "build-stress-controller" }, { id: "r", kind: "resistor" },
], wires: [{ from: "s.POS", to: "r.A" }, { from: "r.B", to: "controller.IO" }, { from: "controller.GND", to: "s.NEG" }] }, groups => {
  for (const group of groups) for (const id of ["s", "controller"]) if (group.members.some(member => member.id === id)) assert.equal(group.board.id, id, "controller/source is not swallowed by an attached-part group");
});

let seed = 840221;
const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
for (let variant = 0; variant < 48; variant++) {
  const count = 3 + variant % 10, boards = Array.from({ length: count }, (_, i) => anchor(`b${i}`, i % 3 === 0 ? "mcu" : "module")), wires = [];
  for (let i = 0; i < count * 3; i++) {
    const from = Math.floor(random() * count), to = Math.floor(random() * count);
    wires.push({ id: `w${i}`, from: `b${from}.P${i % 6}`, to: `b${to}.P${6 + i % 6}` });
  }
  check(`seeded self/parallel/interboard topology:${variant}`, { title: "Seeded graph", boards, wires });
}

const report = { scope: "Guided Build task uniqueness, inline-branch membership, authored sequencing, incident-connection counters and deterministic graph coverage", stats, cases, failures };
if (args.length) { await fs.mkdir(path.dirname(path.resolve(args[1])), { recursive: true }); await fs.writeFile(args[1], JSON.stringify(report, null, 2) + "\n"); }
console.log(JSON.stringify(report, null, 2));
if (failures.length) process.exitCode = 1;
