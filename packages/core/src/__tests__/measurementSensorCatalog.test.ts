import { beforeAll, describe, expect, it } from "vitest";
import {
  canFlipBoardPins, computeDiagram, DEFAULT_SIMULATION_INPUT, evaluateProposedWire,
  extractFirmwarePinMap, getBoardDatabaseEntry, lookupPinProfile, normalizeWiringSpec,
  registerPartPackage, renderDiagramSvg, resolveBoardPin, simulateDiagram, traceElectricalNet,
} from "../index.js";
import { getPartCapabilities, isPartController, isPartGpioPin } from "../parts/registry.js";
import { board as tof } from "../parts/boards/adafruit--vl53l0x-3317-qt.js";
import { board as adxl } from "../parts/boards/adafruit--adxl345-1231-qt.js";
import { board as imu } from "../parts/boards/adafruit--lsm6dsox-4438.js";
import { board as adc } from "../parts/boards/adafruit--ads1115-1085-qt.js";
import { board as ina } from "../parts/boards/adafruit--ina219-904-qt.js";
import { board as hx } from "../parts/boards/sparkfun--hx711-sen-13879.js";
import { board as pm } from "../parts/boards/plantower--pms5003.js";

const records = [tof, adxl, imu, adc, ina, hx, pm];
const diagram = (template: string) => normalizeWiringSpec({ title: "Measurement wiring", boards: [{ id: "sensor", template }] });
// Independent vendor CAD coordinate / connector-number transcription. QT socket
// contacts are reference-only, not duplicate invented breadboard terminals.
const layouts = [
  { entry: tof, bottom: ["VIN", "GND", "SCL", "SDA", "GPIO", "SHDN"], top: [] },
  { entry: adxl, bottom: ["VIN", "3VO", "GND", "SCL", "SDA", "INT1"], top: ["GND_JP2_1", "INT2", "SDO", "CS"] },
  { entry: imu, bottom: ["VIN", "3VO", "GND", "SCL", "SDA", "SDO", "CS", "INT1", "INT2"], top: ["SCX", "SDX", "OCS_AUX", "SDO_AUX", "GND_JP2_1"] },
  { entry: adc, bottom: ["VIN", "GND", "SCL", "SDA", "ADDR", "ALRT"], top: ["AVDD", "AIN3", "AIN2", "AIN1", "AIN0", "AGND"] },
  { entry: ina, bottom: ["VIN", "GND", "SCL", "SDA", "VIN_MINUS", "VIN_PLUS"], top: ["VIN_MINUS_J1_1", "VIN_PLUS_J1_2"] },
  { entry: pm, bottom: ["VCC", "GND", "SET", "RXD", "TXD", "RESET", "NC_7", "NC_8"], top: [] },
];

