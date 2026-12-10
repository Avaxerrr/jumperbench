import {describe,it,expect} from 'vitest';
import {advanceBatteryProtection,advanceCharger,BQ29700_MODEL,ChargerModelSchema,BatteryProtectionModelSchema,evaluateBatteryProtection,evaluateCharger,initialBatteryProtectionState,initialChargerState,MCP73833_AMI_MODEL,nextChargerBoundarySeconds,nextProtectionBoundarySeconds} from '../chargerModels.js';
const charger=MCP73833_AMI_MODEL,protection=BQ29700_MODEL;
const condition=(batteryVoltageV:number,inputVoltageV=5)=>({inputVoltageV,batteryVoltageV,batteryPresent:true});
describe('configured charger state machine and conserved linear power',()=>{
 it('uses exact AMI options rather than another MCP73833 option or MCP73831',()=>{
  expect(charger.prechargeThresholdV).toBeCloseTo(3.003,9);expect(charger.fastChargeMa).toBe(500);expect(charger.prechargeRatio).toBe(.1);expect(charger.terminationRatio).toBe(.075);expect(charger.rechargeVoltageV).toBeCloseTo(4.053,9);expect(charger.safetyTimeoutSeconds).toBe(0);
 });
 it.each([2,2.9,3,3.1,3.6,4,4.1,4.19,4.2])('charges without creating energy at battery voltage%s',v=>{
  const point=evaluateCharger(charger,condition(v));expect(point.outputCurrentMa).toBeGreaterThanOrEqual(0);expect(point.outputCurrentMa).toBeLessThanOrEqual(500);
  expect(point.inputCurrentMa).toBeCloseTo(point.outputCurrentMa+2,8);
  expect(5*point.inputCurrentMa-v*point.outputCurrentMa-point.powerLossMw).toBeCloseTo(0,8);
 });
 it('preconditions a depleted cell and changes to full constant current at the threshold',()=>{
  expect(evaluateCharger(charger,condition(2.9))).toMatchObject({phase:'precharge',outputCurrentMa:50});expect(evaluateCharger(charger,condition(3.1))).toMatchObject({phase:'constant-current',outputCurrentMa:500});
 });
 it('limits CV current by the declared pass slope rather than charging at constant peak',()=>{
  const point=evaluateCharger(charger,condition(4.19));expect(point.phase).toBe('constant-voltage');expect(point.outputCurrentMa).toBeCloseTo((4.2-4.19)/.3*1000,6);expect(point.cvRegulating).toBe(true);expect(point.terminationEligible).toBe(true);
 });
 it('qualifies taper once in real time, latches completion, and restarts below recharge',()=>{
  let state=initialChargerState();const input=condition(4.19);expect(nextChargerBoundarySeconds(charger,input,state)).toBe(.001);
  state=advanceCharger(charger,input,state,.0005);expect(state.complete).toBe(false);state=advanceCharger(charger,input,state,.0005);expect(state.complete).toBe(true);
  expect(evaluateCharger(charger,input,state)).toMatchObject({phase:'complete',outputCurrentMa:0,inputCurrentMa:.15});
  state=advanceCharger(charger,condition(4),state,0);expect(state.complete).toBe(false);expect(evaluateCharger(charger,condition(4),state).outputCurrentMa).toBe(500);
 });
 it('does not terminate when the battery-node load still consumes more than the taper threshold',()=>{
  const state=advanceCharger(charger,condition(4.17),initialChargerState(),100);expect(state.complete).toBe(false);expect(state.terminationElapsedSeconds).toBe(0);
 });
 it('does not mistake input starvation or a configured thermal power cap for full charge',()=>{
  const model={...charger,maxDissipationMw:20};const p=evaluateCharger(model,condition(3.6));expect(p.outputCurrentMa).toBeLessThan(37.5);expect(p.terminationEligible).toBe(false);
  expect(advanceCharger(model,condition(3.6),initialChargerState(),100).complete).toBe(false);
  const starved=evaluateCharger(charger,condition(3.59,3.75));expect(starved.terminationEligible).toBe(false);
 });
 it('uses hysteretic UVLO and blocks reverse discharge into a removed input',()=>{
  const state=advanceCharger(charger,condition(2.5,3.6),initialChargerState(),0);expect(state.inputReady).toBe(true);
  expect(evaluateCharger(charger,condition(2.5,3.5),state).phase).toBe('precharge');expect(evaluateCharger(charger,condition(2.5,3.5)).phase).toBe('off');
  expect(evaluateCharger(charger,condition(4,0))).toMatchObject({phase:'off',outputCurrentMa:0,inputCurrentMa:0});
 });
 it('supports explicit shutdown/no-battery standby and resets a failed cycle by disabling',()=>{
  expect(evaluateCharger(charger,{...condition(3.6),enabled:false})).toMatchObject({phase:'standby',inputCurrentMa:.1,outputCurrentMa:0});
  expect(evaluateCharger(charger,{...condition(3.6),batteryPresent:false}).phase).toBe('standby');
  const failed={...initialChargerState(),timerFault:true};expect(advanceCharger(charger,{...condition(3.6),enabled:false},failed,0).timerFault).toBe(false);
 });
 it('implements a configured safety timer while keeping AMI factory timeout disabled',()=>{
  let state=initialChargerState();const m={...charger,safetyTimeoutSeconds:1};for(let n=0;n<10;n++)state=advanceCharger(m,condition(3.6),state,.1);
  expect(state.timerFault).toBe(true);expect(evaluateCharger(m,condition(3.6),state).phase).toBe('timer-fault');expect(advanceCharger(charger,condition(3.6),initialChargerState(),1e6).timerFault).toBe(false);
 });
 it('pauses timing during explicit temperature qualification and latches die shutdown hysteresis',()=>{
  const m={...charger,minBatteryTemperatureC:0,maxBatteryTemperatureC:45};const cold={...condition(3.6),batteryTemperatureC:-5};const paused=advanceCharger(m,cold,initialChargerState(),100);expect(paused.chargeElapsedSeconds).toBe(0);expect(evaluateCharger(m,cold).phase).toBe('temperature-suspended');
  const hot=advanceCharger(charger,{...condition(3.6),junctionTemperatureC:151},initialChargerState(),0);expect(hot.thermalFault).toBe(true);
  expect(evaluateCharger(charger,{...condition(3.6),junctionTemperatureC:145},hot).phase).toBe('thermal-shutdown');expect(evaluateCharger(charger,{...condition(3.6),junctionTemperatureC:139},hot).phase).toBe('constant-current');
 });
 it('strictly rejects invalid model domains and numerical conditions',()=>{
  for(const patch of [{regulationVoltageV:0},{inputStopV:6},{prechargeRatio:2},{passResistanceOhms:0},{minBatteryTemperatureC:50,maxBatteryTemperatureC:40}])expect(ChargerModelSchema.safeParse({...charger,...patch}).success).toBe(false);
  expect(()=>evaluateCharger(charger,condition(NaN))).toThrow();expect(()=>advanceCharger(charger,condition(3.6),initialChargerState(),1e308)).toThrow();
 });
});

