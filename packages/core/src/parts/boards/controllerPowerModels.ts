import type { BoardDatabaseEntry } from "../../database/types.js";
import type { PowerLoadModel, PowerProfileInput } from "../../powerProfiles.js";

type System = Extract<PowerProfileInput, {kind:"system"}>;
type Stage = NonNullable<System["converters"]>[number];
type InputPath = NonNullable<System["inputPaths"]>[number];
export interface ControllerPowerConfig {
  source: string;
  detail: string;
  loadPin: string;
  ground: string;
  nominalV: number;
  range?: readonly [number,number];
  /** These are selected examples, never an automatically inferred firmware state. */
  scenarios?: Array<{id:string;label:string;model:PowerLoadModel;range?:readonly[number,number]}>;
  converters?: Stage[];
  paths?: InputPath[];
  connections?: Array<readonly [string,string]>;
  /** false prevents tying distinct same-role rails, e.g. BBB VDD5V and SYS5V. */
  commonPowerRails?: boolean;
  usbSource?: System["usbSource"];
  logic?: {pin:string;voltageV:number};
}

/** Assembly records supply every topology/operating assumption. No board-name or
 * kind checks are needed in simulation, accounting or the editor. Unknown own
 * demand remains unknown even when output rails and GPIO can be calculated. */
export function withControllerPowerModel(entry:BoardDatabaseEntry,c:ControllerPowerConfig):BoardDatabaseEntry {
  const pins=Object.values(entry.spec.pins??{}).flat();
  const physical=pins.filter((pin):pin is Exclude<typeof pin,string>=>typeof pin!=="string");
  const ties=[...(c.connections??[])];
  for(const role of c.commonPowerRails===false?["gnd"]:["gnd","power_3v3","power_5v"]){
    const rail=physical.filter(pin=>pin.role===role&&!pin.unused);
    ties.push(...rail.slice(1).map(pin=>[rail[0]!.id,pin.id] as const));
  }
  const distinct=[...new Map(ties.map(pair=>[[...pair].sort().join("\0"),pair])).values()];
  const unknown:PowerLoadModel={type:"unknown",reason:"Whole assembly current for this firmware/workload, LEDs, bridge/debugger and power-management state has not been characterized. Configure measured own consumption before interpreting the subtotal as the entire board."};
  // A target-rail current cannot establish the LDO's input-side quiescent draw
  // or a separate USB bridge/debugger draw. Keep those distinct ports unknown.
  // A whole-assembly input-side baseline (e.g. Pico2 VSYS or Pi5 header5V)
  // already includes them and must not receive a second copy.
  const auxiliary=[...new Map((c.converters??[]).filter(stage=>stage.input.pinId!==c.loadPin)
    .map(stage=>[stage.input.pinId,stage] as const)).values()].map((stage,index)=>({
      id:`input-auxiliary-${index+1}`,pinId:stage.input.pinId,returnPinId:stage.input.returnPinId,
      nominalVoltageV:stage.input.minVoltageV<=5&&stage.input.maxVoltageV>=5?5:(stage.input.minVoltageV+stage.input.maxVoltageV)/2,
      minVoltageV:stage.input.minVoltageV,maxVoltageV:stage.input.maxVoltageV,
      model:{type:"unknown" as const,reason:"Input-side regulator quiescent, bridge/debugger or other auxiliary demand is not established by a logic/output-rail current. Characterize this input port separately; the additional stage Iq=0 is not a measured zero."},
    }));
  const modes=[...(c.scenarios??[]),{id:"uncharacterized-workload",label:"Uncharacterized workload",model:unknown}];
  const profile:System={version:1,kind:"system",label:"Assembly supply paths and own-consumption scenarios",
    evidence:{basis:"estimate",source:c.source,conditions:c.detail,
      notes:"Schematic topology and stated operating limits are distinguished from numerical approximations: copper/path resistance, nominal diode forward drop, fixed switching efficiency, output resistance and GPIO drive resistance are editable DC assumptions. Quiescent current of uncharacterized stages is not a measured zero. Missing output limits remain unspecified; no peripheral-safe current budget or protection/boot behavior is certified. Firmware/OS is not executed. Every scenario peak equals its declared scenario value unless explicitly supplied; it is not a hardware maximum. Real hardware measurements are required across supply, workload and temperature."},
    selectedMode:modes[0]!.id,
    modes:modes.map(mode=>({id:mode.id,label:mode.label,loads:[{id:"assembly",pinId:c.loadPin,returnPinId:c.ground,
      nominalVoltageV:c.nominalV,minVoltageV:mode.range?.[0]??c.range?.[0]??c.nominalV*.9,maxVoltageV:mode.range?.[1]??c.range?.[1]??c.nominalV*1.1,model:mode.model},...auxiliary]})),
    converters:c.converters??[],inputPaths:c.paths??[],
    connections:distinct.map(([fromPinId,toPinId])=>({fromPinId,toPinId,resistanceOhms:.01})),
    ...(c.usbSource?{usbSource:c.usbSource}:{}),
    ...(c.logic?{logic:{supplyPinId:c.logic.pin,returnPinId:c.ground,minVoltageV:c.logic.voltageV*.9,maxVoltageV:c.logic.voltageV*1.1,outputResistanceOhms:25}}:{}),
  };
  return {...entry,
    electrical:entry.electrical?{...entry.electrical,ratingBasis:"estimate"}:entry.electrical,
    powerSupport:{scope:"dc",detail:c.detail,sources:[c.source]},
    spec:{...entry.spec,powerProfile:profile},
    profile:{...entry.profile,notes:[
      "The electrical power profile declares the implemented DC supply paths, selected own-consumption scenario and remaining unknowns. OS, CPU execution, battery charging, protocol traffic and dynamic power management are not executed.",
      ...entry.profile.notes.map(note=>note
        .replace("This exact assembly is a wiring reference with passive documented rail/signal continuity only. No GPIO output, regulator power generation, CPU, bus protocol or firmware execution is modeled.","Documented passive rail/signal continuity is retained alongside the declared partial DC power profile. GPIO execution, CPU, bus protocols and firmware are not emulated.")
        .replace("Simulation provides the shared MCU static GPIO/power approximation; it does not execute firmware, emulate radio, charge batteries, or perform ADC conversion. Current draw/output limits remain unspecified.","The declared DC power profile supplies static GPIO; firmware, radio protocols, charging and ADC conversion are not executed. Own demand and output limits remain unspecified unless the profile provides data.")
        .replace("Firmware, CPU, USB, buses and regulator behavior are not simulated.","Firmware, CPU, USB and buses are not executed; the regulator path is a declared DC approximation.")
        .replace("The shared static model is intended for USB/5V operation only; it does not emulate the buck converter, input protection or onboard USB LDO.","The electrical power profile declares the buck, USB input and USB LDO DC approximations. Input-protection transients and CPU execution are not emulated.")),c.detail,
    ]},
  };
}

