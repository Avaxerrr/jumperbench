import { z } from "zod";

const positive=z.number().finite().positive().max(1e9), nonnegative=z.number().finite().nonnegative().max(1e9), pin=z.string().trim().min(1).max(256);

/** Setpoints and numerical slope are explicit model inputs, not inferred cell safety. */
export const ChargerModelSchema=z.object({
  regulationVoltageV:positive.max(100),fastChargeMa:positive.max(1e6),prechargeThresholdV:positive.max(100),
  prechargeRatio:positive.max(1),terminationRatio:positive.max(1),rechargeVoltageV:positive.max(100),
  inputStartV:positive.max(100),inputStopV:positive.max(100),maxInputV:positive.max(100),
  dropoutV:nonnegative.max(100),passResistanceOhms:positive.min(.001).max(1e6),
  chargingQuiescentMa:nonnegative.max(1e6),standbyQuiescentMa:nonnegative.max(1e6),completeQuiescentMa:nonnegative.max(1e6),
  terminationSeconds:nonnegative.max(86400),safetyTimeoutSeconds:nonnegative.max(1e8),
  minBatteryTemperatureC:z.number().finite().min(-100).max(200).optional(),maxBatteryTemperatureC:z.number().finite().min(-100).max(200).optional(),
  thermalShutdownC:z.number().finite().min(-100).max(1000),thermalRecoveryC:z.number().finite().min(-100).max(1000),
  maxDissipationMw:positive.max(1e9).optional(),
}).strict().superRefine((m,ctx)=>{
  if(m.prechargeThresholdV>=m.regulationVoltageV||m.rechargeVoltageV>=m.regulationVoltageV)ctx.addIssue({code:'custom',message:'Precharge/recharge thresholds must be below the regulation voltage.'});
  if(m.inputStopV>=m.inputStartV||m.inputStartV>m.maxInputV)ctx.addIssue({code:'custom',message:'Input UVLO needs stop < start <= maximum.'});
  if(m.thermalRecoveryC>=m.thermalShutdownC)ctx.addIssue({code:'custom',message:'Thermal recovery must be below shutdown.'});
  if(m.minBatteryTemperatureC!==undefined&&m.maxBatteryTemperatureC!==undefined&&m.minBatteryTemperatureC>=m.maxBatteryTemperatureC)ctx.addIssue({code:'custom',message:'Battery temperature range must be ordered.'});
});
export type ChargerModel=z.output<typeof ChargerModelSchema>;
export const ChargerProfileSchema=z.object({inputPinId:pin,returnPinId:pin,batteryPinId:pin,stat1PinId:pin.optional(),stat2PinId:pin.optional(),model:ChargerModelSchema}).strict().superRefine((p,c)=>{
  if(new Set([p.inputPinId,p.returnPinId,p.batteryPinId]).size!==3)c.addIssue({code:'custom',message:'Charger input, battery and return must be distinct.'});
});
export type ChargerProfile=z.output<typeof ChargerProfileSchema>;
export type ChargerPhase='off'|'standby'|'precharge'|'constant-current'|'constant-voltage'|'complete'|'temperature-suspended'|'thermal-shutdown'|'timer-fault'|'input-range';
export interface ChargerState {complete:boolean;timerFault:boolean;thermalFault:boolean;inputReady:boolean;chargeElapsedSeconds:number;terminationElapsedSeconds:number}
export interface ChargerInput {inputVoltageV:number;batteryVoltageV:number;batteryPresent:boolean;enabled?:boolean;batteryTemperatureC?:number;junctionTemperatureC?:number}
export interface ChargerEvaluation {phase:ChargerPhase;outputCurrentMa:number;inputCurrentMa:number;powerLossMw:number;stat1Low:boolean;stat2Low:boolean;terminationEligible:boolean;cvRegulating:boolean;targetVoltageV:number;issues:string[]}
export const initialChargerState=():ChargerState=>({complete:false,timerFault:false,thermalFault:false,inputReady:false,chargeElapsedSeconds:0,terminationElapsedSeconds:0});
export function normalizeChargerState(value:unknown):ChargerState {
  const p=(value&&typeof value==='object'?value:{}) as Partial<ChargerState>,clean=initialChargerState();
  for(const key of ['complete','timerFault','thermalFault','inputReady'] as const)if(typeof p[key]==='boolean')clean[key]=p[key];
  for(const key of ['chargeElapsedSeconds','terminationElapsedSeconds'] as const)if(typeof p[key]==='number'&&Number.isFinite(p[key])&&p[key]>=0)clean[key]=Math.min(1e12,p[key]);
  return clean;
}
function validateChargerInput(input:ChargerInput):void {
  if(![input.inputVoltageV,input.batteryVoltageV,input.batteryTemperatureC??25,input.junctionTemperatureC??25].every(Number.isFinite))throw new Error('Charger conditions must be finite.');
}
/** Static current limiting and CV pass-slope. A complete state is latched only by
 * advanceCharger, once per physical time interval, never a nonlinear iteration. */
