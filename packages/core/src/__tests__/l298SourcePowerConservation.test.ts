import { describe, expect, it } from "vitest";
import { boardToLibrarySpec, DEFAULT_SIMULATION_INPUT, normalizeWiringSpec, simulateDiagram, type WiringSpecInput } from "../index.js";
import { simulation } from "../parts/boards/st--l298n-motor-driver.simulation.js";
import type { PartSimulationContext } from "../parts/types.js";

// Independent DC references for the existing configured bridge model, not
// hardware characterization: 1.4V aggregate drop, 1.5Ω per driven leg, 36mA bias.
type Mode="FWD"|"REV"|"BRAKE"|"OFF";
const controls:Record<Mode,[boolean,boolean]>={FWD:[true,false],REV:[false,true],BRAKE:[true,true],OFF:[false,false]};
const source=(id:string,v:number):WiringSpecInput["boards"][number]=>({id,kind:"psu",voltage:`${v}V`,props:{outputVoltageV:v,maxCurrentA:5,internalResistanceOhms:.001},pins:{right:[{id:"VCC",role:"power_vcc",voltage:`${v}V`},{id:"GND",role:"gnd"}]}});
function fixture(config:{volts?:number;m1?:Mode;m2?:Mode;r1?:number;r2?:number;fallback?:boolean}={}){
 const {volts=12,m1="FWD",m2="OFF",r1=100,r2=220,fallback=false}=config;
 const wire=(id:string,from:string,to:string)=>({id,from,to,electrical:{resistanceOhms:.001}});
 const supplyPin=fallback?"5V":"12V";
 const diagram=normalizeWiringSpec({title:"L298 independent source-current reference",boards:[
  source("power",volts),source("logic",5),{id:"driver",template:"st/l298n-motor-driver"},
  {id:"load1",kind:"resistor",props:{resistanceOhms:r1}},{id:"load2",kind:"resistor",props:{resistanceOhms:r2}},
 ],wires:[
  wire("feed","power.VCC",`driver.${supplyPin}`),wire("return","driver.GND","power.GND"),wire("logic-return","logic.GND","driver.GND"),
  ...[...controls[m1],...controls[m2]].map((high,index)=>wire(`control${index+1}`,high?"logic.VCC":"driver.GND",`driver.IN${index+1}`)),
  wire("motor1","driver.OUT1","load1.A"),wire("motor1-return","load1.B","driver.OUT2"),
  wire("motor2","driver.OUT3","load2.A"),wire("motor2-return","load2.B","driver.OUT4"),
 ]});
 const result=simulateDiagram(diagram,{...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true});
 return {diagram,result,supplyPin,r1,r2};
}
const pointCases=[7,9,12].flatMap(volts=>[33,100,470].flatMap(resistance=>["FWD","REV"].map(mode=>({volts,resistance,mode:mode as Mode}))));

