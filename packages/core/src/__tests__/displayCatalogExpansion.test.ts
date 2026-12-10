import { beforeAll, describe, expect, it } from "vitest";
import { boardToLibrarySpec, DEFAULT_SIMULATION_INPUT, getBoardDatabaseEntry, normalizeWiringSpec, registerBoardDatabaseEntry, resolveBoardPin, simulateDiagram, measureMultimeter, traceElectricalNet } from "../index.js";
import { getPartCapabilities, getPartSimulation, isPartController } from "../parts/registry.js";
import { board as lcd } from "../parts/boards/generic--hd44780-1602-parallel-logical16.js";
import { board as backpack } from "../parts/boards/sunfounder--cn0295d-lcd1602-pcf8574t.js";
import { board as grove } from "../parts/boards/seeed--grove-4-digit-display-104030003-v1.js";
import { board as max } from "../parts/boards/analog--max7219cng-pdip24.js";
import { board as pixel } from "../parts/boards/worldsemi--ws2812b-v5w-5050.js";
import { board as tft } from "../parts/boards/adafruit--ili9341-tft-1770-v2-header40.js";
const entries = [lcd, backpack, grove, max, pixel, tft];
beforeAll(() => { for (const entry of entries) if (!getBoardDatabaseEntry(entry.id)) registerBoardDatabaseEntry(entry); });
const normalized = (template: string) => normalizeWiringSpec({ title: "Display wiring references", boards: [{ id: "part", template }] });

// Independently transcribed from Newhaven logical16 interface, SunFounder four-wire
// product profile, Grove v1.0 J1, Maxim DIP, Worldsemi V5/W top view and Adafruit Eagle.
const tables = [
 { entry: lcd, left: ["VSS","VDD","V0","RS","RW","E","DB0","DB1","DB2","DB3","DB4","DB5","DB6","DB7","LED_A","LED_K"] },
 { entry: backpack, left: ["GND","VCC","SDA","SCL"] },
 { entry: grove, left: ["CLK","DIO","VCC","GND"] },
 { entry: max, left: ["DIN","DIG0","DIG4","GND4","DIG6","DIG2","DIG3","DIG7","GND9","DIG5","DIG1","LOAD"], right: ["DOUT","SEG_D","SEG_DP","SEG_E","SEG_C","VPLUS","ISET","SEG_G","SEG_B","SEG_F","SEG_A","CLK"] },
 { entry: pixel, left: ["VDD","DOUT"], right: ["DIN","VSS"] },
 { entry: tft, top: ["D7","D6","D5","D4","D3","D2","D1","D0","YM_PAR","XM_PAR","YP_PAR","XP_PAR","LITE_PAR","RST_PAR","RD","WR_PAR","CD_PAR","TFT_CS_PAR","VIN_PAR","GND_PAR"], bottom: ["CD","SD_CS","IM0","IM1","IM2","IM3","XM","YM","XP","YP","LITE","RST","DC","TFT_CS","MOSI","MISO","SCK","3V3_OUT","VIN","GND"] },
];
describe.each(tables)("$entry.model display reference", row => {
 it("preserves its complete declared interface ordering and round-trip persistence", () => {
   const board = normalized(row.entry.id).boards[0]!;
   for (const side of ["left","right","top","bottom"] as const) expect(board.pins.filter(p => p.side === side).map(p => p.id), side).toEqual(row[side as keyof typeof row] ?? []);
   const reopened = normalizeWiringSpec(JSON.parse(JSON.stringify({ title: "Reopened", boards: [{ id: "part", ...boardToLibrarySpec(board) }] })));
   expect(reopened.boards[0]!.pins).toEqual(board.pins);
   expect(new Set(board.pins.map(p => p.id)).size).toBe(board.pins.length);
 });
 it("does not claim display/protocol execution, fictional current or a hardware adapter", () => {
   const board = normalized(row.entry.id).boards[0]!;
   expect(isPartController(board)).toBe(false);
   expect(row.entry.firmware).toBeUndefined();
   expect(row.entry.hardware).toBeUndefined();
   expect(row.entry.electrical?.typicalMa).toBeUndefined();
   expect(row.entry.electrical?.peakMa).toBeUndefined();
   expect(row.entry.definition?.firmwarePassThrough).toBeUndefined();
   expect(getPartCapabilities(board).simulation).toBe("profile-dc");
   expect(board.powerProfile).toMatchObject({evidence:{basis:"documented"}});
   expect(getPartSimulation(board)).toBeDefined();
   expect(row.entry.profile.notes.join(" ")).toContain("Reference only");
 });
});

