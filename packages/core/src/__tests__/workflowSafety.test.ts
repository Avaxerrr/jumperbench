import { beforeAll, describe, expect, it } from "vitest";
import {
  computePowerBudget, DEFAULT_SIMULATION_INPUT, evaluateProposedWire, registerComponent, getComponentDefinition, isPartController, validatePartCatalog, extractFirmwarePinMap, layoutBoards, measureMultimeter,
  normalizeWiringSpec, registerPartPackage, runSafetyChecks, simulateDiagram,
} from "../index.js";
import { topologyExample } from "../parts/examples/topology.example.js";
import { moduleExample } from "../parts/examples/module.example.js";
import type { WiringSpecInput } from "../schema.js";

const circuit = (boards: WiringSpecInput["boards"], wires: WiringSpecInput["wires"] = []) => normalizeWiringSpec({ title: "Workflow safety", boards, wires });
const issues = (diagram: ReturnType<typeof circuit>, ruleId: string) => runSafetyChecks(diagram).filter(issue => issue.ruleId === ruleId);

describe("component workflow safety and layout", () => {
  beforeAll(() => {
    registerPartPackage(topologyExample);
    registerPartPackage({ components: [
      { kind: "workflow-controller", label: "Controller", defaultPins: { left: [{ id: "CS", role: "gpio" }, { id: "GND", role: "gnd" }] } },
      { kind: "workflow-spi", label: "SPI peripheral", defaultPins: { left: [{ id: "CS", role: "spi_cs" }, { id: "GND", role: "gnd" }] } },
      { kind: "workflow-load", label: "Rated load", defaultPins: { left: [{ id: "VCC", role: "power_vcc" }] }, power: { draw: () => ({ typicalMa: 600, peakMa: 600 }) } },
      { kind: "workflow-isolation", label: "Isolated domains", defaultPins: { left: [{ id: "GND_IN", role: "gnd" }], right: [{ id: "GND_OUT", role: "gnd" }] },
        simulation: { connections: () => [], stamp: () => {}, continuity: () => [] } },
      { kind: "workflow-high-source", label: "High voltage source", defaultPins: { left: [{ id: "GND", role: "gnd" }], right: [{ id: "OUT", role: "usb_power" }] },
        power: { sources: () => [{ pinId: "OUT", voltageV: 9, maxCurrentMa: 500 }] }, simulation: { connections: () => [["OUT", "GND"]], stamp: ({ source }) => source("OUT", "GND", 9) } },
    ], boards: [{ ...moduleExample.boards![0]!, id: "workflow/controller", spec: { kind: "workflow-controller" },
      firmware: { family: "generic", pins: { CS: { arduino: "2", micropython: "2", circuitpython: "board.IO2" } } } }] });
  });

  it("uses registered controller identity for SPI safety as well as firmware", () => {
    const diagram = circuit([{ id: "controller", template: "workflow/controller" }, { id: "a", kind: "workflow-spi" }, { id: "b", kind: "workflow-spi" }], [
      { from: "controller.CS", to: "a.CS" }, { from: "controller.CS", to: "b.CS" }, { from: "controller.GND", to: "a.GND" }, { from: "controller.GND", to: "b.GND" },
    ]);
    expect(extractFirmwarePinMap(diagram)).toHaveLength(2);
    expect(issues(diagram, "spi-cs-conflict")).toHaveLength(1);
  });

  it("detects incompatible voltage on a new source kind", () => {
    const diagram = circuit([{ id: "source", kind: "workflow-high-source" }, { id: "mcu", template: "arduino/uno-r3" }], [{ from: "source.OUT", to: "mcu.USB" }]);
    expect(issues(diagram, "psu-port-voltage")).toContainEqual(expect.objectContaining({ severity: "error", boardIds: ["source", "mcu"] }));
  });

  it("uses the same voltage rules while proposing a wire", () => {
    const diagram = circuit([{ id: "source", kind: "workflow-high-source" }, { id: "mcu", template: "arduino/uno-r3" }]);
    expect(evaluateProposedWire(diagram, "source.OUT", "mcu.USB")).toMatchObject({ status: "block", ruleId: "psu-port-voltage" });
  });

  it("checks voltage through chained connector paths before and after wiring", () => {
    const definition = getComponentDefinition("example-topology-source")!;
    registerComponent({ ...definition, power: { ...definition.power, sources: board => definition.power!.sources!(board).map(source => source.pinId === "A" ? { ...source, voltageV: 9 } : source) } }, { replace: true });
    const boards = [{ id: "s", kind: "example-topology-source" }, { id: "b1", kind: "example-topology-bridge" }, { id: "b2", kind: "example-topology-bridge" },
      { id: "target", kind: "module", pins: { left: [{ id: "VCC", role: "power_3v3" as const }] } }];
    const wires = [{ from: "s.A", to: "b1.A_IN" }, { from: "b1.A_OUT", to: "b2.A_IN" }];
    const unwired = circuit(boards, wires);
    expect(evaluateProposedWire(unwired, "b2.A_OUT", "target.VCC")).toMatchObject({ status: "block", ruleId: "psu-port-voltage" });
    expect(issues(circuit(boards, [...wires, { from: "b2.A_OUT", to: "target.VCC" }]), "psu-port-voltage")).toHaveLength(1);
    registerComponent(definition, { replace: true });
  });

  it("follows bus safety through registered connector channels", () => {
    const diagram = circuit([{ id: "controller", template: "workflow/controller" }, { id: "bridge", kind: "example-topology-bridge" }, { id: "a", kind: "workflow-spi" }, { id: "b", kind: "workflow-spi" }], [
      { from: "controller.CS", to: "bridge.A_IN" }, { from: "bridge.A_OUT", to: "a.CS" }, { from: "bridge.A_OUT", to: "b.CS" },
    ]);
    expect(issues(diagram, "spi-cs-conflict")).toHaveLength(1);
  });

  it("follows I2C endpoints across connectors without crossing unrelated channels", () => {
    const base = moduleExample.boards![0]!;
    registerPartPackage({ boards: ["a", "b", "other"].map(id => ({ ...base, id: `workflow/i2c-${id}`, spec: { kind: "sensor", name: id, pins: { left: [{ id: "SDA", role: "i2c_sda" as const }] } }, electrical: { typicalMa: 1, peakMa: 1, defaultI2cAddress: "0x40" } })) });
    const diagram = circuit([{ id: "bridge", kind: "example-topology-bridge" }, ...["a", "b", "other"].map(id => ({ id, template: `workflow/i2c-${id}` }))], [
      { from: "a.SDA", to: "bridge.A_IN" }, { from: "bridge.A_OUT", to: "b.SDA" }, { from: "bridge.B_OUT", to: "other.SDA" },
    ]);
    expect(issues(diagram, "i2c-address-conflict")).toEqual([expect.objectContaining({ boardIds: ["a", "b"] })]);
  });

  it.each([1, 2, 4])("keeps the power budget through %s generic connectors", count => {
    const bridges = Array.from({ length: count }, (_, i) => ({ id: `b${i}`, kind: "example-topology-bridge" }));
    const diagram = circuit([{ id: "s", kind: "example-topology-source" }, ...bridges, { id: "load", kind: "workflow-load" }], [
      { from: "s.A", to: "b0.A_IN" }, ...bridges.slice(1).map((_, i) => ({ from: `b${i}.A_OUT`, to: `b${i + 1}.A_IN` })), { from: `b${count - 1}.A_OUT`, to: "load.VCC" },
    ]);
    expect(computePowerBudget(diagram).rails).toContainEqual(expect.objectContaining({ loadTypicalMa: 600, overloadedTypical: true }));
    expect(computePowerBudget(diagram, { switchClosed: { b0: false } }).rails).toEqual([]);
  });

  it.each([true, false])("honors exact pitch on every edge, frameless: %s", frameless => {
    const kind = `workflow-pitch-${frameless}`;
    registerPartPackage({ components: [{ kind, label: "Explicit pitch", frameless, pinPitch: 64, measure: () => ({ width: 360, height: 360 }),
      defaultPins: { left: ["L1", "L2"], right: ["R1", "R2"], top: ["T1", "T2"], bottom: ["B1", "B2"] } }] });
    const positioned = layoutBoards(circuit([{ id: "p", kind }])).boards[0]!;
    for (const side of ["left", "right", "top", "bottom"] as const) {
      const pins = positioned.pins.filter(pin => pin.pin.side === side);
      expect(side === "left" || side === "right" ? pins[1]!.y - pins[0]!.y : pins[1]!.x - pins[0]!.x).toBe(64);
    }
  });

  it("expands undersized bounds and preserves fractional declared pitch", () => {
    registerPartPackage({ components: [{ kind: "workflow-small-pitch", label: "Pitch bounds", pinPitch: 64.5, measure: () => ({ width: 80, height: 80 }),
      defaultPins: { left: ["L1", "L2", "L3"], top: ["T1", "T2", "T3"] } }] });
    const board = layoutBoards(circuit([{ id: "p", kind: "workflow-small-pitch" }])).boards[0]!;
    const left = board.pins.filter(pin => pin.pin.side === "left"), top = board.pins.filter(pin => pin.pin.side === "top");
    expect(left[1]!.y - left[0]!.y).toBe(64.5);
    expect(top[1]!.x - top[0]!.x).toBe(64.5);
    for (const pin of board.pins) {
      expect(pin.x).toBeGreaterThanOrEqual(board.rect.x);
      expect(pin.x).toBeLessThanOrEqual(board.rect.x + board.rect.width);
      expect(pin.y).toBeGreaterThanOrEqual(board.rect.y);
      expect(pin.y).toBeLessThanOrEqual(board.rect.y + board.rect.height);
    }
  });

  it("allows families to declare controller identity and board records to override it", () => {
    registerPartPackage({ components: [{ kind: "workflow-family-controller", controller: true, label: "Controller family", defaultPins: { left: [{ id: "CS", role: "gpio" }] } }],
      boards: [{ ...moduleExample.boards![0]!, id: "workflow/not-controller", spec: { kind: "mcu", pins: { left: [{ id: "CS", role: "gpio" }] } }, definition: { controller: false } }] });
    for (const part of [{ id: "c", kind: "workflow-family-controller" }, { id: "c", template: "workflow/not-controller" }]) {
      const diagram = circuit([part, { id: "a", kind: "workflow-spi" }, { id: "b", kind: "workflow-spi" }], [{ from: "c.CS", to: "a.CS" }, { from: "c.CS", to: "b.CS" }]);
      const expected = part.kind !== undefined;
      expect(isPartController(diagram.boards[0]!)).toBe(expected);
      expect(extractFirmwarePinMap(diagram)).toHaveLength(expected ? 2 : 0);
      expect(issues(diagram, "spi-cs-conflict")).toHaveLength(expected ? 1 : 0);
    }
  });

  it("uses the declared signal reference for isolated domains", () => {
    registerPartPackage({ components: [{ kind: "workflow-referenced", label: "Domain references", defaultPins: {
      left: [{ id: "GND_IN", role: "gnd" }, { id: "SIG_IN", role: "gpio" }], right: [{ id: "GND_OUT", role: "gnd" }, { id: "SIG_OUT", role: "gpio" }] },
      power: { returnPin: (_board, id) => id.endsWith("IN") ? "GND_IN" : "GND_OUT" }, simulation: { connections: () => [], stamp: () => {}, continuity: () => [] } }] });
    for (const side of ["IN", "OUT"]) {
      const diagram = circuit([{ id: "part", kind: "workflow-referenced" }, { id: "receiver", kind: "module", pins: { left: [{ id: "GND", role: "gnd" }, { id: "SIG", role: "gpio" }] } }], [
        { from: "part.GND_OUT", to: "receiver.GND" }, { from: `part.SIG_${side}`, to: "receiver.SIG" },
      ]);
      expect(issues(diagram, "missing-common-ground")).toHaveLength(side === "OUT" ? 0 : 1);
    }
  });

  it("checks ground continuity through generic connector chains", () => {
    const diagram = circuit([{ id: "a", kind: "workflow-controller" }, { id: "b", kind: "workflow-controller" },
      { id: "b1", kind: "example-topology-bridge" }, { id: "b2", kind: "example-topology-bridge" }], [
      { from: "a.GND", to: "b1.A_IN" }, { from: "b1.A_OUT", to: "b2.A_IN" }, { from: "b2.A_OUT", to: "b.GND" }, { from: "a.CS", to: "b.CS" },
    ]);
    expect(issues(diagram, "missing-common-ground")).toEqual([]);
    const off = { ...DEFAULT_SIMULATION_INPUT, powered: false };
    expect(measureMultimeter(diagram, simulateDiagram(diagram, off), off, "a.GND", "b.GND").continuity).toBe(true);
    const open = { ...off, switchClosed: { b1: false } };
    expect(measureMultimeter(diagram, simulateDiagram(diagram, open), open, "a.GND", "b.GND").continuity).toBe(false);
  });

  it("validates reference policies for signal pins and rejects invalid sizing", () => {
    const definition = { kind: "workflow-invalid-reference", label: "Invalid metadata", defaultPins: { left: ["SIGNAL"] },
      pinPitch: -1, measure: () => ({ width: 0, height: 80 }), power: { returnPin: () => "MISSING" } };
    registerComponent(definition);
    const errors = validatePartCatalog();
    expect(errors).toContain("workflow-invalid-reference: invalid measured dimensions");
    expect(errors).toContain("workflow-invalid-reference: invalid terminal pitch");
    expect(errors.some(error => error.includes("references missing terminal MISSING"))).toBe(true);
    registerComponent({ ...definition, pinPitch: 28, measure: () => ({ width: 120, height: 80 }), power: undefined }, { replace: true });
  });

  it("does not merge isolated ground domains in shared ground safety", () => {
    const board = (id: string) => ({ id, kind: "module", pins: { left: [{ id: "GND", role: "gnd" as const }, { id: "SIG", role: "gpio" as const }] } });
    const diagram = circuit([board("a"), board("b"), { id: "isolation", kind: "workflow-isolation" }], [
      { from: "a.GND", to: "isolation.GND_IN" }, { from: "isolation.GND_OUT", to: "b.GND" }, { from: "a.SIG", to: "b.SIG" },
    ]);
    const off = { ...DEFAULT_SIMULATION_INPUT, powered: false };
    expect(measureMultimeter(diagram, simulateDiagram(diagram, off), off, "a.GND", "b.GND").continuity).toBe(false);
    expect(issues(diagram, "missing-common-ground")).toHaveLength(1);
  });
});
