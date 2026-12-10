import { beforeAll, describe, expect, it } from "vitest";
import { boardToLibrarySpec, computeDiagram, DEFAULT_SIMULATION_INPUT, evaluateProposedWire, extractFirmwarePinMap, getBoardDatabaseEntry, normalizeWiringSpec, registerPartPackage, renderDiagramSvg, resolveBoardPin, simulateDiagram } from "../index.js";
import { getPartCapabilities, isPartController, isPartGpioPin } from "../parts/registry.js";
import { board as pir } from "../parts/boards/adafruit--pir-motion-sensor-189.js";
import { board as motor } from "../parts/boards/keyestudio--ks0140-28byj48-5v.js";
const one=(template:string)=>normalizeWiringSpec({title:"Exact assembly coverage",boards:[{id:"part",template}]});
describe("documented PIR carrier and5V28BYJ motor assemblies",()=>{
 beforeAll(()=>{const missing=[pir,motor].filter(e=>!getBoardDatabaseEntry(e.id));if(missing.length)registerPartPackage({boards:missing});});
 it("keeps Adafruit189 back-view left/middle/right order and exact cable colors",()=>{
  const b=one(pir.id).boards[0]!;
  expect(b.pins.map(p=>[p.id,p.row,p.role])).toEqual([["VCC","HEADER.LEFT","power_vin"],["OUT","HEADER.MIDDLE","other"],["GND","HEADER.RIGHT","gnd"]]);
  for(const [alias,id] of [["RED","VCC"],["YELLOW","OUT"],["BLACK","GND"]])expect(resolveBoardPin(b,alias!)?.id).toBe(id);
  expect(resolveBoardPin(b,"VCC")?.voltage).toMatchObject({min:5,max:12});expect(resolveBoardPin(b,"OUT")?.voltage).toMatchObject({min:0,max:3.3});
  expect(pir.profile.notes.join(" ")).toMatch(/back.*pot.*left.*middle.*right/i);
  expect(pir.profile.notes.join(" ")).toMatch(/regulator.*soldering|regulator.*modification/i);
 });
 it("blocks3.3V as a stock PIR supply and5V as its3.3V output signal",()=>{
  const d=normalizeWiringSpec({title:"PIR voltage domains",boards:[{id:"p",template:pir.id},{id:"pi",template:"raspberrypi/5"}]});
  expect(evaluateProposedWire(d,"pi.P1_1","p.VCC").status).not.toBe("ok");
  expect(evaluateProposedWire(d,"pi.P1_2","p.OUT").status).not.toBe("ok");
  expect(evaluateProposedWire(d,"pi.P1_2","p.VCC").status).toBe("ok");
 });
 it("does not fabricate a PIR motion event when supply is wired and GPIO state is forced",()=>{
  const d=normalizeWiringSpec({title:"PIR reference only",boards:[{id:"p",template:pir.id},{id:"b",kind:"battery",voltage:"5V",props:{nominalVoltageV:5}}],wires:[{from:"b.POS",to:"p.VCC"},{from:"b.NEG",to:"p.GND"}]});
  const sim=simulateDiagram(d,{...DEFAULT_SIMULATION_INPUT,gpioDrive:{"p.OUT":"high"}});
  expect(sim.boardStates.p?.active).toBe(true);expect(sim.boardStates.p?.detail).toContain("LOW");expect(sim.alerts.some(a=>a.code==="profile-unknown"&&a.boardId==="p")).toBe(true);expect(Math.abs(sim.pinVoltages["p.OUT"]??0)).toBeLessThan(.01);
 });
 it("names all five motor color leads without inventing connector pin numbers",()=>{
  const b=one(motor.id).boards[0]!;
  expect(b.pins.map(p=>[p.id,p.row,p.label])).toEqual([["COM","LEAD.RED","Red common"],["A","LEAD.BLUE","Blue"],["B","LEAD.PINK","Pink"],["C","LEAD.YELLOW","Yellow"],["D","LEAD.ORANGE","Orange"]]);
  for(const [alias,id] of [["RED","COM"],["BLUE","A"],["PINK","B"],["YELLOW","C"],["ORANGE","D"]])expect(resolveBoardPin(b,alias!)?.id).toBe(id);
  expect(resolveBoardPin(b,"GND")).toBeUndefined();for(const alias of ["PIN1","PIN2","1","2"])expect(resolveBoardPin(b,alias)).toBeUndefined();
  expect(b.props?.coilOhms).toBe(50);expect(motor.profile.notes.join(" ")).toMatch(/50Ω±7%.*25°C/);expect(motor.profile.notes.join(" ")).toMatch(/phase lettering/);
 });
 it("uses a50ohm DC winding approximation without equating phase leads",()=>{
  const d=normalizeWiringSpec({title:"One energized motor winding",boards:[{id:"m",template:motor.id},{id:"b",kind:"battery",voltage:"5V",props:{nominalVoltageV:5}}],wires:[{from:"b.POS",to:"m.COM"},{from:"b.NEG",to:"m.A"}]});
  const sim=simulateDiagram(d,{...DEFAULT_SIMULATION_INPUT});
  expect(sim.pinVoltages["m.COM"]).toBeGreaterThan(4.9);expect(Math.abs(sim.pinVoltages["m.A"]??0)).toBeLessThan(.02);
  for(const id of ["B","C","D"])expect(sim.pinVoltages[`m.${id}`]).toBeGreaterThan(4.9);
  expect(Math.abs(sim.wireStates["w1"]?.currentMa??0)).toBeGreaterThan(95);expect(Math.abs(sim.wireStates["w1"]?.currentMa??0)).toBeLessThan(105);
 });
 for(const entry of [pir,motor])it(`${entry.id} preserves identities/rendering and honest capability boundaries`,()=>{
  const d=one(entry.id),b=d.boards[0]!;expect(isPartController(b)).toBe(false);expect(getPartCapabilities(b)).toMatchObject({controls:{gpio:false,usbPower:false},hardwareAdapter:null});
  for(const p of b.pins)expect(isPartGpioPin(b,p)).toBe(false);expect(entry.electrical).toBeUndefined();expect(entry.firmware).toBeUndefined();expect(entry.hardware).toBeUndefined();expect(extractFirmwarePinMap(d)).toEqual([]);
  const saved=normalizeWiringSpec(JSON.parse(JSON.stringify({title:"Restored",boards:[{id:"part",...boardToLibrarySpec(b)}]})));expect(saved.boards[0]!.pins).toEqual(b.pins);
  for(const theme of ["light","dark"] as const)expect(renderDiagramSvg(computeDiagram(d),{theme})).not.toMatch(/NaN|Infinity/);
 });
});
