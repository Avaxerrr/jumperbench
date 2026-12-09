import { describe, expect, it } from "vitest";
import {
 boardToLibrarySpec, canFlipBoardPins, computeDiagram, DEFAULT_SIMULATION_INPUT,
 extractFirmwarePinMap, getBoardConnectors, getBoardDatabaseEntry, layoutBoards,
 lookupPinProfile, measureMultimeter, normalizeWiringSpec, renderDiagramSvg,
 resolveBoardPin, searchComponentTemplates, simulateDiagram,
} from "../index.js";
import { getPartCapabilities, isPartGpioPin } from "../parts/registry.js";

// Independent stock-header transcriptions: ST UM1724 Table16 / UM2397+MB1430A02
// schematic, Arduino A000067/ABX00080 pinouts+schematics, PJRC card11a Rev4,
// Espressif ESP8266-DevKitC-V1 SCH20180810A + PADS20180528AB header netlist.
const f401="stmicroelectronics/nucleo-f401re-mb1136-c04";
const g431="stmicroelectronics/nucleo-g431kb-mb1430-a02";
const mega="arduino/mega-2560-rev3";
const r4="arduino/uno-r4-minima-abx00080-v1-2";
const teensy="pjrc/teensy-4-1";
const esp8266="espressif/esp8266-devkitc-v1-02d-f";
const fixtures=[
 {id:f401,count:33,usb:"mini-usb",signal:"PA0",reference:false},
 {id:g431,count:31,usb:"micro-usb",signal:"PA0",reference:true},
 {id:mega,count:87,usb:"usb-b",signal:"D20",reference:false},
 {id:r4,count:33,usb:"usb-c",signal:"A4",reference:false},
 {id:teensy,count:49,usb:"micro-usb",signal:"18",reference:true},
 {id:esp8266,count:31,usb:"micro-usb",signal:"GPIO4",reference:false},
];
const circuit=(template:string)=>normalizeWiringSpec({title:"Audited controller headers",boards:[{id:"m",template}]});
const table=(template:string,side:"left"|"right",expected:string[])=>{
 const b=circuit(template).boards[0]!;
 expect(b.pins.filter(p=>p.side===side).map(p=>p.label)).toEqual(expected);
};