describe('BQ29700 exact fault timers and gate control',()=>{
 it('uses the exact BQ29700 sense-voltage factory table, not an invented ampere trip rating',()=>{
  expect(protection.overvoltageV).toBe(4.275);expect(protection.undervoltageV).toBe(2.8);expect(protection.chargeOvercurrentSenseV).toBe(-.1);expect(protection.dischargeOvercurrentSenseV).toBe(.1);expect(protection.shortCircuitDelaySeconds).toBe(.00025);
 });
 const cases=[['overvoltage',4.3,0,1.25],['undervoltage',2.7,0,.144],['charge-overcurrent',3.8,-.12,.008],['discharge-overcurrent',3.8,.12,.02],['short-circuit',3.8,.6,.00025]] as const;
 it.each(cases)('requires the complete continuously qualified %s delay', (fault,v,s,delay)=>{
  const input={cellVoltageV:v,senseVoltageV:s};let state=initialBatteryProtectionState();expect(nextProtectionBoundarySeconds(protection,input,state)).toBeCloseTo(delay,8);
  state=advanceBatteryProtection(protection,input,state,delay*.5);expect(state.faults).not.toContain(fault);state=advanceBatteryProtection(protection,input,state,delay*.5);expect(state.faults).toContain(fault);
  const out=evaluateBatteryProtection(protection,input,state);expect(fault==='overvoltage'||fault==='charge-overcurrent'?out.chargeEnabled:out.dischargeEnabled).toBe(false);
 });
 it('does not accumulate disconnected fault pulses across a normal interval',()=>{
  let state=advanceBatteryProtection(protection,{cellVoltageV:4.3,senseVoltageV:0},initialBatteryProtectionState(),1);
  state=advanceBatteryProtection(protection,{cellVoltageV:3.8,senseVoltageV:0},state,1);
  state=advanceBatteryProtection(protection,{cellVoltageV:4.3,senseVoltageV:0},state,1);expect(state.faults).not.toContain('overvoltage');expect(state.pendingSeconds.overvoltage).toBe(1);
 });
 it('starts recovery holdoff at the fault trigger rather than adding a second delay after release conditions',()=>{
  let state=advanceBatteryProtection(protection,{cellVoltageV:4.3,senseVoltageV:0},initialBatteryProtectionState(),1.25);
  state=advanceBatteryProtection(protection,{cellVoltageV:4.3,senseVoltageV:0},state,.1);expect(state.faults).toContain('overvoltage');
  state=advanceBatteryProtection(protection,{cellVoltageV:4.1,senseVoltageV:0},state,0);expect(state.faults).not.toContain('overvoltage');
 });
 it('honors overcharge hysteresis and charger-removed sense conditions',()=>{
  const tripped=advanceBatteryProtection(protection,{cellVoltageV:4.3,senseVoltageV:0},initialBatteryProtectionState(),1.25);
  expect(advanceBatteryProtection(protection,{cellVoltageV:4.2,senseVoltageV:0},tripped,1).faults).toContain('overvoltage');
  expect(advanceBatteryProtection(protection,{cellVoltageV:4.1,senseVoltageV:-.2},tripped,1).faults).toContain('overvoltage');
  expect(advanceBatteryProtection(protection,{cellVoltageV:4.1,senseVoltageV:0},tripped,1).faults).not.toContain('overvoltage');
 });
 it('models undervoltage power-down pullup, low draw and charger-dependent recovery',()=>{
  let state=advanceBatteryProtection(protection,{cellVoltageV:2.7,senseVoltageV:0},initialBatteryProtectionState(),.144);
  expect(evaluateBatteryProtection(protection,{cellVoltageV:2.7,senseVoltageV:2.7},state)).toMatchObject({pullup:true,quiescentMa:.0001,dischargeEnabled:false});
  state=advanceBatteryProtection(protection,{cellVoltageV:2.85,senseVoltageV:0},state,.1);expect(state.faults).toContain('undervoltage');
  state=advanceBatteryProtection(protection,{cellVoltageV:2.85,senseVoltageV:-.8},state,0);expect(state.faults).not.toContain('undervoltage');
 });
 it('requires both removed load and completed holdoff for current/short recovery',()=>{
  const tripped=advanceBatteryProtection(protection,{cellVoltageV:3.8,senseVoltageV:.6},initialBatteryProtectionState(),.00025);
  expect(advanceBatteryProtection(protection,{cellVoltageV:3.8,senseVoltageV:0},tripped,.001).faults).toContain('short-circuit');
  expect(advanceBatteryProtection(protection,{cellVoltageV:3.8,senseVoltageV:.6},tripped,1).faults).toContain('short-circuit');
  expect(advanceBatteryProtection(protection,{cellVoltageV:3.8,senseVoltageV:0},tripped,.008).faults).not.toContain('short-circuit');
 });
 it('does not create a supply or usable gate output outside its declared operating range',()=>{
  expect(evaluateBatteryProtection(protection,{cellVoltageV:0,senseVoltageV:0})).toMatchObject({chargeEnabled:false,dischargeEnabled:false,quiescentMa:0});
  expect(evaluateBatteryProtection(protection,{cellVoltageV:9,senseVoltageV:0}).issues).not.toHaveLength(0);
  expect(BatteryProtectionModelSchema.safeParse({...protection,shortCircuitSenseV:.05}).success).toBe(false);
 });
 it('does not invent fault qualification or recovery while the IC is unpowered or outside range',()=>{
  const pending=advanceBatteryProtection(protection,{cellVoltageV:2.7,senseVoltageV:0},initialBatteryProtectionState(),.1);
  for(const cellVoltageV of [0,1,9]){
   const input={cellVoltageV,senseVoltageV:0};
   expect(advanceBatteryProtection(protection,input,pending,100)).toEqual(initialBatteryProtectionState());
   expect(nextProtectionBoundarySeconds(protection,input,pending)).toBeUndefined();
  }
 });
});
