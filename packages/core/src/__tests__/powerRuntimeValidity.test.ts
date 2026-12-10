import { expect, it } from "vitest";
import { DEFAULT_SIMULATION_INPUT, normalizeWiringSpec, simulateDiagram, runPowerTimeline, type WiringSpecInput } from "../index.js";

it("checks actual legacy controller supply voltages rather than trusting a nominal rail label", () => {
  const circuit: WiringSpecInput = { title: "Legacy overvoltage validity", boards: [
    { id: "s", kind: "psu", voltage: "9V", props: { outputVoltageV: 9 } },
    { id: "m", kind: "mcu", voltage: "3.3V", pins: { left: [{ id: "3V3", role: "power_3v3", voltage: "3.3V" }, { id: "GND", role: "gnd" }], right: [{ id: "OUT", role: "gpio" }] } },
  ], wires: [{ from: "s.V5", to: "m.3V3" }, { from: "s.GND", to: "m.GND" }] };
  const input = { ...DEFAULT_SIMULATION_INPUT, powered: true, requireExplicitPowerSource: true, mcuUsbPower: { m: false } };
  const point = simulateDiagram(normalizeWiringSpec(circuit), input);
  expect(point.alerts.some(alert => alert.severity === "error" && alert.message.includes("receives"))).toBe(true);
  expect(point.boardStates.m?.voltageV).toBeCloseTo(9,2); expect(point.boardStates.m?.active).toBe(false);
  expect(point.powerValidity?.valid).toBe(false);
  expect(runPowerTimeline(circuit, input, { durationSeconds: 1, stepSeconds: 1 }).samples.every(sample => !sample.valid)).toBe(true);
});

it("rejects commands sent to autonomous device runtimes that expose no command interface", () => {
  const diagram = normalizeWiringSpec({ title: "Autonomous device", boards: [{ id: "relay", template: "omron/g5le-1-dc5-spdt" }], wires: [] });
  expect(() => simulateDiagram(diagram, { ...DEFAULT_SIMULATION_INPUT, powered: true, runtimeCommands: { relay: { management: [{ type: "attach" }] } } })).toThrow(/runtime command/);
});
