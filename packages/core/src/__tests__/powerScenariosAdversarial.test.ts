import {expect,it} from "vitest";
import {comparePowerMeasurements,runPowerTimeline} from "../powerScenarios.js";
import {BuckRippleModelSchema,estimateBuckRipple} from "../powerPhysics.js";
import {PowerProfileSchema} from "../powerProfiles.js";
import {DEFAULT_SIMULATION_INPUT} from "../simulate.js";
import type {WiringSpecInput} from "../schema.js";

const spec:WiringSpecInput={title:"Measurement numeric boundaries",boards:[
 {id:"source",kind:"psu",props:{outputVoltageV:5,internalResistanceOhms:.01},pins:{right:["VCC","GND"]}},
 {id:"load",kind:"module",pins:{left:["VCC","GND"]},powerProfile:{version:1,kind:"load",selectedMode:"run",modes:[{id:"run",loads:[{id:"main",pinId:"VCC",returnPinId:"GND",nominalVoltageV:5,minVoltageV:4,maxVoltageV:6,model:{type:"constant-current",typicalMa:20,peakMa:20}}]}]}},
],wires:[{from:"source.VCC",to:"load.VCC"},{from:"source.GND",to:"load.GND"}]};
const input={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
const row={sourcePinRef:"source.VCC",voltageV:5,currentMa:20,basis:"synthetic" as const,conditions:"Numeric software reference",equipment:"No hardware"};

it("rejects finite measurements whose derived power and percentage tolerance would overflow",()=>{
 expect(comparePowerMeasurements(spec,input,[row]).passed).toBe(true);
 expect(()=>comparePowerMeasurements(spec,input,[{...row,voltageV:1e308,currentMa:1e308}])).toThrow();
});

it("never labels an infinite buck-ripple estimate as a valid numeric result",()=>{
 const model=BuckRippleModelSchema.parse({inductanceUh:10,outputCapacitanceUf:1e-320,esrOhms:.01,switchingFrequencyKhz:500});
 const result=estimateBuckRipple(model,12,5,1000);
 expect(result.valid).toBe(false);
 expect(result.outputRippleMv).toBeUndefined();
});

it("ends a short startup interval exactly after a fractional-time power-on event",()=>{
 const start=structuredClone(spec),profile=start.boards[1]!.powerProfile!;if(profile.kind!=="load")throw Error();
 profile.modes[0]!.loads[0]!.startup={durationMs:100,currentMultiplier:5};
 const result=runPowerTimeline(start,{...input,powered:false},{durationSeconds:2,stepSeconds:2,events:[{timeSeconds:.7,powered:true}]});
 const expectedWh=((5-.1*.01)*.1*.1+(5-.02*.01)*.02*1.2)/3600;
 expect(result.complete).toBe(true);expect(result.energyWh).toBeCloseTo(expectedWh,9);
 const afterStartup=result.samples.find(sample=>Math.abs(sample.timeSeconds-.8)<1e-9)!;
 expect(afterStartup.inputPowerMw).toBeLessThan(110);
});

it("rejects efficiencies outside the supported numerical domain before simulation",()=>{
 const converter={version:1,kind:"converter",input:{pinId:"IN",returnPinId:"GND",minVoltageV:5,maxVoltageV:15},output:{pinId:"OUT",returnPinId:"GND",voltageV:3.3,maxCurrentMa:100},efficiency:1e-320};
 expect(PowerProfileSchema.safeParse(converter).success).toBe(false);
});