it("keeps LCD interface types, actual supply and address-variant caveats distinct", () => {
 expect(lcd.manufacturer).toBe("Generic logical interface");
 expect(lcd.profile.notes.join(" ")).toContain("duplicated physical headers");
 expect(resolveBoardPin(normalized(lcd.id).boards[0]!, "R/W")?.id).toBe("RW");
 expect(backpack.electrical?.defaultI2cAddress).toBe("0x27");
 expect(backpack.electrical?.altI2cAddress).toBeUndefined();
 expect(backpack.profile.notes.join(" ")).toContain("not a jumper-selectable alternate");
 expect(resolveBoardPin(normalized(grove.id).boards[0]!, "CLK")?.role).toBe("other");
 expect(grove.electrical?.defaultI2cAddress).toBeUndefined();
 expect(grove.profile.notes.join(" ")).toContain("not an addressed I2C device");
 expect(grove.profile.notes.join(" ")).toContain("10kΩ pull-ups");
});

it("preserves bare MAX7219 and exact V5/W pixel polarity without active cascade pass-through", () => {
 const m = normalized(max.id).boards[0]!, w = normalized(pixel.id).boards[0]!;
 expect(resolveBoardPin(m, "V+")?.row).toBe("19");
 expect(resolveBoardPin(m, "GND4")?.row).toBe("4");
 expect(resolveBoardPin(m, "GND9")?.row).toBe("9");
 expect(max.profile.logicVoltage).toContain("3.5V");
 expect(resolveBoardPin(w, "VDD")?.row).toBe("1");
 expect(resolveBoardPin(w, "DOUT")?.row).toBe("2");
 expect(resolveBoardPin(w, "GND")?.row).toBe("3");
 expect(resolveBoardPin(w, "DIN")?.row).toBe("4");
 expect(pixel.profile.notes.join(" ")).toContain("V6/V7 are different revisions");
 for (const entry of [max, pixel]) {
   const diagram = normalized(entry.id), input = { ...DEFAULT_SIMULATION_INPUT, powered: false };
   expect(measureMultimeter(diagram, simulateDiagram(diagram, input), input, "part.DIN", "part.DOUT").continuity).toBe(false);
 }
});

it("models only source-verified TFT duplicate header nets, including the surprising clock/control sharing", () => {
 const diagram = normalized(tft.id), input = { ...DEFAULT_SIMULATION_INPUT, powered: false }, sim = simulateDiagram(diagram, input);
 const bonds = [["GND","GND_PAR"],["VIN","VIN_PAR"],["TFT_CS","TFT_CS_PAR"],["SCK","CD_PAR"],["DC","WR_PAR"],["RST","RST_PAR"],["LITE","LITE_PAR"],["XP","XP_PAR"],["YP","YP_PAR"],["XM","XM_PAR"],["YM","YM_PAR"]];
 for (const [a,b] of bonds) {
   expect(traceElectricalNet(diagram, `part.${a}`).pinRefs.has(`part.${b}`), a).toBe(true);
   expect(measureMultimeter(diagram, sim, input, `part.${a}`, `part.${b}`).continuity, a).toBe(true);
 }
 expect(measureMultimeter(diagram, sim, input, "part.VIN", "part.3V3_OUT").continuity).toBe(false);
 expect(measureMultimeter(diagram, sim, input, "part.DC", "part.SCK").continuity).toBe(false);
 expect(measureMultimeter(diagram, sim, input, "part.XP", "part.YP").continuity).toBe(false);
 const part = diagram.boards[0]!;
 expect(resolveBoardPin(part, "3.3Vout")?.role).toBe("other");
 expect(resolveBoardPin(part, "MISO")?.voltage?.max).toBe(3.3);
 expect(resolveBoardPin(part, "C/D")?.id).toBe("CD_PAR");
 expect(resolveBoardPin(part, "D/C")?.id).toBe("DC");
 expect(resolveBoardPin(part, "Card Detect")?.note).toContain("floats with card inserted");
});
