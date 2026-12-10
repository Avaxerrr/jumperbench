import { getPowerProfileConverters, getPowerProfileLoads, resolvePowerProfile, type PowerConverterStage, type PowerLoadProfile } from "./powerProfiles.js";
import { batteryOpenCircuitVoltage, converterEfficiencyAtCurrent, converterInputCurrentMa, estimateBuckRipple, startupMultiplier, thermalTemperatureC } from "./powerPhysics.js";
import { isPartGpioPin } from "./parts/registry.js";
import type { PartReadoutContext, PartSimulationContext, PartSimulationModel } from "./parts/types.js";
import type { NormalizedBoard } from "./schema.js";
import type { SimulatedBoardState } from "./simulate.js";
import {initialPowerRuntime,advancePowerRuntime,nextPowerRuntimeBoundary,powerRuntimeConnections,stampPowerRuntime,readPowerRuntime,validatePowerRuntimeCommands} from './powerRuntime.js';

/** Current at a specified port voltage; unknown data has no numeric prediction. */
export function profileLoadCurrentA(load: PowerLoadProfile, volts: number, peak = false, timeMs?: number): number {
  if (!Number.isFinite(volts) || volts <= 0 || volts < load.minVoltageV || volts > load.maxVoltageV || load.model.type === "unknown") return 0;
  const model = load.model;
  const current = model.type === "resistance" ? volts / model.resistanceOhms : model.type === "constant-current"
    ? (peak ? model.peakMa : model.typicalMa) / 1000 : (peak ? model.peakMw : model.typicalMw) / 1000 / volts;
  return current * startupMultiplier(load.startup, timeMs);
}

/** Profiles own their internal circuit; system profiles compose own load, rails and GPIO. */
export function getPowerProfileSimulation(board: Pick<NormalizedBoard, "powerProfile">): PartSimulationModel | undefined {
  const profile=resolvePowerProfile(board); return !profile ? undefined : profile.kind === "reference" ? referenceModel : profile.kind === "battery" ? batteryModel : profile.kind==='system'&&(profile.charger||profile.protection||profile.management)?runtimeComposedModel:composedModel;
}
const referenceModel: PartSimulationModel = {connections:()=>[],continuity:()=>[],stamp(){},readout:({board})=>({boardId:board.id,status:"idle",active:false,detail:"POWER UNKNOWN"})};
const isLogicPin=(board: NormalizedBoard,pin:NormalizedBoard["pins"][number])=>isPartGpioPin(board,pin);

