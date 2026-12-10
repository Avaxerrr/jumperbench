import { describe, expect, it } from "vitest";
import {
  boardToLibrarySpec, computePowerBudget, DEFAULT_SIMULATION_INPUT, normalizeWiringSpec,
  simulateDiagram, type PowerLoadModel, type PowerProfileInput, type SimulationInputState,
  type WiringSpecInput,
} from "../index.js";

// These are independent equation/topology checks, not physical hardware measurements.
// Use measured model-terminal V rather than ideal source V: source/wires have finite R.
const input: SimulationInputState = { ...DEFAULT_SIMULATION_INPUT, powered: true, requireExplicitPowerSource: true };
const source = (v: number, id = "source"): WiringSpecInput["boards"][number] => ({
  id, kind: "psu", name: `${v} V source`, voltage: `${v}V`, props: { outputVoltageV: v, maxCurrentA: 5 },
  pins: { right: [{ id: "VCC", role: "power_vcc", voltage: `${v}V` }, { id: "GND", role: "gnd" }] },
});
const profile = (model: PowerLoadModel, v = 5): PowerProfileInput => ({
  version: 1, kind: "load", selectedMode: "run", evidence: { basis: "configured", conditions: "Analytical software reference; not measured hardware" },
  modes: [{ id: "run", loads: [{ id: "main", pinId: "VCC", returnPinId: "GND", nominalVoltageV: v, minVoltageV: 1, maxVoltageV: 30, model }] }],
});
const box = (powerProfile: PowerProfileInput, id = "load"): WiringSpecInput["boards"][number] => ({
  id, kind: "module", name: `Profile ${id}`, powerProfile,
  pins: { left: [{ id: "VCC", role: "power_vcc" }, { id: "GND", role: "gnd" }], right: [{ id: "SIG", role: "gpio" }] },
});
const direct = (model: PowerLoadModel, v = 5) => normalizeWiringSpec({ title: "Analytical DC load", boards: [source(v), box(profile(model, v))],
  wires: [{ id: "feed", from: "source.VCC", to: "load.VCC" }, { id: "return", from: "load.GND", to: "source.GND" }] });

describe("power profile analytical operating points", () => {
  it.each([3.3, 5, 9])("constant-current model draws 100 mA at %s V", volts => {
    const d = direct({ type: "constant-current", typicalMa: 100, peakMa: 150 }, volts);
    const s = simulateDiagram(d, input);
    expect(s.shortCircuit).toBe(false);
    expect(s.wireStates.feed!.currentMa).toBeCloseTo(100, 1);
    expect(s.wireStates.return!.currentMa).toBeCloseTo(100, 1);
    expect(s.pinVoltages["load.VCC"]! - s.pinVoltages["load.GND"]!).toBeGreaterThan(1);
  });

  it.each([3.3, 5, 9])("resistance model agrees with I=V/R at %s V", volts => {
    const resistanceOhms = 200;
    const s = simulateDiagram(direct({ type: "resistance", resistanceOhms }, volts), input);
    const terminalVolts = s.pinVoltages["load.VCC"]! - s.pinVoltages["load.GND"]!;
    // Pin-voltage output is rounded to 1 mV and wire current to 0.01 mA.
    expect(Math.abs(s.wireStates.feed!.currentMa - terminalVolts / resistanceOhms * 1000)).toBeLessThan(0.03);
  });

  it.each([3.3, 5, 9])("constant-power model agrees with P=VI at %s V", volts => {
    const s = simulateDiagram(direct({ type: "constant-power", typicalMw: 330, peakMw: 500 }, volts), input);
    const terminalVolts = s.pinVoltages["load.VCC"]! - s.pinVoltages["load.GND"]!;
    expect(Math.abs(terminalVolts * s.wireStates.feed!.currentMa - 330)).toBeLessThan(0.5);
    expect(s.shortCircuit).toBe(false);
  });

  it("selected mode changes DC demand while peak remains a separate planning scenario", () => {
    const load = profile({ type: "constant-current", typicalMa: 2, peakMa: 3 });
    if (load.kind !== "load") throw new Error("Invalid test profile");
    load.selectedMode = "idle"; load.modes[0]!.id = "idle";
    load.modes.push({ id: "active", loads: [{ ...load.modes[0]!.loads[0]!, model: { type: "constant-current", typicalMa: 100, peakMa: 180 } }] });
    const make = () => normalizeWiringSpec({ title: "Mode reference", boards: [source(5), box(load)], wires: [
      { id: "feed", from: "source.VCC", to: "load.VCC" }, { from: "load.GND", to: "source.GND" },
    ] });
    expect(simulateDiagram(make(), input).wireStates.feed!.currentMa).toBeCloseTo(2, 1);
    load.selectedMode = "active";
    const d = make();
    expect(simulateDiagram(d, input).wireStates.feed!.currentMa).toBeCloseTo(100, 1);
    expect(computePowerBudget(d, input).rails.find(r => r.sourceBoardId === "source")?.loadPeakMa).toBeCloseTo(180, 1);
  });
});

