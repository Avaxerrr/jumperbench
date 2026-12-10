import { expect, it } from "vitest";
import { DEFAULT_SIMULATION_INPUT, getPsuChannel, isBenchPsu, normalizeWiringSpec, simulateDiagram, type PowerProfileInput, type WiringSpecInput } from "../index.js";

const input = { ...DEFAULT_SIMULATION_INPUT, powered: true, requireExplicitPowerSource: true };
const supply = (id = "s", volts = 5, resistance = 0.5): WiringSpecInput["boards"][number] => ({ id, name: "Configured source", kind: "psu", voltage: `${volts}V`,
  props: { outputVoltageV: volts, maxCurrentA: 5, internalResistanceOhms: resistance }, pins: { right: ["VCC", "GND"] } });
const load = (model: { type: "constant-current"; typicalMa: number; peakMa: number } | { type: "constant-power"; typicalMw: number; peakMw: number }): WiringSpecInput["boards"][number] => ({
  id: "load", name: "Explicit load", kind: "module", pins: { left: ["VCC", "GND"] },
  powerProfile: { version: 1, kind: "load", selectedMode: "run", modes: [{ id: "run", loads: [{ id: "main", pinId: "VCC", returnPinId: "GND", nominalVoltageV: 5, minVoltageV: 0.1, maxVoltageV: 6, model }] }] },
});
const wires = [{ id: "feed", from: "s.VCC", to: "load.VCC" }, { id: "return", from: "load.GND", to: "s.GND" }];

it("reports a collapsed constant-power operating point as provisional instead of claiming convergence", () => {
  const d = normalizeWiringSpec({ title: "No stable operating point", boards: [supply("s", 5, 10), load({ type: "constant-power", typicalMw: 1000, peakMw: 1000 })], wires });
  const s = simulateDiagram(d, input);
  expect(s.converged).toBe(false);
  expect(s.alerts).toContainEqual(expect.objectContaining({ severity: "error", message: expect.stringContaining("did not converge") }));
});

it("does not classify a configured 3A constant-current demand as a short just because it exceeds 2A", () => {
  const d = normalizeWiringSpec({ title: "Supported high-current demand", boards: [supply("s", 5, 0.001), load({ type: "constant-current", typicalMa: 3000, peakMa: 3000 })], wires });
  const s = simulateDiagram(d, input);
  expect(s.wireStates.feed!.currentMa).toBeCloseTo(3000, 1);
  expect(s.shortCircuit).toBe(false);
  expect(s.converged).toBe(true);
});

it("exposes configured source impedance and rejects an invalid explicit impedance", () => {
  const p = load({ type: "constant-current", typicalMa: 100, peakMa: 100 });
  const a = simulateDiagram(normalizeWiringSpec({ title: "Low impedance", boards: [supply("s", 5, 0.01), p], wires }), input);
  const b = simulateDiagram(normalizeWiringSpec({ title: "High impedance", boards: [supply("s", 5, 1), p], wires }), input);
  expect(a.pinVoltages["load.VCC"]! - a.pinVoltages["load.GND"]!).toBeGreaterThan(b.pinVoltages["load.VCC"]! - b.pinVoltages["load.GND"]! + 0.09);
  const bad = supply(); bad.props!.internalResistanceOhms = "invalid";
  expect(() => normalizeWiringSpec({ title: "Invalid impedance", boards: [bad, p], wires })).toThrow("source impedance");
});

const converter: PowerProfileInput = { version: 1, kind: "converter", input: { pinId: "IN", returnPinId: "GND", minVoltageV: 6, maxVoltageV: 15 },
  output: { pinId: "OUT", returnPinId: "GND", voltageV: 3.3, maxCurrentMa: 50 }, efficiency: 0.9, quiescentMa: 1, outputResistanceOhms: 0.001 };
const converterBoard = (): WiringSpecInput["boards"][number] => ({ id: "reg", name: "Configured converter", kind: "module", powerProfile: converter, pins: { left: ["IN", "GND"], right: ["OUT"] } });

it("replaces legacy bench-PSU channels and protection when an aggregate profile is assigned", () => {
  const board = { ...converterBoard(), kind: "psu", props: { benchPsu: true, masterEnabled: false, dcCurrentA: 0.01 } };
  const d = normalizeWiringSpec({ title: "Profile replaces legacy PSU", boards: [supply("s", 12), board,
    load({ type: "constant-current", typicalMa: 20, peakMa: 20 })], wires: [
      { from: "s.VCC", to: "reg.IN" }, { from: "s.GND", to: "reg.GND" },
      { from: "reg.OUT", to: "load.VCC" }, { from: "reg.GND", to: "load.GND" },
    ] });
  expect(isBenchPsu(d.boardMap.get("reg")!)).toBe(false);
  expect(getPsuChannel(d.boardMap.get("reg")!, "V5")).toBeNull();
  const s = simulateDiagram(d, input);
  expect(s.sourcePower).toHaveLength(1);
  expect(Object.keys(s.psuChannels ?? {})).toHaveLength(0);
  expect(s.boardStates.reg!.detail).toContain("CONVERTER");
  expect(s.boardStates.load!.currentMa).toBeCloseTo(20, 1);
});

it("flags reverse output current even when backfeed voltage is less than 50mV", () => {
  const d = normalizeWiringSpec({ title: "Backfeed", boards: [supply("s", 12, 0.001), supply("back", 3.301, 0.001), converterBoard()], wires: [
    { from: "s.VCC", to: "reg.IN" }, { from: "s.GND", to: "reg.GND" }, { from: "back.VCC", to: "reg.OUT" }, { from: "back.GND", to: "reg.GND" },
  ] });
  const s = simulateDiagram(d, input);
  expect(s.alerts.some(a => a.boardId === "reg" && a.message.includes("back-fed"))).toBe(true);
  expect(s.boardStates.reg!.status).toBe("reversed");
});

it("flags a converter's nameplate overload without inventing foldback protection", () => {
  const p = load({ type: "constant-current", typicalMa: 100, peakMa: 100 });
  const d = normalizeWiringSpec({ title: "Output overload", boards: [supply("s", 12), converterBoard(), p], wires: [
    { from: "s.VCC", to: "reg.IN" }, { from: "s.GND", to: "reg.GND" }, { id: "output", from: "reg.OUT", to: "load.VCC" }, { from: "load.GND", to: "reg.GND" },
  ] });
  const s = simulateDiagram(d, input);
  expect(s.wireStates.output!.currentMa).toBeCloseTo(100, 1);
  expect(s.boardStates.reg!.status).toBe("overcurrent");
  expect(s.alerts.some(a => a.boardId === "reg" && a.message.includes("Protection, thermal and transient behavior are not modeled"))).toBe(true);
  expect(s.sourcePower).toHaveLength(1);
  expect(s.totalInputPowerMw).toBeCloseTo(s.sourcePower![0]!.powerMw, 6);
});
