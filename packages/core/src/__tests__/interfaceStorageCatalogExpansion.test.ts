import { beforeAll, describe, expect, it } from "vitest";
import { boardToLibrarySpec, DEFAULT_SIMULATION_INPUT, getBoardDatabaseEntry, normalizeWiringSpec, registerBoardDatabaseEntry, resolveBoardPin, simulateDiagram, measureMultimeter } from "../index.js";
import { getPartCapabilities, getPartSimulation, isPartController } from "../parts/registry.js";
import { board as pcf } from "../parts/boards/ti--pcf8574n-pdip16.js";
import { board as pca } from "../parts/boards/nxp--pca9685pw-tssop28.js";
import { board as mcp } from "../parts/boards/microchip--mcp23017-i-sp-spdip28.js";
import { board as tca } from "../parts/boards/ti--tca9548apw-tssop24.js";
import { board as hc595 } from "../parts/boards/ti--sn74hc595n-pdip16.js";
import { board as hc165 } from "../parts/boards/ti--sn74hc165n-pdip16.js";
import { board as eeprom } from "../parts/boards/microchip--24lc256-i-p-pdip8.js";
import { board as rtc } from "../parts/boards/analog--ds3231sn-soic16.js";

const entries = [pcf, pca, mcp, tca, hc595, hc165, eeprom, rtc];
beforeAll(() => { for (const entry of entries) if (!getBoardDatabaseEntry(entry.id)) registerBoardDatabaseEntry(entry); });
const normalized = (template: string) => normalizeWiringSpec({ title: "Interface references", boards: [{ id: "part", template }] });

// Complete manufacturer top-view tables, transcribed independently of the records:
// TI N/PW, NXP PW, Microchip SP/P and Maxim SN package columns respectively.
const tables = [
  { entry: pcf, pins: ["A0", "A1", "A2", "P0", "P1", "P2", "P3", "GND", "P4", "P5", "P6", "P7", "INT", "SCL", "SDA", "VCC"] },
  { entry: pca, pins: ["A0", "A1", "A2", "A3", "A4", "LED0", "LED1", "LED2", "LED3", "LED4", "LED5", "LED6", "LED7", "VSS", "LED8", "LED9", "LED10", "LED11", "LED12", "LED13", "LED14", "LED15", "OE", "A5", "EXTCLK", "SCL", "SDA", "VDD"] },
  { entry: mcp, pins: ["GPB0", "GPB1", "GPB2", "GPB3", "GPB4", "GPB5", "GPB6", "GPB7", "VDD", "VSS", "NC11", "SCL", "SDA", "NC14", "A0", "A1", "A2", "RESET", "INTB", "INTA", "GPA0", "GPA1", "GPA2", "GPA3", "GPA4", "GPA5", "GPA6", "GPA7"] },
  { entry: tca, pins: ["A0", "A1", "RESET", "SD0", "SC0", "SD1", "SC1", "SD2", "SC2", "SD3", "SC3", "GND", "SD4", "SC4", "SD5", "SC5", "SD6", "SC6", "SD7", "SC7", "A2", "SCL", "SDA", "VCC"] },
  { entry: hc595, pins: ["QB", "QC", "QD", "QE", "QF", "QG", "QH", "GND", "QH_PRIME", "SRCLR", "SRCLK", "RCLK", "OE", "SER", "QA", "VCC"] },
  { entry: hc165, pins: ["SH_LD", "CLK", "E", "F", "G", "H", "QH_NOT", "GND", "QH", "SER", "A", "B", "C", "D", "CLK_INH", "VCC"] },
  { entry: eeprom, pins: ["A0", "A1", "A2", "VSS", "SDA", "SCL", "WP", "VCC"] },
  { entry: rtc, pins: ["KHZ32", "VCC", "INT_SQW", "RST", "NC5", "NC6", "NC7", "NC8", "NC9", "NC10", "NC11", "NC12", "GND", "VBAT", "SDA", "SCL"] },
];
describe.each(tables)("$entry.model exact IC reference", ({ entry, pins }) => {
  it("retains all physical numbered terminals and top-view order", () => {
    const board = normalized(entry.id).boards[0]!, half = pins.length / 2;
    expect(board.pins.filter(p => p.side === "left").map(p => p.id)).toEqual(pins.slice(0, half));
    expect(board.pins.filter(p => p.side === "right").map(p => p.id)).toEqual(pins.slice(half).reverse());
    expect([...board.pins].sort((a, b) => Number(a.row) - Number(b.row)).map(p => p.id)).toEqual(pins);
    expect(new Set(board.pins.map(p => p.id)).size).toBe(pins.length);
  });
  it("preserves source identity and does not invent current, execution or protocol support", () => {
    const board = normalized(entry.id).boards[0]!;
    const reopened = normalizeWiringSpec(JSON.parse(JSON.stringify({ title: "Reopened", boards: [{ id: "part", ...boardToLibrarySpec(board) }] })));
    expect(reopened.boards[0]!.pins).toEqual(board.pins);
    expect(isPartController(board)).toBe(false);
    expect(entry.firmware).toBeUndefined();
    expect(entry.hardware).toBeUndefined();
    expect(entry.electrical?.typicalMa).toBeUndefined();
    expect(entry.electrical?.peakMa).toBeUndefined();
    expect(entry.definition?.firmwarePassThrough).toBeUndefined();
    expect(getPartCapabilities(board).simulation).toBe(entry===pca?"model":"profile-dc");
    if(entry===pca){expect(board.powerProfile).toBeUndefined();expect(entry.simulation?.runtime).toBeDefined();expect(entry.profile.notes.join(' ')).toMatch(/No I2C byte/);}
    else expect(board.powerProfile).toMatchObject({kind:"load",evidence:{basis:"estimate"}});
    expect(getPartSimulation(board)).toBeDefined();
    if(entry!==pca)expect(entry.profile.notes.join(" ")).toContain("Reference only:");
  });
});

