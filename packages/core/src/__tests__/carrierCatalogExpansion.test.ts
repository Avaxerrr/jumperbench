import { beforeAll, describe, expect, it } from "vitest";
import { boardToLibrarySpec, DEFAULT_SIMULATION_INPUT, getBoardDatabaseEntry, normalizeWiringSpec, registerBoardDatabaseEntry, resolveBoardPin, simulateDiagram, measureMultimeter, traceElectricalNet } from "../index.js";
import { getPartCapabilities, isPartController } from "../parts/registry.js";
import { board as rtc } from "../parts/boards/adafruit--ds3231-rtc-breakout-3013.js";
import { board as pwm } from "../parts/boards/adafruit--pca9685-servo-driver-815-rev-c.js";
import { board as can } from "../parts/boards/adafruit--can-bus-featherwing-5709.js";
import { board as buck } from "../parts/boards/pololu--d36v6alv-adjustable-buck-3798.js";
const entries = [rtc, pwm, can, buck];
beforeAll(() => { for (const entry of entries) if (!getBoardDatabaseEntry(entry.id)) registerBoardDatabaseEntry(entry); });
const normalized = (template: string) => normalizeWiringSpec({ title: "Carrier references", boards: [{ id: "part", template }] });
// Independent expected connector identities: manufacturer Eagle pad tables and
// Pololu's cited shared bottom-view drawing; numbers are connector pad numbers.
const tables = [
 { entry: rtc, pins: {"bottom":["VIN","GND","SCL","SDA","BAT","CLK32K","SQW","RST"],"top":["CELL_POS","CELL_NEG"]} },
 { entry: pwm, pins: {"left":["GND_JP3","OE_JP3","SCL_JP3","SDA_JP3","VCC_JP3","VPLUS_JP3"],"right":["GND_JP4","OE_JP4","SCL_JP4","SDA_JP4","VCC_JP4","VPLUS_JP4"],"bottom":["PWM0","VPLUS0","GND0","PWM1","VPLUS1","GND1","PWM2","VPLUS2","GND2","PWM3","VPLUS3","GND3","PWM4","VPLUS4","GND4","PWM5","VPLUS5","GND5","PWM6","VPLUS6","GND6","PWM7","VPLUS7","GND7","PWM8","VPLUS8","GND8","PWM9","VPLUS9","GND9","PWM10","VPLUS10","GND10","PWM11","VPLUS11","GND11","PWM12","VPLUS12","GND12","PWM13","VPLUS13","GND13","PWM14","VPLUS14","GND14","PWM15","VPLUS15","GND15"],"top":["VIN_SERVO","GND_TERM"]} },
 { entry: can, pins: {"bottom":["FEATHER_RST","VCC_3V3","AREF","GND","F_A0","F_A1","F_A2","F_A3","F_A4","F_A5","SCK","MOSI","MISO","RX","TX","F_G"],"top":["VBAT_NC","EN_NC","USB_NC","F13_NC","F12_NC","F11_NC","F10_NC","F9_NC","F6_INT","F5_CS","SCL_NC","SDA_NC"],"left":["CANL","GND_TERM","CANH","INT","CS","RST","SLNT"],"right":["DE9_1","DE9_2","DE9_3","DE9_4","DE9_5","DE9_6","DE9_7","DE9_8","DE9_9"]} },
 { entry: buck, pins: {"right":["SHDN","VIN","GND","VOUT"]} }
];
describe.each(tables)("$entry.model physical connector reference", row => {
 it("retains every declared connector contact and persistence", () => {
  const board = normalized(row.entry.id).boards[0]!;
  for (const side of ["left","right","top","bottom"] as const) expect(board.pins.filter(p => p.side === side).map(p => p.id), side).toEqual(row.pins[side as keyof typeof row.pins] ?? []);
  expect(new Set(board.pins.map(p => p.id)).size).toBe(board.pins.length);
  const reopened = normalizeWiringSpec(JSON.parse(JSON.stringify({ title: "Reopened", boards: [{ id: "part", ...boardToLibrarySpec(board) }] })));
  expect(reopened.boards[0]!.pins).toEqual(board.pins);
 });
 it("retains non-controller identity without physical hardware execution", () => {
  const board = normalized(row.entry.id).boards[0]!;
  expect(isPartController(board)).toBe(false);
  expect(row.entry.firmware).toBeUndefined();
  expect(row.entry.hardware).toBeUndefined();
  expect(row.entry.definition?.firmwarePassThrough).toBeUndefined();
  expect(row.entry.electrical?.typicalMa).toBeUndefined();
  expect(row.entry.electrical?.peakMa).toBeUndefined();
  expect(getPartCapabilities(board).simulation).toBe(row.entry===pwm?"model":"profile-dc");
  if(row.entry===pwm){expect(board.powerProfile).toBeUndefined();expect(row.entry.simulation?.runtime).toBeDefined();expect(row.entry.profile.notes.join(' ')).toMatch(/configured|Configured/);}
  else if(row.entry!==buck)expect(board.powerProfile).toMatchObject({kind:"system",evidence:{basis:"documented"}});
  if (row.entry === buck) expect(board.powerProfile).toMatchObject({ kind: "converter", evidence: { basis: "estimate" } });
  expect(row.entry.profile.pins.every(p => p.gpioOutput === false)).toBe(true);
 });
});
it("keeps RTC backup coin-holder separate from VIN and does not charge it", () => {
 const d=normalized(rtc.id), input={...DEFAULT_SIMULATION_INPUT,powered:false}, sim=simulateDiagram(d,input);
 expect(d.boards[0]!.pins).toHaveLength(10);
 expect(rtc.electrical?.defaultI2cAddress).toBe("0x68");
 for(const [a,b] of [["BAT","CELL_POS"],["GND","CELL_NEG"]]) expect(measureMultimeter(d,sim,input,`part.${a}`,`part.${b}`).continuity).toBe(true);
 expect(measureMultimeter(d,sim,input,"part.VIN","part.BAT").continuity).toBe(false);
 expect(resolveBoardPin(d.boards[0]!,"32K")?.row).toBe("JP1.6");
 expect(rtc.profile.notes.join(" ")).toContain("not charged from VIN");
});
it("preserves all sixteen servo triplets, shared rails, and separate reverse-protection input", () => {
 const d=normalized(pwm.id), b=d.boards[0]!,input={...DEFAULT_SIMULATION_INPUT,powered:false},sim=simulateDiagram(d,input);
 expect(b.pins).toHaveLength(62);
 expect(pwm.electrical?.defaultI2cAddress).toBe("0x40");
 for(let ch=0;ch<16;ch++){
  const jp=["JP2","JP1","JP6","JP5"][Math.floor(ch/4)], pad=10-3*(ch%4);
  expect(resolveBoardPin(b,`PWM${ch}`)?.row).toBe(`${jp}.${pad}`);
  expect(resolveBoardPin(b,`VPLUS${ch}`)?.row).toBe(`${jp}.${pad+1}`);
  expect(resolveBoardPin(b,`GND${ch}`)?.row).toBe(`${jp}.${pad+2}`);
  expect(traceElectricalNet(d,"part.VPLUS_JP3").pinRefs.has(`part.VPLUS${ch}`)).toBe(true);
  expect(measureMultimeter(d,sim,input,"part.GND_JP3",`part.GND${ch}`).continuity).toBe(true);
 }
 for(const [a,b] of [["VIN_SERVO","VPLUS_JP3"],["VCC_JP3","VPLUS_JP3"],["PWM0","PWM1"],["OE_JP3","GND_JP3"]]) expect(measureMultimeter(d,sim,input,`part.${a}`,`part.${b}`).continuity).toBe(false);
 expect(pwm.profile.notes.join(" ")).toContain("All Call 0x70");
});
it("keeps stock CAN jumpers and DE-9 bonds while retaining unconnected Feather positions", () => {
 const d=normalized(can.id), b=d.boards[0]!,input={...DEFAULT_SIMULATION_INPUT,powered:false},sim=simulateDiagram(d,input);
 expect(b.pins).toHaveLength(44);
 for(const [a,b] of [["CS","F5_CS"],["INT","F6_INT"],["RST","FEATHER_RST"],["CANL","DE9_2"],["CANH","DE9_7"],["GND","DE9_3"],["GND","DE9_6"]]) expect(measureMultimeter(d,sim,input,`part.${a}`,`part.${b}`).continuity).toBe(true);
 expect(resolveBoardPin(b,"USB_NC")?.unused).toBe(true);
 expect(resolveBoardPin(b,"VBAT_NC")?.role).toBe("other");
 expect(resolveBoardPin(b,"DE9_1")?.unused).toBe(true);
 expect(measureMultimeter(d,sim,input,"part.CANL","part.CANH").continuity).toBe(false);
 expect(can.sku).toBe("5709");
 expect(can.profile.notes.join(" ")).toContain("120Ω");
});
it("retains the physical adjustable range and distinguishes its configured5V scenario from a factory setting", () => {
 const d=normalized(buck.id), b=d.boards[0]!,input={...DEFAULT_SIMULATION_INPUT,powered:false},sim=simulateDiagram(d,input);
 expect(resolveBoardPin(b,"VIN")?.voltage).toMatchObject({min:4,max:50});
 expect(buck.spec.pins?.right?.find(pin => typeof pin !== "string" && pin.id === "VOUT")).toMatchObject({ voltage: "2.5V-7.5V" });
 expect(resolveBoardPin(b,"VOUT")?.voltage).toMatchObject({min:5,max:5});
 expect(b.powerProfile).toMatchObject({ kind: "converter", output: { voltageV: 5 }, evidence: { basis: "estimate" } });
 expect(b.powerProfile?.evidence?.conditions).toContain("not a factory setting");
 expect(resolveBoardPin(b,"VOUT")?.role).toBe("other");
 expect(resolveBoardPin(b,"SHDN")?.note).toContain("1.25V");
 expect(measureMultimeter(d,sim,input,"part.VIN","part.VOUT").continuity).toBe(false);
 expect(buck.profile.notes.join(" ")).toContain("enabled by default");
});
