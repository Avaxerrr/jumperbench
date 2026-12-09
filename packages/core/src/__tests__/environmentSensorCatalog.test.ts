import { beforeAll, describe, expect, it } from "vitest";
import {
  canFlipBoardPins, computeDiagram, computePowerBudget, evaluateProposedWire,
  extractFirmwarePinMap, getBoardDatabaseEntry, normalizeWiringSpec,
  registerPartPackage, renderDiagramSvg, resolveBoardPin,
} from "../index.js";
import { getPartCapabilities, isPartController, isPartGpioPin } from "../parts/registry.js";
import { board as ds18b20 } from "../parts/boards/analog--ds18b20-plus-to92.js";
import { board as tmp36 } from "../parts/boards/analog--tmp36gt9z-to92.js";
import { board as sht40 } from "../parts/boards/adafruit--sht40-4885.js";
import { board as bmp280 } from "../parts/boards/adafruit--bmp280-2651-qt.js";
import { board as bme680 } from "../parts/boards/adafruit--bme680-3660-qt.js";
import { board as scd41 } from "../parts/boards/adafruit--scd41-5190.js";
import { board as veml7700 } from "../parts/boards/adafruit--veml7700-4162-qt.js";

const records = [ds18b20, tmp36, sht40, bmp280, bme680, scd41, veml7700];
const diagram = (template: string) => normalizeWiringSpec({ title: "Sensor wiring", boards: [{ id: "sensor", template }] });

describe("exact environmental sensor package and breakout profiles", () => {
  beforeAll(() => {
    const missing = records.filter(b => !getBoardDatabaseEntry(b.id));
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
    expect(getPartCapabilities(b).simulation).toBe("unsupported");
    expect((computePowerBudget(d).unknownLoads ?? []).some(l => l.boardId === "sensor")).toBe(true);
    for (const theme of ["light", "dark"] as const) {
      expect(renderDiagramSvg(computeDiagram(d), { theme })).not.toMatch(/NaN|Infinity/);
    }
  });

  it.each(records.map(r => r.id))("blocks 5V in %s selected 3.3V profile", template => {
    const d = normalizeWiringSpec({ title: "Voltage check", boards: [
      { id: "sensor", template }, { id: "supply", kind: "battery", voltage: "5V" },
    ] });
    const b = d.boards.find(b => b.id === "sensor")!;
    for (const p of b.pins.filter(p => p.role !== "gnd")) {
      expect(evaluateProposedWire(d, "supply.POS", `sensor.${p.id}`).status, p.id).toBe("block");
    }
  });
});
