import { beforeAll, describe, expect, it } from "vitest";
import {
  canFlipBoardPins, computeDiagram, DEFAULT_SIMULATION_INPUT, evaluateProposedWire,
  extractFirmwarePinMap, getBoardDatabaseEntry, normalizeWiringSpec, registerPartPackage,
  renderDiagramSvg, resolveBoardPin, simulateDiagram, traceElectricalNet,
} from "../index.js";
import { getPartCapabilities, isPartController, isPartGpioPin } from "../parts/registry.js";
import { board as pir } from "../parts/boards/panasonic--ekmc1601111.js";
import { board as hall } from "../parts/boards/allegro--a3144eua.js";
import { board as dht } from "../parts/boards/aosong--dht22-bare-4pin.js";
import { board as ntc } from "../parts/boards/vishay--ntcle100e3103jb0.js";
import { board as ldr } from "../parts/boards/adafruit--cds-photocell-161.js";

const entries = [pir, hall, dht, ntc, ldr];
const diagram = (template: string) => normalizeWiringSpec({ title: "Sensor package reference", boards: [{ id: "sensor", template }] });

describe("bare common sensor package references", () => {
  beforeAll(() => {
    const missing = entries.filter(b => !getBoardDatabaseEntry(b.id));
    if (missing.length) registerPartPackage({ boards: missing });
  });

  it("uses Panasonic's named triangular leads rather than inventing an inline numbered header", () => {
    const b = diagram(pir.id).boards[0]!;
    expect(b.pins.filter(p => p.side === "left").map(p => [p.id, p.row])).toEqual([["GND", "BODY.GND"]]);
    expect(b.pins.filter(p => p.side === "right").map(p => [p.id, p.row])).toEqual([["VDD", "BODY.VDD"], ["OUT", "BODY.OUT"]]);
    expect(pir.profile.notes.join(" ")).toMatch(/bottom.*GND.*lower-left.*VDD.*upper-right.*OUT.*lower-right/);
    expect(pir.profile.notes.join(" ")).toMatch(/100uA/);
    expect(pir.profile.notes.join(" ")).toMatch(/30s/);
    expect(pir.profile.notes.join(" ")).toMatch(/DISCONTINUED/);
  });

  it("retains the original branded-side Hall pinout and legacy supply distinction", () => {
    const b = diagram(hall.id).boards[0]!;
    expect(b.pins.map(p => [p.id, p.row, p.role])).toEqual([
      ["VCC", "UA.1", "power_vcc"], ["GND", "UA.2", "gnd"], ["OUT", "UA.3", "other"],
    ]);
    expect(resolveBoardPin(b, "VCC")?.voltage?.max).toBe(5);
    expect(resolveBoardPin(b, "OUT")?.voltage?.max).toBe(3.3);
    expect(hall.profile.notes.join(" ")).toMatch(/31 October 2005/);
    expect(hall.profile.notes.join(" ")).toMatch(/A1104/);
    expect(resolveBoardPin(b, "OUT")?.note).toMatch(/pull-up/);
  });

  it("preserves DHT22 four physical leads including the mandatory NC position", () => {
    const b = diagram(dht.id).boards[0]!;
    expect(b.pins.map(p => [p.id, p.row])).toEqual([["VDD", "SIP.1"], ["DATA", "SIP.2"], ["NC", "SIP.3"], ["GND", "SIP.4"]]);
    expect(resolveBoardPin(b, "NC")?.unused).toBe(true);
    expect(resolveBoardPin(b, "DATA")?.role).toBe("other");
    expect(dht.profile.usb).toMatch(/not Dallas 1-Wire/);
    expect(dht.electrical?.defaultI2cAddress).toBeUndefined();
  });

  it.each([ntc, ldr])("keeps $model passive and nonpolar without invented power pins", entry => {
    const b = diagram(entry.id).boards[0]!;
    expect(b.pins.map(p => p.id)).toEqual(["A", "B"]);
    expect(b.pins.every(p => p.role === "other")).toBe(true);
    expect(resolveBoardPin(b, "VCC")).toBeUndefined();
    expect(resolveBoardPin(b, "GND")).toBeUndefined();
    expect(traceElectricalNet(diagram(entry.id), "sensor.A").pinRefs.has("sensor.B")).toBe(false);
  });

  it("uses the documented nominal NTC resistance only at its explicit reference condition", () => {
    const d = normalizeWiringSpec({ title: "25C NTC divider", boards: [
      { id: "sensor", template: ntc.id }, { id: "source", kind: "battery", voltage: "3.3V" },
      { id: "lower", kind: "resistor", props: { resistanceOhms: 10000 } },
    ], wires: [
      { from: "source.POS", to: "sensor.A" }, { from: "sensor.B", to: "lower.A" },
      { from: "lower.B", to: "source.NEG" },
    ] });
    const sim = simulateDiagram(d, DEFAULT_SIMULATION_INPUT);
    expect(sim.pinVoltages["lower.A"]).toBeCloseTo(1.65, 2);
    expect(ntc.profile.notes.join(" ")).toMatch(/25°C.*10000 ohm/);
    expect(ntc.profile.notes.join(" ")).toMatch(/3977K/);
    expect(ntc.simulation?.readout).toBeUndefined();
  });

  it("keeps vendor photocell source disagreement visible without a fabricated lux model", () => {
    const b = diagram(ldr.id).boards[0]!;
    expect(getPartCapabilities(b).simulation).toBe("model");
    expect(typeof ldr.simulation?.stamp).toBe("function");
    expect(b.props!.resistanceOhms).toBe(10000);
    expect(ldr.profile.notes.join(" ")).toMatch(/MJ5516/);
    expect(ldr.profile.notes.join(" ")).toMatch(/not.*calibrated lux/);
  });

  it("keeps separate Hall supply and open-collector pull-up voltage limits", () => {
    const make = (v: string) => normalizeWiringSpec({ title: "Hall domains", boards: [
      { id: "sensor", template: hall.id }, { id: "source", kind: "battery", voltage: v },
    ] });
    expect(evaluateProposedWire(make("3.3V"), "source.POS", "sensor.VCC").status).toBe("block");
    expect(evaluateProposedWire(make("5V"), "source.POS", "sensor.VCC").status).not.toBe("block");
    expect(evaluateProposedWire(make("5V"), "source.POS", "sensor.OUT").status).toBe("block");
  });

  it.each(entries.map(e => e.id))("keeps %s an honest sensor reference", template => {
    const d = diagram(template), b = d.boards[0]!;
    expect(isPartController(b)).toBe(false);
    expect(canFlipBoardPins(b)).toBe(false);
    expect(b.pins.every(p => !isPartGpioPin(b, p))).toBe(true);
    expect(extractFirmwarePinMap(d)).toEqual([]);
    expect(getPartCapabilities(b).hardwareAdapter).toBeNull();
    if(template===ldr.id)expect(typeof getBoardDatabaseEntry(template)?.simulation?.readout).toBe("function");
    else expect(getBoardDatabaseEntry(template)?.simulation?.readout).toBeUndefined();
    for (const theme of ["light", "dark"] as const) expect(renderDiagramSvg(computeDiagram(d), { theme })).not.toMatch(/NaN|Infinity/);
  });
});
