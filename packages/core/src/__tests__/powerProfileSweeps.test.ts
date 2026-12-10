import { expect, it } from "vitest";
import { DEFAULT_SIMULATION_INPUT, normalizeWiringSpec, simulateDiagram, type PowerLoadModel } from "../index.js";

// Independent closed-form operating points for a source, two 0.1Ω wires and a load.
// The quadratic's upper root is the supported stable constant-power operating point.
const models: Exclude<PowerLoadModel, {type:"unknown"}>[] = [
  { type: "constant-current", typicalMa: 100, peakMa: 100 },
  { type: "resistance", resistanceOhms: 47 },
  { type: "resistance", resistanceOhms: 200 },
  { type: "constant-power", typicalMw: 200, peakMw: 200 },
  { type: "constant-power", typicalMw: 1000, peakMw: 1000 },
];
const cases = [3.3, 5, 12].flatMap(v => [0.001, 0.5, 2].flatMap(r => models.map(model => ({ v, r, model }))));

it.each(cases)("matches closed-form $model.type demand at $v V with $r Ω source impedance", ({ v, r, model }) => {
  const series = r + 0.2;
  const expectedCurrent = model.type === "constant-current" ? model.typicalMa / 1000
    : model.type === "resistance" ? v / (series + model.resistanceOhms)
      : (v - Math.sqrt(v * v - 4 * series * model.typicalMw / 1000)) / (2 * series);
  const expectedVoltage = v - expectedCurrent * series;
  const diagram = normalizeWiringSpec({ title: "Analytical sweep", boards: [
    { id: "s", kind: "psu", voltage: `${v}V`, props: { outputVoltageV: v, maxCurrentA: 5, internalResistanceOhms: r }, pins: { right: ["VCC", "GND"] } },
    { id: "l", kind: "module", pins: { left: ["VCC", "GND"] }, powerProfile: { version: 1, kind: "load", selectedMode: "run",
      modes: [{ id: "run", loads: [{ id: "input", pinId: "VCC", returnPinId: "GND", nominalVoltageV: v, minVoltageV: 0.1, maxVoltageV: 20, model }] }] } },
  ], wires: [{ id: "feed", from: "s.VCC", to: "l.VCC" }, { id: "return", from: "l.GND", to: "s.GND" }] });
  const result = simulateDiagram(diagram, { ...DEFAULT_SIMULATION_INPUT, powered: true, requireExplicitPowerSource: true });
  expect(result.converged).toBe(true);
  expect(result.profileValidity?.valid).toBe(true);
  expect(result.shortCircuit).toBe(false);
  expect(Math.abs(result.wireStates.feed!.currentMa - expectedCurrent * 1000)).toBeLessThan(0.06);
  expect(Math.abs(result.wireStates.return!.currentMa - expectedCurrent * 1000)).toBeLessThan(0.06);
  expect(Math.abs(result.pinVoltages["l.VCC"]! - result.pinVoltages["l.GND"]! - expectedVoltage)).toBeLessThan(0.003);
  const sourceTerminalMw = (v - expectedCurrent * r) * expectedCurrent * 1000;
  expect(Math.abs(result.totalInputPowerMw! - sourceTerminalMw)).toBeLessThan(0.3);
  expect(result.sourcePower).toHaveLength(1);
});
