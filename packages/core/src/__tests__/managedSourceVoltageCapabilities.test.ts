import {describe,it,expect} from 'vitest';
import {normalizeWiringSpec,evaluateProposedWire,runSafetyChecks,simulateDiagram,DEFAULT_SIMULATION_INPUT,type WiringSpecInput} from '../index.js';
import {getPartPowerSources} from '../parts/registry.js';
import {getPowerRailVoltageRanges,voltageCapabilitiesOverlap} from '../parts/voltageCapabilities.js';
import {advancePowerManagement,type PowerManagementInput} from '../powerManagement.js';
const input={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
const fixed=(voltageV:number)=>({id:'fixed'+voltageV,type:'fixed' as const,voltageV,maxCurrentMa:3000});
const config=(offers:Extract<PowerManagementInput,{kind:'usb-pd'}>['offers'],extra:Partial<Extract<PowerManagementInput,{kind:'usb-pd'}>>={}):Extract<PowerManagementInput,{kind:'usb-pd'}>=>({kind:'usb-pd',pinId:'VOUT',returnPinId:'GND',offers,...extra});
function fixture(management:PowerManagementInput,min=8.9,max=9.1,connected=false):WiringSpecInput{return{title:'Exact negotiated voltage capabilities',boards:[{id:'p',kind:'module',pins:{right:[{id:'VOUT',role:'power_vcc',voltage:'0V-50V'},{id:'GND',role:'gnd'}]},powerProfile:{version:1,kind:'system',selectedMode:'ready',modes:[{id:'ready',loads:[]}],connections:[],converters:[],management}},{id:'sink',kind:'module',voltage:`${min}V-${max}V`,pins:{left:[{id:'VIN',role:'power_vin',voltage:`${min}V-${max}V`},{id:'GND',role:'gnd'}]},powerProfile:{version:1,kind:'load',selectedMode:'run',modes:[{id:'run',loads:[{id:'own',pinId:'VIN',returnPinId:'GND',nominalVoltageV:(min+max)/2,minVoltageV:min,maxVoltageV:max,model:{type:'resistance',resistanceOhms:1000}}]}]}}],wires:[{from:'p.GND',to:'sink.GND'},...(connected?[{from:'p.VOUT',to:'sink.VIN'}]:[])]};}
describe('Selectable voltage capability unions',()=>{
 it('preserves5V and20V as distinct points and rejects a9V-only input despite the legacy5–20V envelope',()=>{
  const diagram=normalizeWiringSpec(fixture(config([fixed(5),fixed(20)]))),rail=getPartPowerSources(diagram.boards[0]!)[0]!;
  expect(rail.voltageRange).toEqual({min:5,max:20});expect(rail.voltageRanges).toEqual([{min:5,max:5},{min:20,max:20}]);
  expect(evaluateProposedWire(diagram,'p.VOUT','sink.VIN')).toMatchObject({status:'block',ruleId:'psu-port-voltage'});
  const wired=normalizeWiringSpec(fixture(config([fixed(5),fixed(20)]),8.9,9.1,true));expect(runSafetyChecks(wired).some(issue=>issue.ruleId==='psu-port-voltage'&&/5V or 20V/.test(issue.message))).toBe(true);
 });
 it('accepts a9V-capable offer and retains the same result after wiring',()=>{
  const p=config([fixed(5),fixed(9)]),diagram=normalizeWiringSpec(fixture(p));expect(evaluateProposedWire(diagram,'p.VOUT','sink.VIN').status).not.toBe('block');expect(runSafetyChecks(normalizeWiringSpec(fixture(p,8.9,9.1,true))).filter(i=>i.ruleId==='psu-port-voltage')).toEqual([]);
 });
 it.each([{min:3.3,max:3.5,allow:true},{min:8.8,max:9,allow:true},{min:9.2,max:9.4,allow:false},{min:2.9,max:3.1,allow:false}])('respects clipped adjustable PPS capability against $min..$max V',({min,max,allow})=>{
  const pd=config([{id:'pps',type:'adjustable',minVoltageV:3.3,maxVoltageV:11,voltageStepV:.02,currentStepMa:50,maxCurrentMa:3000}],{cableMaxVoltageV:9}),d=normalizeWiringSpec(fixture(pd,min,max));const rail=getPartPowerSources(d.boards[0]!)[0]!;
  expect(rail.voltageRanges).toEqual([{min:3.3,max:9},{min:5,max:5}]);expect(evaluateProposedWire(d,'p.VOUT','sink.VIN').status==='block').toBe(!allow);
 });
 it('does not turn a fixed20V offer into a cable-limited15V offer',()=>{
  const d=normalizeWiringSpec(fixture(config([fixed(5),fixed(20)],{cableMaxVoltageV:15}),14.9,15.1));expect(getPartPowerSources(d.boards[0]!)[0]!.voltageRanges).toEqual([{min:5,max:5}]);expect(evaluateProposedWire(d,'p.VOUT','sink.VIN').status).toBe('block');
 });
 it.each([false,true])('EPR cable declared=%s controls availability above20V rather than displaying unusable offers',eprCable=>{
  const d=normalizeWiringSpec(fixture(config([fixed(5),fixed(28)],{allowEpr:true,eprCable,cableMaxVoltageV:50}),27.9,28.1));expect(evaluateProposedWire(d,'p.VOUT','sink.VIN').status==='block').toBe(!eprCable);
 });
 it('keeps legacy continuous ranges compatible and respects reference offsets without mutating intervals',()=>{
  const rail={pinId:'P',voltageV:5,voltageRange:{min:5,max:20}},ranges=getPowerRailVoltageRanges(rail),before=JSON.stringify(ranges);expect(voltageCapabilitiesOverlap(ranges,[{min:9,max:9}])).toBe(true);expect(voltageCapabilitiesOverlap([{min:5,max:5}],[{min:9,max:9}],4)).toBe(true);expect(voltageCapabilitiesOverlap([{min:5,max:5},{min:20,max:20}],[{min:13,max:13}],4)).toBe(false);expect(JSON.stringify(ranges)).toBe(before);
 });
 it('validates capability metadata and gives the union priority over a misleading legacy envelope',()=>{
  expect(getPowerRailVoltageRanges({pinId:'P',voltageV:5,voltageRange:{min:5,max:20},voltageRanges:[{min:5,max:5},{min:20,max:20}]})).toEqual([{min:5,max:5},{min:20,max:20}]);expect(()=>getPowerRailVoltageRanges({pinId:'P',voltageV:5,voltageRanges:[{min:20,max:5}]})).toThrow(/capabilities/);
 });
 it('still diagnoses the actual9V live contract on a5V-only load even though5V is an available static offer',()=>{
  const pd=config([fixed(5),fixed(9)]),d=normalizeWiringSpec(fixture(pd,4.5,5.5,true));expect(runSafetyChecks(d).filter(i=>i.ruleId==='psu-port-voltage')).toEqual([]);
  let state=advancePowerManagement(pd,undefined,{timeSeconds:0,powered:true,commands:[{type:'request',offerId:'fixed9',voltageV:9,currentMa:1000}]}).state;state=advancePowerManagement(pd,state,{timeSeconds:.025,powered:true}).state;
  const live=simulateDiagram(d,{...input,runtimeStates:{p:{management:state}},simulationTimeSeconds:.025});expect(live.pinVoltages['sink.VIN']).toBeGreaterThan(8.9);expect(live.alerts.some(alert=>alert.code==='profile-range'&&alert.boardId==='sink')).toBe(true);expect(live.powerValidity!.valid).toBe(false);
 });
});

describe('Signed generic extension source capabilities',()=>{
 it.each([-12,-5,0,5])('retains a generic%s V source point without imposing USB-PD polarity rules',voltageV=>{
  const ranges=getPowerRailVoltageRanges({pinId:'P',voltageV});expect(ranges).toEqual([{min:voltageV,max:voltageV}]);expect(voltageCapabilitiesOverlap(ranges,[{min:voltageV,max:voltageV}])).toBe(true);
 });
 it('accepts signed intervals and explicit zero-point unions while retaining finite/ordered validation',()=>{
  const ranges=getPowerRailVoltageRanges({pinId:'P',voltageV:0,voltageRanges:[{min:-12,max:-5},{min:0,max:0},{min:5,max:12}]});expect(voltageCapabilitiesOverlap(ranges,[{min:-9,max:-9}])).toBe(true);expect(voltageCapabilitiesOverlap(ranges,[{min:0,max:0}])).toBe(true);expect(voltageCapabilitiesOverlap(ranges,[{min:2,max:2}])).toBe(false);
  expect(()=>getPowerRailVoltageRanges({pinId:'P',voltageV:0,voltageRange:{min:-5,max:-12}})).toThrow(/capabilities/);expect(()=>getPowerRailVoltageRanges({pinId:'P',voltageV:Infinity})).toThrow(/capabilities/);
 });
});
