import { beforeAll, describe, expect, it } from "vitest";
import {
  canFlipBoardPins, computeDiagram, computePowerBudget, evaluateProposedWire,
  extractFirmwarePinMap, getBoardDatabaseEntry, normalizeWiringSpec,
  registerPartPackage, renderDiagramSvg, resolveBoardPin,
  DEFAULT_SIMULATION_INPUT, simulateDiagram,
} from "../index.js";
import { getPartCapabilities, isPartController, isPartGpioPin } from "../parts/registry.js";
import { board as ds18b20 } from "../parts/boards/analog--ds18b20-plus-to92.js";
import { board as tmp36 } from "../parts/boards/analog--tmp36gt9z-to92.js";
import { board as sht40 } from "../parts/boards/adafruit--sht40-4885.js";
import { board as bmp280 } from "../parts/boards/adafruit--bmp280-2651-qt.js";
import { board as bme680 } from "../parts/boards/adafruit--bme680-3660-qt.js";
import { board as scd41 } from "../parts/boards/adafruit--scd41-5190.js";
import { board as veml7700 } from "../parts/boards/adafruit--veml7700-4162-qt.js";
import { board as adxl345 } from "../parts/boards/adafruit--adxl345-1231-qt.js";
import { board as lsm6dsox } from "../parts/boards/adafruit--lsm6dsox-4438.js";

const records = [ds18b20, tmp36, sht40, bmp280, bme680, scd41, veml7700];
const regulatedBreakouts = [sht40, bmp280, bme680, scd41, veml7700, adxl345, lsm6dsox];
const diagram = (template: string) => normalizeWiringSpec({ title: "Sensor wiring", boards: [{ id: "sensor", template }] });

