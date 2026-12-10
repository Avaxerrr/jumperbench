import { describe, expect, it } from "vitest";
import {
 DEFAULT_SIMULATION_INPUT, getBoardDatabaseEntry, getPartPowerSupport, isPartGpioPin,
 listBoardDatabaseEntries, normalizeWiringSpec, simulateDiagram,
 type NormalizedBoard, type NormalizedDiagram, type SimulationResult,
} from "../index.js";

// An independent terminal-energy balance for every modeled controller assembly.
// This checks numerical accounting, not actual hardware efficiency or consumption.
const records=listBoardDatabaseEntries().filter(record=>["mcu","sbc"].includes(record.spec.kind??"")&&record.spec.powerProfile?.kind==="system");
const settings={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true,mcuUsbPower:{board:false}};
function make(template:string,gpio=false){
 const record=getBoardDatabaseEntry(template)!,p=record.spec.powerProfile;
 if(p?.kind!=="system")throw new Error("Missing assembly profile");
 const stage=p.converters!.filter(stage=>stage.enabled!==false).at(-1)!;
 if(!stage)throw new Error(`No declared regulator: ${template}`);
 const board=normalizeWiringSpec({title:"Select canonical target",boards:[{id:"board",template}]}).boards[0]!;
 const output=gpio?board.pins.find(pin=>!pin.unused&&isPartGpioPin(board,pin))!.id:stage.output.pinId;
 const volts=template==="raspberrypi/pico-2"?4.7:5;
 const diagram=normalizeWiringSpec({title:"Independent modeled power balance",boards:[
  {id:"board",template},
  {id:"source",kind:"psu",name:"Low impedance analytical source",voltage:`${volts}V`,props:{outputVoltageV:volts,maxCurrentA:5,internalResistanceOhms:.001},pins:{right:[{id:"VCC",role:"power_vcc",voltage:`${volts}V`},{id:"GND",role:"gnd"}]}},
  {id:"load",kind:"resistor",props:{resistanceOhms:330}},
 ],wires:[
  {id:"input",from:"source.VCC",to:`board.${stage.input.pinId}`,electrical:{resistanceOhms:.001}},
  {id:"input-return",from:`board.${stage.input.returnPinId}`,to:"source.GND",electrical:{resistanceOhms:.001}},
  {id:"output",from:`board.${output}`,to:"load.A",electrical:{resistanceOhms:.001}},
  {id:"output-return",from:"load.B",to:`board.${stage.output.returnPinId}`,electrical:{resistanceOhms:.001}},
 ]});
 return {diagram,output,board:diagram.boards[0]!,stage};
}
const volts=(sim:SimulationResult,a:string,b:string)=>(sim.pinVoltages[a]??0)-(sim.pinVoltages[b]??0);
function ownWatts(sim:SimulationResult,board:NormalizedBoard):number{
 const p=board.powerProfile;if(p?.kind!=="system")throw new Error("Missing profile");
 return p.modes.find(mode=>mode.id===p.selectedMode)!.loads.reduce((sum,load)=>{
  const v=volts(sim,`${board.id}.${load.pinId}`,`${board.id}.${load.returnPinId}`);
  if(v<load.minVoltageV||v>load.maxVoltageV||v<=0||load.model.type==="unknown")return sum;
  const model=load.model;
  return sum+(model.type==="constant-current"?v*model.typicalMa/1000:model.type==="resistance"?v*v/model.resistanceOhms:model.typicalMw/1000);
 },0);
}
function partition(sim:SimulationResult,diagram:NormalizedDiagram,board:NormalizedBoard,gpio?:string){
 const p=board.powerProfile;if(p?.kind!=="system")throw new Error("Missing profile");
 const sourceMw=sim.sourcePower!.filter(source=>source.boardId==="source").reduce((sum,source)=>sum+source.powerMw,0);
 const loadMw=volts(sim,"load.A","load.B")**2/330*1000;
 const ownMw=ownWatts(sim,board)*1000;
 const converterMw=Object.values(sim.boardStates.board!.powerStages??{}).reduce((sum,stage)=>sum+stage.powerLossMw,0);
 const wireMw=diagram.wires.reduce((sum,wire)=>sum+(sim.wireStates[wire.id]!.currentMa/1000)**2*.001*1000,0);
 const copperMw=p.connections.reduce((sum,path)=>sum+volts(sim,`board.${path.fromPinId}`,`board.${path.toPinId}`)**2/path.resistanceOhms*1000,0);
 const gpioMw=gpio?(volts(sim,`board.${p.logic!.supplyPinId}`,`board.${p.logic!.returnPinId}`)-volts(sim,`board.${gpio}`,`board.${p.logic!.returnPinId}`))*sim.wireStates.output!.currentMa:0;
 return {sourceMw,loadMw,ownMw,converterMw,wireMw,copperMw,gpioMw,accountedMw:loadMw+ownMw+converterMw+wireMw+copperMw+gpioMw};
}

describe("independent assembly power balance",()=>{
 it("audits all49 MCU/SBC assemblies, including every manufacturer reference upgraded in this batch",()=>expect(records).toHaveLength(49));
 it.each(records.map(record=>record.id))("conserves terminal watts for an external3V3 load on %s",template=>{
  const {diagram,board}=make(template),sim=simulateDiagram(diagram,settings);
  expect(sim.converged,template).toBe(true);
  expect(sim.shortCircuit,template).toBe(false);
  expect(sim.wireStates.output!.currentMa,template).toBeGreaterThan(9);
  const result=partition(sim,diagram,board);
  // pinVoltages and wire current readouts are rounded; compare within0.5mW.
  expect(Math.abs(result.sourceMw-result.accountedMw),JSON.stringify({template,...result})).toBeLessThan(.5);
  expect(sim.sourcePower!.some(source=>source.boardId==="board"),template).toBe(false);
 });
 it.each(records.filter(record=>record.spec.powerProfile?.kind==="system"&&record.spec.powerProfile.logic).map(record=>record.id))("conserves GPIO load and drive loss upstream on %s",template=>{
  const {diagram,board,output}=make(template,true),sim=simulateDiagram(diagram,{...settings,gpioDrive:{[`board.${output}`]:"high"}});
  expect(sim.converged,template).toBe(true);
  expect(sim.wireStates.output!.currentMa,template).toBeGreaterThan(8);
  const result=partition(sim,diagram,board,output);
  expect(result.gpioMw,template).toBeGreaterThan(0);
  expect(Math.abs(result.sourceMw-result.accountedMw),JSON.stringify({template,...result})).toBeLessThan(.5);
 });
 it.each(records.map(record=>record.id))("preserves explicit uncertainty for %s",template=>{
  const p=getBoardDatabaseEntry(template)!.spec.powerProfile;
  if(p?.kind!=="system")throw new Error("Missing system");
  expect(p.evidence?.basis).not.toBe("measured");
  const {diagram,board}=make(template);
  const support=getPartPowerSupport(board);
  expect(support.status).toBe("estimated");
  expect(support.basis).toBe("estimate");
  const selected=p.modes.find(mode=>mode.id===p.selectedMode)!;
  if(selected.loads.some(load=>load.model.type==="unknown"))expect(support.complete).toBe(false);
  const unknown=structuredClone(p);unknown.selectedMode=unknown.modes.find(mode=>mode.loads.some(load=>load.model.type==="unknown"))!.id;
  const d=normalizeWiringSpec({title:"Characterization required",boards:[{id:"board",template,powerProfile:unknown}]});
  expect(getPartPowerSupport(d.boards[0]!).complete).toBe(false);
 });
});