describe("exact measurement, motion and particulate sensor variants", () => {
  beforeAll(() => {
    const missing = records.filter(b => !getBoardDatabaseEntry(b.id));
    if (missing.length) registerPartPackage({ boards: missing });
  });

  it.each(layouts)("preserves $entry.model exact connector groups", ({ entry, bottom, top }) => {
    const b = diagram(entry.id).boards[0]!;
    expect(b.pins.filter(p => p.side === "bottom").map(p => p.id)).toEqual(bottom);
    expect(b.pins.filter(p => p.side === "top").map(p => p.id)).toEqual(top);
    expect(new Set(b.pins.map(p => p.id)).size).toBe(bottom.length + top.length);
    expect(new Set(b.pins.map(p => p.row)).size).toBe(b.pins.length);
  });

  it("keeps the QT VL53L0X six-pin layout and unshifted 2.8V interrupt", () => {
    const b = diagram(tof.id).boards[0]!;
    expect(resolveBoardPin(b, "2V8")).toBeUndefined();
    const irq = resolveBoardPin(b, "GPIO")!;
    expect(irq.voltage?.max).toBe(2.8);
    expect(lookupPinProfile(b, irq)?.maxVoltage).toBe("2.8V");
    expect(resolveBoardPin(b, "XSHUT")?.row).toBe("JP2.6");
    expect(tof.electrical?.defaultI2cAddress).toBe("0x29");
    expect(tof.profile.notes.join(" ")).toMatch(/returns to 0x29/);
  });

  it("preserves rotated IMU auxiliary order and avoids claiming an independent host bus", () => {
    const b = diagram(imu.id).boards[0]!;
    expect(b.pins.filter(p => p.side === "top").map(p => p.row)).toEqual(["JP2.5", "JP2.4", "JP2.3", "JP2.2", "JP2.1"]);
    expect(b.pins.filter(p => p.id.endsWith("_AUX")).every(p => p.role === "other")).toBe(true);
    expect(resolveBoardPin(b, "D0")?.id).toBe("SDO");
    expect(imu.electrical?.defaultI2cAddress).toBe("0x6A");
    expect(imu.electrical?.altI2cAddress).toBe("0x6B");
    expect([adxl.electrical?.defaultI2cAddress, adxl.electrical?.altI2cAddress]).toEqual(["0x53", "0x1D"]);
  });

  it("keeps ADC analog supply outputs distinct from four input channels", () => {
    const d = diagram(adc.id), b = d.boards[0]!;
    expect(b.pins.filter(p => p.role === "analog").map(p => p.id)).toEqual(["AIN3", "AIN2", "AIN1", "AIN0"]);
    expect(resolveBoardPin(b, "A+")?.id).toBe("AVDD");
    expect(resolveBoardPin(b, "A-")?.id).toBe("AGND");
    expect(resolveBoardPin(b, "A0")?.id).toBe("AIN0");
    expect(resolveBoardPin(b, "A0")?.voltage).toMatchObject({ min: 0, max: 3.3 });
    expect(traceElectricalNet(d, "sensor.VIN").pinRefs.has("sensor.AVDD")).toBe(true);
    expect(traceElectricalNet(d, "sensor.GND").pinRefs.has("sensor.AGND")).toBe(true);
    expect(traceElectricalNet(d, "sensor.AIN0").pinRefs.has("sensor.AIN1")).toBe(false);
    expect(adc.profile.notes.join(" ")).toMatch(/PGA range.*does not permit/);
  });

  it("preserves HX711 split supplies, bridge outputs and non-SPI clock/data", () => {
    const d = diagram(hx.id), b = d.boards[0]!;
    expect(b.pins.filter(p => p.side === "left").map(p => [p.id, p.row])).toEqual([
      ["E_PLUS", "JP4.5"], ["E_MINUS", "JP4.4"], ["A_MINUS", "JP4.3"], ["A_PLUS", "JP4.2"], ["SHIELD", "JP4.1"],
    ]);
    expect(b.pins.filter(p => p.side === "right").map(p => p.id)).toEqual(["VDD", "VCC", "DAT", "SCK", "GND"]);
    expect(b.pins.filter(p => p.role.startsWith("spi_") || p.role.startsWith("i2c_") || p.role.startsWith("uart_"))).toHaveLength(0);
    expect(traceElectricalNet(d, "sensor.VDD").pinRefs.has("sensor.VCC")).toBe(false);
    expect(traceElectricalNet(d, "sensor.E_MINUS").pinRefs.has("sensor.GND")).toBe(true);
    expect(resolveBoardPin(b, "E+")?.role).toBe("other");
    expect(resolveBoardPin(b, "VDD")?.voltage?.max).toBe(3.3);
    expect(resolveBoardPin(b, "VCC")?.voltage?.max).toBe(5);
  });

  it("keeps INA219 duplicate terminals together without tracing through its shunt", () => {
    const d = diagram(ina.id);
    for (const p of d.boards[0]!.pins.filter(p => p.role === "analog")) expect(p.voltage).toMatchObject({ min: 0, max: 26 });
    expect(traceElectricalNet(d, "sensor.VIN_PLUS").pinRefs.has("sensor.VIN_PLUS_J1_2")).toBe(true);
    expect(traceElectricalNet(d, "sensor.VIN_MINUS").pinRefs.has("sensor.VIN_MINUS_J1_1")).toBe(true);
    expect(traceElectricalNet(d, "sensor.VIN_PLUS").pinRefs.has("sensor.VIN_MINUS")).toBe(false);
    expect(traceElectricalNet(d, "sensor.VIN_PLUS").pinRefs.has("sensor.VIN")).toBe(false);
  });

  it("stamps the actual 0.1-ohm INA219 shunt instead of opening or shorting the load path", () => {
    const d = normalizeWiringSpec({ title: "Shunt DC path", boards: [
      { id: "sensor", template: ina.id }, { id: "source", kind: "psu", props: { outputVoltageV: 5 } },
      { id: "load", kind: "resistor", props: { resistanceOhms: 10 } },
    ], wires: [
      { from: "source.VCC", to: "sensor.VIN_PLUS" }, { from: "sensor.VIN_MINUS", to: "load.A" },
      { from: "load.B", to: "source.GND" }, { from: "sensor.GND", to: "source.GND" },
    ] });
    const sim = simulateDiagram(d, DEFAULT_SIMULATION_INPUT);
    const upstream = sim.pinVoltages["sensor.VIN_PLUS"]!;
    const downstream = sim.pinVoltages["sensor.VIN_MINUS"]!;
    // The generic supply also includes source impedance. Verify the independent
    // 0.1-ohm/10-ohm divider ratio rather than assuming an ideal 5V source.
    expect(upstream).toBeGreaterThan(4.5);
    expect(downstream / upstream).toBeCloseTo(10 / 10.1, 3);
    expect(upstream - downstream).toBeGreaterThan(0.045);
    expect(upstream - downstream).toBeLessThan(0.055);
    expect(ina.simulation?.readout).toBeUndefined();
  });

  it("enforces separate power, analog and digital voltage ceilings", () => {
    const make = (template: string, v: number) => normalizeWiringSpec({ title: "Domain check", boards: [
      { id: "sensor", template }, { id: "source", kind: "battery", voltage: `${v}V` },
    ] });
    for (const id of ["SET", "RXD", "TXD", "RESET"]) expect(evaluateProposedWire(make(pm.id, 5), "source.POS", `sensor.${id}`).status, id).toBe("block");
    expect(evaluateProposedWire(make(pm.id, 5), "source.POS", "sensor.VCC").status).not.toBe("block");
    expect(evaluateProposedWire(make(hx.id, 5), "source.POS", "sensor.VDD").status).toBe("block");
    expect(evaluateProposedWire(make(hx.id, 5), "source.POS", "sensor.VCC").status).not.toBe("block");
    expect(evaluateProposedWire(make(tof.id, 3.3), "source.POS", "sensor.GPIO").status).toBe("block");
    expect(evaluateProposedWire(make(adc.id, 5), "source.POS", "sensor.AIN0").status).toBe("block");
    expect(evaluateProposedWire(make(ina.id, 24), "source.POS", "sensor.VIN_PLUS").status).not.toBe("block");
    expect(evaluateProposedWire(make(ina.id, 27), "source.POS", "sensor.VIN_PLUS").status).toBe("block");
    expect(evaluateProposedWire(make(ina.id, 5), "source.POS", "sensor.VIN").status).toBe("block");
  });

  it("leaves the PMS5003 two NC positions unused and preserves UART aliases", () => {
    const b = diagram(pm.id).boards[0]!;
    expect(["NC_7", "NC_8"].every(id => resolveBoardPin(b, id)?.unused)).toBe(true);
    expect(resolveBoardPin(b, "RX")?.id).toBe("RXD");
    expect(resolveBoardPin(b, "TX")?.id).toBe("TXD");
    expect(pm.electrical?.defaultI2cAddress).toBeUndefined();
  });

  it.each(records.map(r => r.id))("keeps %s a reference peripheral with only declared passive paths", template => {
    const d = diagram(template), b = d.boards[0]!;
    expect(isPartController(b)).toBe(false);
    expect(canFlipBoardPins(b)).toBe(false);
    expect(b.pins.every(p => !isPartGpioPin(b, p))).toBe(true);
    expect(extractFirmwarePinMap(d)).toEqual([]);
    expect(getPartCapabilities(b).hardwareAdapter).toBeNull();
    const entry = getBoardDatabaseEntry(template)!;
    expect(entry.simulation?.readout).toBeUndefined();
    expect(entry.electrical?.typicalMa).toBeUndefined();
    expect(entry.electrical?.peakMa).toBeUndefined();
    for (const theme of ["light", "dark"] as const) expect(renderDiagramSvg(computeDiagram(d), { theme })).not.toMatch(/NaN|Infinity/);
  });
});
