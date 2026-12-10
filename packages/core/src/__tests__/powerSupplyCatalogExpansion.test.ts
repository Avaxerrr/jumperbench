import { beforeAll, describe, expect, it } from "vitest";
import { boardToLibrarySpec, DEFAULT_SIMULATION_INPUT, getBoardDatabaseEntry, normalizeWiringSpec, registerBoardDatabaseEntry, resolveBoardPin, simulateDiagram, measureMultimeter, traceElectricalNet } from "../index.js";
import { getPartCapabilities, getPartSimulation, isPartController } from "../parts/registry.js";
import { board as carrier } from "../parts/boards/sunfounder--ts0201-relay-low.js";
import { board as relay } from "../parts/boards/omron--g5le-1-dc5-spdt.js";
import { board as buck } from "../parts/boards/pololu--d24v5f5-2843.js";
import { board as boost } from "../parts/boards/adafruit--powerboost-1000-basic-2030.js";
import { board as charger } from "../parts/boards/adafruit--usb-lipo-charger-259-v1-2.js";
import { board as protector } from "../parts/boards/ti--bq29700dser-wson6.js";
const entries = [carrier, relay, buck, boost, charger, protector];
beforeAll(() => { for (const entry of entries) if (!getBoardDatabaseEntry(entry.id)) registerBoardDatabaseEntry(entry); });
const normalized = (template: string) => normalizeWiringSpec({ title: "Power references", boards: [{ id: "part", template }] });
// Manufacturer source order: TS0201 upright component photo; Omron G5LE bottom
// connection view; Pololu 0J5237 bottom photo; Adafruit Eagle nets; TI DSE top view.
const tables = [
 { entry: carrier, left: ["SIG","VCC","GND"], right: ["NO","COM","NC"] },
 { entry: relay, left: ["COIL2","COM","COIL5"], right: ["NO","NC"] },
 { entry: buck, bottom: ["VOUT","GND","VIN","SHDN"] },
 { entry: boost, top: ["BAT","GND","EN","LBO","GND_JP1_5","VOUT"], left: ["BAT_JST","GND_JST","BAT_IN_TERM","GND_IN_TERM"], right: ["GND_OUT_TERM","VOUT_TERM"], bottom: ["USB_VBUS","USB_DM","USB_DP","USB_GND"] },
 { entry: charger, top: ["VIN_5V","GND_DC"], right: ["BAT_LOAD_PAD","GND_LOAD_PAD","STAT1","STAT2","BAT_PAD","GND_BATT_PAD"], bottom: ["BAT_LOAD_JST","GND_LOAD_JST","BAT_JST","GND_BATT_JST"], left: ["USB_VBUS","USB_DM_NC","USB_DP_NC","USB_ID_NC","USB_GND"] },
 { entry: protector, left: ["NC","COUT","DOUT"], right: ["V_MINUS","BAT","VSS"] },
];
describe.each(tables)("$entry.model source wiring reference", row => {
 it("preserves its full declared connector table, stable IDs and persistence", () => {
  const board = normalized(row.entry.id).boards[0]!;
  for (const side of ["left","right","top","bottom"] as const) expect(board.pins.filter(p => p.side === side).map(p => p.id), side).toEqual(row[side as keyof typeof row] ?? []);
  const reopened = normalizeWiringSpec(JSON.parse(JSON.stringify({ title: "Reopened", boards: [{ id: "part", ...boardToLibrarySpec(board) }] })));
  expect(reopened.boards[0]!.pins).toEqual(board.pins);
  expect(new Set(board.pins.map(p => p.id)).size).toBe(board.pins.length);
 });
 it("declares electrical support only for its registered execution model", () => {
  const board = normalized(row.entry.id).boards[0]!;
  expect(isPartController(board)).toBe(false);
  expect(row.entry.firmware).toBeUndefined();
  expect(row.entry.hardware).toBeUndefined();
  expect(row.entry.electrical).toBeUndefined();
  expect(row.entry.definition?.firmwarePassThrough).toBeUndefined();
  const passive = row.entry === boost || row.entry === charger || row.entry === relay;
  const explicitDemand = row.entry===carrier||row.entry===charger||row.entry===protector;
  const converter = row.entry === buck || row.entry === boost;
  expect(getPartCapabilities(board).simulation).toBe(converter||explicitDemand ? "profile-dc" : passive ? "model" : "unsupported");
  if (!passive && !converter && !explicitDemand) expect(getPartSimulation(board)).toBeUndefined();
  if(explicitDemand)expect(getPartSimulation(board)).toBeDefined();
  if (converter) expect(board.powerProfile).toMatchObject({ kind: "converter", evidence: { basis: "estimate" } });
  else if(row.entry===charger)expect(board.powerProfile).toMatchObject({kind:'system',charger:{model:{fastChargeMa:500,safetyTimeoutSeconds:0}}});
  else if(row.entry===protector)expect(board.powerProfile).toMatchObject({kind:'system',protection:{model:{overvoltageV:4.275}}});
  else if(row.entry===relay)expect(row.entry.profile.notes.join(' ')).toContain('Software model');
  else expect(row.entry.profile.notes.join(" ")).toContain("Reference only");
 });
});

