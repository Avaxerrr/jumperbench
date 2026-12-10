import { expect, it } from "vitest";
import { DEFAULT_SIMULATION_INPUT, normalizeWiringSpec, simulateDiagram, type PowerProfileInput, type WiringSpecInput } from "../index.js";

const converter = (volts: number, efficiency: number, quiescentMa: number): PowerProfileInput => ({
  version: 1, kind: "converter", input: { pinId: "IN", returnPinId: "GIN", minVoltageV: 1, maxVoltageV: 30 },
  output: { pinId: "OUT", returnPinId: "GOUT", voltageV: volts, maxCurrentMa: 1000 }, efficiency, quiescentMa, outputResistanceOhms: .001,
});
function fixture(mixed: boolean): WiringSpecInput {
  return { title: "Independent cascaded isolated converter check", boards: [
    { id: "source", kind: "psu", voltage: "12V", props: { outputVoltageV: 12, maxCurrentA: 5, internalResistanceOhms: .001 } },
    ...[["a", 5, .9, 2], ["b", 3.3, .85, 1]].map(([id, v, eta, iq]) => ({ id: String(id), kind: "schema-cascade-converter",
      pins: { left: ["IN", { id: "GIN", role: "gnd" as const }], right: ["OUT", { id: "GOUT", role: "gnd" as const }] },
      powerProfile: converter(Number(v), Number(eta), Number(iq)) })),
    { id: "load", kind: "module", pins: { left: ["VCC", "GND"] }, powerProfile: { version: 1, kind: "load", selectedMode: "on", modes: [{ id: "on", loads: [{
      id: "logic", pinId: "VCC", returnPinId: "GND", nominalVoltageV: 3.3, minVoltageV: .1, maxVoltageV: 30,
      model: { type: "constant-current", typicalMa: 100, peakMa: 150 },
    }] }] } },
    ...(mixed ? [{ id: "r", kind: "resistor", value: "500", props: { resistanceOhms: 500 } },
      { id: "limit", kind: "resistor", value: "1k", props: { resistanceOhms: 1000 } },
      { id: "led", kind: "led", value: "Red", props: { forwardVoltageV: 2, maxCurrentMa: 20 } }] : []),
  ], wires: [
    { id: "input", from: "source.V5", to: "a.IN" }, { from: "source.GND", to: "a.GIN" },
    { id: "cascade", from: "a.OUT", to: "b.IN" }, { from: "b.GIN", to: "a.GOUT" },
    { id: "load", from: "b.OUT", to: "load.VCC" }, { from: "load.GND", to: "b.GOUT" },
    ...(mixed ? [{ id: "resistive", from: "a.OUT", to: "r.A" }, { from: "r.B", to: "a.GOUT" },
      { id: "indicator", from: "a.OUT", to: "limit.A" }, { from: "limit.B", to: "led.A" }, { from: "led.K", to: "a.GOUT" }] : []),
  ] };
}

it.each([false, true])("conserves source-side power through two isolated converters, mixed branches=%s", mixed => {
  const d = normalizeWiringSpec(fixture(mixed));
  const s = simulateDiagram(d, { ...DEFAULT_SIMULATION_INPUT, powered: true, requireExplicitPowerSource: true });
  expect(s.converged).toBe(true);
  expect(s.shortCircuit).toBe(false);
  expect(s.alerts.filter(a => a.severity === "error")).toEqual([]);
  expect(s.sourcePower).toHaveLength(1);
  const volts = (positive: string, negative: string) => s.pinVoltages[positive]! - s.pinVoltages[negative]!;
  const bOutputMw = volts("b.OUT", "b.GOUT") * s.wireStates.load!.currentMa;
  const bInputMw = bOutputMw / .85 + volts("b.IN", "b.GIN") * 1;
  expect(Math.abs(s.boardStates.b!.powerMw! - bInputMw)).toBeLessThan(.3);
  const aOutputMa = s.wireStates.cascade!.currentMa + (mixed ? s.wireStates.resistive!.currentMa + s.wireStates.indicator!.currentMa : 0);
  const aInputMw = volts("a.OUT", "a.GOUT") * aOutputMa / .9 + volts("a.IN", "a.GIN") * 2;
  expect(Math.abs(s.boardStates.a!.powerMw! - aInputMw)).toBeLessThan(.5);
  // Upstream feeder/return wires consume I^2R; source terminal power covers them too.
  const wireLossMw = 2 * Math.pow(s.wireStates.input!.currentMa / 1000, 2) * .1 * 1000;
  expect(Math.abs(s.totalInputPowerMw! - aInputMw - wireLossMw)).toBeLessThan(.7);
  expect(s.pinIslandIds["a.GIN"]).not.toBe(s.pinIslandIds["a.GOUT"]);
  expect(s.pinIslandIds["b.GIN"]).not.toBe(s.pinIslandIds["b.GOUT"]);
  if (mixed) expect(s.boardStates.led!.status).toBe("lit");
});
