import { beforeAll, describe, expect, it } from "vitest";
import {
  canFlipBoardPins, computeDiagram, computePowerBudget, evaluateProposedWire,
  extractFirmwarePinMap, getBoardDatabaseEntry, lookupPinProfile,
  normalizeWiringSpec, registerPartPackage, renderDiagramSvg, resolveBoardPin,
  traceElectricalNet,
} from "../index.js";
import { getPartCapabilities, hasPartControl, isPartController, isPartGpioPin } from "../parts/registry.js";
import { board as f10 } from "../parts/boards/ublox--max-f10s-00b-00.js";
import { board as m10 } from "../parts/boards/ublox--max-m10s-00b-01.js";
import { board as sparkfun } from "../parts/boards/ublox--sparkfun-max-m10s-gps-18037.js";

const records = [f10, m10, sparkfun];
// Independent transcription of both manufacturer Table10 pin diagrams, top view.
// F10 R03 / M10 R08: eighteen LCC pads, not an invented four-pin breakout.
const left = ["GND_10", "RF_IN", "GND_12", "LNA_EN", "VCC_RF", "VIO_SEL", "SDA", "SCL", "SAFEBOOT_N"];
const right = ["RESET_N", "VCC", "V_IO", "V_BCKP", "EXTINT", "TIMEPULSE", "RXD", "TXD", "GND_1"];
// SparkFun v10 Eagle .brd: actual rotated pad coordinates + signal contactrefs.
const sparkfunSides = {
  left: ["GND_J5_1", "3V3", "SAFEBOOT_N", "TXD", "RXD", "TIMEPULSE", "EXTINT", "RESET_N"],
  top: ["SCL", "SDA", "3V3_J3_2", "GND_J3_1"],
  bottom: ["NC_J1_1", "TXD_J1_2", "RXD_J1_3", "3V3_J1_4", "NC_J1_5", "GND_J1_6"],
  right: ["RF_IN", "GND_SMA"],
};
const diagram = (template: string) => normalizeWiringSpec({ title: "GNSS wiring", boards: [{ id: "gnss", template }] });

