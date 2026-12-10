import { expect, it } from "vitest";
import { DEFAULT_SIMULATION_INPUT, getAllComponentTemplates, normalizeWiringSpec, simulateDiagram, type PowerProfileInput, type WiringSpecInput } from "../index.js";

const input = { ...DEFAULT_SIMULATION_INPUT, powered: true, requireExplicitPowerSource: true };
const source = (id: string, volts: number): WiringSpecInput["boards"][number] => ({
  id, kind: "psu", voltage: `${volts}V`, props: { outputVoltageV: volts }, pins: { right: ["VCC", "GND"] },
});
const converter = (enabled: boolean): WiringSpecInput["boards"][number] => ({
  id: "reg", name: "Converter boundary", kind: "module", pins: { left: ["IN", "GND"], right: ["OUT"] },
  powerProfile: { version: 1, kind: "converter", input: { pinId: "IN", returnPinId: "GND", minVoltageV: 6, maxVoltageV: 15 },
    output: { pinId: "OUT", returnPinId: "GND", voltageV: 3.3, maxCurrentMa: 500 }, efficiency: 0.9, quiescentMa: 1, enabled },
});

it.each([false, true])("flags output backfeed while the converter is disabled or lacks input (enabled=%s)", enabled => {
  const d = normalizeWiringSpec({ title: "Unpowered output externally driven", boards: [converter(enabled), source("back", 5)],
    wires: [{ from: "back.VCC", to: "reg.OUT" }, { from: "back.GND", to: "reg.GND" }] });
  const s = simulateDiagram(d, input);
  expect(s.pinVoltages["reg.OUT"]! - s.pinVoltages["reg.GND"]!).toBeGreaterThan(4.9);
  expect(s.alerts.some(alert => alert.code === "profile-backfeed" && alert.boardId === "reg")).toBe(true);
  expect(s.profileValidity?.valid).toBe(false);
});

it("conserves a legacy bundled-MCU supply and labels uncharacterized internal conversion as estimated", () => {
  const bench = getAllComponentTemplates().find(template => template.templateId === "bench-psu")!.spec;
  // Deliberately exercise legacy compatibility rather than inheriting the new
  // stock UNO system profile (covered by the board-specific path regressions).
  const d = normalizeWiringSpec({ title: "Legacy USB boundary", boards: [{ ...bench, id: "source" }, { id: "uno", template: "arduino/uno-r3", powerProfile: null }],
    wires: [{ id: "usb", from: "source.USB", to: "uno.USB" }] });
  const s = simulateDiagram(d, input);
  expect(s.wireStates.usb!.currentMa).toBeGreaterThan(40);
  expect(s.psuChannels!["source.USB"]!.currentMa).toBeGreaterThan(40);
  expect(s.powerValidity?.issues.some(alert => alert.code === "power-legacy-estimate")).toBe(true);
  expect(s.powerValidity?.valid).toBe(true);
  expect(s.powerValidity?.estimated).toBe(true);
  expect(s.totalInputPowerMw).toBeGreaterThan(220);
  expect(s.totalInputPowerMw).toBeLessThan(226);
});

it("retains valid source-side power for an explicit DC load with no legacy boundary", () => {
  const powerProfile: PowerProfileInput = { version: 1, kind: "load", selectedMode: "run", modes: [{ id: "run", loads: [{ id: "main", pinId: "VCC", returnPinId: "GND", nominalVoltageV: 5, minVoltageV: 4, maxVoltageV: 6,
    model: { type: "constant-current", typicalMa: 20, peakMa: 20 } }] }] };
  const d = normalizeWiringSpec({ title: "Explicit boundary", boards: [source("source", 5), { id: "load", kind: "module", pins: { left: ["VCC", "GND"] }, powerProfile }],
    wires: [{ id: "feed", from: "source.VCC", to: "load.VCC" }, { from: "source.GND", to: "load.GND" }] });
  const s = simulateDiagram(d, input);
  expect(s.powerValidity?.valid).toBe(true);
  expect(s.wireStates.feed!.currentMa).toBeCloseTo(20, 1);
  expect(s.totalInputPowerMw).toBeGreaterThan(98);
  expect(s.totalInputPowerMw).toBeLessThan(101);
});