/** Nominal linear aggregate: Iin = Iout. The zero additional Iq is an explicit
 * incremental-load assumption; uncharacterized assembly demand remains separate. */
export function linearRail(id:string,input:string,output:string,ground:string,v:number,min:number,max:number,dropout=.3,limit?:number):Stage {
  return {id,input:{pinId:input,returnPinId:ground,minVoltageV:min,maxVoltageV:max},output:{pinId:output,returnPinId:ground,voltageV:v,...(limit===undefined?{}:{maxCurrentMa:limit})},
    topology:"linear",efficiency:1,quiescentMa:0,dropoutV:dropout,outputResistanceOhms:.05,enabled:true};
}
/** Fixed 90% is a configurable incremental-load estimate, not a manufacturer's
 * measured efficiency over voltage, load, temperature or regulator mode. */
export function switchingRail(id:string,input:string,output:string,ground:string,v:number,min:number,max:number,limit?:number):Stage {
  return {...linearRail(id,input,output,ground,v,min,max,0,limit),topology:"switching",efficiency:.9};
}
export function diodePath(id:string,fromPinId:string,toPinId:string,forwardVoltageV=.3):InputPath {
  return {id,fromPinId,toPinId,forwardVoltageV,resistanceOhms:.05};
}
export function usbScenario(pinId:string,returnPinId:string):NonNullable<System["usbSource"]>{
  return {pinId,returnPinId,voltageV:5,resistanceOhms:.15};
}
