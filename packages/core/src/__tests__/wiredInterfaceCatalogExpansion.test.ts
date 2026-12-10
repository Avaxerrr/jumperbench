import { beforeAll, describe, expect, it } from "vitest";
import { boardToLibrarySpec, DEFAULT_SIMULATION_INPUT, getBoardDatabaseEntry, normalizeWiringSpec, registerBoardDatabaseEntry, resolveBoardPin, simulateDiagram, measureMultimeter, traceElectricalNet } from "../index.js";
import { getPartCapabilities, getPartSimulation, isPartController } from "../parts/registry.js";
import { board as uart } from "../parts/boards/adafruit--usb-ttl-serial-cable-954.js";
import { board as rs485 } from "../parts/boards/analog--max485cpa-pdip8.js";
import { board as can } from "../parts/boards/ti--sn65hvd230d-soic8.js";
import { board as controller } from "../parts/boards/microchip--mcp2515-i-p-pdip18.js";
import { board as bss } from "../parts/boards/adafruit--bss138-level-shifter-757.js";
import { board as pca } from "../parts/boards/ti--pca9306dctr-ssop8.js";
const entries = [uart, rs485, can, controller, bss, pca];
beforeAll(() => { for (const entry of entries) if (!getBoardDatabaseEntry(entry.id)) registerBoardDatabaseEntry(entry); });
const normalized = (template: string) => normalizeWiringSpec({ title: "Wired interfaces", boards: [{ id: "part", template }] });
const tables = [
 { entry: uart, left: ["GND","USB_5V_OUT","RX","TX"], top: ["USB"] },
 { entry: rs485, left: ["RO","RE","DE","DI"], right: ["VCC","B","A","GND"] },
 { entry: can, left: ["D","GND","VCC","R"], right: ["RS","CANH","CANL","VREF"] },
 { entry: controller, left: ["TXCAN","RXCAN","CLKOUT","TX0RTS","TX1RTS","TX2RTS","OSC2","OSC1","VSS"], right: ["VDD","RESET","CS","SO","SI","SCK","INT","RX0BF","RX1BF"] },
 { entry: bss, left: ["LV","A1","A2","A3","A4","GND_L"], right: ["HV","B1","B2","B3","B4","GND_H"] },
 { entry: pca, left: ["GND","VREF1","SCL1","SDA1"], right: ["EN","VREF2","SCL2","SDA2"] },
];
describe.each(tables)("$entry.model manufacturer interface", row => {
 it("preserves full numbered/colored terminal tables and saved-circuit round trips", () => {
  const board = normalized(row.entry.id).boards[0]!;
  for (const side of ["left","right","top","bottom"] as const) expect(board.pins.filter(p => p.side === side).map(p => p.id), side).toEqual(row[side as keyof typeof row] ?? []);
  const reopened = normalizeWiringSpec(JSON.parse(JSON.stringify({ title: "Reopened", boards: [{ id: "part", ...boardToLibrarySpec(board) }] })));
  expect(reopened.boards[0]!.pins).toEqual(board.pins);
  expect(new Set(board.pins.map(p => p.id)).size).toBe(board.pins.length);
 });
 it("does not turn a protocol chip or translator into a firmware-capable MCU or active model", () => {
  const board = normalized(row.entry.id).boards[0]!;
  expect(isPartController(board)).toBe(false);
  expect(row.entry.firmware).toBeUndefined();
  expect(row.entry.hardware).toBeUndefined();
  expect(row.entry.electrical?.typicalMa).toBeUndefined();
  expect(row.entry.electrical?.peakMa).toBeUndefined();
  expect(row.entry.definition?.firmwarePassThrough).toBeUndefined();
  expect(getPartCapabilities(board).simulation).toBe(row.entry===uart?"unsupported":"profile-dc");
  if(row.entry!==uart)expect(board.powerProfile).toMatchObject({kind:row.entry===bss?"system":"load"});
  if(row.entry===uart)expect(getPartSimulation(board)).toBeUndefined();
  else expect(getPartSimulation(board)).toBeDefined();
  expect(row.entry.profile.notes.join(" ")).toContain("Reference only");
 });
});

