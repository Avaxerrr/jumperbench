import { expect, it } from "vitest";
import { DEFAULT_SIMULATION_INPUT, type SimulationInputState } from "../simulate.js";
import type { WiringSpecInput, BoardSpec } from "../schema.js";
import { comparePowerMeasurements, PowerMeasurementsSchema, runPowerTimeline, runPowerTimelineAsync } from "../powerScenarios.js";
import { registerComponent } from "../parts/registry.js";

const input:SimulationInputState={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
const source:BoardSpec={id:"s",kind:"psu",props:{outputVoltageV:5,internalResistanceOhms:.01,maxCurrentA:2},pins:{right:["VCC","GND"]}};
const load:BoardSpec={id:"l",kind:"module",pins:{left:["VCC","GND"]},powerProfile:{version:1,kind:"load",selectedMode:"idle",modes:[
  {id:"idle",loads:[{id:"own",pinId:"VCC",returnPinId:"GND",nominalVoltageV:5,minVoltageV:2,maxVoltageV:6,model:{type:"constant-current",typicalMa:20,peakMa:40}}]},
  {id:"active",loads:[{id:"own",pinId:"VCC",returnPinId:"GND",nominalVoltageV:5,minVoltageV:2,maxVoltageV:6,model:{type:"constant-current",typicalMa:100,peakMa:180}}]},
]}};
const fixture=():WiringSpecInput=>({title:"Configured timeline reference",boards:[structuredClone(source),structuredClone(load)],wires:[
  {from:"s.VCC",to:"l.VCC",electrical:{resistanceOhms:.01}},{from:"l.GND",to:"s.GND",electrical:{resistanceOhms:.01}},
]});

it("integrates event-boundary source energy without applying a future mode before its event",()=>{
 const spec=fixture(), original=JSON.stringify(spec);
 const result=runPowerTimeline(spec,input,{durationSeconds:20,stepSeconds:10,events:[{timeSeconds:10,selectedModes:{l:"active"}}]});
 expect(result.complete).toBe(true);expect(result.samples.map(s=>s.timeSeconds)).toEqual([0,10,20]);
 const expectedWh=((5-.02*.01)*.02*10+(5-.1*.01)*.1*10)/3600;
 expect(result.energyWh).toBeCloseTo(expectedWh,8);expect(result.samples[1]!.inputPowerMw).toBeGreaterThan(result.samples[0]!.inputPowerMw*4);
 expect(JSON.stringify(spec)).toBe(original);
});
it("inserts a startup boundary so coarse time steps do not extend inrush across the whole interval",()=>{
 const spec=fixture(), p=spec.boards[1]!.powerProfile!;
 if(p.kind!=="load")throw new Error("fixture");
 p.modes[0]!.loads[0]!.startup={durationMs:100,currentMultiplier:5};
 const result=runPowerTimeline(spec,input,{durationSeconds:1,stepSeconds:1});
 expect(result.samples.map(s=>s.timeSeconds)).toEqual([0,.1,1]);
 expect(result.energyWh).toBeCloseTo(((5-.1*.01)*.1*.1+(5-.02*.01)*.02*.9)/3600,9);
});
it("tracks battery coulombs and declining OCV through a full scenario",()=>{
 const spec=fixture();spec.boards[0]={id:"s",kind:"battery",pins:{right:["VCC","GND"]},powerProfile:{version:1,kind:"battery",positivePinId:"VCC",negativePinId:"GND",
  model:{capacityMah:1000,initialSoc:1,internalResistanceOhms:.01,maxDischargeMa:1000,ocvCurve:[{soc:0,voltageV:3},{soc:1,voltageV:4}]}}};
 const result=runPowerTimeline(spec,input,{durationSeconds:3600,stepSeconds:600,events:[{timeSeconds:0,selectedModes:{l:"active"}}]});
 expect(result.complete).toBe(true);expect(result.samples.at(-1)!.batterySoc.s).toBeCloseTo(.9,7);
 expect(result.samples.at(-1)!.inputPowerMw).toBeLessThan(result.samples[0]!.inputPowerMw);
});
it("integrates declared single-RC converter heating rather than immediately claiming steady temperature",()=>{
 const spec=fixture();spec.boards.unshift({id:"up",kind:"psu",props:{outputVoltageV:12,internalResistanceOhms:.01},pins:{right:["VCC","GND"]}});
 spec.boards[1]={id:"s",kind:"module",pins:{left:["IN","GND"],right:["VCC"]},powerProfile:{version:1,kind:"converter",input:{pinId:"IN",returnPinId:"GND",minVoltageV:8,maxVoltageV:15},output:{pinId:"VCC",returnPinId:"GND",voltageV:5,maxCurrentMa:500},efficiency:.5,
  characteristics:{thermal:{ambientC:25,thermalResistanceCPerW:100,maxTemperatureC:150,heatCapacityJPerC:2}}}};
 spec.wires!.push({from:"up.VCC",to:"s.IN"},{from:"up.GND",to:"s.GND"});
 const result=runPowerTimeline(spec,input,{durationSeconds:200,stepSeconds:100,events:[{timeSeconds:0,selectedModes:{l:"active"}}]});
 expect(result.samples[0]!.temperaturesC.s).toBe(25);
 expect(result.samples.at(-1)!.temperaturesC.s).toBeGreaterThan(50);expect(result.samples.at(-1)!.temperaturesC.s).toBeLessThan(75);
});
it("inserts battery cutoff boundaries and accepts an initially depleted pack for charging scenarios",()=>{
 const spec=fixture();spec.boards[0]={id:"s",kind:"battery",pins:{right:["VCC","GND"]},powerProfile:{version:1,kind:"battery",positivePinId:"VCC",negativePinId:"GND",
  model:{capacityMah:1000,initialSoc:1,minSoc:.9,internalResistanceOhms:.01,maxDischargeMa:1000,ocvCurve:[{soc:0,voltageV:3},{soc:1,voltageV:4}]}}};
 const result=runPowerTimeline(spec,input,{durationSeconds:7200,stepSeconds:7200,events:[{timeSeconds:0,selectedModes:{l:"active"}}]});
 expect(result.samples.length).toBeGreaterThan(2);expect(result.samples.at(-1)!.batterySoc.s).toBeCloseTo(.9,8);
 expect(result.samples.at(-1)!.inputPowerMw).toBeLessThan(.001);
 expect(result.samples.some(sample=>Math.abs(sample.timeSeconds-3600)<.1)).toBe(true);
 expect(result.energyWh).toBeLessThan(.41);
});
it("cooperatively yields identical numerical results and supports real cancellation",async()=>{
 const options={durationSeconds:2,stepSeconds:1};
 expect(await runPowerTimelineAsync(fixture(),input,options)).toEqual(runPowerTimeline(fixture(),input,options));
 const controller=new AbortController();let count=0;
 await expect(runPowerTimelineAsync(fixture(),input,{durationSeconds:10,stepSeconds:1},{signal:controller.signal,onProgress:()=>{if(++count===2)controller.abort();}})).rejects.toMatchObject({name:"AbortError"});
 expect(count).toBe(2);
});
it("rejects impossible modes, excessive work and events outside the scenario",()=>{
 expect(()=>runPowerTimeline(fixture(),input,{durationSeconds:1,stepSeconds:1,events:[{timeSeconds:0,selectedModes:{l:"missing"}}]})).toThrow("Unknown operating mode");
 expect(()=>runPowerTimeline(fixture(),input,{durationSeconds:10000,stepSeconds:1})).toThrow("2000");
 expect(()=>runPowerTimeline(fixture(),input,{durationSeconds:1,stepSeconds:1,events:[{timeSeconds:2,powered:false}]})).toThrow("within");
});
const measurements=[{sourcePinRef:"s.VCC",voltageV:4.9998,currentMa:20,basis:"synthetic" as const,conditions:"Configured analytical source/load",equipment:"No physical instrument; equation reference"}];
it("compares an independently calculated source operating point and keeps synthetic evidence explicit",()=>{
 const report=comparePowerMeasurements(fixture(),input,measurements,{voltagePct:0,currentPct:0,powerPct:0,voltageAbsV:.001,currentAbsMa:.01,powerAbsMw:.02});
 expect(report.passed).toBe(true);expect(report.simulationValid).toBe(true);expect(report.notes.join(" ")).toContain("synthetic");
 const wrong=comparePowerMeasurements(fixture(),input,[{...measurements[0]!,currentMa:40}]);expect(wrong.passed).toBe(false);expect(wrong.comparisons[0]!.reasons.join(" ")).toContain("tolerance");
});
it("never passes a measurement with no unique modeled source and rejects unlabelled evidence",()=>{
 const report=comparePowerMeasurements(fixture(),input,[{...measurements[0]!,sourcePinRef:"l.VCC"}]);expect(report.passed).toBe(false);expect(report.comparisons[0]!.predicted).toBeNull();
 expect(PowerMeasurementsSchema.safeParse([{sourcePinRef:"s.VCC",voltageV:5,currentMa:20}]).success).toBe(false);
 expect(comparePowerMeasurements(fixture(),{...input,powered:false},measurements).passed).toBe(false);
});
it("does not pass a measured subtotal when another supplied component has unknown consumption",()=>{
 const spec=fixture();spec.boards.push({id:"unknown",kind:"module",pins:{left:["VCC","GND"]}});
 spec.wires!.push({from:"s.VCC",to:"unknown.VCC"},{from:"s.GND",to:"unknown.GND"});
 const result=comparePowerMeasurements(spec,input,measurements);expect(result.simulationValid).toBe(false);expect(result.passed).toBe(false);
 expect(result.notes.join(" ")).toContain("incomplete electrical demand");
});
it("keeps planning-only custom component ratings from certifying an unstamped live load",()=>{
 registerComponent({kind:"ratings-only-measurement-fixture",label:"Planning-only fixture",power:{draw:()=>({typicalMa:20,peakMa:40})}});
 const spec=fixture();spec.boards.push({id:"ratings",kind:"ratings-only-measurement-fixture",pins:{left:["VCC","GND"]}});
 spec.wires!.push({from:"s.VCC",to:"ratings.VCC"},{from:"s.GND",to:"ratings.GND"});
 const result=comparePowerMeasurements(spec,input,measurements);expect(result.simulationValid).toBe(false);expect(result.passed).toBe(false);
});