it("keeps seven-bit address baselines without implying strap evaluation", () => {
  for (const [entry, address] of [[pcf, "0x20"], [pca, "0x40"], [mcp, "0x20"], [tca, "0x70"], [eeprom, "0x50"], [rtc, "0x68"]] as const) {
    expect(entry.electrical?.defaultI2cAddress).toBe(address);
    const part = normalized(entry.id).boards[0]!;
    expect(resolveBoardPin(part, "SDA")?.role).toBe("i2c_sda");
    expect(resolveBoardPin(part, "SCL")?.role).toBe("i2c_scl");
  }
  expect(pca.profile.notes.join(" ")).toMatch(/All Call.*0x70/);
});

it("respects MCP23017-specific output-only pins and actual NC terminals", () => {
  for (const id of ["GPA7", "GPB7"]) {
    expect(resolveBoardPin(normalized(mcp.id).boards[0]!, id)?.note).toMatch(/Output-only.*DS20001952D/);
    expect(mcp.profile.pins.find(p => p.keys.includes(id))?.inputOnly).not.toBe(true);
  }
  for (const id of ["NC11", "NC14"]) expect(resolveBoardPin(normalized(mcp.id).boards[0]!, id)?.unused).toBe(true);
  expect(resolveBoardPin(normalized(mcp.id).boards[0]!, "nRESET")?.id).toBe("RESET");
});

it("keeps DS3231 required-ground NC pins connectable and backup supply distinct", () => {
  const part = normalized(rtc.id).boards[0]!;
  for (let n = 5; n <= 12; n++) {
    expect(resolveBoardPin(part, `NC${n}`)?.unused).not.toBe(true);
    expect(resolveBoardPin(part, `NC${n}`)?.note).toMatch(/connect externally to ground/);
    expect(resolveBoardPin(part, `NC${n}`)?.row).toBe(String(n));
  }
  expect(resolveBoardPin(part, "VBAT")).toMatchObject({ row: "14", voltage: { min: 2.3, max: 5.5 } });
  expect(resolveBoardPin(part, "RST")?.note).toContain("do not add external pull-up");
  expect(resolveBoardPin(part, "32KHZ")?.id).toBe("KHZ32");
});

it("does not short TCA9548A upstream to unselected or selected-by-assumption channels", () => {
  const diagram = normalized(tca.id), input = { ...DEFAULT_SIMULATION_INPUT, powered: false }, sim = simulateDiagram(diagram, input);
  for (let n = 0; n < 8; n++) {
    expect(measureMultimeter(diagram, sim, input, "part.SDA", `part.SD${n}`).continuity).toBe(false);
    expect(measureMultimeter(diagram, sim, input, "part.SCL", `part.SC${n}`).continuity).toBe(false);
  }
});

it("preserves HC timing controls and EEPROM capacity without pretending they are controllers", () => {
  const out = normalized(hc595.id).boards[0]!, input = normalized(hc165.id).boards[0]!;
  expect(resolveBoardPin(out, "nOE")?.id).toBe("OE");
  expect(resolveBoardPin(out, "QH'")?.id).toBe("QH_PRIME");
  expect(resolveBoardPin(input, "SH/LD")?.id).toBe("SH_LD");
  expect(resolveBoardPin(input, "CLK INH")?.id).toBe("CLK_INH");
  expect(eeprom.profile.memory).toContain("256Kbit = 32KiB");
  expect(resolveBoardPin(normalized(eeprom.id).boards[0]!, "VCC")?.voltage).toMatchObject({ min: 2.5, max: 5.5 });
});