it("distinguishes USB cable lead direction and 5V power from 3.3V UART", () => {
 const part = normalized(uart.id).boards[0]!;
 expect(resolveBoardPin(part, "WHITE")).toMatchObject({ id: "RX", role: "uart_rx", row: "WHITE" });
 expect(resolveBoardPin(part, "GREEN")).toMatchObject({ id: "TX", role: "uart_tx", row: "GREEN" });
 expect(resolveBoardPin(part, "RED")).toMatchObject({ id: "USB_5V_OUT", role: "other", voltage: { max: 5 } });
 expect(resolveBoardPin(part, "RX")?.voltage?.max).toBe(3.3);
 expect(resolveBoardPin(part, "TX")?.voltage?.max).toBe(3.3);
 expect(uart.profile.notes.join(" ")).toContain("No DTR/RTS leads");
});

it("keeps differential buses, reference outputs and the separate CAN controller/transceiver distinct", () => {
 const r = normalized(rs485.id).boards[0]!, c = normalized(can.id).boards[0]!, m = normalized(controller.id).boards[0]!;
 expect(resolveBoardPin(r, "nRE")?.row).toBe("2");
 expect(resolveBoardPin(r, "VCC")?.voltage?.max).toBe(5);
 expect(resolveBoardPin(c, "TXD")).toMatchObject({ id: "D", row: "1" });
 expect(resolveBoardPin(c, "RXD")).toMatchObject({ id: "R", row: "4" });
 expect(resolveBoardPin(c, "VREF")?.role).toBe("other");
 expect(resolveBoardPin(c, "VCC")?.voltage).toMatchObject({ min: 3, max: 3.6 });
 expect(resolveBoardPin(m, "VDD")?.voltage).toMatchObject({ min: 2.7, max: 5.5 });
 expect(resolveBoardPin(m, "MOSI")?.row).toBe("14");
 expect(resolveBoardPin(m, "MISO")?.row).toBe("15");
 expect(resolveBoardPin(m, "nRESET")?.row).toBe("17");
 expect(resolveBoardPin(m, "CANH")).toBeUndefined();
 expect(resolveBoardPin(m, "CANL")).toBeUndefined();
});

it("preserves the SSOP DCT pinout and explicit bias-domain restrictions", () => {
 expect(pca.sku).toBe("PCA9306DCTR");
 expect(pca.model).toContain("SSOP-8");
 expect(pca.profile.notes.join(" ")).toContain("VREF1+0.6V");
 expect(pca.profile.notes.join(" ")).toContain("200kΩ");
 const part = normalized(pca.id).boards[0]!;
 expect(resolveBoardPin(part, "VREF1")).toMatchObject({ row: "2", voltage: { min: 1.2, max: 3.3 } });
 expect(resolveBoardPin(part, "VREF2")).toMatchObject({ row: "7", voltage: { min: 1.8, max: 5.5 } });
 expect(resolveBoardPin(part, "EN")?.row).toBe("8");
});

it("models only the BSS138 carrier common ground, without shorting translation channels or references", () => {
 const diagram = normalized(bss.id), input = { ...DEFAULT_SIMULATION_INPUT, powered: false }, sim = simulateDiagram(diagram, input);
 expect(traceElectricalNet(diagram, "part.GND_L").pinRefs.has("part.GND_H")).toBe(true);
 expect(measureMultimeter(diagram, sim, input, "part.GND_L", "part.GND_H").continuity).toBe(true);
 for (let n = 1; n <= 4; n++) expect(measureMultimeter(diagram, sim, input, `part.A${n}`, `part.B${n}`).continuity).toBe(false);
 expect(measureMultimeter(diagram, sim, input, "part.LV", "part.HV").continuity).toBe(false);
 for (const [entry, a, b] of [[pca,"SDA1","SDA2"], [pca,"SCL1","SCL2"], [pca,"VREF1","VREF2"], [uart,"RX","TX"], [rs485,"DI","A"], [can,"D","CANH"]] as const) {
   const d = normalized(entry.id);
   expect(measureMultimeter(d, simulateDiagram(d, input), input, `part.${a}`, `part.${b}`).continuity, entry.id).toBe(false);
 }
});