export function evaluateCharger(model:ChargerModel,input:ChargerInput,state:ChargerState=initialChargerState()):ChargerEvaluation {
  validateChargerInput(input);const vin=input.inputVoltageV,vbat=input.batteryVoltageV,junction=input.junctionTemperatureC??25,temp=input.batteryTemperatureC??25;
  let phase:ChargerPhase='off',current=0,iq=0,terminationEligible=false,cvRegulating=false,targetVoltageV=model.regulationVoltageV;const issues:string[]=[];
  const ready=vin>=(state.inputReady?model.inputStopV:model.inputStartV)&&vin>vbat+model.dropoutV;
  const hot=junction>=model.thermalShutdownC||state.thermalFault&&junction>model.thermalRecoveryC;
  if(vin>model.maxInputV){phase='input-range';issues.push('Charger input exceeds the configured operating maximum.');}
  else if(!ready||vin<=0){phase='off';}
  else if(input.enabled===false||!input.batteryPresent){phase='standby';iq=model.standbyQuiescentMa;}
  else if(state.timerFault){phase='timer-fault';iq=model.standbyQuiescentMa;issues.push('Configured charge safety timer expired. Reset the charger to start another cycle.');}
  else if(hot){phase='thermal-shutdown';iq=model.standbyQuiescentMa;}
  else if(model.minBatteryTemperatureC!==undefined&&temp<model.minBatteryTemperatureC||model.maxBatteryTemperatureC!==undefined&&temp>model.maxBatteryTemperatureC){phase='temperature-suspended';iq=model.standbyQuiescentMa;}
  else if(state.complete&&vbat>model.rechargeVoltageV){phase='complete';iq=model.completeQuiescentMa;}
  else {
    const target=Math.min(model.regulationVoltageV,vin-model.dropoutV),cvLimit=Math.max(0,(target-vbat)/model.passResistanceOhms*1000);
    targetVoltageV=target;
    const limit=vbat<model.prechargeThresholdV?model.fastChargeMa*model.prechargeRatio:model.fastChargeMa;
    current=Math.min(limit,cvLimit);
    const beforeThermal=current;
    if(model.maxDissipationMw!==undefined&&vin>vbat)current=Math.min(current,Math.max(0,(model.maxDissipationMw-vin*model.chargingQuiescentMa)/(vin-vbat)));
    phase=vbat<model.prechargeThresholdV?'precharge':current<model.fastChargeMa-1e-8?'constant-voltage':'constant-current';iq=model.chargingQuiescentMa;
    terminationEligible=phase==='constant-voltage'&&target===model.regulationVoltageV&&beforeThermal===current&&current<=model.fastChargeMa*model.terminationRatio;
    cvRegulating=current>0&&current===cvLimit&&beforeThermal===current;
    if(vbat<0){issues.push('Negative battery voltage is outside the charger model.');current=0;phase='input-range';}
  }
  const inputCurrent=current+iq,powerLoss=Math.max(0,vin*inputCurrent-vbat*current);
  if(![current,inputCurrent,powerLoss].every(Number.isFinite))throw new Error('Charger current/power exceeds its numerical domain.');
  return {phase,outputCurrentMa:current,inputCurrentMa:inputCurrent,powerLossMw:powerLoss,stat1Low:['precharge','constant-current','constant-voltage'].includes(phase),stat2Low:phase==='complete',terminationEligible,cvRegulating,targetVoltageV,issues};
}
const charging=(phase:ChargerPhase)=>['precharge','constant-current','constant-voltage'].includes(phase);
const reached=(time:number,threshold:number)=>time+1e-12>=threshold;
export function advanceCharger(model:ChargerModel,input:ChargerInput,previous:ChargerState,seconds:number):ChargerState {
  if(!Number.isFinite(seconds)||seconds<0||seconds>1e9)throw new Error('Charger time step must be finite and between zero and 1e9 seconds.');
  const state=normalizeChargerState(previous),point=evaluateCharger(model,input,state);
  if(point.phase==='off'||input.enabled===false)return initialChargerState();
  state.inputReady=true;state.thermalFault=point.phase==='thermal-shutdown';
  if(state.complete&&input.batteryVoltageV<=model.rechargeVoltageV){state.complete=false;state.chargeElapsedSeconds=0;state.terminationElapsedSeconds=0;}
  if(charging(point.phase)){
    state.chargeElapsedSeconds=Math.min(1e12,state.chargeElapsedSeconds+seconds);
    const taper=point.terminationEligible;
    state.terminationElapsedSeconds=taper?Math.min(1e12,state.terminationElapsedSeconds+seconds):0;
    if(taper&&reached(state.terminationElapsedSeconds,model.terminationSeconds))state.complete=true;
    if(!state.complete&&model.safetyTimeoutSeconds>0&&reached(state.chargeElapsedSeconds,model.safetyTimeoutSeconds))state.timerFault=true;
  }
  return state;
}
export function nextChargerBoundarySeconds(model:ChargerModel,input:ChargerInput,state:ChargerState):number|undefined {
  const point=evaluateCharger(model,input,state),values:number[]=[];
  if(charging(point.phase)){
    if(model.safetyTimeoutSeconds>0)values.push(model.safetyTimeoutSeconds-state.chargeElapsedSeconds);
    if(point.terminationEligible)values.push(model.terminationSeconds-state.terminationElapsedSeconds);
  }
  return values.filter(v=>v>1e-12).sort((a,b)=>a-b)[0];
}