describe("exact u-blox GNSS modules and SparkFun breakout", () => {
  beforeAll(() => {
    // Allows focused testing before startup registration; once integrated, use the
    // actual built-in entries instead of silently replacing registered records.
    const missing = records.filter(b => !getBoardDatabaseEntry(b.id));
    if (missing.length) registerPartPackage({ boards: missing });
  });

  it.each([f10.id, m10.id])("preserves %s manufacturer LCC pad order and voltage-selector identity", template => {
    const b = diagram(template).boards[0]!;
    expect(b.pins.filter(p => p.side === "left").map(p => p.id)).toEqual(left);
    expect(b.pins.filter(p => p.side === "right").map(p => p.id)).toEqual(right);
    expect(b.pins).toHaveLength(18);
    expect(new Set(b.pins.map(p => p.id)).size).toBe(18);
    left.forEach((id, i) => expect(resolveBoardPin(b, id)?.row).toBe(`LCC.${i + 10}`));
    right.forEach((id, i) => expect(resolveBoardPin(b, id)?.row).toBe(`LCC.${9 - i}`));
    expect(resolveBoardPin(b, "VIO_SEL")?.row).toBe("LCC.15");
    expect(resolveBoardPin(b, "VIO_SEL")?.unused).toBe(false);
    expect(resolveBoardPin(b, "V_ANT")).toBeUndefined();
    expect(b.pins.filter(p => p.role === "gnd")).toHaveLength(3);
    expect(canFlipBoardPins(b)).toBe(false);
  });

  it("preserves SparkFun physical PTH groups and unconnected serial positions", () => {
    const b = diagram(sparkfun.id).boards[0]!;
    for (const [side, ids] of Object.entries(sparkfunSides)) {
      expect(b.pins.filter(p => p.side === side).map(p => p.id)).toEqual(ids);
    }
    expect(b.pins).toHaveLength(20);
    expect(new Set(b.pins.map(p => p.id)).size).toBe(20);
    for (const id of ["NC_J1_1", "NC_J1_5"]) {
      expect(resolveBoardPin(b, id)?.unused).toBe(true);
      expect(resolveBoardPin(b, id)?.role).toBe("other");
    }
    expect(resolveBoardPin(b, "DTR")).toBeUndefined();
    expect(resolveBoardPin(b, "CTS")).toBeUndefined();
    expect(resolveBoardPin(b, "TX")?.id).toBe("TXD");
    expect(resolveBoardPin(b, "RX")?.id).toBe("RXD");
    expect(resolveBoardPin(b, "TXD_J1_2")?.row).toBe("J1.2");
    expect(resolveBoardPin(b, "RXD_J1_3")?.row).toBe("J1.3");
  });

  it("models only real passive duplicate-header bonds, leaving bare supply domains independent", () => {
    const d = diagram(sparkfun.id);
    expect(traceElectricalNet(d, "gnss.TXD").pinRefs.has("gnss.TXD_J1_2")).toBe(true);
    expect(traceElectricalNet(d, "gnss.TXD").pinRefs.has("gnss.RXD")).toBe(false);
    expect(traceElectricalNet(d, "gnss.3V3").pinRefs.has("gnss.3V3_J1_4")).toBe(true);
    expect(traceElectricalNet(d, "gnss.GND_SMA").pinRefs.has("gnss.GND_J5_1")).toBe(true);
    expect(traceElectricalNet(d, "gnss.RF_IN").pinRefs.has("gnss.3V3")).toBe(false);
    for (const template of [f10.id, m10.id]) {
      const bare = diagram(template);
      expect(traceElectricalNet(bare, "gnss.VCC").pinRefs.has("gnss.V_IO")).toBe(false);
      expect(traceElectricalNet(bare, "gnss.VCC").pinRefs.has("gnss.V_BCKP")).toBe(false);
    }
    expect(sparkfun.simulation?.readout).toBeUndefined();
  });

  it("keeps actual I2C defaults separate from disabled F10 factory I2C", () => {
    expect(getBoardDatabaseEntry(f10.id)?.electrical?.defaultI2cAddress).toBeUndefined();
    expect(f10.profile.notes.join(" ")).toMatch(/I2C by default/);
    for (const template of [m10.id, sparkfun.id]) {
      const electrical = getBoardDatabaseEntry(template)?.electrical;
      expect(electrical?.defaultI2cAddress).toBe("0x42");
      expect(electrical?.typicalMa).toBeUndefined();
      expect(electrical?.peakMa).toBeUndefined();
      expect(electrical?.railOutputMaxMa).toBeUndefined();
    }
  });

  it.each(records.map(b => b.id))("keeps %s a peripheral with no fabricated receiver behavior", template => {
    const d = diagram(template), b = d.boards[0]!;
    const entry = getBoardDatabaseEntry(template)!;
    expect(entry.firmware).toBeUndefined();
    expect(entry.hardware).toBeUndefined();
    expect(isPartController(b)).toBe(false);
    expect(hasPartControl(b, "gpio")).toBe(false);
    expect(b.pins.every(p => !isPartGpioPin(b, p))).toBe(true);
    expect(b.pins.some(p => p.role === "usb_power" || p.role.startsWith("spi_"))).toBe(false);
    expect(extractFirmwarePinMap(d)).toEqual([]);
    expect(getPartCapabilities(b).hardwareAdapter).toBeNull();
    expect(getPartCapabilities(b).simulation).toBe("profile-dc");
    if(template===sparkfun.id)expect(b.powerProfile).toMatchObject({kind:"system",evidence:{basis:"documented"}});
    if (template !== sparkfun.id) {
      expect(b.powerProfile).toMatchObject({ kind: "load", evidence: { basis: "estimate" } });
      if (b.powerProfile?.kind === "load") expect(b.powerProfile.modes[0]!.loads.find(load => load.pinId === "V_BCKP")?.model.type).toBe("unknown");
    }
    const rf = resolveBoardPin(b, "RF_IN")!;
    expect(rf.role).toBe("other");
    expect(lookupPinProfile(b, rf)?.tags.some(t => t.category === "adc")).toBe(false);
    expect((computePowerBudget(d).unknownLoads ?? []).some(load => load.boardId === "gnss")).toBe(true);
    for (const theme of ["light", "dark"] as const) expect(renderDiagramSvg(computeDiagram(d), { theme })).not.toMatch(/NaN|Infinity/);
  });

  it.each(records.map(b => b.id))("rejects 5V on %s power and signal terminals", template => {
    const d = normalizeWiringSpec({ title: "GNSS voltage check", boards: [
      { id: "gnss", template }, { id: "supply", kind: "battery", voltage: "5V" },
    ] });
    for (const id of template === sparkfun.id ? ["3V3", "RXD", "SDA"] : ["VCC", "V_IO", "V_BCKP", "RXD", "SDA"]) {
      expect(evaluateProposedWire(d, "supply.POS", `gnss.${id}`).status, id).toBe("block");
    }
  });
});
