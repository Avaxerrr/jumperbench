import { beforeAll, describe, expect, it } from "vitest";
import { boardToLibrarySpec, DEFAULT_SIMULATION_INPUT, getBoardDatabaseEntry, normalizeWiringSpec, registerBoardDatabaseEntry, resolveBoardPin, simulateDiagram, measureMultimeter } from "../index.js";
import { getPartCapabilities, getPartSimulation, isPartController } from "../parts/registry.js";
import { board as sd } from "../parts/boards/sparkfun--microsd-transflash-00544-v1-4.js";
import { board as nrf } from "../parts/boards/waveshare--nrf24l01-rf-board-a.js";
import { board as lora } from "../parts/boards/adafruit--rfm95w-lora-breakout-3072.js";
import { board as rfid } from "../parts/boards/nxp--mfrc52202hn1-hvqfn32.js";
const entries = [sd, nrf, lora, rfid];
beforeAll(() => { for (const entry of entries) if (!getBoardDatabaseEntry(entry.id)) registerBoardDatabaseEntry(entry); });
const normalized = (template: string) => normalizeWiringSpec({ title: "Storage and radio references", boards: [{ id: "part", template }] });

// Source tables: SparkFun v1.4 JP1 schematic; Waveshare manual v1.1 p3 A drawing;
// Adafruit Eagle JP1/JP2/JP3 nets; NXP Rev3.9 Fig3/Table3 plus optional center pad.
const tables = [
  { entry: sd, left: ["CS", "DI", "VCC", "SCK", "GND", "DO", "CD"] },
  { entry: nrf, left: ["IRQ", "MOSI", "CSN", "VCC"], right: ["MISO", "SCK", "CE", "GND"] },
  { entry: lora, bottom: ["VIN", "GND", "EN", "G0", "SCK", "MISO", "MOSI", "CS", "RST"], top: ["G1", "G2", "G3", "G4", "G5", "ANT"] },
  { entry: rfid, left: ["I2C", "PVDD", "DVDD", "DVSS", "PVSS", "NRSTPD", "MFIN", "MFOUT"], bottom: ["SVDD", "TVSS10", "TX1", "TVDD", "TX2", "TVSS14", "AVDD", "VMID"], right: ["SDA_NSS_RX", "IRQ", "OSCOUT", "OSCIN", "AUX2", "AUX1", "AVSS", "RX_RF"], top: ["EA", "D7", "D6", "D5", "D4", "D3", "D2", "D1", "EP"] },
];
describe.each(tables)("$entry.model reference", row => {
  it("retains the complete source terminal ordering and persistence", () => {
    const board = normalized(row.entry.id).boards[0]!;
    for (const side of ["left", "right", "top", "bottom"] as const) expect(board.pins.filter(p => p.side === side).map(p => p.id), side).toEqual(row[side as keyof typeof row] ?? []);
    expect(new Set(board.pins.map(p => p.id)).size).toBe(board.pins.length);
    const reopened = normalizeWiringSpec(JSON.parse(JSON.stringify({ title: "Reopened", boards: [{ id: "part", ...boardToLibrarySpec(board) }] })));
    expect(reopened.boards[0]!.pins).toEqual(board.pins);
  });
  it("does not imply hardware, protocol, RF or firmware execution", () => {
    const board = normalized(row.entry.id).boards[0]!;
    expect(isPartController(board)).toBe(false);
    expect(row.entry.firmware).toBeUndefined();
    expect(row.entry.hardware).toBeUndefined();
    expect(row.entry.electrical?.typicalMa).toBeUndefined();
    expect(row.entry.electrical?.peakMa).toBeUndefined();
    expect(row.entry.definition?.firmwarePassThrough).toBeUndefined();
    expect(getPartCapabilities(board).simulation).toBe("profile-dc");
    expect(board.powerProfile).toMatchObject({kind:"load"});
    expect(getPartSimulation(board)).toBeDefined();
    expect(row.entry.profile.notes.join(" ")).toContain("Reference only:");
  });
});

