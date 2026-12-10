import { beforeAll, describe, expect, it } from "vitest";
import { boardToLibrarySpec, DEFAULT_SIMULATION_INPUT, getBoardDatabaseEntry, normalizeWiringSpec, registerBoardDatabaseEntry, resolveBoardPin, simulateDiagram, measureMultimeter } from "../index.js";
import { getPartCapabilities, isPartController } from "../parts/registry.js";
import { board as rfid } from "../parts/boards/joy-it--sbc-rfid-rc522.js";
import { board as matrix } from "../parts/boards/az-delivery--max7219-matrix-8x8.js";
const entries=[rfid,matrix];
beforeAll(()=>{ for(const entry of entries) if(!getBoardDatabaseEntry(entry.id)) registerBoardDatabaseEntry(entry); });
const normalized=(template:string)=>normalizeWiringSpec({title:"Carrier connector references",boards:[{id:"part",template}]});
const tables=[
 {entry:rfid,top:["VCC","RST","GND","MISO","MOSI","SCK","NSS","IRQ"]},
 {entry:matrix,left:["VCC","GND","DIN","CS","CLK"],right:["VCC_OUT","GND_OUT","DOUT","CS_OUT","CLK_OUT"]},
];
describe.each(tables)("$entry.model manufacturer connector view",row=>{
 it("keeps every physical contact and stable IDs through persistence",()=>{
  const b=normalized(row.entry.id).boards[0]!;
  for(const side of ["left","right","top","bottom"] as const) expect(b.pins.filter(p=>p.side===side).map(p=>p.id),side).toEqual(row[side as keyof typeof row]??[]);
  expect(new Set(b.pins.map(p=>p.id)).size).toBe(b.pins.length);
  const reopened=normalizeWiringSpec(JSON.parse(JSON.stringify({title:"Reopened",boards:[{id:"part",...boardToLibrarySpec(b)}]})));
  expect(reopened.boards[0]!.pins).toEqual(b.pins);
 });
 it("does not advertise hardware, protocol or motor execution",()=>{
  const b=normalized(row.entry.id).boards[0]!;
  expect(isPartController(b)).toBe(false);
  expect(row.entry.firmware).toBeUndefined();
  expect(row.entry.hardware).toBeUndefined();
  expect(row.entry.electrical).toBeUndefined();
  expect(getPartCapabilities(b).simulation).toBe("profile-dc");
  expect(b.powerProfile).toMatchObject({kind:row.entry===matrix?"system":"load",evidence:{basis:"documented"}});
  expect(row.entry.profile.pins.every(p=>p.gpioOutput===false)).toBe(true);
 });
});
it("uses the verified Joy-IT layout rather than a blue clone's SDA-first header",()=>{
 const b=normalized(rfid.id).boards[0]!;
 expect(b.pins).toHaveLength(8);
 expect(resolveBoardPin(b,"CS")).toMatchObject({id:"NSS",row:"HEADER.7",role:"spi_cs"});
 expect(resolveBoardPin(b,"IRQ")?.row).toBe("HEADER.8");
 expect(resolveBoardPin(b,"SDA")).toBeUndefined();
 expect(resolveBoardPin(b,"VCC")?.voltage).toMatchObject({min:3.3,max:3.3});
 expect(rfid.profile.notes.join(" ")).toContain("Manufacturer front");
});
it("models only shared matrix power/clock/select nets, not DIN-to-DOUT forwarding",()=>{
 const d=normalized(matrix.id),input={...DEFAULT_SIMULATION_INPUT,powered:false},sim=simulateDiagram(d,input);
 for(const[a,b]of[["VCC","VCC_OUT"],["GND","GND_OUT"],["CS","CS_OUT"],["CLK","CLK_OUT"]]) expect(measureMultimeter(d,sim,input,`part.${a}`,`part.${b}`).continuity).toBe(true);
 for(const[a,b]of[["DIN","DOUT"],["DIN","CS"],["CLK","DIN"]]) expect(measureMultimeter(d,sim,input,`part.${a}`,`part.${b}`).continuity).toBe(false);
 expect(resolveBoardPin(d.boards[0]!,"DOUT")?.role).toBe("other");
 expect(matrix.profile.logicVoltage).toContain("3.5V");
 expect(matrix.profile.notes.join(" ")).toContain("advertises 3.3–5V");
});