it.each([{ sourcePin: "USB", role: "usb_power", volts: 5 }, { sourcePin: "DC_OUT", role: "barrel_power", volts: 9 }] as const)("powers an aggregate profile through a bench $sourcePin bundled cable", ({ sourcePin, role, volts }) => {
  const bench = getAllComponentTemplates().find(template => template.templateId === "bench-psu")!.spec;
  const d = normalizeWiringSpec({ title: "Bundled profile boundary", boards: [{ ...bench, id: "source" }, {
    id: "load", kind: "module", pins: { left: [{ id: "PORT", role, voltage: `${volts}V` }, { id: "GND", role: "gnd" }] },
    powerProfile: { version: 1, kind: "load", selectedMode: "run", modes: [{ id: "run", loads: [{ id: "main", pinId: "PORT", returnPinId: "GND", nominalVoltageV: volts,
      minVoltageV: volts - 1, maxVoltageV: volts + 1, model: { type: "constant-current", typicalMa: 20, peakMa: 20 } }] }] },
  }], wires: [{ id: "feed", from: `source.${sourcePin}`, to: "load.PORT" }] });
  const s = simulateDiagram(d, input);
  expect(s.converged).toBe(true);
  expect(s.powerValidity?.valid).toBe(true);
  expect(s.boardStates.load!.active).toBe(true);
  expect(s.wireStates.feed!.currentMa).toBeCloseTo(20, 1);
  const physical = s.sourcePower!.find(source => source.boardId === "source" && source.pinRef === `source.${sourcePin}`)!;
  expect(s.psuChannels![`source.${sourcePin}`]!.currentMa).toBeCloseTo(20, 1);
  expect(physical.currentMa).toBeCloseTo(20, 1);
  expect(Math.abs(physical.powerMw - volts * 20)).toBeLessThan(1);
});

it("provides a solver-internal bundled return for the stock USB source without changing its terminals", () => {
  const preset = getAllComponentTemplates().find(template => template.templateId === "supply-usb-5v")!.spec;
  const d = normalizeWiringSpec({ title: "USB source virtual return", boards: [{ ...preset, id: "source" }, {
    id: "load", kind: "module", pins: { left: [{ id: "PORT", role: "usb_power", voltage: "5V" }, { id: "GND", role: "gnd" }] },
    powerProfile: { version: 1, kind: "load", selectedMode: "run", modes: [{ id: "run", loads: [{ id: "main", pinId: "PORT", returnPinId: "GND", nominalVoltageV: 5,
      minVoltageV: 4, maxVoltageV: 6, model: { type: "constant-current", typicalMa: 20, peakMa: 20 } }] }] },
  }], wires: [{ id: "feed", from: "source.USB", to: "load.PORT" }] });
  const s = simulateDiagram(d, input);
  expect(s.converged).toBe(true);
  expect(s.powerValidity?.valid).toBe(true);
  expect(s.wireStates.feed!.currentMa).toBeCloseTo(20, 1);
  expect(s.sourcePower).toHaveLength(1);
  expect(s.totalInputPowerMw).toBeGreaterThan(98);
  expect(s.totalInputPowerMw).toBeLessThan(101);
  expect(d.boardMap.get("source")!.pins.map(pin => pin.id)).toEqual(["USB"]);
});

it.each([false, true])("does not let a disconnected profile suppress a stiff-source copper short (profile=%s)", withProfile => {
  const s = source("source", 5); s.props!.internalResistanceOhms = 0.001;
  const disconnected: WiringSpecInput["boards"][number] = { id: "unused", kind: "module", pins: { left: ["VCC", "GND"] }, powerProfile: { version: 1, kind: "load", selectedMode: "off", modes: [{ id: "off", loads: [{
    id: "main", pinId: "VCC", returnPinId: "GND", nominalVoltageV: 5, minVoltageV: 1, maxVoltageV: 6, model: { type: "constant-current", typicalMa: 0, peakMa: 0 },
  }] }] } };
  const d = normalizeWiringSpec({ title: "Copper short remains a short", boards: withProfile ? [s, disconnected] : [s], wires: [{ id: "short", from: "source.VCC", to: "source.GND" }] });
  const result = simulateDiagram(d, input);
  expect(result.totalCurrentMa).toBeGreaterThan(40000);
  expect(result.shortCircuit).toBe(true);
  expect(result.alerts.some(alert => alert.severity === "error" && alert.boardId === "source")).toBe(true);
});

it("retains signed source absorption separately from gross delivered input power", () => {
  const high = source("high", 5), low = source("low", 3);
  high.props!.internalResistanceOhms = 1; low.props!.internalResistanceOhms = 1;
  const d = normalizeWiringSpec({ title: "Signed source powers", boards: [high, low], wires: [
    { from: "high.VCC", to: "low.VCC" }, { from: "high.GND", to: "low.GND" },
  ] });
  const s = simulateDiagram(d, input), readings = s.sourcePower!;
  expect(readings).toHaveLength(2);
  expect(readings.find(source => source.boardId === "high")!.powerMw).toBeGreaterThan(0);
  expect(readings.find(source => source.boardId === "low")!.powerMw).toBeLessThan(0);
  expect(s.totalInputPowerMw).toBeCloseTo(readings.reduce((sum, source) => sum + Math.max(0, source.powerMw), 0), 6);
});

