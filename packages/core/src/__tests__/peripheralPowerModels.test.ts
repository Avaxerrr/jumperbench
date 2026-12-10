import { describe, it, expect } from "vitest";
import { listBoardDatabaseEntries, getBoardDatabaseEntry } from "../boardDatabase.js";
import { normalizeWiringSpec, type WiringSpecInput } from "../schema.js";
import { boardToLibrarySpec, computePowerBudget, DEFAULT_SIMULATION_INPUT, simulateDiagram, measureMultimeter } from "../index.js";
import { getPartPowerSupport } from "../powerSupport.js";
import { getPowerProfileLoads, validatePowerProfileForPins, PowerProfileSchema } from "../powerProfiles.js";
import { profileLoadCurrentA } from "../powerProfileSimulation.js";

const input={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
const source=(v:number):WiringSpecInput["boards"][number]=>({id:"supply",kind:"psu",name:"Independent DC source",voltage:`${v}V`,props:{outputVoltageV:v,maxCurrentA:5},pins:{right:[{id:"VCC",role:"power_vcc",voltage:`${v}V`},{id:"GND",role:"gnd"}]}});
const direct=(template:string,voltage:number,pinId:string,returnPinId:string,mode?:string)=>{
 const inherited=getBoardDatabaseEntry(template)!.spec.powerProfile;
 if(!inherited)return normalizeWiringSpec({title:"Functional manufacturer scenario",boards:[source(voltage),{id:"part",template,...(mode?.startsWith("sleep")?{props:{oscillatorSleep:true}}:{})}],wires:[{id:"feed",from:"supply.VCC",to:`part.${pinId}`},{id:"return",from:`part.${returnPinId}`,to:"supply.GND"}]});
 if(inherited.kind!=="load"&&inherited.kind!=="system")throw new Error("Expected peripheral profile");
 return normalizeWiringSpec({title:"Manufacturer current scenario",boards:[source(voltage),{id:"part",template,powerProfile:{...inherited,...(mode?{selectedMode:mode}:{})}}],wires:[{id:"feed",from:"supply.VCC",to:`part.${pinId}`},{id:"return",from:`part.${returnPinId}`,to:"supply.GND"}]});
};
// Independent values from the referenced manufacturer current tables. These
// verify equations and selected scenarios, not physical hardware measurements.
const currentCases:[string,number,string,string,string,number][]=[
 ["analog/ds18b20-plus-to92",5,"VDD","GND","conversion",1],
 ["analog/ds18b20-plus-to92",3.3,"VDD","GND","standby",.00075],
 ["analog/tmp36gt9z-to92",3.3,"VS","GND","unloaded-upper-bound",.05],
 ["plantower/pms5003-v2-3",5,"VCC","GND","active-upper-bound",100],
 ["plantower/pms5003-v2-3",5,"VCC","GND","sleep-upper-bound",.2],
 ["ti/pcf8574n-pdip16",5,"VCC","GND","i2c-100khz-unloaded",.04],
 ["ti/pcf8574n-pdip16",5,"VCC","GND","standby-unloaded",.0025],
 ["nxp/pca9685pw-tssop28",3.3,"VDD","VSS","oscillator-unloaded",6],
 ["nxp/pca9685pw-tssop28",3.3,"VDD","VSS","sleep-unloaded",.0022],
 ["microchip/mcp23017-i-sp-spdip28",3.3,"VDD","VSS","clocked-upper-bound",1],
 ["microchip/mcp23017-i-sp-spdip28",3.3,"VDD","VSS","standby-upper-bound",.001],
 ["ti/tca9548apw-tssop24",3.3,"VCC","GND","i2c-400khz-unloaded",.02],
 ["ti/tca9548apw-tssop24",3.3,"VCC","GND","i2c-100khz-unloaded",.006],
 ["ti/sn74hc595n-pdip16",5,"VCC","GND","static-unloaded-upper-bound",.08],
 ["ti/sn74hc165n-pdip16",5,"VCC","GND","static-unloaded-upper-bound",.08],
 ["microchip/24lc256-i-p-pdip8",3.3,"VCC","VSS","read-upper-bound",.4],
 ["microchip/24lc256-i-p-pdip8",3.3,"VCC","VSS","write-upper-bound",3],
 ["analog/max485cpa-pdip8",5,"VCC","GND","driver-disabled-unloaded",.3],
 ["analog/max485cpa-pdip8",5,"VCC","GND","driver-enabled-unloaded",.5],
 ["ti/sn65hvd230d-soic8",3.3,"VCC","GND","unloaded-high-speed",10],
 ["ti/sn65hvd230d-soic8",3.3,"VCC","GND","receiver-active-standby",.37],
 ["microchip/mcp2515-i-p-pdip18",5,"VDD","VSS","active-upper-bound",10],
 ["microchip/mcp2515-i-p-pdip18",5,"VDD","VSS","sleep-upper-bound",.005],
 ["panasonic/ekmc1601111",3.3,"VDD","GND","standby-typical-scenario",.17],
 ["allegro/a3144eua",5,"VCC","GND","output-off-indicative",4.4],
];
describe("peripheral manufacturer power scenarios",()=>{
 it('accounts BQ29700 quiescent current in its stateful protection model rather than double-counting an obsolete load mode',()=>{
  const d=direct('ti/bq29700dser-wson6',3.9,'BAT','VSS','protection-active'),p=d.boardMap.get('part')!,result=simulateDiagram(d,input);
  expect(getPowerProfileLoads(p)).toEqual([]);
  expect(result.boardStates.part?.currentMa).toBeCloseTo(.004,6);
  expect(result.sourcePower?.find(source=>source.boardId==='supply')?.currentMa).toBeCloseTo(.004,4);
  const account=computePowerBudget(d,input).accounting!;
  expect(account.complete).toBe(false);
  expect(account.issues.some(issue=>issue.code==='dynamic-power-model')).toBe(true);
 });
 it.each(currentCases)("%s %sV %s/%s mode%s draws%s mA",(template,voltage,pinId,returnPinId,mode,currentMa)=>{
  const diagram=direct(template,voltage,pinId,returnPinId,mode),part=diagram.boardMap.get("part")!;
  if(part.powerProfile)expect(profileLoadCurrentA(getPowerProfileLoads(part)[0]!,voltage)*1000).toBeCloseTo(currentMa,9);
  const result=simulateDiagram(diagram,input);
  expect(result.shortCircuit).toBe(false);
  expect(result.boardStates.part?.currentMa).toBeCloseTo(currentMa,6);
  expect(result.wireStates.feed?.currentMa).toBeCloseTo(currentMa,1);
  if(part.powerProfile)expect(computePowerBudget(diagram,input).accounting!.loads.find(port=>port.boardId==="part")?.typicalMa).toBeCloseTo(currentMa,6);
 });
 it("does not add the different MAX481 shutdown feature to MAX485",()=>{
  const p=getBoardDatabaseEntry("analog/max485cpa-pdip8")!.spec.powerProfile!;
  if(p.kind!=="load")throw new Error("Wrong model");
  expect(p.modes.map(mode=>mode.id)).toEqual(["driver-disabled-unloaded","driver-enabled-unloaded"]);
  expect(p.evidence?.conditions).toMatch(/MAX485 has no shutdown/);
 });
 it.each(["adafruit/ads1115-1085-qt","adafruit/ina219-904-qt"])("%s retains unknown overhead parallel with known chip load",template=>{
  const d=direct(template,3.3,"VIN","GND"),loads=getPowerProfileLoads(d.boards[1]!);
  expect(loads.map(load=>load.pinId)).toEqual(["VIN","VIN"]);
  expect(loads.map(load=>load.model.type)).toEqual(["constant-current","unknown"]);
  const b=computePowerBudget(d,input).accounting!;
  expect(b.complete).toBe(false);expect(b.unknownLoads.some(load=>load.boardId==="part")).toBe(true);
  expect(simulateDiagram(d,input).powerValidity?.valid).toBe(false);
 });
 const ldos:[string,number][]=[["adafruit/sht40-4885",.32],["adafruit/veml7700-4162-qt",.045],["adafruit/bmp280-2651-qt",.00274],["adafruit/bme680-3660-qt",.34],["adafruit/lsm6dsox-4438",.55],["adafruit/adxl345-1231-qt",.14]];
 it.each(ldos)("%s conserves AP2112 input current including an external3VO load",(template,chipMa)=>{
  const base=direct(template,5,"VIN","GND");
  const d=normalizeWiringSpec({title:"LDO external load",boards:[...base.boards.map(board=>({id:board.id,...boardToLibrarySpec(board)})),{id:"load",kind:"resistor",props:{resistanceOhms:330}}],wires:[{from:"supply.VCC",to:"part.VIN",id:"feed"},{from:"part.GND",to:"supply.GND"},{from:"part.3VO",to:"load.A"},{from:"load.B",to:"supply.GND"}]});
  const s=simulateDiagram(d,input),stage=s.boardStates.part?.powerStages?.['ap2112k-3v3'];
  expect(stage).toBeDefined();expect(stage!.inputMa).toBeCloseTo(stage!.outputMa+.055,4);
  expect(stage!.outputMa).toBeGreaterThan(chipMa+9.8);
  expect(s.wireStates.feed!.currentMa).toBeCloseTo(stage!.outputMa+.055,1);
  expect(stage!.powerLossMw).toBeGreaterThan(0);expect(s.powerValidity?.valid).toBe(false);
 });
 it("feeds SCD41 main demand from VIN rather than the bus-only3VO regulator",()=>{
  const d=direct("adafruit/scd41-5190",3.3,"VIN","GND");
  expect(getPowerProfileLoads(d.boards[1]!).find(load=>load.id==="chip")?.pinId).toBe("VIN");
  const s=simulateDiagram(d,input);expect(s.wireStates.feed!.currentMa).toBeCloseTo(15.055,1);
  expect(s.boardStates.part?.powerStages?.['ap2112k-3v3']?.outputMa).toBeLessThan(.01);
 });
 it("does not confuse RTC main-supply leakage with battery timekeeping",()=>{
  const d=direct("analog/ds3231sn-soic16",3.3,"VBAT","GND");
  expect(getPowerProfileLoads(d.boards[1]!).find(load=>load.pinId==="VBAT")?.model.type).toBe("unknown");
  expect(simulateDiagram(d,input).powerValidity?.valid).toBe(false);
 });
 it.each([
  ["pololu/a4988-carrier-1182",3.3,"VDD","GND",5],
  ["pololu/drv8833-carrier-2130",5,"VIN","GND",1.7],
  ["adafruit/tb6612-breakout-2448",3.3,"VCC","GND",1.1],
  ["adafruit/pca9685-servo-driver-815-rev-c",3.3,"VCC_JP3","GND_JP3",8.54],
  ["adafruit/rfm95w-lora-breakout-3072",3.5,"VIN","GND",10.3],
 ] as const)("%s accounts for a known chip contribution without pretending the whole load is known",(template,v,supply,ground,ma)=>{
  const base=direct(template,v,supply,ground);
  const d=template==="pololu/a4988-carrier-1182"?normalizeWiringSpec({title:"Both driver domains supplied",boards:[...base.boards.map(b=>({id:b.id,...boardToLibrarySpec(b)})),{...source(12),id:"motor"}],wires:[{from:"supply.VCC",to:"part.VDD",id:"feed"},{from:"part.GND",to:"supply.GND"},{from:"motor.VCC",to:"part.VMOT"},{from:"motor.GND",to:"part.GND_M"}]}):base;
  const s=simulateDiagram(d,input),part=d.boardMap.get("part")!;
  expect(s.wireStates.feed!.currentMa).toBeCloseTo(ma,1);
  expect(getPowerProfileLoads(part).some(load=>load.model.type==="unknown")||getPartPowerSupport(part).uncharacterized===true).toBe(true);
  expect(getPartPowerSupport(part).complete).toBe(false);
  expect(computePowerBudget(d,input).accounting!.complete).toBe(false);
 });
 it("tracks RFM95W's manually selected transmit scenario while retaining unknown carrier demand",()=>{
  const d=direct("adafruit/rfm95w-lora-breakout-3072",3.5,"VIN","GND","tx-17dbm-typical"),s=simulateDiagram(d,input);
  expect(s.wireStates.feed!.currentMa).toBeCloseTo(90,1);
  expect(s.powerValidity?.valid).toBe(false);
 });
 it("blocks reverse flow through DRV8833's carrier input-protection path",()=>{
  const base=direct("pololu/drv8833-carrier-2130",5,"VMM","GND");
  const d=normalizeWiringSpec({title:"Protection reverse direction",boards:[...base.boards.map(b=>({id:b.id,...boardToLibrarySpec(b)})),{id:"r",kind:"resistor",props:{resistanceOhms:1000}}],wires:[{from:"supply.VCC",to:"part.VMM"},{from:"part.GND",to:"supply.GND"},{from:"part.VIN",to:"r.A"},{from:"r.B",to:"supply.GND"}]});
  const s=simulateDiagram(d,input);expect(s.pinVoltages['part.VMM']).toBeGreaterThan(4.9);expect(Math.abs(s.pinVoltages['part.VIN']!)).toBeLessThan(.01);
 });
 it("retains INA219's0.1Ω shunt separately from its logic supply",()=>{
  const d=normalizeWiringSpec({title:"Independent shunt",boards:[source(5),{id:"part",template:"adafruit/ina219-904-qt"},{id:"r",kind:"resistor",props:{resistanceOhms:10}}],wires:[{from:"supply.VCC",to:"part.VIN_PLUS"},{from:"part.VIN_MINUS",to:"r.A"},{from:"r.B",to:"supply.GND"}]});
  const s=simulateDiagram(d,input);expect(s.pinVoltages['part.VIN_MINUS']!/s.pinVoltages['part.VIN_PLUS']!).toBeCloseTo(10/10.1,3);
 });
 it("keeps BSS138 common-ground continuity and isolated channels",()=>{
  const d=normalizeWiringSpec({title:"Translator scope",boards:[{id:"part",template:"adafruit/bss138-level-shifter-757"}]}),state={...input,powered:false},s=simulateDiagram(d,state);
  expect(measureMultimeter(d,s,state,'part.GND_L','part.GND_H').continuity).toBe(true);
  expect(measureMultimeter(d,s,state,'part.A1','part.B1').continuity).toBe(false);
 });
 it("validates canonical contacts and persistence for all78 peripheral records",()=>{
  const excluded=/^(?:raspberrypi|xunlong|luckfox|radxa|friendlyelec|beagleboard)\//;
  const entries=listBoardDatabaseEntries().filter(entry=>entry.spec.kind!=="mcu"&&!excluded.test(entry.id));expect(entries).toHaveLength(78);
  for(const entry of entries){
   const part=normalizeWiringSpec({title:"Peripheral contract",boards:[{id:"part",template:entry.id}]}).boards[0]!;
   if(part.powerProfile){expect(PowerProfileSchema.safeParse(part.powerProfile).success,entry.id).toBe(true);expect(validatePowerProfileForPins(part.powerProfile,part.pins),entry.id).toEqual([]);}
   const reopened=normalizeWiringSpec({title:"Reopened",boards:[{id:"part",...boardToLibrarySpec(part)}]}).boards[0]!;
   expect(reopened.pins,entry.id).toEqual(part.pins);expect(reopened.powerProfile,entry.id).toEqual(part.powerProfile);
   expect(getPartPowerSupport(part).detail.length,entry.id).toBeGreaterThan(20);expect(part.powerProfile?.evidence?.basis,entry.id).not.toBe("measured");
  }
 });
});
