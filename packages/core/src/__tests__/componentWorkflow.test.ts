import { beforeAll, describe, expect, it } from "vitest";
import * as core from "../index.js";
import { topologyExample } from "../parts/examples/topology.example.js";
import { workflowExample } from "../parts/examples/workflow.example.js";
import type { WiringSpecInput } from "../schema.js";

const spec: WiringSpecInput = { title: "Complete extension workflow", boards: [
  { id: "s", kind: "example-topology-source" }, { id: "controller", template: "example/workflow-controller" },
  { id: "b1", kind: "example-topology-bridge" }, { id: "b2", kind: "example-topology-bridge" },
  { id: "a", kind: "example-workflow-peripheral", name: "A" }, { id: "b", kind: "example-workflow-peripheral", name: "B" },
], wires: [
  { from: "s.A", to: "b1.A_IN" }, { from: "b1.A_OUT", to: "b2.A_IN" }, { from: "b2.A_OUT", to: "controller.VCC" },
  { from: "controller.VCC", to: "a.VCC" }, { from: "controller.VCC", to: "b.VCC" },
  { from: "s.GND", to: "controller.GND" }, { from: "controller.GND", to: "a.GND" }, { from: "controller.GND", to: "b.GND" },
  { from: "controller.CS", to: "b1.B_IN" }, { from: "b1.B_OUT", to: "b2.B_IN" }, { from: "b2.B_OUT", to: "a.CS" }, { from: "b2.B_OUT", to: "b.CS" },
] };