it.each([false, true])("distinguishes a closed-contact short from a supported 3A profile load (closed=%s)", closed => {
  const s = source("source", 5); s.props!.internalResistanceOhms = 0.001; s.props!.maxCurrentA = 10;
  const load: WiringSpecInput["boards"][number] = { id: "load", kind: "module", pins: { left: ["VCC", "GND"] }, powerProfile: { version: 1, kind: "load", selectedMode: "run", modes: [{ id: "run", loads: [{
    id: "main", pinId: "VCC", returnPinId: "GND", nominalVoltageV: 5, minVoltageV: 1, maxVoltageV: 6, model: { type: "constant-current", typicalMa: 3000, peakMa: 3000 },
  }] }] } };
  const d = normalizeWiringSpec({ title: "Contact short versus rated load", boards: [s, load, { id: "switch", kind: "button" }], wires: [
    { id: "loadFeed", from: "source.VCC", to: "load.VCC" }, { from: "load.GND", to: "source.GND" },
    { from: "source.VCC", to: "switch.A" }, { from: "switch.B", to: "source.GND" },
  ] });
  const result = simulateDiagram(d, { ...input, switchClosed: { switch: closed } });
  expect(result.wireStates.loadFeed!.currentMa).toBeCloseTo(3000, 1);
  expect(result.shortCircuit).toBe(closed);
  if (closed) expect(result.totalCurrentMa).toBeGreaterThan(10000);
  else expect(result.converged).toBe(true);
});

it.each([{ sourcePin: "USB", role: "usb_power", volts: 5, enabled: "usbEnabled", limit: "usbCurrentA" }, { sourcePin: "DC_OUT", role: "barrel_power", volts: 9, enabled: "barrelEnabled", limit: "barrelCurrentA" }] as const)("honors disabled $sourcePin when supplying a profile", ({ sourcePin, role, volts, enabled }) => {
  const bench = getAllComponentTemplates().find(template => template.templateId === "bench-psu")!.spec;
  const d = normalizeWiringSpec({ title: "Disabled bundled profile source", boards: [{ ...bench, id: "source", props: { ...bench.props, [enabled]: false } }, {
    id: "load", kind: "module", pins: { left: [{ id: "PORT", role }, { id: "GND", role: "gnd" }] },
    powerProfile: { version: 1, kind: "load", selectedMode: "run", modes: [{ id: "run", loads: [{ id: "main", pinId: "PORT", returnPinId: "GND", nominalVoltageV: volts,
      minVoltageV: volts - 1, maxVoltageV: volts + 1, model: { type: "constant-current", typicalMa: 20, peakMa: 20 } }] }] },
  }], wires: [{ id: "feed", from: `source.${sourcePin}`, to: "load.PORT" }] });
  const s = simulateDiagram(d, input);
  expect(s.boardStates.load!.active).toBe(false);
  expect(s.psuChannels![`source.${sourcePin}`]!.enabled).toBe(false);
  expect(s.wireStates.feed!.currentMa).toBeLessThan(0.01);
});

it.each([{ sourcePin: "USB", role: "usb_power", volts: 5, limit: "usbCurrentA" }, { sourcePin: "DC_OUT", role: "barrel_power", volts: 9, limit: "barrelCurrentA" }] as const)("applies the configured $sourcePin channel limit to a physical profile load", ({ sourcePin, role, volts, limit }) => {
  const bench = getAllComponentTemplates().find(template => template.templateId === "bench-psu")!.spec;
  const d = normalizeWiringSpec({ title: "Bundled profile current limit", boards: [{ ...bench, id: "source", props: { ...bench.props, [limit]: 0.01 } }, {
    id: "load", kind: "module", pins: { left: [{ id: "PORT", role }, { id: "GND", role: "gnd" }] },
    powerProfile: { version: 1, kind: "load", selectedMode: "run", modes: [{ id: "run", loads: [{ id: "main", pinId: "PORT", returnPinId: "GND", nominalVoltageV: volts,
      minVoltageV: volts - 1, maxVoltageV: volts + 1, model: { type: "constant-current", typicalMa: 20, peakMa: 20 } }] }] },
  }], wires: [{ id: "feed", from: `source.${sourcePin}`, to: "load.PORT" }] });
  const s = simulateDiagram(d, input);
  expect(s.psuChannels![`source.${sourcePin}`]!.currentLimited).toBe(true);
  expect(s.psuChannels![`source.${sourcePin}`]!.enabled).toBe(false);
  expect(s.boardStates.load!.active).toBe(false);
  expect(s.alerts.some(alert => alert.message.includes("output tripped"))).toBe(true);
});