it("distinguishes active-low carrier control from a floating bare-relay coil and numbered contacts", () => {
 const c = normalized(carrier.id).boards[0]!, r = normalized(relay.id).boards[0]!;
 expect(resolveBoardPin(c, "IN")?.id).toBe("SIG");
 expect(resolveBoardPin(c, "SIG")?.note).toContain("LOW energizes");
 expect(carrier.profile.logicVoltage).toContain("3.3V HIGH/off compatibility not guaranteed");
 expect(resolveBoardPin(r, "COIL2")?.row).toBe("2");
 expect(resolveBoardPin(r, "COIL5")?.row).toBe("5");
 expect(resolveBoardPin(r, "COM")?.row).toBe("1");
 expect(resolveBoardPin(r, "NO")?.row).toBe("3");
 expect(resolveBoardPin(r, "NC")?.row).toBe("4");
 expect(r.pins.some(p => p.role === "gnd")).toBe(false);
});

it("keeps fixed buck input/output and high-VIN shutdown pull-up semantics", () => {
 const b = normalized(buck.id).boards[0]!;
 expect(resolveBoardPin(b, "VIN")?.voltage).toMatchObject({ min: 5.1, max: 36 });
 expect(resolveBoardPin(b, "VOUT")?.role).toBe("other");
 expect(resolveBoardPin(b, "nSHDN")?.note).toContain("100kΩ pull-up to VIN");
 expect(buck.profile.notes.join(" ")).toContain("not an adjustable regulator");
 expect(buck.profile.notes.join(" ")).toContain("No reverse-voltage protection");
});

it("preserves only the real boost input, output and common-ground pad bonds", () => {
 const d = normalized(boost.id), input = { ...DEFAULT_SIMULATION_INPUT, powered: false }, sim = simulateDiagram(d, input);
 for (const [a, b] of [["BAT","BAT_JST"],["BAT","BAT_IN_TERM"],["VOUT","VOUT_TERM"],["VOUT","USB_VBUS"],["GND","GND_JST"],["GND","GND_IN_TERM"],["GND","GND_OUT_TERM"],["GND","USB_GND"],["GND","GND_JP1_5"]]) {
  expect(traceElectricalNet(d, `part.${a}`).pinRefs.has(`part.${b}`), b).toBe(true);
  expect(measureMultimeter(d, sim, input, `part.${a}`, `part.${b}`).continuity, b).toBe(true);
 }
 expect(resolveBoardPin(d.boards[0]!, "5V")?.voltage?.max).toBe(5.2);
 for (const [a, b] of [["BAT","VOUT"],["EN","BAT"],["USB_DM","USB_DP"]]) expect(measureMultimeter(d, sim, input, `part.${a}`, `part.${b}`).continuity).toBe(false);
 expect(boost.profile.notes.join(" ")).toContain("does not charge a battery");
});

it("keeps charger battery and load directly common while isolating the five-volt input", () => {
 const d = normalized(charger.id), input = { ...DEFAULT_SIMULATION_INPUT, powered: false }, sim = simulateDiagram(d, input);
 for (const id of ["BAT_LOAD_PAD","BAT_JST","BAT_LOAD_JST"]) {
  expect(traceElectricalNet(d, "part.BAT_PAD").pinRefs.has(`part.${id}`)).toBe(true);
  expect(measureMultimeter(d, sim, input, "part.BAT_PAD", `part.${id}`).continuity).toBe(true);
 }
 expect(measureMultimeter(d, sim, input, "part.VIN_5V", "part.USB_VBUS").continuity).toBe(true);
 expect(measureMultimeter(d, sim, input, "part.VIN_5V", "part.BAT_PAD").continuity).toBe(false);
 for (const id of ["USB_DM_NC","USB_DP_NC","USB_ID_NC"]) expect(resolveBoardPin(d.boards[0]!, id)?.unused).toBe(true);
 expect(charger.profile.mcu).toContain("MCP73833");
 expect(charger.profile.notes.join(" ")).toContain("not a protection/BMS circuit");
 expect(charger.profile.notes.join(" ")).toContain("does not measure battery temperature");
});

it("retains the six-pad cell protector pinout without inventing a protected pack or threshold in amperes", () => {
 const d = normalized(protector.id), input = { ...DEFAULT_SIMULATION_INPUT, powered: false }, sim = simulateDiagram(d, input);
 expect(d.boards[0]!.pins).toHaveLength(6);
 expect(resolveBoardPin(d.boards[0]!, "V-")).toMatchObject({ id: "V_MINUS", row: "6", role: "other" });
 expect(resolveBoardPin(d.boards[0]!, "CELL_NEG")).toMatchObject({ id: "VSS", row: "4", role: "gnd" });
 expect(resolveBoardPin(d.boards[0]!, "NC")?.unused).toBe(true);
 expect(protector.profile.notes.join(" ")).toContain("4.275V");
 expect(protector.profile.notes.join(" ")).toContain("not normal charging setpoints");
 for (const [a, b] of [["VSS","V_MINUS"],["COUT","BAT"],["DOUT","V_MINUS"]]) expect(measureMultimeter(d, sim, input, `part.${a}`, `part.${b}`).continuity).toBe(false);
});
