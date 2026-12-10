import { describe, expect, it } from "vitest";
import {
  DEFAULT_SIMULATION_INPUT, computePowerBudget, getBoardDatabaseEntry, getPartPowerSupport,
  listBoardDatabaseEntries, normalizeWiringSpec, simulateDiagram, validatePowerProfileForPins,
  type PowerProfileInput, type WiringSpecInput,
} from "../index.js";

const ids=[
  "arduino/uno-r3","arduino/nano-v3","arduino/mega-2560-rev3","arduino/uno-r4-minima-abx00080-v1-2",
  "raspberrypi/pico","raspberrypi/pico-w","raspberrypi/pico-2","raspberrypi/pico-2-w",
  "raspberrypi/3-model-b-plus","raspberrypi/4-model-b","raspberrypi/5","raspberrypi/zero-w","raspberrypi/zero-2-w",
  "raspberrypi/cm4-cm4io-3v3","raspberrypi/cm5-cm5io-3v3",
  "seeed/xiao-samd21","seeed/xiao-rp2040","seeed/xiao-rp2350","seeed/xiao-nrf52840","seeed/xiao-ra4m1","seeed/xiao-mg24",
  "stmicroelectronics/nucleo-f401re-mb1136-c04","stmicroelectronics/nucleo-g431kb-mb1430-a02","pjrc/teensy-4-1",
  "luckfox/pico-plus","luckfox/pico-max-rv1106g3","luckfox/pico-ultra-w-rv1106g3",
  "xunlong/orange-pi-zero-3","xunlong/orange-pi-5-plus","radxa/zero-3w-v1-12","beagleboard/beaglebone-black-rev-c","friendlyelec/nanopi-neo-v1-4",
];
const settings={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
const source=(id:string,v:number):WiringSpecInput["boards"][number]=>({id,kind:"psu",name:"Configured source",voltage:`${v}V`,props:{outputVoltageV:v,maxCurrentA:5,internalResistanceOhms:.001},pins:{right:[{id:"VCC",role:"power_vcc",voltage:`${v}V`},{id:"GND",role:"gnd"}]}});
const system=(id:string)=>{
 const profile=getBoardDatabaseEntry(id)?.spec.powerProfile;
 if(!profile||profile.kind!=="system")throw new Error(`Missing system profile: ${id}`);
 return profile;
};
const d=(boards:WiringSpecInput["boards"],wires:WiringSpecInput["wires"]=[])=>normalizeWiringSpec({title:"Board power independent reference",boards,wires});

describe("non-ESP controller assembly power inventory",()=>{
 it.each(ids)("validates all canonical power terminals and explicit uncertainty for %s",id=>{
  const record=getBoardDatabaseEntry(id);expect(record,`Unknown assembly ${id}`).not.toBeNull();
  const diagram=d([{id:"board",template:id}]);
  const board=diagram.boards[0]!;
  expect(validatePowerProfileForPins(board.powerProfile,board.pins)).toEqual([]);
  const profile=system(id);
  expect(profile.evidence?.source).toMatch(/^https:\/\//);
  expect(profile.evidence?.basis).toBe("estimate");
  expect(profile.modes.some(mode=>mode.loads.some(load=>load.model.type==="unknown"))).toBe(true);
  expect(profile.evidence?.notes).toContain("Real hardware measurements");
  expect(simulateDiagram(diagram,settings).shortCircuit).toBe(false);
 });
 it("covers every registered record in these manufacturer scopes",()=>{
  const records=listBoardDatabaseEntries().filter(record=>
   /^(arduino|raspberrypi|stmicroelectronics|pjrc|luckfox|xunlong|radxa|beagleboard|friendlyelec)\//.test(record.id)||/^seeed\/xiao-(?!esp32)/.test(record.id));
  expect(records.map(record=>record.id).sort()).toEqual([...ids].sort());
 });
 it("carries existing legacy current scenarios forward exactly, without substituting new ratings",()=>{
  for(const id of ["arduino/uno-r3","arduino/nano-v3","raspberrypi/pico"]){
   const entry=getBoardDatabaseEntry(id)!;
   const legacy=system(id).modes.find(mode=>mode.id.startsWith("legacy-"))!.loads[0]!.model;
   expect(legacy,id).toEqual({type:"constant-current",typicalMa:entry.electrical!.typicalMa,peakMa:entry.electrical!.peakMa});
  }
 });
 it("keeps SBCs free of invented virtual USB supplies and processor GPIO execution",()=>{
  for(const id of ids){
   const record=getBoardDatabaseEntry(id)!;if(record.spec.kind!=="sbc")continue;
   expect(system(id).usbSource,id).toBeUndefined();
   expect(system(id).logic,id).toBeUndefined();
   expect(record.definition?.controls?.gpio,id).toBe(false);
  }
 });
 it("does not hide input-side auxiliary current when only target-rail consumption is characterized",()=>{
  const original=system("seeed/xiao-rp2040");
  expect(original.modes[0]!.loads.find(load=>load.pinId==="5V")?.model.type).toBe("unknown");
  const profile=structuredClone(original);
  profile.modes[0]!.loads.find(load=>load.id==="assembly")!.model={type:"constant-current",typicalMa:10,peakMa:10};
  const diagram=d([{id:"board",template:"seeed/xiao-rp2040",powerProfile:profile}]);
  const result=simulateDiagram(diagram,{...settings,mcuUsbPower:{board:true}});
  expect(result.powerValidity?.valid).toBe(false);
  expect(result.alerts.some(alert=>alert.code==="profile-unknown"&&alert.message.includes("Input-side"))).toBe(true);
 });
 it("does not add a second quiescent baseline to a measured whole-input scenario",()=>{
  const pico=system("raspberrypi/pico-2"),pi=system("raspberrypi/5");
  for(const profile of [pico,pi])for(const mode of profile.modes)expect(mode.loads).toHaveLength(1);
 });
});

describe("manufacturer-specific power topology",()=>{
 it("Pico USB Schottky feeds VSYS and buck-boost3V3, and GPIO power returns upstream",()=>{
  const profile=structuredClone(system("raspberrypi/pico-2"));profile.selectedMode="uncharacterized-workload";
  const make=(pin="GP0")=>d([{id:"board",template:"raspberrypi/pico-2",powerProfile:profile},{id:"load",kind:"resistor",value:"1kΩ",props:{resistanceOhms:1000}}],[{id:"load-feed",from:`board.${pin}`,to:"load.A"},{from:"load.B",to:"board.GND"}]);
  const result=simulateDiagram(make(),{...settings,mcuUsbPower:{board:true},gpioDrive:{"board.GP0":"high"}});
  expect(result.pinVoltages["board.VBUS"]).toBeGreaterThan(4.9);
  expect(result.pinVoltages["board.VSYS"]).toBeGreaterThan(4.6);
  expect(result.pinVoltages["board.VSYS"]).toBeLessThan(result.pinVoltages["board.VBUS"]!-.29);
  expect(result.pinVoltages["board.3V3"]).toBeCloseTo(3.3,1);
  expect(result.wireStates["load-feed"]!.currentMa).toBeCloseTo(3.3/1.025,1);
  expect(result.totalInputPowerMw).toBeGreaterThan(10);
  expect(result.powerValidity?.valid).toBe(false); // own workload is deliberately unknown
 });
 it("Pico externalVSYS generates3V3 without back-feeding VBUS",()=>{
  const diagram=d([source("supply",3),{id:"board",template:"raspberrypi/pico-2"}],[{from:"supply.VCC",to:"board.VSYS"},{from:"board.GND",to:"supply.GND"}]);
  const result=simulateDiagram(diagram,settings);
  expect(result.pinVoltages["board.3V3"]).toBeGreaterThan(3.2);
  expect(Math.abs(result.pinVoltages["board.VBUS"]??0)).toBeLessThan(.01);
 });
 it.each([["usb-hello-serial-typical",12.427],["usb-boot-idle-typical",5.470],["usb-boot-peak-example",14.260]] as const)("Pico2 %s carries published source current once, without charging own regulator load twice",(mode,ma)=>{
  const profile=structuredClone(system("raspberrypi/pico-2"));profile.selectedMode=mode;
  const diagram=d([{id:"board",template:"raspberrypi/pico-2",powerProfile:profile}]);
  const result=simulateDiagram(diagram,{...settings,mcuUsbPower:{board:true}});
  const source=result.sourcePower?.find(source=>source.pinRef==="board.USB");
  expect(source?.currentMa).toBeCloseTo(ma,1);
  expect(result.alerts.filter(alert=>alert.code==="profile-range")).toEqual([]);
 });
 it("does not extrapolate a Pico2 USB5V consumption example across its entire VSYS operating range",()=>{
  const diagram=d([source("supply",3),{id:"board",template:"raspberrypi/pico-2"}],[{from:"supply.VCC",to:"board.VSYS"},{from:"board.GND",to:"supply.GND"}]);
  const result=simulateDiagram(diagram,settings);
  expect(result.alerts.some(alert=>alert.code==="profile-range")).toBe(true);
  expect(result.powerValidity?.valid).toBe(false);
 });
 it("UNO USB selection disconnects when nominal VIN comparator selects external input",()=>{
  const make=(v:number)=>d([source("vin",v),{id:"board",template:"arduino/uno-r3"}],[{from:"vin.VCC",to:"board.VIN"},{from:"board.GND",to:"vin.GND"}]);
  const low=simulateDiagram(d([{id:"board",template:"arduino/uno-r3"}]),{...settings,mcuUsbPower:{board:true}});
  expect(low.pinVoltages["board.5V"]).toBeGreaterThan(4.9);
  expect(low.alerts.filter(alert=>alert.code==="profile-backfeed")).toEqual([]);
  const high=simulateDiagram(make(9),{...settings,mcuUsbPower:{board:true}});
  expect(high.pinVoltages["board.5V"]).toBeGreaterThan(4.9);
  expect(high.totalInputPowerMw).toBeGreaterThan(400);
  expect(high.shortCircuit).toBe(false);
  expect(high.alerts.filter(alert=>alert.code==="profile-backfeed")).toEqual([]);
  expect(high.sourcePower?.filter(source=>source.boardId==="board").every(source=>Math.abs(source.currentMa)<.01)).toBe(true);
 });
 it("Nucleo stockUSB profile cannot silently select the externalVIN jumper",()=>{
  const profile=system("stmicroelectronics/nucleo-f401re-mb1136-c04");
  expect(profile.converters?.find(stage=>stage.id==="vin-5v-jp5-e5v")?.enabled).toBe(false);
  const diagram=d([source("vin",9),{id:"board",template:"stmicroelectronics/nucleo-f401re-mb1136-c04"}],[{from:"vin.VCC",to:"board.CN6_8"},{from:"board.CN6_6",to:"vin.GND"}]);
  expect(simulateDiagram(diagram,settings).pinVoltages["board.CN6_4"]??0).toBeLessThan(.1);
 });
 it("separates BBB DCinput and SYS5V copper domains",()=>{
  const profile=system("beagleboard/beaglebone-black-rev-c");
  expect(profile.connections?.some(path=>[path.fromPinId,path.toPinId].includes("P9_5")&&[path.fromPinId,path.toPinId].includes("P9_7"))).toBe(false);
  const diagram=d([source("supply",5),{id:"board",template:"beagleboard/beaglebone-black-rev-c"}],[{from:"supply.VCC",to:"board.P9_5"},{from:"board.P9_1",to:"supply.GND"}]);
  const result=simulateDiagram(diagram,settings);
  expect(result.pinVoltages["board.P9_6"]).toBeGreaterThan(4.9);
  expect(result.pinVoltages["board.P9_7"]).toBeGreaterThan(4.9);
  expect(result.pinVoltages["board.P9_3"]).toBeGreaterThan(3.2);
  expect(result.powerValidity?.valid).toBe(false);
 });
 it("BBB SYS5V boundary supplies3V3B without inventing DCinput5V or PMIC source selection",()=>{
  const diagram=d([source("supply",5),{id:"board",template:"beagleboard/beaglebone-black-rev-c"}],[{from:"supply.VCC",to:"board.P9_7"},{from:"board.P9_1",to:"supply.GND"}]);
  const result=simulateDiagram(diagram,settings);
  expect(result.pinVoltages["board.P9_3"]).toBeGreaterThan(3.2);
  expect(Math.abs(result.pinVoltages["board.P9_5"]??0)).toBeLessThan(.01);
  expect(result.powerValidity?.valid).toBe(false);
 });
 it.each([["raspberrypi/3-model-b-plus",500],["raspberrypi/4-model-b",600],["raspberrypi/5",800],["raspberrypi/zero-w",150],["raspberrypi/zero-2-w",350]] as const)("%s uses published bare-board typical draw, not recommendedPSU amperage",(id,ma)=>{
  const diagram=d([source("supply",5),{id:"board",template:id}],[{id:"feed",from:"supply.VCC",to:"board.P1_2"},{from:"board.P1_6",to:"supply.GND"}]);
  const result=simulateDiagram(diagram,settings);
  expect(result.wireStates.feed!.currentMa).toBeCloseTo(ma,0);
  expect(result.shortCircuit).toBe(false);
  const profile=system(id);expect(profile.modes[0]!.loads[0]!.model).toEqual({type:"constant-current",typicalMa:ma,peakMa:ma});
  expect(profile.evidence?.conditions).toContain("not PSU capacity");
 });
 it("unknown workload selection cannot retain an old numeric Pi subtotal as complete",()=>{
  const profile=structuredClone(system("raspberrypi/5"));profile.selectedMode="uncharacterized-workload";
  const diagram=d([source("supply",5),{id:"board",template:"raspberrypi/5",powerProfile:profile}],[{from:"supply.VCC",to:"board.P1_2"},{from:"board.P1_6",to:"supply.GND"}]);
  const budget=computePowerBudget(diagram,settings);
  expect(budget.accounting?.complete).toBe(false);
  expect(getPartPowerSupport(diagram.boards[1]!).complete).toBe(false);
 });
 it("XIAO power architectures distinguish source-sideVBUS from downstream system5V",()=>{
  const samd=system("seeed/xiao-samd21"),rp=system("seeed/xiao-rp2040"),mg=system("seeed/xiao-mg24");
  expect(samd.inputPaths?.some(path=>path.fromPinId==="USB"&&path.toPinId==="5V"&&path.forwardVoltageV>0)).toBe(true);
  expect(rp.connections?.some(path=>[path.fromPinId,path.toPinId].includes("USB")&&[path.fromPinId,path.toPinId].includes("5V"))).toBe(true);
  expect(rp.converters?.[0]?.topology).toBe("linear");
  expect(mg.converters?.[0]?.topology).toBe("switching");
  expect(mg.inputPaths?.some(path=>path.fromPinId==="USB"&&path.toPinId==="5V")).toBe(true);
 });
});
