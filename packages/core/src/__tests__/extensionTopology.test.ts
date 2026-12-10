import { beforeAll, describe, expect, it } from "vitest";
import {
  computePowerBudget, DEFAULT_SIMULATION_INPUT, extractFirmwarePinMap, getPartPowerConnections,
  normalizeWiringSpec, registerPartPackage, simulateDiagram, validatePartCatalog, isMcuUsbPowered,
  getPartFirmwareConnections, resolvePartPowerSource, getComponentDefinition, registerComponent, layoutBoards,
} from "../index.js";
import { topologyExample } from "../parts/examples/topology.example.js";
import { moduleExample } from "../parts/examples/module.example.js";
import type { BoardSpec, WiringSpecInput } from "../schema.js";

const input = { ...DEFAULT_SIMULATION_INPUT, requireExplicitPowerSource: true };
const source = { id: "source", kind: "example-topology-source" };
const bridge = { id: "bridge", kind: "example-topology-bridge" };
const load = (id: string, ma: number): BoardSpec => ({ id, kind: "topology-test-load", props: { ma } });
const circuit = (boards: WiringSpecInput["boards"], wires: WiringSpecInput["wires"]) => normalizeWiringSpec({ title: "Extension topology", boards, wires });

describe("declarative power and firmware topology", () => {
  beforeAll(() => {
    registerPartPackage(topologyExample);
    registerPartPackage({ components: [{ kind: "topology-test-load", label: "Rated load", defaultPins: { left: [{ id: "VCC", role: "power_vcc" }, { id: "GND", role: "gnd" }] },
      power: { draw: board => ({ typicalMa: Number(board.props?.ma ?? 0), peakMa: Number(board.props?.ma ?? 0) }) },
      simulation: { connections: () => [["VCC", "GND"]], stamp: ({ resistor, numberProp }) => resistor("VCC", "GND", 5000 / numberProp("ma", 1)) } }] });
  });

  it.each([["USB", "USB", 5], ["BARREL", "DC_IN", 9]])("powers an MCU from a new %s source", (out, port, volts) => {
    const diagram = circuit([source, { id: "mcu", template: "arduino/uno-r3" }], [{ id: "cable", from: `source.${out}`, to: `mcu.${port}` }]);
    const sim = simulateDiagram(diagram, input);
    expect(sim.boardStates.mcu?.active).toBe(true);
    const a=sim.pinVoltages[`source.${out}`]!,b=sim.pinVoltages[`mcu.${port}`]!;
    expect(sim.wireStates.cable?.voltageV).toBeCloseTo((a+b)/2,2);
    expect(sim.wireStates.cable!.voltageV!).toBeLessThan(volts);
    expect(sim.wireStates.cable!.voltageV!).toBeGreaterThan(volts-.1);
    expect(computePowerBudget(diagram, input).activeSources.some(s => s.kind === "usb")).toBe(false);
    const accounting=computePowerBudget(diagram,input).accounting!;
    // Own consumption is attached to the UNO's actual5V rail. A barrel input
    // supplies it through the rectifier/LDO rather than duplicating the load.
    expect(accounting.loads.filter(load=>load.boardId==="mcu"&&load.modelType==="constant-current")).toHaveLength(1);
    expect(accounting.loads).toContainEqual(expect.objectContaining({boardId:"mcu",pinId:"5V",returnPinId:"GND",status:"connected",typicalMa:45}));
    expect(accounting.sources.find(source=>source.primary&&source.boardId==="source"&&source.pinId===out)!.typicalMa).toBeCloseTo(45,5);
  });

  it("attributes bundled cable current to a custom source without counting it twice", () => {
    const diagram = circuit([source, { id: "mcu", template: "arduino/uno-r3" }, load("load", 100)], [
      { id: "cable", from: "source.USB", to: "mcu.USB" }, { from: "mcu.5V", to: "load.VCC" }, { from: "load.GND", to: "mcu.GND" },
    ]);
    const sim = simulateDiagram(diagram, input);
    expect(sim.wireStates.cable!.currentMa).toBeGreaterThan(100);
    expect(sim.boardStates.source!.currentMa).toBeCloseTo(sim.wireStates.cable!.currentMa, 1);
    expect(sim.totalCurrentMa).toBeCloseTo(sim.wireStates.cable!.currentMa, 1);
    const definition = getComponentDefinition("example-topology-source")!;
    registerComponent({ ...definition, simulation: { ...definition.simulation!, readout: ({ board, sourceCurrentMa }) => ({
      boardId: board.id, status: "powered", active: true, currentMa: sourceCurrentMa("USB"),
    }) } }, { replace: true });
    expect(simulateDiagram(diagram, input).boardStates.source!.currentMa).toBeCloseTo(sim.totalCurrentMa, 1);
    registerComponent(definition, { replace: true });
  });

  it("keeps disabled custom sources off, including automatic USB mode", () => {
    const diagram = circuit([{ ...source, props: { enabled: false } }, { id: "mcu", template: "arduino/uno-r3" }], [{ from: "source.USB", to: "mcu.USB" }]);
    expect(simulateDiagram(diagram).boardStates.mcu?.active).toBe(false);
    expect(computePowerBudget(diagram).activeSources).toEqual([]);
  });

  it("does not add invisible USB in parallel with a custom source on VIN", () => {
    const diagram = circuit([source, { id: "mcu", template: "arduino/uno-r3" }], [{ from: "source.BARREL", to: "mcu.VIN" }, { from: "source.GND", to: "mcu.GND" }]);
    expect(isMcuUsbPowered(diagram, diagram.boardMap.get("mcu")!, DEFAULT_SIMULATION_INPUT)).toBe(false);
    expect(simulateDiagram(diagram).boardStates.mcu?.active).toBe(true);
    expect(computePowerBudget(diagram).activeSources.some(s => s.kind === "usb")).toBe(false);
  });

  it("tracks independent same-label outputs through a new bridge without merging channels", () => {
    const diagram = circuit([source, bridge, load("small", 50), load("big", 600)], [
      { from: "source.A", to: "bridge.A_IN" }, { from: "source.B", to: "bridge.B_IN" },
      { from: "bridge.A_OUT", to: "small.VCC" }, { from: "bridge.B_OUT", to: "big.VCC" },
      { from: "small.GND", to: "source.GND" }, { from: "big.GND", to: "source.GND" },
    ]);
    const rails = computePowerBudget(diagram).rails.filter(r => r.sourceBoardId === "source");
    expect(rails).toHaveLength(2);
    expect(rails).toContainEqual(expect.objectContaining({ railId: "pin:A", railLabel: "5V", limitMa: 100, loadTypicalMa: 50, overloadedTypical: false }));
    expect(rails).toContainEqual(expect.objectContaining({ railId: "pin:B", railLabel: "5V", limitMa: 1000, loadTypicalMa: 600, overloadedTypical: false }));
    expect(computePowerBudget(diagram, { switchClosed: { bridge: false } }).rails).toEqual([]);
  });

  it("retains overload detection through new conductive components", () => {
    const diagram = circuit([source, bridge, load("load", 600)], [{ from: "source.A", to: "bridge.A_IN" }, { from: "bridge.A_OUT", to: "load.VCC" }, { from: "load.GND", to: "source.GND" }]);
    expect(simulateDiagram(diagram).totalCurrentMa).toBeGreaterThan(500);
    expect(computePowerBudget(diagram).rails).toContainEqual(expect.objectContaining({ limitMa: 100, loadTypicalMa: 600, overloadedTypical: true }));
  });

  it("groups explicitly shared output terminals by rail ID", () => {
    registerPartPackage({ components: [{ kind: "topology-common-source", label: "Shared outputs", defaultPins: { left: [{ id: "A", role: "power_vcc" }, { id: "B", role: "power_vcc" }] },
      power: { sources: () => ["A", "B"].map(pinId => ({ pinId, railId: "common", voltageV: 5, maxCurrentMa: 500, label: pinId })) } }] });
    const diagram = circuit([{ id: "s", kind: "topology-common-source" }, load("a", 100), load("b", 200)], [{ from: "s.A", to: "a.VCC" }, { from: "s.B", to: "b.VCC" }]);
    expect(computePowerBudget(diagram).rails).toEqual([expect.objectContaining({ railId: "rail:common", loadTypicalMa: 300, limitMa: 500 })]);
  });

  it("uses the starter family's firmware channels without consumer changes", () => {
    const diagram = circuit([{ id: "mcu", template: "arduino/uno-r3" }, bridge, { id: "right", kind: "led" }, { id: "wrong", kind: "led" }], [
      { from: "mcu.D2", to: "bridge.A_IN" }, { from: "bridge.B_OUT", to: "wrong.A" }, { from: "bridge.A_OUT", to: "right.A" },
    ]);
    expect(extractFirmwarePinMap(diagram).map(entry => entry.targetName)).toEqual(["right"]);
  });

  it("resolves board-specific firmware paths across channels, chains and branches", () => {
    registerPartPackage({ boards: [{ ...moduleExample.boards![0]!, id: "topology/bridge", spec: { name: "Dual filter", kind: "module",
      pins: { left: ["A_IN", "B_IN"], right: ["A_OUT", "B_OUT"] } },
      definition: { firmwarePassThrough: () => [["A_IN", "A_OUT"], ["B_IN", "B_OUT"]], measure: () => ({ width: 300, height: 200 }) } }] });
    const diagram = circuit([{ id: "mcu", template: "arduino/uno-r3" }, { id: "bridge", template: "topology/bridge" },
      { id: "r1", kind: "resistor" }, { id: "r2", kind: "resistor" }, { id: "right", kind: "led", name: "A target" }, { id: "branch", kind: "led", name: "A branch" }, { id: "wrong", kind: "led", name: "B target" }], [
      { from: "mcu.D2", to: "bridge.A_IN" }, { from: "bridge.B_OUT", to: "wrong.A" },
      { from: "bridge.A_OUT", to: "r1.A" }, { from: "r1.B", to: "r2.A" }, { from: "r2.B", to: "right.A" },
      { from: "bridge.A_OUT", to: "branch.A" }, { from: "r2.B", to: "r1.A" },
    ]);
    const names = extractFirmwarePinMap(diagram).map(entry => entry.targetName).sort();
    expect(names).toEqual(["A branch", "A target"]);
    expect(getPartFirmwareConnections(diagram.boardMap.get("bridge")!)).toEqual([["A_IN", "A_OUT"], ["B_IN", "B_OUT"]]);
  });

  it("honors explicit model overrides of built-in power rails", () => {
    registerPartPackage({ boards: [{ ...moduleExample.boards![0]!, id: "topology/split-rail", spec: { kind: "rail", pins: { left: [{ id: "A", role: "power_vcc" }, { id: "B", role: "power_vcc" }] } },
      simulation: { connections: () => [], stamp: () => {} } }] });
    const diagram = circuit([{ id: "r", template: "topology/split-rail" }], []);
    expect(getPartPowerConnections(diagram.boards[0]!, DEFAULT_SIMULATION_INPUT)).toEqual([]);
  });

  it("conducts bundled power into an explicit receiver model using its declared return", () => {
    registerPartPackage({ components: [{ kind: "topology-usb-load", label: "Isolated USB load",
      defaultPins: { left: [{ id: "UNRELATED", role: "gnd" }, { id: "RETURN", role: "gnd" }, { id: "PORT", role: "usb_power", voltage: "5V" }] },
      power: { returnPin: () => "RETURN" },
      simulation: { connections: () => [["PORT", "RETURN"]], stamp: ({ resistor }) => resistor("PORT", "RETURN", 100) } }] });
    const diagram = circuit([source, { id: "receiver", kind: "topology-usb-load" }], [{ id: "usb", from: "source.USB", to: "receiver.PORT" }]);
    const sim = simulateDiagram(diagram);
    expect(sim.wireStates.usb?.currentMa).toBeCloseTo(50, 0);
    expect(sim.totalCurrentMa).toBeCloseTo(50, 0);
    expect(sim.pinIslandIds["receiver.UNRELATED"]).not.toBe(sim.pinIslandIds["receiver.RETURN"]);
    expect(sim.pinIslandIds["source.GND"]).toBe(sim.pinIslandIds["receiver.RETURN"]);
  });

  it("honors source voltage compatibility and receiver cable disconnects", () => {
    const definition = getComponentDefinition("example-topology-source")!;
    const sources = definition.power!.sources!;
    registerComponent({ ...definition, power: { sources: board => sources(board).map(source => source.pinId === "USB" ? { ...source, voltageV: 9 } : source) } }, { replace: true });
    const diagram = circuit([source, { id: "mcu", template: "arduino/uno-r3" }], [{ from: "source.USB", to: "mcu.USB" }]);
    expect(isMcuUsbPowered(diagram, diagram.boardMap.get("mcu")!, input)).toBe(false);
    registerComponent(definition, { replace: true });
    const valid = circuit([source, { id: "mcu", template: "arduino/uno-r3" }], [{ from: "source.USB", to: "mcu.USB" }]);
    const off = { ...input, mcuUsbPower: { mcu: false } };
    expect(simulateDiagram(valid, off).boardStates.mcu?.active).toBe(false);
    expect(computePowerBudget(valid, off).activeSources.some(s => s.kind === "usb")).toBe(false);
    expect(computePowerBudget(valid, off).rails.filter(rail => rail.sourceBoardId === "source")).toEqual([]);
  });

  it("exports declared firmware controllers without requiring the built-in MCU kind", () => {
    registerPartPackage({ components: [{ kind: "topology-controller", label: "Custom controller", defaultPins: { left: [{ id: "IO", role: "gpio" }] } }],
      boards: [{ ...moduleExample.boards![0]!, id: "topology/controller", spec: { kind: "topology-controller", pins: { left: [{ id: "IO", role: "gpio" }] } },
        firmware: { family: "generic", pins: { IO: { arduino: "42", micropython: "42", circuitpython: "board.SPECIAL" } } } }] });
    const diagram = circuit([{ id: "mcu", template: "topology/controller" }, { id: "led", kind: "led" }], [{ from: "mcu.IO", to: "led.A" }]);
    expect(extractFirmwarePinMap(diagram)).toContainEqual(expect.objectContaining({ pinCode: "42", circuitPyPin: "board.SPECIAL" }));
  });

  it("applies board sizing hooks through the public typed definition", () => {
    registerPartPackage({ boards: [{ ...moduleExample.boards![0]!, id: "topology/sized-board", definition: {
      measure: () => ({ width: 360, height: 120 }), minHeight: () => 240, pinPitch: 48,
    } }] });
    const diagram = circuit([{ id: "board", template: "topology/sized-board" }], []);
    expect(layoutBoards(diagram).boards[0]!.rect).toMatchObject({ width: 360, height: 240 });
  });

  it("rejects invalid topology metadata even on families without a catalog template", () => {
    const definition = { kind: "topology-invalid", label: "Invalid paths", defaultPins: { left: ["A", "B"] },
      power: { sources: () => [{ pinId: "A", voltageV: 5, maxCurrentMa: 100, railId: "shared" }, { pinId: "B", voltageV: 5, maxCurrentMa: 500, railId: "shared" }],
        connections: () => [["A", "MISSING"]] as const }, firmwarePassThrough: () => [["B", "MISSING"]] as const };
    registerComponent(definition);
    const errors = validatePartCatalog();
    expect(errors).toContain("topology-invalid: power path references missing terminal MISSING");
    expect(errors).toContain("topology-invalid: firmware references missing terminal MISSING");
    expect(errors).toContain("topology-invalid: inconsistent ratings for shared rail shared");
    registerComponent({ ...definition, power: undefined, firmwarePassThrough: false }, { replace: true });
  });

  it("validates the complete registered topology catalog", () => {
    expect(validatePartCatalog()).toEqual([]);
    const diagram = circuit([source], []);
    expect(resolvePartPowerSource(diagram.boards[0]!, "USB")).toMatchObject({ voltageV: 5, maxCurrentMa: 1000 });
  });
});