export const BatteryProtectionModelSchema=z.object({
  minOperatingV:positive.max(100),maxOperatingV:positive.max(100),
  overvoltageV:positive.max(100),overvoltageHysteresisV:positive.max(100),overvoltageDelaySeconds:positive.max(1e6),
  undervoltageV:positive.max(100),undervoltageHysteresisV:positive.max(100),undervoltageDelaySeconds:positive.max(1e6),
  chargeOvercurrentSenseV:z.number().finite().negative().min(-100),chargeOvercurrentDelaySeconds:positive.max(1e6),
  dischargeOvercurrentSenseV:positive.max(100),dischargeOvercurrentDelaySeconds:positive.max(1e6),shortCircuitSenseV:positive.max(100),shortCircuitDelaySeconds:positive.max(1e6),
  overvoltageRecoveryHoldoffSeconds:nonnegative.max(1e6),otherRecoveryHoldoffSeconds:nonnegative.max(1e6),
  normalQuiescentMa:nonnegative.max(1e6),powerDownQuiescentMa:nonnegative.max(1e6),
  gateResistanceOhms:positive.min(.001).max(1e6),powerDownPullupOhms:positive.min(.001).max(1e12),
  zeroChargeInhibitBelowV:nonnegative.max(100),
}).strict().superRefine((m,c)=>{if(m.minOperatingV>=m.maxOperatingV||m.undervoltageV>=m.overvoltageV||m.shortCircuitSenseV<=m.dischargeOvercurrentSenseV)c.addIssue({code:'custom',message:'Protection voltage ranges and threshold ordering are invalid.'});});
export type BatteryProtectionModel=z.output<typeof BatteryProtectionModelSchema>;
export const BatteryProtectionProfileSchema=z.object({batteryPinId:pin,returnPinId:pin,sensePinId:pin,chargeGatePinId:pin,dischargeGatePinId:pin,model:BatteryProtectionModelSchema}).strict().superRefine((p,c)=>{if(new Set([p.batteryPinId,p.returnPinId,p.sensePinId,p.chargeGatePinId,p.dischargeGatePinId]).size!==5)c.addIssue({code:'custom',message:'Protection supply, sense and gate contacts must be distinct.'});});
export type BatteryProtectionProfile=z.output<typeof BatteryProtectionProfileSchema>;
export type ProtectionFault='overvoltage'|'undervoltage'|'charge-overcurrent'|'discharge-overcurrent'|'short-circuit';
export interface BatteryProtectionState {faults:ProtectionFault[];pendingSeconds:Record<ProtectionFault,number>;faultAgeSeconds:Record<ProtectionFault,number>}
export interface ProtectionInput {cellVoltageV:number;senseVoltageV:number;enabled?:boolean}
const faults:ProtectionFault[]=['overvoltage','undervoltage','charge-overcurrent','discharge-overcurrent','short-circuit'];
const faultTimes=()=>Object.fromEntries(faults.map(f=>[f,0])) as Record<ProtectionFault,number>;
export const initialBatteryProtectionState=():BatteryProtectionState=>({faults:[],pendingSeconds:faultTimes(),faultAgeSeconds:faultTimes()});
export function normalizeBatteryProtectionState(value:unknown):BatteryProtectionState {
  const p=(value&&typeof value==='object'?value:{}) as Partial<BatteryProtectionState>,out=initialBatteryProtectionState();
  out.faults=Array.isArray(p.faults)?[...new Set(p.faults.filter(f=>faults.includes(f)))]:[];
  for(const key of ['pendingSeconds','faultAgeSeconds'] as const)for(const f of faults){const v=p[key]?.[f];if(typeof v==='number'&&Number.isFinite(v)&&v>=0)out[key][f]=Math.min(1e12,v);}
  return out;
}
function protectionConditions(m:BatteryProtectionModel,input:ProtectionInput,state:BatteryProtectionState) {
  const v=input.cellVoltageV,s=input.senseVoltageV;if(![v,s].every(Number.isFinite))throw new Error('Protection voltages must be finite.');
  return {
    overvoltage:v>=m.overvoltageV,
    undervoltage:v<=m.undervoltageV,
    'charge-overcurrent':!state.faults.includes('undervoltage')&&s<=m.chargeOvercurrentSenseV,
    'discharge-overcurrent':!state.faults.includes('overvoltage')&&s>=m.dischargeOvercurrentSenseV,
    'short-circuit':!state.faults.includes('overvoltage')&&s>=m.shortCircuitSenseV,
  };
}
const faultDelay=(m:BatteryProtectionModel,f:ProtectionFault)=>({overvoltage:m.overvoltageDelaySeconds,undervoltage:m.undervoltageDelaySeconds,'charge-overcurrent':m.chargeOvercurrentDelaySeconds,'discharge-overcurrent':m.dischargeOvercurrentDelaySeconds,'short-circuit':m.shortCircuitDelaySeconds})[f];
function recovered(m:BatteryProtectionModel,f:ProtectionFault,input:ProtectionInput):boolean {
  const v=input.cellVoltageV,s=input.senseVoltageV;
  if(f==='overvoltage')return s>=m.dischargeOvercurrentSenseV?v<m.overvoltageV:s>m.chargeOvercurrentSenseV&&v<m.overvoltageV-m.overvoltageHysteresisV;
  if(f==='undervoltage')return v-s>1.3&&v>(s<-.7?m.undervoltageV:m.undervoltageV+m.undervoltageHysteresisV);
  if(f==='charge-overcurrent')return s>=m.chargeOvercurrentSenseV;
  return v-s>=1&&s<m.dischargeOvercurrentSenseV;
}
export function advanceBatteryProtection(model:BatteryProtectionModel,input:ProtectionInput,previous:BatteryProtectionState,seconds:number):BatteryProtectionState {
  if(!Number.isFinite(seconds)||seconds<0||seconds>1e9)throw new Error('Protection time step must be finite and between zero and 1e9 seconds.');
  const state=normalizeBatteryProtectionState(previous),conditions=protectionConditions(model,input,state);
  if(input.enabled===false||input.cellVoltageV<model.minOperatingV||input.cellVoltageV>model.maxOperatingV)return initialBatteryProtectionState();
  for(const f of faults){
    if(state.faults.includes(f)){
      state.faultAgeSeconds[f]=Math.min(1e12,state.faultAgeSeconds[f]+seconds);
      const holdoff=f==='overvoltage'?model.overvoltageRecoveryHoldoffSeconds:model.otherRecoveryHoldoffSeconds;
      if(reached(state.faultAgeSeconds[f],holdoff)&&recovered(model,f,input)){state.faults=state.faults.filter(value=>value!==f);state.pendingSeconds[f]=0;state.faultAgeSeconds[f]=0;}
    }else{
      state.pendingSeconds[f]=conditions[f]?Math.min(1e12,state.pendingSeconds[f]+seconds):0;
      if(conditions[f]&&reached(state.pendingSeconds[f],faultDelay(model,f))){state.faults.push(f);state.faultAgeSeconds[f]=0;}
    }
  }
  return state;
}
export function nextProtectionBoundarySeconds(model:BatteryProtectionModel,input:ProtectionInput,state:BatteryProtectionState):number|undefined {
  const conditions=protectionConditions(model,input,state),times:number[]=[];
  if(input.enabled===false||input.cellVoltageV<model.minOperatingV||input.cellVoltageV>model.maxOperatingV)return undefined;
  for(const f of faults){if(state.faults.includes(f)){const hold=f==='overvoltage'?model.overvoltageRecoveryHoldoffSeconds:model.otherRecoveryHoldoffSeconds;times.push(hold-state.faultAgeSeconds[f]);}else if(conditions[f])times.push(faultDelay(model,f)-state.pendingSeconds[f]);}
  return times.filter(v=>v>1e-12).sort((a,b)=>a-b)[0];
}
export function evaluateBatteryProtection(model:BatteryProtectionModel,input:ProtectionInput,state:BatteryProtectionState=initialBatteryProtectionState()):{chargeEnabled:boolean;dischargeEnabled:boolean;quiescentMa:number;phase:string;pullup:boolean;issues:string[]} {
  protectionConditions(model,input,state);const present=input.enabled!==false&&input.cellVoltageV>=model.minOperatingV&&input.cellVoltageV<=model.maxOperatingV;
  const uv=state.faults.includes('undervoltage'),chargingFault=state.faults.includes('overvoltage')||state.faults.includes('charge-overcurrent');
  const down=uv&&input.cellVoltageV-input.senseVoltageV<=1.3;
  return {chargeEnabled:present&&!chargingFault&&input.cellVoltageV>=model.zeroChargeInhibitBelowV,dischargeEnabled:present&&!uv&&!state.faults.includes('discharge-overcurrent')&&!state.faults.includes('short-circuit'),quiescentMa:present?(down?model.powerDownQuiescentMa:model.normalQuiescentMa):0,phase:!present?'unpowered':state.faults.join(' + ')||'normal',pullup:present&&uv,issues:input.cellVoltageV>model.maxOperatingV?['Protector cell input exceeds its operating range.']:input.cellVoltageV>0&&input.cellVoltageV<model.minOperatingV?['Protector cell input is below its modeled operating range; fault timing and recovery are not predicted.']:[]};
}

