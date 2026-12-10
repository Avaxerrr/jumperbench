import type { PowerProfileInput } from "../../powerProfiles.js";
import type {SignalDomain} from '../../signalDomains.js';

export interface PeripheralPowerPort {
  id: string; pinId: string; returnPinId: string;
  nominalVoltageV: number; minVoltageV: number; maxVoltageV: number;
}
export interface PeripheralCurrentMode {
  id: string; label: string; typicalMa: number; peakMa: number;
  /** Applicability of this current scenario, distinct from chip operating limits. */
  nominalVoltageV?: number; minVoltageV?: number; maxVoltageV?: number;
}

/** An explicitly selected DC demand scenario, not peripheral protocol execution.
 * Max-only data must use a named upper-bound mode and estimate provenance: the
 * solver must never silently turn an unspecified typical current into zero. */
export function peripheralCurrentProfile(config: {
  label: string; source: string; conditions: string;
  port: PeripheralPowerPort; modes: readonly PeripheralCurrentMode[];
  selectedMode?: string; auxiliary?: readonly (PeripheralPowerPort & {reason:string})[];
  connections?: readonly (readonly [string,string])[];
  resistiveConnections?: readonly {fromPinId:string;toPinId:string;resistanceOhms:number}[];
  inputPaths?: readonly {id:string;fromPinId:string;toPinId:string;forwardVoltageV:number;resistanceOhms:number}[];
}): PowerProfileInput {
  const hasPaths=!!config.connections?.length||!!config.resistiveConnections?.length||!!config.inputPaths?.length;
  return {version:1,kind:hasPaths?"system":"load",label:config.label,selectedMode:config.selectedMode??config.modes[0]!.id,
    evidence:{basis:"estimate",source:config.source,conditions:config.conditions,
      notes:"Currents describe the named manually selected electrical scenario. Protocol pins do not select modes or execute firmware. Equal typical/peak in a bound mode means a conservative configured draw, not a measured typical current or transient maximum. Output loading, bus switching and assembly tolerances require characterized data."},
    modes:config.modes.map(mode=>({id:mode.id,label:mode.label,loads:[
      {...config.port,model:{type:"constant-current",typicalMa:mode.typicalMa,peakMa:mode.peakMa}},
      ...(config.auxiliary??[]).map(({reason,...port})=>({...port,model:{type:"unknown" as const,reason}})),
    ]})),
    ...(hasPaths?{converters:[],connections:[...(config.connections??[]).map(([fromPinId,toPinId])=>({fromPinId,toPinId,resistanceOhms:.01})),...(config.resistiveConnections??[])],...(config.inputPaths?{inputPaths:[...config.inputPaths]}:{})}:{}),
  } as PowerProfileInput;
}

/** Declares exact independent input/return paths without inventing a number for
 * unavailable assembly, display-content, antenna, motor or backup demand. */
export function uncharacterizedPeripheral(config: {
  label: string; source: string; conditions: string;
  ports: readonly (PeripheralPowerPort & {reason:string})[];
  connections?: readonly (readonly [string,string])[];
  resistiveConnections?: readonly {fromPinId:string;toPinId:string;resistanceOhms:number}[];
}): PowerProfileInput {
  const hasPaths=!!config.connections?.length||!!config.resistiveConnections?.length;
  return {version:1,kind:hasPaths?"system":"load",label:config.label,selectedMode:"uncharacterized",
    evidence:{basis:"documented",source:config.source,conditions:config.conditions,
      notes:"Evidence supports the supply mapping and the stated limitation; it does not supply a measured current. Unknown demand remains incomplete rather than being simulated as a known zero."},
    modes:[{id:"uncharacterized",label:"Uncharacterized assembly demand",loads:config.ports.map(({reason,...port})=>({...port,model:{type:"unknown" as const,reason}}))}],
    ...(hasPaths?{converters:[],connections:[...(config.connections??[]).map(([fromPinId,toPinId])=>({fromPinId,toPinId,resistanceOhms:.01})),...(config.resistiveConnections??[])]}:{}),
  } as PowerProfileInput;
}

/** Documented AP2112K-3.3 path with conservative fixed dropout approximation.
 * The caller supplies exact assembly provenance and actual chip rail contacts.
 * Unknown input overhead keeps uncharacterized LED/bus draw explicitly partial. */
export function ap2112Peripheral(config: {
  label: string; source: string; conditions: string; chipSource: string;
  outputPinId: string; inputPinId?: string; returnPinId?: string;
  chipMinVoltageV: number; chipMaxVoltageV?: number; modes: readonly PeripheralCurrentMode[];
  connections?: readonly (readonly [string,string])[];
  chipOnInput?: boolean;
  signalDomains?:readonly SignalDomain[];
}): PowerProfileInput {
  const input=config.inputPinId??"VIN",ret=config.returnPinId??"GND";
  return {version:1,kind:"system",label:config.label,selectedMode:config.modes[0]!.id,
    evidence:{basis:"estimate",source:config.source,conditions:config.conditions,
      notes:`Chip current source: ${config.chipSource}. Assembly indicator/level-shifter/bus draw remains unknown on VIN. Mode selection does not configure the physical sensor. The LDO uses a fixed250mV headroom scenario; dropout depends on load and temperature. No guaranteed external current budget or hardware protection model is asserted.`},
    modes:config.modes.map(mode=>({id:mode.id,label:mode.label,loads:[
      {id:"chip",pinId:config.chipOnInput?input:config.outputPinId,returnPinId:ret,nominalVoltageV:mode.nominalVoltageV??3.3,minVoltageV:mode.minVoltageV??config.chipMinVoltageV,maxVoltageV:mode.maxVoltageV??config.chipMaxVoltageV??3.6,
        model:{type:"constant-current",typicalMa:mode.typicalMa,peakMa:mode.peakMa}},
      {id:"assembly-overhead",pinId:input,returnPinId:ret,nominalVoltageV:3.3,minVoltageV:3,maxVoltageV:5.5,
        model:{type:"unknown",reason:"LED, level-shifter and bus pull-up duty/temperature demand is not characterized for this exact populated assembly."}},
    ]})),
    converters:[{id:"ap2112k-3v3",input:{pinId:input,returnPinId:ret,minVoltageV:3,maxVoltageV:5.5},
      output:{pinId:config.outputPinId,returnPinId:ret,voltageV:3.3},topology:"linear",efficiency:1,
      quiescentMa:.055,dropoutV:.25,dropoutBehavior:"track-input",outputResistanceOhms:.05,enabled:true,
      evidence:{basis:"estimate",source:"https://www.diodes.com/datasheet/download/AP2112.pdf",
        conditions:"DS39724 AP2112-3.3:55µA typical quiescent at4.3V/no load,250mV typical dropout at600mA. Fixed values here are an editable approximation; no safe board output limit is inferred from the regulator headline rating."}}],
    connections:(config.connections??[]).map(([fromPinId,toPinId])=>({fromPinId,toPinId,resistanceOhms:.01})),
    ...(config.signalDomains?{signalDomains:config.signalDomains.map(domain=>({...domain,pinIds:[...domain.pinIds]}))}:{}),
  };
}