describe("power profile supply topology", () => {
  it("supports a GPIO-fed current load without inventing an IO current rating", () => {
    const p = profile({ type: "constant-current", typicalMa: 10, peakMa: 10 }, 3.3);
    if (p.kind !== "load") throw new Error("Invalid test profile");
    p.modes[0]!.loads[0]!.minVoltageV = 2.5; p.modes[0]!.loads[0]!.maxVoltageV = 3.6;
    const d = normalizeWiringSpec({ title: "GPIO load", boards: [{ id: "mcu", kind: "mcu", name: "Custom MCU", voltage: "3.3V", pins: { left: ["5V", "GND"], right: ["GPIO4"] } }, box(p)],
      wires: [{ id: "feed", from: "mcu.GPIO4", to: "load.VCC" }, { from: "mcu.GND", to: "load.GND" }] });
    const state = { ...input, mcuUsbPower: { mcu: true }, gpioDrive: { "mcu.GPIO4": "high" as const } };
    const s = simulateDiagram(d, state);
    expect(s.wireStates.feed!.currentMa).toBeCloseTo(10, 1);
    expect(s.pinVoltages["load.VCC"]! - s.pinVoltages["load.GND"]!).toBeCloseTo(3.05, 1);
    const b = computePowerBudget(d, state).accounting!;
    expect(b.sources.find(source => source.pinId === "GPIO4")?.limitMa).toBeUndefined();
    expect(b.complete).toBe(false);
  });

  it("keeps an unspecified battery capacity unknown and preserves an explicit current limit", () => {
    for (const maxCurrentMa of [undefined, 200]) {
      const d = normalizeWiringSpec({ title: "Battery limits", boards: [{ id: "battery", kind: "battery", voltage: "5V", props: maxCurrentMa === undefined ? {} : { maxCurrentMa } }, box(profile({ type: "constant-current", typicalMa: 10, peakMa: 20 }))],
        wires: [{ from: "battery.POS", to: "load.VCC" }, { from: "battery.NEG", to: "load.GND" }] });
      expect(computePowerBudget(d, input).accounting!.sources.find(source => source.boardId === "battery")?.limitMa).toBe(maxCurrentMa);
    }
  });

  it("retains a distributing controller's own current demand", () => {
    const d = normalizeWiringSpec({ title: "Controller baseline", boards: [{ id: "uno", template: "arduino/uno-r3" }] });
    const b = computePowerBudget(d, { ...input, mcuUsbPower: { uno: true } }).accounting!;
    expect(b.loads.some(load => load.boardId === "uno" && load.status === "connected" && (load.typicalMa ?? 0) > 0)).toBe(true);
    expect(b.typicalInputMw).toBeGreaterThan(0);
  });

  it("keeps an unrated distributing controller's own consumption unspecified", () => {
    const d = normalizeWiringSpec({ title: "Unrated controller baseline", boards: [{ id: "mcu", kind: "mcu", name: "Custom MCU", pins: { left: ["5V", "GND"], right: ["GPIO4"] } }] });
    const b = computePowerBudget(d, { ...input, mcuUsbPower: { mcu: true } }).accounting!;
    expect(b.unknownLoads.some(load => load.boardId === "mcu")).toBe(true);
    expect(b.sources.find(source => source.primary)?.complete).toBe(false);
  });

  it("keeps a resistor-fed profile live while flagging the nominal voltage approximation", () => {
    const d = normalizeWiringSpec({ title: "Resistive feed", boards: [source(5), { id: "series", kind: "resistor", value: "10Ω", props: { resistanceOhms: 10 } }, box(profile({ type: "constant-current", typicalMa: 10, peakMa: 20 }))],
      wires: [{ from: "source.VCC", to: "series.A" }, { id: "feed", from: "series.B", to: "load.VCC" }, { from: "source.GND", to: "load.GND" }] });
    const s = simulateDiagram(d, input), b = computePowerBudget(d, input).accounting!;
    expect(s.wireStates.feed!.currentMa).toBeCloseTo(10, 1);
    expect(b.issues.some(issue => issue.code === "nominal-path-drop" && issue.boardId === "load")).toBe(true);
    expect(b.complete).toBe(false);
  });

  it("distinguishes an explicitly configured zero load from missing data", () => {
    const d = direct({ type: "constant-current", typicalMa: 0, peakMa: 0 });
    expect(computePowerBudget(d, input).unknownLoads?.some(l => l.boardId === "load") ?? false).toBe(false);
    expect(simulateDiagram(d, input).wireStates.feed!.currentMa).toBeLessThan(0.01);
  });

  it("does not extrapolate a valid operating model beyond its voltage range", () => {
    const d = direct({ type: "constant-current", typicalMa: 100, peakMa: 150 }, 5);
    const s = source(40), load = { id: "load", ...boardToLibrarySpec(d.boardMap.get("load")!) };
    const invalid = normalizeWiringSpec({ title: "Outside model applicability", boards: [s, load], wires: [
      { id: "feed", from: "source.VCC", to: "load.VCC" }, { from: "load.GND", to: "source.GND" },
    ] });
    const result = simulateDiagram(invalid, input);
    expect(result.boardStates.load!.active).toBe(false);
    expect(result.alerts.some(a => a.boardId === "load")).toBe(true);
  });

  it.each([undefined, { version: 1, kind: "reference", reason: "No measured data" } satisfies PowerProfileInput])("does not invent zero consumption for an unspecified custom module (%j)", powerProfile => {
    const d = normalizeWiringSpec({ title: "Unknown custom module", boards: [source(5), { ...box({ version: 1, kind: "reference" }), powerProfile, id: "unknown" }],
      wires: [{ from: "source.VCC", to: "unknown.VCC" }, { from: "unknown.GND", to: "source.GND" }] });
    expect(computePowerBudget(d, input).unknownLoads).toContainEqual(expect.objectContaining({ boardId: "unknown" }));
  });

  it.each(["positive", "return"] as const)("a missing %s connection is not a powered profile load", missing => {
    const d = direct({ type: "constant-current", typicalMa: 100, peakMa: 150 });
    const raw: WiringSpecInput = { title: d.title, boards: d.boards.map(b => ({ id: b.id, ...boardToLibrarySpec(b) })), wires: [
      ...(missing === "positive" ? [] : [{ id: "feed", from: "source.VCC", to: "load.VCC" }]),
      ...(missing === "return" ? [] : [{ id: "return", from: "load.GND", to: "source.GND" }]),
    ] };
    const disconnected = normalizeWiringSpec(raw), s = simulateDiagram(disconnected, input);
    expect(s.boardStates.load!.active).toBe(false);
    expect(computePowerBudget(disconnected, input).rails.find(r => r.sourceBoardId === "source")?.loads.some(l => l.boardId === "load") ?? false).toBe(false);
  });

  it("an open supply switch disconnects the load and closing it restores demand", () => {
    const d = normalizeWiringSpec({ title: "Switched profile", boards: [source(5), box(profile({ type: "constant-current", typicalMa: 100, peakMa: 150 })), { id: "switch", kind: "button" }], wires: [
      { from: "source.VCC", to: "switch.A" }, { id: "feed", from: "switch.B", to: "load.VCC" }, { from: "load.GND", to: "source.GND" },
    ] });
    const off = { ...input, switchClosed: { switch: false } }, on = { ...input, switchClosed: { switch: true } };
    expect(simulateDiagram(d, off).boardStates.load!.active).toBe(false);
    expect(simulateDiagram(d, on).wireStates.feed!.currentMa).toBeCloseTo(100, 1);
    expect(computePowerBudget(d, off).rails.find(r => r.sourceBoardId === "source")?.loads.some(l => l.boardId === "load") ?? false).toBe(false);
    expect(computePowerBudget(d, on).rails.find(r => r.sourceBoardId === "source")?.loadPeakMa).toBeCloseTo(150, 1);
  });

  it("does not charge a profile's supply consumption to an unrelated signal pin", () => {
    const d = normalizeWiringSpec({ title: "Signal is not a supply", boards: [source(5, "signalSource"), source(5, "powerSource"), box(profile({ type: "constant-current", typicalMa: 50, peakMa: 80 }))], wires: [
      { from: "signalSource.VCC", to: "load.SIG" }, { from: "signalSource.GND", to: "powerSource.GND" },
      { from: "powerSource.VCC", to: "load.VCC" }, { from: "powerSource.GND", to: "load.GND" },
    ] });
    const b = computePowerBudget(d, input);
    expect(b.rails.find(r => r.sourceBoardId === "signalSource")?.loads.some(l => l.boardId === "load") ?? false).toBe(false);
    expect(b.rails.find(r => r.sourceBoardId === "powerSource")?.loadPeakMa).toBeCloseTo(80, 1);
  });

  it("keeps independent input ports separate even on one multi-supply assembly", () => {
    const p = profile({ type: "constant-current", typicalMa: 10, peakMa: 20 }, 3.3);
    if (p.kind !== "load") throw new Error("Invalid test profile");
    p.modes[0]!.loads[0]!.pinId = "VDD"; p.modes[0]!.loads[0]!.returnPinId = "DGND";
    p.modes[0]!.loads.push({ id: "analog", pinId: "AVDD", returnPinId: "AGND", nominalVoltageV: 5, minVoltageV: 1, maxVoltageV: 30, model: { type: "constant-current", typicalMa: 30, peakMa: 40 } });
    const d = normalizeWiringSpec({ title: "Independent rails", boards: [source(3.3, "digital"), source(5, "analog"), {
      id: "multi", name: "Independent ports", kind: "module", powerProfile: p,
      pins: { left: [{ id: "VDD", role: "power_vcc" }, { id: "DGND", role: "gnd" }], right: [{ id: "AVDD", role: "power_vcc" }, { id: "AGND", role: "gnd" }] },
    }], wires: [{ from: "digital.VCC", to: "multi.VDD" }, { from: "digital.GND", to: "multi.DGND" }, { from: "analog.VCC", to: "multi.AVDD" }, { from: "analog.GND", to: "multi.AGND" }] });
    const b = computePowerBudget(d, input);
    expect(b.rails.find(r => r.sourceBoardId === "digital")?.loadPeakMa).toBeCloseTo(20, 1);
    expect(b.rails.find(r => r.sourceBoardId === "analog")?.loadPeakMa).toBeCloseTo(40, 1);
  });
});