describe("exact environmental sensor package and breakout profiles", () => {
  beforeAll(() => {
    const missing = [...records, adxl345, lsm6dsox].filter(b => !getBoardDatabaseEntry(b.id));
    if (missing.length) registerPartPackage({ boards: missing });
  });

  // Independent manufacturer lead-number transcriptions, not interchangeable
  // three-terminal temperature sensors. TMP36 Figure4 is explicitly bottom view.
  it("keeps the two TO-92 pinouts and signal directions distinct", () => {
    const ds = diagram(ds18b20.id).boards[0]!;
    const tmp = diagram(tmp36.id).boards[0]!;
    expect(ds.pins.map(p => [p.id, p.row, p.role])).toEqual([
      ["GND", "TO92.1", "gnd"], ["DQ", "TO92.2", "other"], ["VDD", "TO92.3", "power_vcc"],
    ]);
    expect(tmp.pins.map(p => [p.id, p.row, p.role])).toEqual([
      ["VS", "TO92.1", "power_vcc"], ["VOUT", "TO92.2", "analog"], ["GND", "TO92.3", "gnd"],
    ]);
    expect(ds18b20.electrical?.defaultI2cAddress).toBeUndefined();
    expect(tmp36.electrical?.defaultI2cAddress).toBeUndefined();
    expect(resolveBoardPin(ds, "DQ")?.note).toMatch(/pull-up/);
    expect(resolveBoardPin(tmp, "VOUT")?.note).toMatch(/OUTPUT/);
  });

  it.each([sht40, scd41, veml7700])("preserves %s five-position PTH header", record => {
    const b = diagram(record.id).boards[0]!;
    expect(b.pins.map(p => p.id)).toEqual(["VIN", "3VO", "GND", "SCL", "SDA"]);
    expect(b.pins.map(p => p.row)).toEqual(["JP2.1", "JP2.2", "JP2.3", "JP2.4", "JP2.5"]);
    expect(resolveBoardPin(b, "3Vo")?.role).toBe("other");
    expect(resolveBoardPin(b, "3Vo")?.note).toMatch(/OUTPUT/);
  });

  it.each([bmp280, bme680])("keeps %s multiplexed SPI/I2C and direct 3.3V SDO", record => {
    const b = diagram(record.id).boards[0]!;
    expect(b.pins.map(p => p.id)).toEqual(["VIN", "3VO", "GND", "SCK", "SDO", "SDI", "CS"]);
    expect(b.pins.map(p => p.row)).toEqual(Array.from({ length: 7 }, (_, i) => `JP1.${i + 1}`));
    expect(resolveBoardPin(b, "SCL")?.id).toBe("SCK");
    expect(resolveBoardPin(b, "SDA")?.id).toBe("SDI");
    expect(resolveBoardPin(b, "MISO")?.id).toBe("SDO");
    expect(resolveBoardPin(b, "SDO")?.note).toMatch(/Direct 3.3V/);
    expect(record.electrical?.defaultI2cAddress).toBe("0x77");
    expect(record.electrical?.altI2cAddress).toBe("0x76");
  });

  it("retains independently documented fixed addresses and SCD41 jumper caveat", () => {
    expect([sht40, scd41, veml7700].map(r => r.electrical?.defaultI2cAddress)).toEqual(["0x44", "0x62", "0x10"]);
    expect(scd41.profile.notes.join(" ")).toMatch(/Rev A.*reversed/);
    expect(scd41.profile.notes.join(" ")).toMatch(/200mA/);
  });

  it.each(records.map(r => r.id))("keeps %s an honest reference peripheral", template => {
    const d = diagram(template);
    const b = d.boards[0]!;
    expect(new Set(b.pins.map(p => p.id)).size).toBe(b.pins.length);
    expect(canFlipBoardPins(b)).toBe(false);
    expect(isPartController(b)).toBe(false);
    expect(b.pins.every(p => !isPartGpioPin(b, p))).toBe(true);
    expect(extractFirmwarePinMap(d)).toEqual([]);
    expect(getPartCapabilities(b).hardwareAdapter).toBeNull();
    expect(getPartCapabilities(b).simulation).toBe("profile-dc");
    expect(b.powerProfile?.evidence?.basis).toBe("estimate");
    // Chip-only packages have a declared scenario; assembled breakouts retain unknown overhead.
    const needsAssemblyData = ![ds18b20.id,tmp36.id].includes(template);
    expect((computePowerBudget(d).unknownLoads ?? []).some(l => l.boardId === "sensor")).toBe(needsAssemblyData);
    for (const theme of ["light", "dark"] as const) {
      expect(renderDiagramSvg(computeDiagram(d), { theme })).not.toMatch(/NaN|Infinity/);
    }
  });

  it.each(records.map(r => r.id))("blocks 5V on %s conservative signal and direct-output pins", template => {
    const d = normalizeWiringSpec({ title: "Voltage check", boards: [
      { id: "sensor", template }, { id: "supply", kind: "battery", voltage: "5V" },
    ] });
    const b = d.boards.find(b => b.id === "sensor")!;
    for (const p of b.pins.filter(p => p.role !== "gnd" && p.id !== "VIN")) {
      expect(evaluateProposedWire(d, "supply.POS", `sensor.${p.id}`).status, p.id).toBe("block");
    }
  });

  it.each(regulatedBreakouts)("accepts documented 5V VIN on %s while protecting its 3Vo output", record => {
    const d = normalizeWiringSpec({ title: "Breakout input versus regulator output", boards: [
      { id: "sensor", template: record.id }, { id: "supply", kind: "battery", voltage: "5V" },
    ] });
    const b = d.boardMap.get("sensor")!;
    expect(resolveBoardPin(b, "VIN")?.voltage).toMatchObject({ min: 3, max: 5 });
    expect(resolveBoardPin(b, "3VO")?.voltage).toMatchObject({ min: 3.3, max: 3.3 });
    expect(evaluateProposedWire(d, "supply.POS", "sensor.VIN").status).toBe("ok");
    expect(evaluateProposedWire(d, "supply.POS", "sensor.3VO").status).toBe("block");
    for (const p of b.pins.filter(p => p.role !== "gnd" && p.id !== "VIN" && p.id !== "3VO")) {
      expect(evaluateProposedWire(d, "supply.POS", `sensor.${p.id}`).status, p.id).toBe("block");
    }
  });

  it.each([
    ["periodic-5s-average-5v", 11],
    ["lowpower-periodic-30s-average-5v", 2.8],
    ["single-shot-5min-average-5v", .36],
  ] as const)("powers SCD41 %s directly from 5V VIN with its documented %s mA average", (mode, averageMa) => {
    const profile = scd41.spec.powerProfile!;
    if (profile.kind !== "system") throw new Error("Expected regulated peripheral profile");
    const d = normalizeWiringSpec({ title: "SCD41 5V power and stock 3.3V bus", boards: [
      { id: "sensor", template: scd41.id, powerProfile: { ...profile, selectedMode: mode } }, { id: "supply", kind: "battery", voltage: "5V" },
    ], wires: [{ id: "feed", from: "supply.POS", to: "sensor.VIN" }, { from: "sensor.GND", to: "supply.NEG" }] });
    const s = simulateDiagram(d, { ...DEFAULT_SIMULATION_INPUT, powered: true, requireExplicitPowerSource: true });
    expect(s.shortCircuit).toBe(false);
    // The battery fixture has source resistance, so a small loaded droop is expected.
    expect(s.pinVoltages["sensor.VIN"]).toBeGreaterThan(4.98);
    expect(s.pinVoltages["sensor.VIN"]).toBeLessThanOrEqual(5);
    expect(s.pinVoltages["sensor.3VO"]).toBeCloseTo(3.3, 2);
    expect(s.wireStates.feed?.currentMa).toBeCloseTo(averageMa + .055, 1);
    expect(computePowerBudget(d).accounting?.complete).toBe(false);
    const p = d.boardMap.get("sensor")!.powerProfile!;
    if (p.kind !== "system") throw new Error("Expected regulated peripheral profile");
    expect(p.modes.find(m => m.id === mode)!.loads.find(l => l.id === "chip")).toMatchObject({ pinId: "VIN", nominalVoltageV: 5, minVoltageV: 4.9, maxVoltageV: 5.1 });
    expect(p.evidence?.conditions).toMatch(/operating limits are2.4–5.5V/);
    const peak = simulateDiagram(d, { ...DEFAULT_SIMULATION_INPUT, powered: true, requireExplicitPowerSource: true, powerProfileScenario: "peak" });
    expect(peak.wireStates.feed?.currentMa).toBeCloseTo(137.055, 1);
    expect(peak.alerts.some(a => a.code === "profile-range" && a.message.includes("chip"))).toBe(false);
  });

  it("diagnoses a 3.3V current scenario at 5V instead of silently changing the sensor mode", () => {
    const d = normalizeWiringSpec({ title: "Unsupported current-scenario voltage", boards: [
      { id: "sensor", template: scd41.id }, { id: "supply", kind: "battery", voltage: "5V" },
    ], wires: [{ id: "feed", from: "supply.POS", to: "sensor.VIN" }, { from: "sensor.GND", to: "supply.NEG" }] });
    const s = simulateDiagram(d, { ...DEFAULT_SIMULATION_INPUT, powered: true, requireExplicitPowerSource: true });
    expect(d.boardMap.get("sensor")!.powerProfile?.kind).toBe("system");
    expect(s.alerts.some(a => a.code === "profile-range" && /chip.*consumption is not predicted/.test(a.message))).toBe(true);
    expect(s.wireStates.feed?.currentMa).toBeCloseTo(.055, 2);
    expect(s.powerValidity?.valid).toBe(false);
  });
});