it("keeps the seven SparkFun SPI/card-detect contacts and directly supplied card voltage", () => {
  const part = normalized(sd.id).boards[0]!;
  expect(resolveBoardPin(part, "MOSI")).toMatchObject({ id: "DI", row: "JP1.2", role: "spi_mosi" });
  expect(resolveBoardPin(part, "MISO")).toMatchObject({ id: "DO", row: "JP1.6", role: "spi_miso" });
  expect(resolveBoardPin(part, "CARD_DETECT")).toMatchObject({ id: "CD", row: "JP1.7" });
  expect(resolveBoardPin(part, "VCC")?.voltage?.max).toBe(3.3);
  expect(sd.profile.notes.join(" ")).toContain("No onboard regulator or level shifter");
});

it("distinguishes Waveshare A pins from B and PA/LNA C instead of assuming clone pinouts", () => {
  const part = normalized(nrf.id).boards[0]!;
  const byNumber = [...part.pins].sort((a, b) => Number(a.row) - Number(b.row));
  expect(byNumber.map(p => p.id)).toEqual(["GND", "VCC", "CE", "CSN", "SCK", "MOSI", "MISO", "IRQ"]);
  expect(resolveBoardPin(part, "VCC")?.voltage).toMatchObject({ min: 1.9, max: 3.6 });
  expect(resolveBoardPin(part, "nCSN")?.id).toBe("CSN");
  expect(nrf.profile.notes.join(" ")).toContain("plus-suffix chip is not guaranteed");
});

it("keeps carrier VIN separate from unshifted radio I/O and RFM95W reset polarity", () => {
  const part = normalized(lora.id).boards[0]!;
  expect(resolveBoardPin(part, "VIN")?.voltage).toMatchObject({ min: 3.3, max: 6 });
  expect(resolveBoardPin(part, "SCK")?.voltage?.max).toBe(5);
  expect(resolveBoardPin(part, "MOSI")?.voltage?.max).toBe(5);
  for (const id of ["MISO", "G0", "G1", "G2", "G3", "G4", "G5"]) expect(resolveBoardPin(part, id)?.voltage?.max).toBe(3.3);
  expect(resolveBoardPin(part, "NRESET")?.note).toContain("active-low reset");
  expect(resolveBoardPin(part, "DIO5")).toMatchObject({ id: "G5", row: "JP1.5" });
  expect(resolveBoardPin(part, "ANT")).toMatchObject({ row: "JP2.1", role: "other" });
});

it("preserves all RFID supply domains and multiplexed pins without inventing a default bus mode", () => {
  const part = normalized(rfid.id).boards[0]!;
  expect(part.pins).toHaveLength(33);
  for (const id of ["AVDD", "DVDD", "TVDD"]) expect(resolveBoardPin(part, id)?.voltage).toMatchObject({ min: 2.5, max: 3.6 });
  for (const id of ["PVDD", "SVDD"]) expect(resolveBoardPin(part, id)?.voltage).toMatchObject({ min: 1.6, max: 3.6 });
  expect(resolveBoardPin(part, "VMID")?.role).toBe("other");
  expect(resolveBoardPin(part, "VMID")?.note).toContain("do not apply external power");
  expect(resolveBoardPin(part, "RX")?.id).toBe("RX_RF");
  expect(resolveBoardPin(part, "UART_RX")?.id).toBe("SDA_NSS_RX");
  expect(resolveBoardPin(part, "NSS")?.row).toBe("24");
  expect(resolveBoardPin(part, "MOSI")?.row).toBe("30");
  expect(resolveBoardPin(part, "MISO")?.row).toBe("31");
  expect(resolveBoardPin(part, "EP")?.note).toContain("Not an edge lead");
  expect(rfid.electrical?.defaultI2cAddress).toBeUndefined();
});

it("does not fabricate card detect, carrier regulation or RFID reference-to-supply bonds", () => {
  for (const [entry, a, b] of [[sd, "CD", "GND"], [lora, "VIN", "G0"], [rfid, "VMID", "DVDD"], [rfid, "EP", "DVSS"]] as const) {
    const diagram = normalized(entry.id), input = { ...DEFAULT_SIMULATION_INPUT, powered: false }, sim = simulateDiagram(diagram, input);
    expect(measureMultimeter(diagram, sim, input, `part.${a}`, `part.${b}`).continuity, entry.id).toBe(false);
  }
});