describe("converter source-to-load power balance", () => {
  it.each([0.5, 0.9, 1])("accounts for conversion losses at efficiency %s", efficiency => {
    for (const quiescentMa of [0, 1]) {
      const converter: PowerProfileInput = { version: 1, kind: "converter", evidence: { basis: "configured", conditions: "Synthetic DC reference" },
        input: { pinId: "IN", returnPinId: "GND", minVoltageV: 4, maxVoltageV: 15 },
        output: { pinId: "OUT", returnPinId: "GND", voltageV: 3.3, maxCurrentMa: 1000 }, efficiency, quiescentMa, outputResistanceOhms: 0.05 };
      const d = normalizeWiringSpec({ title: "Conversion reference", boards: [source(12), box(profile({ type: "constant-current", typicalMa: 100, peakMa: 150 }, 3.3)), {
        id: "converter", name: "Configured DC converter", kind: "module", powerProfile: converter,
        pins: { left: [{ id: "IN", role: "power_vin" }, { id: "GND", role: "gnd" }], right: [{ id: "OUT", role: "power_3v3", voltage: "3.3V" }] },
      }], wires: [{ id: "inputFeed", from: "source.VCC", to: "converter.IN" }, { from: "source.GND", to: "converter.GND" },
        { id: "outputFeed", from: "converter.OUT", to: "load.VCC" }, { from: "load.GND", to: "converter.GND" }] });
      const s = simulateDiagram(d, input);
      const vin = s.pinVoltages["converter.IN"]! - s.pinVoltages["converter.GND"]!, vout = s.pinVoltages["converter.OUT"]! - s.pinVoltages["converter.GND"]!;
      const inputMw = vin * s.wireStates.inputFeed!.currentMa, outputMw = vout * s.wireStates.outputFeed!.currentMa;
      expect(s.shortCircuit).toBe(false);
      expect(s.wireStates.outputFeed!.currentMa).toBeCloseTo(100, 1);
      // 3 mW accommodates 1 mV/0.01 mA exported rounding and finite source resistance.
      expect(Math.abs(inputMw - (outputMw / efficiency + vin * quiescentMa))).toBeLessThan(3);
      expect(inputMw).toBeGreaterThanOrEqual(outputMw - 0.2);
      expect(s.totalCurrentMa).toBeCloseTo(s.wireStates.inputFeed!.currentMa, 0);
    }
  });

  it("propagates a switched external load through the converter without counting the output twice", () => {
    const converter: PowerProfileInput = { version: 1, kind: "converter",
      input: { pinId: "IN", returnPinId: "GND", minVoltageV: 6, maxVoltageV: 15 },
      output: { pinId: "OUT", returnPinId: "GND", voltageV: 5, maxCurrentMa: 1000 }, efficiency: 0.9, quiescentMa: 1 };
    const d = normalizeWiringSpec({ title: "Source-converter-board-switched load", boards: [source(12),
      box(profile({ type: "constant-current", typicalMa: 25, peakMa: 50 })),
      { id: "converter", name: "DC converter", kind: "module", powerProfile: converter,
        pins: { left: [{ id: "IN", role: "power_vin" }, { id: "GND", role: "gnd" }], right: [{ id: "OUT", role: "power_5v", voltage: "5V" }] } },
      { id: "switch", kind: "button" }, { id: "external", kind: "resistor", value: "100Ω", props: { resistanceOhms: 100 } },
    ], wires: [{ id: "inputFeed", from: "source.VCC", to: "converter.IN" }, { from: "source.GND", to: "converter.GND" },
      { id: "boardFeed", from: "converter.OUT", to: "load.VCC" }, { from: "load.GND", to: "converter.GND" },
      { from: "converter.OUT", to: "switch.A" }, { id: "switchedFeed", from: "switch.B", to: "external.A" }, { from: "external.B", to: "converter.GND" }] });
    const currents: number[] = [];
    for (const closed of [false, true]) {
      const s = simulateDiagram(d, { ...input, switchClosed: { switch: closed } });
      const vin = s.pinVoltages["converter.IN"]! - s.pinVoltages["converter.GND"]!;
      const vout = s.pinVoltages["converter.OUT"]! - s.pinVoltages["converter.GND"]!;
      const outputMa = s.wireStates.boardFeed!.currentMa + s.wireStates.switchedFeed!.currentMa;
      const inputMa = s.wireStates.inputFeed!.currentMa;
      expect(s.wireStates.boardFeed!.currentMa).toBeCloseTo(25, 1);
      expect(Math.abs(vin * inputMa - (vout * outputMa / 0.9 + vin))).toBeLessThan(3);
      expect(s.totalCurrentMa).toBeCloseTo(inputMa, 0);
      if (!closed) expect(s.wireStates.switchedFeed!.currentMa).toBeLessThan(0.01);
      currents.push(inputMa);
    }
    expect(currents[1]!).toBeGreaterThan(currents[0]! + 20);
  });
});

it("saved custom profiles retain mode, terminals and operating-point behavior", () => {
  const d = direct({ type: "constant-current", typicalMa: 37, peakMa: 90 });
  const raw = JSON.parse(JSON.stringify({ title: d.title, boards: d.boards.map(b => ({ id: b.id, ...boardToLibrarySpec(b) })), wires: [
    { id: "feed", from: "source.VCC", to: "load.VCC" }, { from: "load.GND", to: "source.GND" },
  ] }));
  const restored = normalizeWiringSpec(raw);
  expect(restored.boardMap.get("load")!.powerProfile).toEqual(d.boardMap.get("load")!.powerProfile);
  expect(restored.boardMap.get("load")!.pins.map(p => p.id)).toEqual(d.boardMap.get("load")!.pins.map(p => p.id));
  expect(simulateDiagram(restored, input).wireStates.feed!.currentMa).toBeCloseTo(37, 1);
});