describe("whole component workflow through the public API", () => {
  beforeAll(() => { core.registerPartPackage(topologyExample); core.registerPartPackage(workflowExample); });

  it("discovers registered families, variants and boards without consumer registration", () => {
    expect(core.searchComponentTemplates("example workflow").map(item => item.templateId)).toEqual(expect.arrayContaining([
      "example/workflow-controller", "example-workflow-peripheral", "example-workflow-isolation",
    ]));
    expect(core.validatePartCatalog()).toEqual([]);
  });

  it("normalizes, lays out, renders, traces, simulates, checks safety and exports firmware from one circuit", () => {
    const diagram = core.normalizeWiringSpec(spec), computed = core.computeDiagram(diagram);
    expect(core.isPartController(diagram.boardMap.get("controller")!)).toBe(true);
    const board = computed.boards.find(board => board.board.id === "controller")!;
    const pins = board.pins.filter(pin => pin.pin.side === "right");
    expect(pins[1]!.y - pins[0]!.y).toBe(48);
    for (const theme of ["light", "dark"] as const) {
      const svg = core.renderDiagramSvg(computed, { theme });
      expect(svg).toContain('data-board-id="controller"');
      expect(svg).not.toMatch(/NaN|Infinity/);
    }
    const trace = core.traceElectricalNet(diagram, "controller.CS");
    expect(trace.pinRefs.has("a.CS")).toBe(true);
    expect(trace.pinRefs.has("b.CS")).toBe(true);
    expect(trace.pinRefs.has("s.A")).toBe(false);
    const sim = core.simulateDiagram(diagram);
    expect(sim.boardStates.controller?.active).toBe(true);
    expect(sim.boardStates.a?.currentMa).toBeGreaterThan(15);
    expect(sim.totalCurrentMa).toBeGreaterThan(40);
    expect(core.computePowerBudget(diagram).rails).toContainEqual(expect.objectContaining({ sourceBoardId: "s", loadTypicalMa: 50, overloadedTypical: false }));
    const issues = core.runSafetyChecks(diagram);
    expect(issues.filter(issue => issue.ruleId === "spi-cs-conflict")).toHaveLength(1);
    expect(issues.filter(issue => issue.ruleId === "missing-common-ground")).toHaveLength(0);
    const firmware = core.extractFirmwarePinMap(diagram);
    expect(firmware.map(entry => entry.targetName).sort()).toEqual(["A", "B"]);
    expect(firmware.every(entry => entry.pinCode === "42" && entry.circuitPyPin === "board.IO42")).toBe(true);
    for (const language of ["arduino", "micropython", "circuitpython"] as const) expect(core.generateFirmwarePinMap(diagram, language).entries).toHaveLength(2);
  });

  it("handles generic source terminals, signed voltages and per-input load ratings", () => {
    core.registerPartPackage({ components: [
      { kind: "workflow-generic-source", label: "Generic terminal source", defaultPins: { left: [{ id: "RETURN", role: "gnd" }], right: [{ id: "OUTPUT", role: "other" }] },
        power: { sources: () => [{ pinId: "OUTPUT", voltageV: -5, maxCurrentMa: 100 }] }, simulation: { connections: () => [["OUTPUT", "RETURN"]], stamp: ({ source }) => source("OUTPUT", "RETURN", -5) } },
      { kind: "workflow-dual-input", label: "Dual supply load", defaultPins: { left: [{ id: "LOGIC", role: "power_vcc", voltage: "5V" }, { id: "NEGATIVE", role: "power_vcc", voltage: "-5V" }] },
        power: { loads: () => [{ pinId: "LOGIC", typicalMa: 10, peakMa: 20 }, { pinId: "NEGATIVE", typicalMa: 200, peakMa: 250 }] } },
    ] });
    const partSpec = { title: "Independent input rails", boards: [{ id: "s", kind: "example-topology-source" }, { id: "negative", kind: "workflow-generic-source" }, { id: "load", kind: "workflow-dual-input" }],
      wires: [{ from: "s.A", to: "load.LOGIC" }, { from: "negative.OUTPUT", to: "load.NEGATIVE" }] };
    const diagram = core.normalizeWiringSpec(partSpec);
    const budget = core.computePowerBudget(diagram);
    expect(budget.totalTypicalMa).toBe(210);
    expect(budget.rails).toContainEqual(expect.objectContaining({ sourceBoardId: "s", loadTypicalMa: 10, loadPeakMa: 20, overloadedTypical: false }));
    expect(budget.rails).toContainEqual(expect.objectContaining({ sourceBoardId: "negative", loadTypicalMa: 200, loadPeakMa: 250, overloadedTypical: true }));
    expect(core.runSafetyChecks(diagram).filter(issue => issue.ruleId === "psu-port-voltage")).toEqual([]);
    expect(core.parseVoltageRange("-12V to -5V")).toMatchObject({ min: -12, max: -5 });
    expect(core.evaluateProposedWire(diagram, "negative.OUTPUT", "negative.RETURN")).toMatchObject({ status: "block", ruleId: "direct-power-short" });
    const shorted = core.normalizeWiringSpec({ ...partSpec, wires: [...partSpec.wires, { from: "negative.OUTPUT", to: "negative.RETURN" }] });
    expect(core.runSafetyChecks(shorted).some(issue => issue.ruleId === "direct-power-short")).toBe(true);
  });

  it("applies property edits, resets and save/reload without losing identity or connections", () => {
    const changed = core.updateBoardInSpec(spec, "a", { props: { drawMa: 600 } });
    const diagram = core.normalizeWiringSpec(changed);
    expect(diagram.boardMap.get("a")?.value).toBe("600mA");
    expect(core.computePowerBudget(diagram).rails).toContainEqual(expect.objectContaining({ loadTypicalMa: 630, overloadedTypical: true }));
    const reopened = core.normalizeWiringSpec(JSON.parse(JSON.stringify({ ...changed,
      boards: diagram.boards.map(board => ({ id: board.id, ...core.boardToLibrarySpec(board) })),
    })));
    expect([...reopened.pinMap.keys()]).toEqual([...diagram.pinMap.keys()]);
    expect(reopened.wires.map(wire => [wire.fromRef, wire.toRef])).toEqual(diagram.wires.map(wire => [wire.fromRef, wire.toRef]));
    expect(core.resolveComponentProps(reopened.boardMap.get("a")!).drawMa).toBe(600);
    expect(core.extractFirmwarePinMap(reopened)).toEqual(core.extractFirmwarePinMap(diagram));
    const reset = core.updateBoardInSpec(changed, "a", core.getDefaultComponentSettings(diagram.boardMap.get("a")!));
    expect(core.resolveComponentProps(core.normalizeWiringSpec(reset).boardMap.get("a")!).drawMa).toBe(20);
    expect(reset.wires).toEqual(changed.wires);
  });
});