describe("L298 source-side DC load conservation",()=>{
 it.each(pointCases)("charges $volts V source for $mode external $resistance Ω load",({volts,resistance,mode})=>{
  const {result,supplyPin}=fixture({volts,m1:mode,r1:resistance});
  expect(result.converged).toBe(true);expect(result.shortCircuit).toBe(false);
  expect(result.boardStates.driver!.detail).toContain(`M1 ${mode}`);
  const vm=(result.pinVoltages[`driver.${supplyPin}`]??0)-(result.pinVoltages["driver.GND"]??0);
  const expectedMotorMa=(vm-1.4)/(resistance+3+.002)*1000;
  expect(result.wireStates.motor1!.currentMa).toBeCloseTo(expectedMotorMa,1);
  expect(result.wireStates.feed!.currentMa).toBeCloseTo(result.wireStates.motor1!.currentMa+36,1);
  expect(result.wireStates.return!.currentMa).toBeCloseTo(result.wireStates.feed!.currentMa,1);
  // OUT1/2 polarity still follows the selected direction.
  const motorV=(result.pinVoltages["load1.A"]??0)-(result.pinVoltages["load1.B"]??0);
  expect(Math.sign(motorV)).toBe(mode==="FWD"?1:-1);
 });
 it("sums both driven channels at the motor supply and balances terminal power",()=>{
  const {result,r1,r2}=fixture({m1:"FWD",m2:"REV"});
  const i1=result.wireStates.motor1!.currentMa/1000,i2=result.wireStates.motor2!.currentMa/1000;
  expect(result.converged).toBe(true);
  expect(result.wireStates.feed!.currentMa).toBeCloseTo(36+(i1+i2)*1000,1);
  const vm=result.pinVoltages["driver.12V"]!-result.pinVoltages["driver.GND"]!;
  const sourceMw=result.sourcePower!.find(source=>source.boardId==="power")!.powerMw;
  const resistorsMw=(i1*i1*r1+i2*i2*r2)*1000;
  const bridgeMw=(vm*.036+1.4*(i1+i2)+3*(i1*i1+i2*i2))*1000;
  const motorWireMw=.002*(i1*i1+i2*i2)*1000;
  const inputI=(i1+i2)+.036;
  const inputWireMw=.002*inputI*inputI*1000;
  expect(Math.abs(sourceMw-resistorsMw-bridgeMw-motorWireMw-inputWireMw)).toBeLessThan(.5);
  expect(result.sourcePower!.filter(source=>source.boardId==="driver")).toEqual([]);
 });
 it.each(["BRAKE","OFF"] as const)("preserves %s output behavior without fictitious motor demand",mode=>{
  const {result}=fixture({m1:mode,m2:mode});
  expect(result.converged).toBe(true);
  expect(result.wireStates.motor1!.currentMa).toBeLessThan(.01);
  expect(result.wireStates.motor2!.currentMa).toBeLessThan(.01);
  expect(result.wireStates.feed!.currentMa).toBeCloseTo(36,1);
  expect(result.boardStates.driver!.detail).toBe(mode==="BRAKE"?"M1 BRAKE · M2 BRAKE":"12.0V READY");
 });
 it("charges the existing5V fallback supply rather than an unpoweredVS input",()=>{
  const {result}=fixture({volts:5,fallback:true,m1:"REV",m2:"FWD"});
  expect(result.converged).toBe(true);
  const loads=result.wireStates.motor1!.currentMa+result.wireStates.motor2!.currentMa;
  // Two high-side branches amplify the solver's0.1mV fixed-point stopping
  // tolerance through1.5Ω. Keep current agreement within0.1mA (0.5mW at5V).
  expect(Math.abs(result.wireStates.feed!.currentMa-36-loads)).toBeLessThan(.1);
  expect(Math.abs(result.pinVoltages["driver.12V"]??0)).toBeLessThan(.01);
 });
 it("does not invent Vset/R inrush before a newly activated output settles",()=>{
  const board=normalizeWiringSpec({title:"Stamp reference",boards:[{id:"driver",template:"st/l298n-motor-driver"}]}).boards[0]!;
  const state:PartSimulationContext["state"]={},currentStamps:number[]=[];
  let output1=0,output2=0;
  const values=()=>({"12V":12,"5V":0,GND:0,IN1:5,IN2:0,IN3:0,IN4:0,OUT1:output1,OUT2:output2,OUT3:0,OUT4:0} as Record<string,number>);
  const context={board,state,findPin:(pattern:RegExp)=>board.pins.find(pin=>pattern.test(pin.id)),voltage:(id:string)=>values()[id]??0,
   source:()=>{},resistor:()=>{},current:(_from:string,_to:string,amps:number)=>currentStamps.push(amps)} as unknown as PartSimulationContext;
  simulation.stamp(context);expect(currentStamps).toEqual([]);
  const motorA=10.6/103;output1=10.6-motorA*1.5;output2=motorA*1.5;
  simulation.stamp(context);
  expect(currentStamps).toHaveLength(1);expect(currentStamps[0]).toBeCloseTo(motorA,8);
 });
 it("flags reverse energy into a driven output instead of pretending to charge the motor supply",()=>{
  const {diagram}=fixture();
  const input:WiringSpecInput={title:"Unsupported regeneration",boards:diagram.boards.map(board=>({id:board.id,...boardToLibrarySpec(board)})),wires:diagram.wires.map(wire=>({from:wire.fromRef,to:wire.toRef,electrical:{resistanceOhms:.001}}))};
  input.boards.push(source("external",15));input.wires!.push({from:"external.VCC",to:"driver.OUT1",electrical:{resistanceOhms:.001}},{from:"external.GND",to:"driver.GND",electrical:{resistanceOhms:.001}});
  const result=simulateDiagram(normalizeWiringSpec(input),{...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true});
  expect(result.alerts.some(alert=>alert.code==="profile-backfeed"&&alert.boardId==="driver")).toBe(true);
  expect(result.powerValidity!.valid).toBe(false);
 });
});
