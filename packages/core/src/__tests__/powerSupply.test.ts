import { describe, expect, it } from "vitest";
import {
  computeDiagram, DEFAULT_SIMULATION_INPUT, evaluateProposedWire, getAllComponentTemplates,
  getPsuChannel, normalizeWiringSpec, renderDiagramSvg, runSafetyChecks, boardToLibrarySpec, simulateDiagram,
} from "../index.js";

const bench = getAllComponentTemplates().find((t) => t.templateId === "bench-psu")!.spec;
function circuit(props: Record<string, number | boolean> = {}) {
  return normalizeWiringSpec({ title: "Bench PSU", boards: [
    { ...bench, id: "psu", props: { ...bench.props, ...props } },
    { id: "uno", template: "arduino/uno-r3" },
    { id: "uno2", template: "arduino/uno-r3" },
    { id: "load", kind: "resistor", value: "100Ω" },
    { id: "usbLoad", kind: "resistor", value: "100Ω" },
  ], wires: [
    { id: "usb", from: "psu.USB", to: "uno.USB" },
    { id: "barrel", from: "psu.DC_OUT", to: "uno2.DC_IN" },
    { id: "dc", from: "psu.V5", to: "load.A" },
    { from: "load.B", to: "psu.GND" },
    { from: "uno.5V", to: "usbLoad.A" },
    { from: "usbLoad.B", to: "uno.GND" },
  ] });
}
const input = { ...DEFAULT_SIMULATION_INPUT, requireExplicitPowerSource: true };

describe("Bench PSU channels", () => {
  it("offers bench and USB supply presets and retains generic legacy PSU support", () => {
    const ids = getAllComponentTemplates().filter((t) => t.spec.kind === "psu").map((t) => t.templateId);
    expect(ids).toEqual(expect.arrayContaining(["bench-psu", "supply-usb-5v"]));
    const legacy = normalizeWiringSpec({ title: "Legacy", boards: [{ id: "p", kind: "psu", voltage: "12V" }] });
    expect(simulateDiagram(legacy, input).boardStates.p!.active).toBe(true);
  });

  it("keeps independent voltages through edits and serialization, with USB fixed at 5V", () => {
    const diagram = circuit({ dcVoltageV: 3.3, barrelVoltageV: 12, usbVoltageV: 20 });
    const board = diagram.boardMap.get("psu")!;
    expect(getPsuChannel(board, "USB")!.voltageV).toBe(5);
    expect(diagram.pinMap.get("psu.V5")!.voltage!.max).toBe(3.3);
    expect(diagram.pinMap.get("psu.DC_OUT")!.voltage!.max).toBe(12);
    const roundtrip = normalizeWiringSpec({ title: "Reloaded", boards: [{ ...boardToLibrarySpec(board), id: "p" }] });
    expect(roundtrip.pinMap.get("p.V5")!.voltage!.max).toBe(3.3);
    const sim = simulateDiagram(diagram, input);
    expect(sim.boardStates.uno!.active).toBe(true);
    expect(sim.boardStates.uno2!.active).toBe(true);
    expect(sim.psuChannels!["psu.USB"]!.currentMa).toBeGreaterThan(45);
    // Selected UNO scenario is45mA at5V. Its linear input draws the same
    // current; the barrel diode/LDO dissipates the remaining input power.
    expect(sim.psuChannels!["psu.DC_OUT"]!.currentMa).toBeCloseTo(45, 1);
    expect(sim.psuChannels!["psu.DC_OUT"]!.voltageV).toBe(12);
    expect(sim.pinVoltages["psu.V5"]! - sim.pinVoltages["psu.GND"]!).toBeCloseTo(3.3, 1);
  });

  it.each(["usb", "barrel", "dc"])("switches off only the %s channel", (id) => {
    const diagram = circuit({ [`${id}Enabled`]: false });
    const sim = simulateDiagram(diagram, input);
    expect(sim.boardStates.uno!.active).toBe(id !== "usb");
    expect(sim.boardStates.uno2!.active).toBe(id !== "barrel");
    expect(sim.boardStates.load!.active).toBe(id !== "dc");
  });

  it("master OFF disables all outputs without invisible MCU power", () => {
    const sim = simulateDiagram(circuit({ masterEnabled: false }), DEFAULT_SIMULATION_INPUT);
    expect(sim.boardStates.uno!.active).toBe(false);
    expect(sim.boardStates.uno2!.active).toBe(false);
    expect(sim.boardStates.load!.active).toBe(false);
    expect(sim.totalCurrentMa).toBeLessThan(0.1);
    expect(sim.boardStates.psu!.status).toBe("idle");
  });

  it("trips an overloaded DC output independently of USB and barrel", () => {
    const sim = simulateDiagram(circuit({ dcCurrentA: 0.01 }), input);
    expect(sim.psuChannels!["psu.V5"]!.currentLimited).toBe(true);
    expect(sim.boardStates.load!.active).toBe(false);
    expect(sim.boardStates.uno!.active).toBe(true);
    expect(sim.boardStates.uno2!.active).toBe(true);
    expect(sim.alerts.some((a) => a.message.includes("DC output tripped"))).toBe(true);
  });

  it("trips overloaded USB without switching off the other channels", () => {
    const sim = simulateDiagram(circuit({ usbCurrentA: 0.01 }), input);
    expect(sim.psuChannels!["psu.USB"]!.currentLimited).toBe(true);
    expect(sim.boardStates.uno!.active).toBe(false);
    expect(sim.boardStates.uno2!.active).toBe(true);
    expect(sim.boardStates.load!.active).toBe(true);
  });

  it("rejects a 24V barrel output for Uno, including voltage changes after wiring", () => {
    const wired = circuit({ barrelVoltageV: 24 });
    expect(runSafetyChecks(wired).some((i) => i.ruleId === "psu-port-voltage")).toBe(true);
    const empty = normalizeWiringSpec({ title: "Before wiring", boards: [
      { ...bench, id: "p", props: { ...bench.props, barrelVoltageV: 24 } }, { id: "u", template: "arduino/uno-r3" },
    ] });
    expect(evaluateProposedWire(empty, "p.DC_OUT", "u.DC_IN").status).toBe("block");
    expect(simulateDiagram(wired, input).boardStates.uno2!.active).toBe(false);
  });

  it("renders matching socket targets and thicker cables in static export", () => {
    const computed = computeDiagram(circuit());
    const psu = computed.boards.find((b) => b.board.id === "psu")!;
    expect(psu.pins.find((p) => p.pin.id === "USB")!.dx).toBe(1);
    expect(psu.pins.find((p) => p.pin.id === "DC_OUT")!.connector?.type).toBe("barrel");
    expect(psu.pins.find((p) => p.pin.id === "GND")!.connector?.type).toBe("binding-post");
    expect(psu.pins[1]!.y - psu.pins[0]!.y).toBeGreaterThan(38);
    const svg = renderDiagramSvg(computed);
    expect(svg).toContain('stroke-width="7.5"');
    expect(svg).toContain('stroke-width="4.8"');
    expect(svg).not.toContain("NaN");
  });
});