describe("additional exact controller assemblies",()=>{
 for(const f of fixtures)describe(f.id,()=>{
  it("preserves exact fixed terminals, aliases, capability boundaries and saved identities",()=>{
   const d=circuit(f.id),b=d.boards[0]!,entry=getBoardDatabaseEntry(f.id)!;
   expect(b.pins).toHaveLength(f.count);
   expect(new Set(b.pins.map(p=>p.id)).size).toBe(f.count);
   expect(canFlipBoardPins(b)).toBe(false);
   expect(resolveBoardPin(b,f.signal.toLowerCase())).toBeDefined();
   expect(entry.hardware).toBeUndefined();expect(entry.electrical).toBeUndefined();expect(entry.firmware).toBeUndefined();
   expect(getPartCapabilities(b)).toMatchObject({controls:{gpio:!f.reference,usbPower:!f.reference},hardwareAdapter:null});
   for(const p of b.pins.filter(p=>p.role==="other"||p.unused))expect(isPartGpioPin(b,p),p.id).toBe(false);
   const reopened=normalizeWiringSpec(JSON.parse(JSON.stringify({title:"Saved",boards:[{id:"m",...boardToLibrarySpec(b)}]})));
   expect(reopened.boards[0]!.pins).toEqual(b.pins);
   expect(extractFirmwarePinMap(normalizeWiringSpec({title:"No invented constants",boards:[{id:"m",template:f.id},{id:"r",kind:"resistor"}],wires:[{from:`m.${f.signal}`,to:"r.A"}]}))).toEqual([]);
  });
  it("aligns the exact USB connector with its terminal and renders both themes",()=>{
   const d=circuit(f.id),b=layoutBoards(d,undefined,{m:{x:130,y:170}}).boards[0]!;
   const sockets=getBoardConnectors(b);expect(sockets).toHaveLength(1);
   expect(sockets[0]).toMatchObject({pinId:"USB",type:f.usb});
   const p=b.pins.find(p=>p.pin.id==="USB")!;expect([p.x,p.y]).toEqual([sockets[0]!.x,sockets[0]!.y]);
   for(const theme of ["light","dark"] as const)expect(renderDiagramSvg(computeDiagram(d),{theme})).not.toMatch(/NaN|Infinity/);
  });
 });
 it("discovers both Nucleo records through the requested STM32 platform name",()=>{
  expect(searchComponentTemplates("STM32").map(t=>t.templateId)).toEqual(expect.arrayContaining([f401,g431]));
 });
 it("transcribes F401 factory Arduino headers without inventing A4/A5 I2C bonds",()=>{
  table(f401,"left",["NC","IOREF","RESET","3V3","5V","GND","GND","VIN","A0","A1","A2","A3","A4","A5"]);
  table(f401,"right",["D8","D9","D10","D11","D12","D13","GND","AREF","D14 / SDA","D15 / SCL","D0 / RX","D1 / TX","D2","D3","D4","D5","D6","D7"]);
  const d=circuit(f401),b=d.boards[0]!;
  for(const [alias,id] of [["PC1","CN8_5"],["PC0","CN8_6"],["PB9","CN5_9"],["PB8","CN5_10"],["SDA","CN5_9"],["RX","CN9_1"],["MOSI","CN5_4"],["SCK","CN5_6"]])expect(resolveBoardPin(b,alias!)?.id).toBe(id);
  const input={...DEFAULT_SIMULATION_INPUT,powered:false},sim=simulateDiagram(d,input);
  expect(measureMultimeter(d,sim,input,"m.CN8_5","m.CN5_9").continuity).toBe(false);
  expect(measureMultimeter(d,sim,input,"m.CN8_6","m.CN5_10").continuity).toBe(false);
 });
 it("preserves G431 stock disconnected pads and fitted analog/I2C bridges",()=>{
  table(g431,"left",["D1","D0","RESET","GND","D2","D3","D4","D5","D6","D7","D8","D9","D10","D11","D12"]);
  table(g431,"right",["VIN","GND","RESET","5V","A7","A6","A5","A4","A3","A2","A1","A0","AREF","3V3","D13"]);
  const d=circuit(g431),b=d.boards[0]!;
  for(const id of ["CN4_10","CN4_11","CN3_10"])expect(resolveBoardPin(b,id)).toMatchObject({unused:true,role:"other"});
  for(const absent of ["PF0","PF1","PA3","PB8"])expect(resolveBoardPin(b,absent)).toBeUndefined();
  expect(resolveBoardPin(b,"PB3")?.id).toBe("CN3_15");
  const input={...DEFAULT_SIMULATION_INPUT,powered:false},sim=simulateDiagram(d,input);
  for(const [a,z] of [["CN3_7","CN4_8"],["CN3_8","CN4_7"],["CN3_3","CN4_3"],["CN3_13","CN3_14"]])expect(measureMultimeter(d,sim,input,`m.${a}`,`m.${z}`).continuity).toBe(true);
 });
 it("transcribes Teensy main row order, analog aliases and its output-only 3.3V supply caveat",()=>{
  const l=["GND","0","1","2","3","4","5","6","7","8","9","10","11","12","3V3","24","25","26","27","28","29","30","31","32"];
  const r=["VIN","GND","3V3","23","22","21","20","19","18","17","16","15","14","13","GND","41","40","39","38","37","36","35","34","33"];
  const b=circuit(teensy).boards[0]!;
  expect(b.pins.filter(p=>p.side==="left").map(p=>p.aliases.includes("A0")?"14":p.label.split(" / ")[0])).toEqual(l);
  expect(b.pins.filter(p=>p.side==="right").map(p=>p.label.split(" / ")[0])).toEqual(r);
  const adc=[14,15,16,17,18,19,20,21,22,23,24,25,26,27,38,39,40,41];
  adc.forEach((n,i)=>expect(resolveBoardPin(b,`A${i}`)?.id).toBe(resolveBoardPin(b,String(n))?.id));
  expect(resolveBoardPin(b,"3V3")?.note).toMatch(/output.*modification/i);
  expect(resolveBoardPin(b,"RESET")).toBeUndefined();
 });
 it("preserves Mega XIO odd/even contacts and Mega-specific SPI pins",()=>{
  const b=circuit(mega).boards[0]!;
  for(let n=1;n<=36;n++)expect(b.pins.filter(p=>p.row===`XIO.${n}`)).toHaveLength(1);
  for(const [alias,id] of [["MISO","D50"],["MOSI","D51"],["SCK","D52"],["SS","D53"],["SDA","D20"],["SCL","D21"],["69","A15"]])expect(resolveBoardPin(b,alias!)?.id).toBe(id);
  expect(resolveBoardPin(b,"D11")?.role).toBe("pwm");
  for(const [alias,id] of [["PA0","D22"],["PA7","D29"],["PC7","D30"],["PC0","D37"],["PL7","D42"],["PB0","D53"]])expect(resolveBoardPin(b,alias!)?.id).toBe(id);
 });
 it("keeps R4 BOOT/MD as system and A4/A5 as the primary contacts for copied I2C pads",()=>{
  table(r4,"left",["BOOT","IOREF","RESET","3V3","5V","GND","GND","VIN","A0","A1","A2","A3","A4","A5"]);
  table(r4,"right",["SCL / D15","SDA / D14","AREF","GND","D13","D12","D11","D10","D9","D8","D7","D6","D5","D4","D3","D2","D1","D0"]);
  const b=circuit(r4).boards[0]!;
  for(const [alias,id] of [["P201","JANALOG_1"],["P014","JANALOG_9"],["DAC0","JANALOG_9"],["SDA","JANALOG_13"],["D14","JANALOG_13"],["SCL","JANALOG_14"]])expect(resolveBoardPin(b,alias!)?.id).toBe(id);
  expect(isPartGpioPin(b,resolveBoardPin(b,"BOOT")!)).toBe(false);
 });
 for(const [template,primary,secondary,ground] of [[mega,"D20","SDA_COPY","POWER_6"],[r4,"JANALOG_13","JDIGITAL_17","JANALOG_6"]])it(`${template} bonds physical copies and ignores forced secondary GPIO drive`,()=>{
  const d=normalizeWiringSpec({title:"Physical duplicates",boards:[{id:"m",template},{id:"r",kind:"resistor",props:{resistanceOhms:1000}}],wires:[{from:`m.${secondary}`,to:"r.A"},{from:"r.B",to:`m.${ground}`}]});
  const b=d.boards[0]!;expect(isPartGpioPin(b,resolveBoardPin(b,primary!)!)).toBe(true);expect(isPartGpioPin(b,resolveBoardPin(b,secondary!)!)).toBe(false);
  const off={...DEFAULT_SIMULATION_INPUT,powered:false};expect(measureMultimeter(d,simulateDiagram(d,off),off,`m.${primary}`,`m.${secondary}`).continuity).toBe(true);
  const sim=simulateDiagram(d,{...DEFAULT_SIMULATION_INPUT,mcuUsbPower:{m:true},gpioDrive:{[`m.${primary}`]:"high",[`m.${secondary}`]:"low"}});
  expect(sim.pinVoltages["r.A"]).toBeGreaterThan(4.5);
 });
 for(const [template,rail,ground,signal] of [[mega,"POWER_4","POWER_6","D20"],[r4,"JANALOG_4","JANALOG_6","JANALOG_13"]])it(`${template} does not accept its 3.3V regulator output as a board supply`,()=>{
  const d=normalizeWiringSpec({title:"Output rail is not supply input",boards:[{id:"m",template},{id:"b",kind:"battery",voltage:"3.3V",props:{nominalVoltageV:3.3}}],wires:[{from:"b.POS",to:`m.${rail}`},{from:"b.NEG",to:`m.${ground}`}]});
  const sim=simulateDiagram(d,{...DEFAULT_SIMULATION_INPUT,requireExplicitPowerSource:true,mcuUsbPower:{m:false},gpioDrive:{[`m.${signal}`]:"high"}});
  expect(sim.boardStates.m?.active).toBe(false);
 });
 it("transcribes ESP8266 V1 complete15-pin headers and divided external ADC",()=>{
  table(esp8266,"left",["GND","3V3","3V3","EN","GND","14","12","13","15","2","0","GND","5V","GND","GND"]);
  table(esp8266,"right",["GND","16","GND","TX","RX","GND","4","RST","5","ADC","GND","GND","GND","GND","GND"]);
  const b=circuit(esp8266).boards[0]!;
  for(const [alias,id] of [["1","J3_4"],["3","J3_5"],["GPIO16","J3_2"],["A0","J3_10"],["TOUT_EX","J3_10"],["MOSI","J2_8"],["SCK","J2_6"]])expect(resolveBoardPin(b,alias!)?.id).toBe(id);
  for(const absent of ["D1","GPIO6","GPIO7","GPIO8","GPIO9","GPIO10","GPIO11","TOUT"])expect(resolveBoardPin(b,absent)).toBeUndefined();
  const adc=resolveBoardPin(b,"ADC")!;expect(adc.voltage?.max).toBe(3.3);expect(lookupPinProfile(b,adc)).toMatchObject({inputOnly:true,gpioOutput:false});expect(adc.note).toMatch(/220k.*82k/);
  expect(b.pins.filter(p=>lookupPinProfile(b,p)?.strapping).map(p=>p.id)).toEqual(["J2_9","J2_10","J2_11"]);
 });
 for(const f of fixtures.filter(f=>f.reference))it(`${f.id} remains passive even under forced GPIO/USB state`,()=>{
  const d=circuit(f.id),b=d.boards[0]!,pin=resolveBoardPin(b,f.signal)!;
  const sim=simulateDiagram(d,{...DEFAULT_SIMULATION_INPUT,mcuUsbPower:{m:true},gpioDrive:{[pin.ref]:"high"}});
  expect(sim.boardStates.m?.active).toBe(false);
  expect(Math.abs(sim.pinVoltages[pin.ref]??0)).toBeLessThan(0.01);
 });
});