/** Microchip DS20002005C product-option table: -AMI has NO safety timer. */
export const MCP73833_AMI_MODEL:ChargerModel=ChargerModelSchema.parse({regulationVoltageV:4.2,fastChargeMa:500,prechargeThresholdV:4.2*.715,prechargeRatio:.1,terminationRatio:.075,rechargeVoltageV:4.2*.965,inputStartV:3.55,inputStopV:3.45,maxInputV:6,dropoutV:.15,passResistanceOhms:.3,chargingQuiescentMa:2,standbyQuiescentMa:.1,completeQuiescentMa:.15,terminationSeconds:.001,safetyTimeoutSeconds:0,thermalShutdownC:150,thermalRecoveryC:140});
/** TI SLUSBU9I Table4 exact BQ29700 defaults; thresholds are sense VOLTS, not fixed pack amperes. */
export const BQ29700_MODEL:BatteryProtectionModel=BatteryProtectionModelSchema.parse({minOperatingV:1.5,maxOperatingV:8,overvoltageV:4.275,overvoltageHysteresisV:.1,overvoltageDelaySeconds:1.25,undervoltageV:2.8,undervoltageHysteresisV:.1,undervoltageDelaySeconds:.144,chargeOvercurrentSenseV:-.1,chargeOvercurrentDelaySeconds:.008,dischargeOvercurrentSenseV:.1,dischargeOvercurrentDelaySeconds:.02,shortCircuitSenseV:.5,shortCircuitDelaySeconds:.00025,overvoltageRecoveryHoldoffSeconds:.012,otherRecoveryHoldoffSeconds:.008,normalQuiescentMa:.004,powerDownQuiescentMa:.0001,gateResistanceOhms:100,powerDownPullupOhms:300000,zeroChargeInhibitBelowV:.75});
