import {z} from 'zod';
import type {NormalizedBoard} from './schema.js';
import type {PartSimulationContext,PartReadoutContext,PartRuntimeContext} from './parts/types.js';
import type {SimulatedBoardState} from './simulate.js';
import {advanceBatteryProtection,advanceCharger,evaluateBatteryProtection,evaluateCharger,initialBatteryProtectionState,initialChargerState,nextChargerBoundarySeconds,nextProtectionBoundarySeconds,normalizeBatteryProtectionState,normalizeChargerState,type BatteryProtectionProfile,type ChargerProfile,type ChargerInput,type ProtectionInput} from './chargerModels.js';

export const ChargerCommandSchema=z.object({enabled:z.boolean().optional(),reset:z.boolean().optional(),batteryPresent:z.boolean().optional(),batteryTemperatureC:z.number().finite().min(-100).max(200).optional(),junctionTemperatureC:z.number().finite().min(-100).max(1000).optional()}).strict();
export const ProtectionCommandSchema=z.object({enabled:z.boolean().optional(),reset:z.boolean().optional()}).strict();
type ChargingProfiles={charger?:ChargerProfile;protection?:BatteryProtectionProfile};
export function getChargingProfiles(board:Pick<NormalizedBoard,'powerProfile'>):ChargingProfiles {return board.powerProfile?.kind==='system'?board.powerProfile as ChargingProfiles:{};}
const domain=(value:unknown,key:string):unknown=>value&&typeof value==='object'?(value as Record<string,unknown>)[key]:undefined;
const commands=(input:PartSimulationContext['input'],board:NormalizedBoard,key:'charger'|'protection')=>{
  const value=domain(input.runtimeCommands?.[board.id],key);
  return key==='charger'?ChargerCommandSchema.parse(value??{}):ProtectionCommandSchema.parse(value??{});
};
const storedControls=(state:unknown,key:'charger'|'protection')=>domain(state,key+'Controls')??{};
const mergedControls=(input:PartSimulationContext['input'],board:NormalizedBoard,state:unknown,key:'charger'|'protection')=>{
  const parse=key==='charger'?ChargerCommandSchema:ProtectionCommandSchema;
  return parse.parse({...parse.parse(storedControls(state,key)),...commands(input,board,key)});
};
const chargerInput=(ctx:{input:PartSimulationContext['input'];board:NormalizedBoard;runtimeState?:unknown;voltage:(id:string)=>number|null;terminalConnected?:(id:string)=>boolean},p:ChargerProfile):ChargerInput=>{
  const command=mergedControls(ctx.input,ctx.board,ctx.runtimeState,'charger') as z.output<typeof ChargerCommandSchema>;
  const ret=ctx.voltage(p.returnPinId)??0;
  return {inputVoltageV:(ctx.voltage(p.inputPinId)??0)-ret,batteryVoltageV:(ctx.voltage(p.batteryPinId)??0)-ret,batteryPresent:command.batteryPresent??ctx.terminalConnected?.(p.batteryPinId)??false,enabled:ctx.input.powered&&command.enabled!==false,batteryTemperatureC:command.batteryTemperatureC,junctionTemperatureC:command.junctionTemperatureC??ctx.input.temperaturesC?.[ctx.board.id]};
};
const protectionInput=(ctx:{input:PartSimulationContext['input'];board:NormalizedBoard;runtimeState?:unknown;voltage:(id:string)=>number|null},p:BatteryProtectionProfile):ProtectionInput=>({cellVoltageV:(ctx.voltage(p.batteryPinId)??0)-(ctx.voltage(p.returnPinId)??0),senseVoltageV:(ctx.voltage(p.sensePinId)??0)-(ctx.voltage(p.returnPinId)??0),enabled:ctx.input.powered&&mergedControls(ctx.input,ctx.board,ctx.runtimeState,'protection').enabled!==false});
export function chargingConnections(board:NormalizedBoard):Array<readonly[string,string]>{
  const p=getChargingProfiles(board),pairs:Array<readonly[string,string]>=[];
  if(p.charger){const c=p.charger;pairs.push([c.inputPinId,c.returnPinId],[c.batteryPinId,c.returnPinId]);if(c.stat1PinId)pairs.push([c.stat1PinId,c.returnPinId]);if(c.stat2PinId)pairs.push([c.stat2PinId,c.returnPinId]);}
  if(p.protection){const c=p.protection;pairs.push([c.batteryPinId,c.returnPinId],[c.sensePinId,c.returnPinId],[c.chargeGatePinId,c.returnPinId],[c.dischargeGatePinId,c.returnPinId]);}
  return pairs;
}
export function stampCharging(ctx:PartSimulationContext):void {
  const profiles=getChargingProfiles(ctx.board);
  if(profiles.charger){
    const p=profiles.charger,input=chargerInput(ctx,p),state=normalizeChargerState(domain(ctx.runtimeState,'charger'));
    if(!ctx.supplyConnected(p.inputPinId,p.returnPinId))input.inputVoltageV=0;
    const out=evaluateCharger(p.model,input,state);
    if(out.inputCurrentMa>0)ctx.current(p.inputPinId,p.returnPinId,out.inputCurrentMa/1000);
    if(out.cvRegulating)ctx.source(p.batteryPinId,p.returnPinId,out.targetVoltageV,p.model.passResistanceOhms,{primary:false});
    else if(out.outputCurrentMa>0)ctx.current(p.returnPinId,p.batteryPinId,out.outputCurrentMa/1000);
    if(out.stat1Low&&p.stat1PinId)ctx.resistor(p.stat1PinId,p.returnPinId,50);
    if(out.stat2Low&&p.stat2PinId)ctx.resistor(p.stat2PinId,p.returnPinId,50);
    ctx.state['charger:phase']=out.phase;ctx.state['charger:outputMa']=out.outputCurrentMa;ctx.state['charger:inputMa']=out.inputCurrentMa;ctx.state['charger:lossMw']=out.powerLossMw;
  }
  if(profiles.protection){
    const p=profiles.protection,input=protectionInput(ctx,p),runtime=normalizeBatteryProtectionState(domain(ctx.runtimeState,'protection')),out=evaluateBatteryProtection(p.model,input,runtime);
    if(out.quiescentMa>0)ctx.current(p.batteryPinId,p.returnPinId,out.quiescentMa/1000);
    if(out.pullup)ctx.resistor(p.batteryPinId,p.sensePinId,p.model.powerDownPullupOhms);
    let gateMa=0;
    for(const [id,enabled,low]of [[p.chargeGatePinId,out.chargeEnabled,p.sensePinId],[p.dischargeGatePinId,out.dischargeEnabled,p.returnPinId]] as const){
      const key=`protection:gate:${id}:`;
      if(enabled){const previousSetpoint=Number(ctx.state[key+'target']??input.cellVoltageV);
        const ma=ctx.state[key+'active']===true?Math.max(0,(previousSetpoint-(ctx.voltage(id)-ctx.voltage(p.returnPinId)))/p.model.gateResistanceOhms*1000):0;
        ctx.source(id,p.returnPinId,input.cellVoltageV,p.model.gateResistanceOhms,{primary:false});gateMa+=ma;
        ctx.state[key+'target']=input.cellVoltageV;ctx.state[key+'active']=true;
      }else{ctx.resistor(id,low,p.model.gateResistanceOhms);ctx.state[key+'active']=false;}
    }
    if(gateMa>0&&ctx.iteration>0)ctx.current(p.batteryPinId,p.returnPinId,gateMa/1000);
    ctx.state['protection:phase']=out.phase;ctx.state['protection:chargeEnabled']=out.chargeEnabled;ctx.state['protection:dischargeEnabled']=out.dischargeEnabled;
  }
}
export function readCharging(ctx:PartReadoutContext):Partial<SimulatedBoardState> {
  const p=getChargingProfiles(ctx.board),result:Partial<SimulatedBoardState>={};
  if(p.charger){const input=chargerInput(ctx,p.charger),out=evaluateCharger(p.charger.model,input,normalizeChargerState(domain(ctx.runtimeState,'charger')));
    for(const message of out.issues)ctx.alerts.push({severity:'warning',code:'profile-range',boardId:ctx.board.id,message:`${ctx.board.name}: ${message}`});
    const profile=ctx.board.powerProfile,ownUnknown=profile?.kind==='system'&&profile.modes.find(mode=>mode.id===profile.selectedMode)?.loads.some(load=>load.model.type==='unknown');
    Object.assign(result,{status:out.phase==='input-range'?'overvoltage':out.phase==='timer-fault'||out.phase==='thermal-shutdown'?'overcurrent':out.phase==='off'||out.phase==='standby'?'idle':'powered',active:out.outputCurrentMa>0,voltageV:input.batteryVoltageV,currentMa:out.outputCurrentMa,powerLossMw:out.powerLossMw,detail:`CHARGER · ${out.phase.toUpperCase()} · ${out.outputCurrentMa.toFixed(1)}mA${ownUnknown?' · AUX DRAW UNKNOWN':''}`});
  }
  if(p.protection){const input=protectionInput(ctx,p.protection),out=evaluateBatteryProtection(p.protection.model,input,normalizeBatteryProtectionState(domain(ctx.runtimeState,'protection')));
    for(const message of out.issues)ctx.alerts.push({severity:'warning',code:'profile-range',boardId:ctx.board.id,message:`${ctx.board.name}: ${message}`});
    Object.assign(result,{status:out.phase==='normal'?'powered':out.phase==='unpowered'?'idle':'open',active:out.chargeEnabled||out.dischargeEnabled,voltageV:input.cellVoltageV,currentMa:out.quiescentMa,detail:`PROTECTOR · ${out.phase.toUpperCase()}`});
  }
  return result;
}
export function initialChargingRuntime(board:NormalizedBoard):Record<string,unknown>{const p=getChargingProfiles(board);return {...(p.charger?{charger:initialChargerState()}:{}),...(p.protection?{protection:initialBatteryProtectionState()}: {})};}
export function advanceChargingRuntime(ctx:PartRuntimeContext):Record<string,unknown> {
  const p=getChargingProfiles(ctx.board),out:Record<string,unknown>={};
  if(p.charger){const {reset,...control}=mergedControls(ctx.input,ctx.board,ctx.state,'charger');out.chargerControls=control;out.charger=advanceCharger(p.charger.model,chargerInput({...ctx,runtimeState:ctx.state},p.charger),reset?initialChargerState():normalizeChargerState(domain(ctx.state,'charger')),ctx.elapsedSeconds);}
  if(p.protection){const {reset,...control}=mergedControls(ctx.input,ctx.board,ctx.state,'protection');out.protectionControls=control;out.protection=advanceBatteryProtection(p.protection.model,protectionInput({...ctx,runtimeState:ctx.state},p.protection),reset?initialBatteryProtectionState():normalizeBatteryProtectionState(domain(ctx.state,'protection')),ctx.elapsedSeconds);}
  return out;
}
export function nextChargingRuntimeBoundary(ctx:PartRuntimeContext):number|undefined {
  const p=getChargingProfiles(ctx.board),times:number[]=[];
  if(p.charger){const next=nextChargerBoundarySeconds(p.charger.model,chargerInput({...ctx,runtimeState:ctx.state},p.charger),normalizeChargerState(domain(ctx.state,'charger')));if(next!==undefined)times.push(next);}
  if(p.protection){const next=nextProtectionBoundarySeconds(p.protection.model,protectionInput({...ctx,runtimeState:ctx.state},p.protection),normalizeBatteryProtectionState(domain(ctx.state,'protection')));if(next!==undefined)times.push(next);}
  return times.sort((a,b)=>a-b)[0];
}