function stampLoad(ctx: PartSimulationContext, load: PowerLoadProfile) {
  const {state,voltage,supplyConnected,input}=ctx, connected=supplyConnected(load.pinId,load.returnPinId);
  state[`connected:${load.id}`]=connected;
  const volts=voltage(load.pinId)-voltage(load.returnPinId), amps=connected?profileLoadCurrentA(load,volts,input.powerProfileScenario==="peak",input.timeMs):0;
  state[`current:${load.id}`]=amps*1000;
  if(amps>0) {if(load.model.type==="resistance" && startupMultiplier(load.startup,input.timeMs)===1)ctx.resistor(load.pinId,load.returnPinId,load.model.resistanceOhms);else ctx.current(load.pinId,load.returnPinId,amps);}
}
function stampConverter(ctx:PartSimulationContext,p:PowerConverterStage) {
  const key=`converter:${p.id}:`, {state,voltage}=ctx, vin=voltage(p.input.pinId)-voltage(p.input.returnPinId);
  const connected=ctx.supplyConnected(p.input.pinId,p.input.returnPinId);
  const setpoint=p.topology==="linear"&&p.dropoutBehavior==="track-input"?Math.max(0,Math.min(p.output.voltageV,vin-p.dropoutV)):p.output.voltageV;
  const valid=p.enabled&&connected&&vin>=p.input.minVoltageV&&vin<=p.input.maxVoltageV&&setpoint>0&&(p.dropoutBehavior==="track-input"||(p.topology!=="linear"&&p.dropoutV===0)||vin>=p.output.voltageV+p.dropoutV);
  const wasActive=state[key+"active"]===true;
  state[key+"connected"]=connected;state[key+"active"]=valid;
  if(!valid){state[key+"inputMa"]=0;state[key+"outputMa"]=0;state[key+"signedOutputMa"]=0;return;}
  const vout=Math.max(0,voltage(p.output.pinId)-voltage(p.output.returnPinId));
  // A newly enabled Thevenin output must settle before its first current estimate.
  // Treating the previous OFF voltage as a loaded output invents Vset/R inrush.
  const previousSetpoint=Number(state[key+"setpoint"]??setpoint);
  const signedOutputMa=wasActive?(previousSetpoint-vout)/p.outputResistanceOhms*1000:0, iout=Math.max(0,signedOutputMa);
  state[key+"setpoint"]=setpoint;
  const efficiency=converterEfficiencyAtCurrent(p.characteristics,iout,p.efficiency);
  const inputMa=converterInputCurrentMa(vin,vout,iout,efficiency.efficiency,p.quiescentMa,p.topology);
  ctx.source(p.output.pinId,p.output.returnPinId,setpoint,p.outputResistanceOhms,{primary:false});
  ctx.current(p.input.pinId,p.input.returnPinId,inputMa/1000);
  state[key+"inputMa"]=inputMa;state[key+"outputMa"]=iout;state[key+"signedOutputMa"]=signedOutputMa;state[key+"curveValid"]=efficiency.withinRange;
}
function readConverter(ctx:PartReadoutContext,p:PowerConverterStage) {
  const {state,board,voltage,alerts}=ctx,key=`converter:${p.id}:`, vin=(voltage(p.input.pinId)??0)-(voltage(p.input.returnPinId)??0), vout=(voltage(p.output.pinId)??0)-(voltage(p.output.returnPinId)??0);
  const active=state[key+"active"]===true, over=active&&p.output.maxCurrentMa!==undefined&&Number(state[key+"outputMa"])>p.output.maxCurrentMa+.01;
  const invalid=p.enabled&&state[key+"connected"]===true&&!active, backfed=active?Number(state[key+"signedOutputMa"])<-.05:!p.allowExternalSupply&&Math.abs(vout)>.05;
  const warn=(code:"profile-range"|"profile-overload"|"profile-backfeed"|"profile-thermal",message:string)=>alerts.push({severity:"warning",code,boardId:board.id,message:`${board.name} · ${p.id}: ${message}`});
  if(invalid)warn("profile-range",`input ${vin.toFixed(3)}V is outside the declared input/dropout range.`);
  if(active&&p.topology==="linear"&&p.dropoutBehavior==="track-input"&&vin<p.output.voltageV+p.dropoutV)warn("profile-range","output follows the configured linear-dropout approximation below regulation; actual load/temperature-dependent dropout requires characterization.");
  if(over)warn("profile-overload",`modeled output demand exceeds the declared ${p.output.maxCurrentMa}mA limit. Protection, thermal and transient behavior are not modeled unless explicitly configured.`);
  if(backfed)warn("profile-backfeed","back-fed output is outside this converter model's supported operation; reverse energy flow is not predicted.");
  if(active&&Number(state[key+"outputMa"])>.01&&state[key+"curveValid"]===false)warn("profile-range","output demand is outside the supplied efficiency-curve range; the numeric result uses its nearest endpoint and is provisional.");
  const inputMa=Number(state[key+"inputMa"])||0,outputMa=Number(state[key+"outputMa"])||0, lossMw=active?Math.max(0,vin*inputMa-vout*outputMa):0;
  const thermal=p.characteristics?.thermal;
  const temperatureKey=board.powerProfile?.kind==="converter"?board.id:`${board.id}:${p.id}`;
  const temperatureC=thermal?(ctx.input.temperaturesC?.[temperatureKey]??thermalTemperatureC(thermal,lossMw)):undefined;
  if(thermal&&temperatureC!==undefined&&temperatureC>thermal.maxTemperatureC)warn("profile-thermal",`estimated temperature ${temperatureC.toFixed(1)}°C exceeds the supplied ${thermal.maxTemperatureC}°C limit. Thermal shutdown is not inferred.`);
  const ripple=p.characteristics?.ripple&&active&&p.topology==="switching"?estimateBuckRipple(p.characteristics.ripple,vin,vout,outputMa):undefined;
  if(ripple&&!ripple.valid)warn("profile-range",ripple.reason??"Ripple conditions are outside the supplied model.");
  return {active:active&&!backfed,invalid,over,backfed,vin,vout,inputMa,lossMw,temperatureC,rippleMv:ripple?.outputRippleMv};
}
const composedModel:PartSimulationModel={
  connections:(board,input)=>{
    const profile=resolvePowerProfile(board), pairs:Array<readonly[string,string]>=getPowerProfileLoads(board).map(load=>[load.pinId,load.returnPinId]);
    for(const p of getPowerProfileConverters(board))pairs.push([p.input.pinId,p.input.returnPinId],[p.output.pinId,p.output.returnPinId]);
    if(profile?.kind==="system"){
      for(const c of profile.connections)pairs.push([c.fromPinId,c.toPinId]);
      for(const path of profile.inputPaths??[])pairs.push([path.fromPinId,path.toPinId]);
      if(profile.usbSource)pairs.push([profile.usbSource.pinId,profile.usbSource.returnPinId]);
      if(profile.logic)for(const pin of board.pins)if(isLogicPin(board,pin)&&input.gpioDrive[pin.ref])pairs.push([pin.id,profile.logic.returnPinId],[profile.logic.supplyPinId,profile.logic.returnPinId]);
    }
    return [...pairs,...powerRuntimeConnections(board)];
  },
  continuity:board=>{const p=resolvePowerProfile(board);return p?.kind==="system"?p.connections.map(c=>[c.fromPinId,c.toPinId]as const):[];},
  stamp(ctx){
    const p=resolvePowerProfile(ctx.board);
    stampPowerRuntime(ctx);
    if(p?.kind==="system")for(const c of p.connections)ctx.resistor(c.fromPinId,c.toPinId,c.resistanceOhms);
    if(p?.kind==="system"){
      if(p.usbSource&&ctx.implicitUsbSource){const usb=p.usbSource;ctx.source(usb.pinId,usb.returnPinId,usb.voltageV,usb.resistanceOhms,{shortCircuitMa:usb.maxCurrentMa});}
      for(const path of p.inputPaths??[]){
        const gate=path.enableBelow;
        const enabled=!gate||ctx.voltage(gate.pinId)-ctx.voltage(gate.returnPinId)<gate.voltageV;
        const delta=ctx.voltage(path.fromPinId)-ctx.voltage(path.toPinId);
        const key=`path:${path.id}:on`,wasOn=ctx.state[key]===true;
        const on=enabled&&ctx.iteration>0&&(delta>path.forwardVoltageV+1e-8||wasOn&&delta>=path.forwardVoltageV-1e-8);
        ctx.state[key]=on;
        if(on)ctx.diode(path.fromPinId,path.toPinId,path.forwardVoltageV,path.resistanceOhms);
        else ctx.resistor(path.fromPinId,path.toPinId,1e12,false);
      }
    }
    for(const stage of getPowerProfileConverters(ctx.board))stampConverter(ctx,stage);
    for(const load of getPowerProfileLoads(ctx.board))stampLoad(ctx,load);
    if(p?.kind==="system"&&p.logic){
      const logic=p.logic, vlogic=ctx.voltage(logic.supplyPinId)-ctx.voltage(logic.returnPinId);
      const active=ctx.supplyConnected(logic.supplyPinId,logic.returnPinId)&&vlogic>=logic.minVoltageV&&vlogic<=logic.maxVoltageV;
      ctx.state.logicActive=active;
      if(active)for(const pin of ctx.board.pins){
        if(!isLogicPin(ctx.board,pin))continue;
        const drive=ctx.input.gpioDrive[pin.ref];
        if(drive==="high"){
          const signedMa=(vlogic-(ctx.voltage(pin.id)-ctx.voltage(logic.returnPinId)))/logic.outputResistanceOhms*1000;
          ctx.source(pin.id,logic.returnPinId,vlogic,logic.outputResistanceOhms,{primary:false});
          ctx.current(logic.supplyPinId,logic.returnPinId,Math.max(0,signedMa)/1000);
          ctx.state[`gpio:${pin.id}`]=signedMa;
        }else if(drive==="low")ctx.resistor(pin.id,logic.returnPinId,logic.outputResistanceOhms);
      }
    }
  },
  readout(ctx){
    const {board,input,state,voltage,alerts}=ctx, p=resolvePowerProfile(board);
    if(ctx.conflictingPowerInputs?.length)alerts.push({severity:'warning',code:'profile-range',boardId:board.id,message:`${board.name}: mutually exclusive external supply methods are simultaneously fed (${ctx.conflictingPowerInputs.join(', ')}); source-selection/backfeed behavior is outside the declared assembly model.`});
    const loads=getPowerProfileLoads(board), stages=getPowerProfileConverters(board);
    let ownPowerMw=0,currentMa=0,active=false,invalid=false,unknown=false,firstVoltage:number|undefined;
    for(const load of loads){
      const a=voltage(load.pinId),b=voltage(load.returnPinId), volts=a===null||b===null?null:a-b, connected=state[`connected:${load.id}`]===true;
      const valid=connected&&volts!==null&&volts>0&&volts>=load.minVoltageV&&volts<=load.maxVoltageV;
      if(connected&&volts!==null&&!valid){invalid=true;alerts.push({severity:"warning",code:"profile-range",boardId:board.id,message:`${board.name} · ${load.id}: ${volts.toFixed(3)}V is outside ${load.minVoltageV}–${load.maxVoltageV}V; consumption is not predicted.`});}
      if(valid){active=true;firstVoltage??=volts;if(load.model.type==="unknown"){unknown=true;alerts.push({severity:"warning",code:"profile-unknown",boardId:board.id,message:`${board.name} · ${load.id}: ${load.model.reason}`});}
        else{const ma=profileLoadCurrentA(load,volts!,input.powerProfileScenario==="peak",input.timeMs)*1000;currentMa+=ma;ownPowerMw+=volts!*ma;}}
    }
    const converted=stages.map(stage=>readConverter(ctx,stage));
    active ||= converted.some(c=>c.active)||state.logicActive===true;
    invalid ||= converted.some(c=>c.invalid);
    const backfed=converted.some(c=>c.backfed),over=converted.some(c=>c.over);
    if(p?.kind==="system"&&p.logic){firstVoltage=(voltage(p.logic.supplyPinId)??0)-(voltage(p.logic.returnPinId)??0);
      for(const pin of board.pins)if(Number(state[`gpio:${pin.id}`])<-.05)alerts.push({severity:"warning",code:"profile-backfeed",boardId:board.id,message:`${board.name}.${pin.id}: reverse GPIO energy flow is unsupported.`});}
    const mode=p?.kind==="load"||p?.kind==="system"?p.modes.find(mode=>mode.id===p.selectedMode):undefined;
    const single=converted[0];
    const detail=backfed?"BACKFEED UNSUPPORTED":invalid?"OUTSIDE MODEL RANGE":p?.kind==="converter"?!p.enabled?"DISABLED":active?`${single!.vout.toFixed(2)}V · ${over?"OVER RATING":"CONVERTER"}`:"UNPOWERED":active?`${mode?.label??mode?.id??"System"}${unknown?" · OWN DRAW UNKNOWN":p?.kind==="system"?" · POWERED":` · ${(ownPowerMw/1000).toFixed(3)}W`}`:"UNPOWERED";
    const runtimeReadout=readPowerRuntime(ctx);
    return {boardId:board.id,status:backfed?"reversed":over?"overcurrent":invalid?"overvoltage":active?"powered":"idle",active:active&&!backfed,
      voltageV:p?.kind==="converter"?single?.vout:firstVoltage,...(p?.kind==="converter"?{currentMa:single?.inputMa,powerMw:single?single.vin*single.inputMa:0}:p?.kind==="load"?{...(loads.length===1&&!unknown?{currentMa}:{}),...(!unknown?{powerMw:ownPowerMw}:{})}:{}),
      ...(converted.length?{powerLossMw:converted.reduce((sum,c)=>sum+c.lossMw,0),powerStages:Object.fromEntries(converted.map((c,i)=>[stages[i]!.id,{inputMa:c.inputMa,outputMa:Number(state[`converter:${stages[i]!.id}:outputMa`])||0,inputVoltageV:c.vin,outputVoltageV:c.vout,powerLossMw:c.lossMw,temperatureC:c.temperatureC,rippleMv:c.rippleMv}]))}:{}),
      ...(converted.some(c=>c.temperatureC!==undefined)?{temperatureC:Math.max(...converted.map(c=>c.temperatureC??-Infinity))}:{}),
      ...(converted.some(c=>c.rippleMv!==undefined)?{rippleMv:Math.max(...converted.map(c=>c.rippleMv??0))}:{}),detail,...runtimeReadout};
  },
};
const runtimeComposedModel:PartSimulationModel={...composedModel,runtime:{initialState:initialPowerRuntime,advance:advancePowerRuntime,nextEventSeconds:nextPowerRuntimeBoundary,validateCommands:validatePowerRuntimeCommands}};
const batteryModel:PartSimulationModel={
  connections:board=>{const p=resolvePowerProfile(board);return p?.kind==="battery"?[[p.positivePinId,p.negativePinId]]:[];},continuity:()=>[],
  stamp(ctx){const p=resolvePowerProfile(ctx.board);if(p?.kind!=="battery")return;const soc=ctx.input.batterySoc?.[ctx.board.id]??p.model.initialSoc;
    ctx.state.soc=soc;const volts=batteryOpenCircuitVoltage(p.model,soc);
    const recharging=soc<=p.model.minSoc&&p.model.maxChargeMa!==undefined&&ctx.voltage(p.positivePinId)-ctx.voltage(p.negativePinId)>volts;
    const enabled=soc>p.model.minSoc||recharging;ctx.state.sourceEnabled=enabled;if(!enabled)return;
    ctx.source(p.positivePinId,p.negativePinId,volts,p.model.internalResistanceOhms);},
  readout(ctx){const p=resolvePowerProfile(ctx.board);if(p?.kind!=="battery")return{boardId:ctx.board.id,status:"idle",active:false};const soc=ctx.input.batterySoc?.[ctx.board.id]??p.model.initialSoc;
    const currentMa=(ctx.sourceSignedCurrentMa??ctx.sourceCurrentMa)(p.positivePinId),active=ctx.state.sourceEnabled===true;
    if(p.model.maxDischargeMa!==undefined&&currentMa>p.model.maxDischargeMa)ctx.alerts.push({severity:"warning",code:"profile-overload",boardId:ctx.board.id,message:`${ctx.board.name}: battery discharge exceeds the supplied ${p.model.maxDischargeMa}mA limit.`});
    if(currentMa<-.05&&(p.model.maxChargeMa===undefined||-currentMa>p.model.maxChargeMa))ctx.alerts.push({severity:"warning",code:"profile-backfeed",boardId:ctx.board.id,message:`${ctx.board.name}: charging is outside the declared battery limits; no charger behavior is inferred.`});
    if(soc>=1&&currentMa<-.05)ctx.alerts.push({severity:"warning",code:"profile-range",boardId:ctx.board.id,message:`${ctx.board.name}: charging a full battery is outside this state-of-charge model; charge termination/protection must be modeled separately.`});
    return{boardId:ctx.board.id,status:active?"powered":"idle",active,currentMa,voltageV:(ctx.voltage(p.positivePinId)??0)-(ctx.voltage(p.negativePinId)??0),detail:active?`${currentMa<-.05?"CHARGING · ":""}${(soc*100).toFixed(1)}% SOC`:"DISCHARGE CUTOFF"};},
};
