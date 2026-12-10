import {describe,expect,it} from "vitest";
import {normalizeWiringSpec,simulateDiagram,computePowerBudget,DEFAULT_SIMULATION_INPUT,getPartCapabilities,type WiringSpecInput,type PowerProfileInput} from "../index.js";
const input={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
const supply:WiringSpecInput["boards"][number]={id:"s",kind:"psu",voltage:"5V",props:{outputVoltageV:5,maxCurrentA:2,internalResistanceOhms:.05},pins:{right:[{id:"USB",role:"usb_power",voltage:"5V"},{id:"GND",role:"gnd"}]}};
const system:PowerProfileInput={version:1,kind:"system",selectedMode:"run",evidence:{basis:"configured",conditions:"Synthetic energy reference, not a stock-board rating"},
 modes:[{id:"run",loads:[{id:"own",pinId:"3V3",returnPinId:"GND",nominalVoltageV:3.3,minVoltageV:3,maxVoltageV:3.6,model:{type:"constant-current",typicalMa:20,peakMa:40}}]}],
 connections:[{fromPinId:"USB",toPinId:"5V",resistanceOhms:.1}],
 converters:[{id:"ldo",topology:"linear",input:{pinId:"5V",returnPinId:"GND",minVoltageV:4,maxVoltageV:5.5},output:{pinId:"3V3",returnPinId:"GND",voltageV:3.3,maxCurrentMa:500},efficiency:.9,quiescentMa:1,dropoutV:.2}],
 logic:{supplyPinId:"3V3",returnPinId:"GND",minVoltageV:3,maxVoltageV:3.6,outputResistanceOhms:25}};
const board=(p=system):WiringSpecInput["boards"][number]=>({id:"b",kind:"mcu",name:"Configured combined board",powerProfile:p,pins:{left:[{id:"USB",role:"usb_power",voltage:"5V"},{id:"5V",role:"power_5v"},{id:"GND",role:"gnd"}],right:[{id:"3V3",role:"power_3v3"},{id:"IO",role:"gpio"}]}});
const spec=(p=system):WiringSpecInput=>({title:"Composite supply+ownload+GPIO",boards:[supply,board(p),{id:"r",kind:"resistor",value:"100Ω",props:{resistanceOhms:100}}],wires:[{id:"feed",from:"s.USB",to:"b.USB"},{id:"gpio",from:"b.IO",to:"r.A"},{from:"r.B",to:"b.GND"}]});
describe("composed power systems",()=>{
 it("keeps manual GPIO, own consumption and onboard LDO in one conserved circuit",()=>{
  const d=normalizeWiringSpec(spec()),s=simulateDiagram(d,{...input,gpioDrive:{"b.IO":"high"}}),stage=s.boardStates.b!.powerStages!.ldo!;
  expect(getPartCapabilities(d.boardMap.get("b")!).controls.gpio).toBe(true);
  expect(s.converged).toBe(true);expect(s.powerValidity?.valid).toBe(true);
  expect(s.wireStates.gpio!.currentMa).toBeGreaterThan(25);
  expect(stage.inputMa-stage.outputMa).toBeCloseTo(1,2);
  expect(stage.outputMa).toBeCloseTo(20+s.wireStates.gpio!.currentMa,1);
  expect(s.wireStates.feed!.currentMa).toBeCloseTo(stage.inputMa,1);
  expect(stage.powerLossMw).toBeCloseTo(stage.inputVoltageV*stage.inputMa-stage.outputVoltageV*stage.outputMa,3);
  expect(s.sourcePower!.filter(source=>source.powerMw>.01)).toHaveLength(1);
 });
 it("removes GPIO demand when its logic rail is unpowered and preserves an explicit zero-demand mode",()=>{
  const d=normalizeWiringSpec(spec()),low=simulateDiagram(d,{...input,gpioDrive:{"b.IO":"low"}});
  expect(low.wireStates.feed!.currentMa).toBeCloseTo(21,1);expect(low.wireStates.gpio!.currentMa).toBe(0);
  const disconnected=spec();disconnected.wires=[];
  const off=simulateDiagram(normalizeWiringSpec(disconnected),{...input,gpioDrive:{"b.IO":"high"}});
  expect(off.boardStates.b!.active).toBe(false);expect(off.totalInputPowerMw).toBeLessThan(.001);
 });
 it("retains unknown baseline demand as unknown while keeping the declared GPIO and rail model",()=>{
  const p=structuredClone(system);if(p.kind!=="system")throw Error();p.modes[0]!.loads[0]!.model={type:"unknown",reason:"Whole board current has not been characterized."};
  const d=normalizeWiringSpec(spec(p)),s=simulateDiagram(d,{...input,gpioDrive:{"b.IO":"high"}}),plan=computePowerBudget(d,input).accounting!;
  expect(s.wireStates.gpio!.currentMa).toBeGreaterThan(25);expect(s.powerValidity?.valid).toBe(false);
  expect(s.alerts.some(alert=>alert.code==="profile-unknown")).toBe(true);expect(plan.complete).toBe(false);expect(plan.unknownLoads.some(load=>load.boardId==="b")).toBe(true);
  expect(plan.loads.find(load=>load.boardId==="b")?.typicalMa).toBeUndefined();
 });
 it("uses declared wire resistance rather than the historical default",()=>{
  const initial=spec(),long=spec();long.wires![0]!.electrical={resistanceOhms:1};
  const a=simulateDiagram(normalizeWiringSpec(initial),input),b=simulateDiagram(normalizeWiringSpec(long),input);
  expect(a.pinVoltages["b.USB"]!-b.pinVoltages["b.USB"]!).toBeGreaterThan(.015);
  expect(b.wireStates.feed!.currentMa).toBeCloseTo(21,1);
 });
 it("accounts for LDO input current separately from switching efficiency",()=>{
  const d=normalizeWiringSpec(spec()),plan=computePowerBudget(d,input).accounting!,stage=plan.sources.find(source=>source.id==="b:ldo")!,primary=plan.sources.find(source=>source.primary)!;
  expect(stage.typicalMa).toBeCloseTo(20,5);expect(primary.typicalMa).toBeCloseTo(21,5);expect(plan.typicalInputMw).toBeCloseTo(105,5);
 });
 it("disconnects both USB cable conductors when the system USB control is off",()=>{
  const d=normalizeWiringSpec(spec()),off=simulateDiagram(d,{...input,mcuUsbPower:{b:false},gpioDrive:{"b.IO":"high"}});
  expect(off.boardStates.b!.active).toBe(false);expect(off.wireStates.feed!.currentMa).toBe(0);expect(off.wireStates.gpio!.currentMa).toBe(0);
 });
 it("does not demand an efficiency curve value at zero output load",()=>{
  const p=structuredClone(system);if(p.kind!=="system")throw Error();p.converters![0]!.topology="switching";p.converters![0]!.characteristics={efficiencyCurve:[{outputCurrentMa:10,efficiency:.8},{outputCurrentMa:100,efficiency:.9}]};p.modes[0]!.loads[0]!.model={type:"constant-current",typicalMa:0,peakMa:0};
  const d=normalizeWiringSpec(spec(p)),s=simulateDiagram(d,input);expect(s.powerValidity?.valid).toBe(true);expect(s.boardStates.b!.powerStages!.ldo!.inputMa).toBeCloseTo(1,1);
 });
 it("does not call a high-resistance parallel wire a short alongside a configured 3A load",()=>{
  const d=normalizeWiringSpec({title:"High resistance is not a copper short",boards:[{id:"s",kind:"psu",voltage:"5V",props:{outputVoltageV:5,internalResistanceOhms:.001,maxCurrentA:5},pins:{right:["VCC","GND"]}},
    {id:"load",kind:"module",pins:{left:["VCC","GND"]},powerProfile:{version:1,kind:"load",selectedMode:"run",modes:[{id:"run",loads:[{id:"main",pinId:"VCC",returnPinId:"GND",nominalVoltageV:5,minVoltageV:.1,maxVoltageV:6,model:{type:"constant-current",typicalMa:3000,peakMa:3000}}]}]}}],
    wires:[{from:"s.VCC",to:"load.VCC"},{from:"s.GND",to:"load.GND"},{from:"s.VCC",to:"s.GND",electrical:{resistanceOhms:100}}]});
  const s=simulateDiagram(d,input);expect(s.totalCurrentMa).toBeGreaterThan(3000);expect(s.shortCircuit).toBe(false);expect(s.converged).toBe(true);
 });
 it.each([0,1])("supports declared charging current at SOC %s and flags full-charge termination as unsupported",soc=>{
  const p:PowerProfileInput={version:1,kind:"battery",positivePinId:"POS",negativePinId:"NEG",model:{capacityMah:1000,initialSoc:soc,minSoc:0,internalResistanceOhms:1,maxChargeMa:200,ocvCurve:[{soc:0,voltageV:3},{soc:1,voltageV:4.2}]}};
  const d=normalizeWiringSpec({title:"Declared charging circuit",boards:[{id:"charger",kind:"psu",voltage:"4.3V",props:{outputVoltageV:4.3,internalResistanceOhms:10,maxCurrentA:1},pins:{right:["VCC","GND"]}},
    {id:"battery",kind:"battery",powerProfile:p,pins:{left:[{id:"POS",role:"power_vcc"},{id:"NEG",role:"gnd"}]}}],wires:[{from:"charger.VCC",to:"battery.POS"},{from:"charger.GND",to:"battery.NEG"}]});
  const s=simulateDiagram(d,input);expect(s.converged).toBe(true);expect(s.boardStates.battery!.currentMa).toBeLessThan(-.05);expect(s.boardStates.battery!.detail).toContain("CHARGING");
  expect(s.sourcePower!.find(source=>source.boardId==="battery")!.powerMw).toBeLessThan(0);
  expect(s.powerValidity?.valid).toBe(soc!==1);
 });
 it("rejects switching-only curve and ripple declarations on a linear regulator",()=>{
  const p=structuredClone(system);if(p.kind!=="system")throw Error();p.converters![0]!.characteristics={efficiencyCurve:[{outputCurrentMa:10,efficiency:.8},{outputCurrentMa:100,efficiency:.9}]};
  expect(()=>normalizeWiringSpec(spec(p))).toThrow(/switching-efficiency curve/);
  p.converters![0]!.characteristics={ripple:{inductanceUh:10,outputCapacitanceUf:100,esrOhms:.01,switchingFrequencyKhz:500}};
  expect(()=>normalizeWiringSpec(spec(p))).toThrow(/ripple approximation/);
 });
 it.each([false,true])("flags supplied reference demand but leaves a floating reference out of the live result (connected=%s)",connected=>{
  const d=normalizeWiringSpec({title:"Reference coverage",boards:[supply,{id:"reference",kind:"module",pins:{left:[{id:"VCC",role:"power_vcc"},{id:"GND",role:"gnd"}]},powerProfile:{version:1,kind:"reference",reason:"No known consumption"}}],wires:connected?[{from:"s.USB",to:"reference.VCC"},{from:"s.GND",to:"reference.GND"}]:[]});
  const s=simulateDiagram(d,input);expect(s.powerValidity?.valid).toBe(!connected);expect(s.alerts.some(alert=>alert.code==="profile-unknown"&&alert.boardId==="reference")).toBe(connected);
 });
 it("does not report a supplied reference-only SBC as a valid zero-watt system",()=>{
  // Stock Zero2W now has an explicit published-current scenario. Override its
  // workload with an uncharacterized reference to retain this coverage check.
  const d=normalizeWiringSpec({title:"SBC coverage",boards:[supply,{id:"sbc",template:"raspberrypi/zero-2-w",powerProfile:{version:1,kind:"reference",reason:"Uncharacterized workload for this reference-only project"}}],wires:[{from:"s.USB",to:"sbc.P1_2"},{from:"s.GND",to:"sbc.P1_6"}]});
  const s=simulateDiagram(d,input);expect(s.powerValidity?.valid).toBe(false);expect(s.alerts.some(alert=>alert.boardId==="sbc"&&alert.code==="profile-unknown")).toBe(true);
 });
});
