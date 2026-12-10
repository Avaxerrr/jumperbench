import {describe,expect,it} from 'vitest';
import {normalizeWiringSpec,evaluateProposedWire,runSafetyChecks,DEFAULT_SIMULATION_INPUT,boardToLibrarySpec,getBoardDatabaseEntry,registerComponent,type WiringSpecInput} from '../index.js';
import {createSignalDomainContext,findSignalDomainIssues} from '../parts/signalDomainChecks.js';
import {SignalDomainSchema,getSignalDomains,resolveSignalDomains} from '../signalDomains.js';
import {PowerProfileSchema,validatePowerProfileForPins} from '../powerProfiles.js';

const records=[['adafruit/adxl345-1231-qt','SCL','SDA'],['adafruit/bmp280-2651-qt','SCK','SDI'],['adafruit/bme680-3660-qt','SCK','SDI'],['adafruit/lsm6dsox-4438','SCL','SDA'],['adafruit/sht40-4885','SCL','SDA'],['adafruit/veml7700-4162-qt','SCL','SDA']] as const;
const source=(volts:number,id='s'):WiringSpecInput['boards'][number]=>({id,kind:'psu',props:{outputVoltageV:volts},pins:{right:[{id:'VCC',role:'power_vcc',voltage:`${volts}V`},{id:'GND',role:'gnd'}]}});
const fixture=(template=records[0][0] as string,volts=5,hostMax=3.3):WiringSpecInput=>({title:'VIN-following bus fixture',boards:[source(volts),{id:'p',template},{id:'h',kind:'module',pins:{left:[{id:'SDA',role:'i2c_sda',voltage:`0V-${hostMax}V`},{id:'SCL',role:'i2c_scl',voltage:`0V-${hostMax}V`},{id:'GND',role:'gnd'}]}}],wires:[{from:'s.VCC',to:'p.VIN'},{from:'s.GND',to:'p.GND'},{from:'h.GND',to:'p.GND'}]});
const input={...DEFAULT_SIMULATION_INPUT,requireExplicitPowerSource:true};
describe('exact stock supply-following signal domains',()=>{
 it.each(records)('%s checks actual5V bus exposure on its canonical terminals',(template,clock,data)=>{
  const spec=fixture(template),d=normalizeWiringSpec(spec),domain=getSignalDomains(d.boardMap.get('p')!)[0]!;
  expect(domain).toEqual({supplyPinId:'VIN',returnPinId:'GND',pinIds:[clock,data]});
  expect(createSignalDomainContext(d,input).byPin.get(`p.${data}`)).toMatchObject({status:'known',voltageV:5});
  expect(evaluateProposedWire(d,`p.${data}`,'h.SDA')).toMatchObject({status:'block',ruleId:'signal-domain-voltage'});
  const connected=normalizeWiringSpec({...spec,wires:[...spec.wires!,{from:`p.${data}`,to:'h.SDA'}]});
  expect(runSafetyChecks(connected)).toContainEqual(expect.objectContaining({ruleId:'signal-domain-voltage',severity:'error',message:expect.stringContaining('5V')}));
  expect(evaluateProposedWire(d,'s.VCC','p.3VO')).toMatchObject({status:'block'});
 });
 it.each(records)('%s accepts3V3 host and5V host with matchingVIN',(template,_clock,data)=>{
  for(const volts of [3.3,5]){
   const spec=fixture(template,volts,volts),d=normalizeWiringSpec(spec);
   expect(evaluateProposedWire(d,`p.${data}`,'h.SDA')).toEqual({status:'ok'});
   const connected=normalizeWiringSpec({...spec,wires:[...spec.wires!,{from:`p.${data}`,to:'h.SDA'}]});
   expect(findSignalDomainIssues(connected,input)).toEqual([]);
   expect(runSafetyChecks(connected).filter(i=>['signal-domain-voltage','overvoltage-mismatch','psu-port-voltage'].includes(i.ruleId))).toEqual([]);
  }
 });
 it('keeps stockSCD41 pullups separate fromVIN-following buses',()=>{
  const d=normalizeWiringSpec(fixture('adafruit/scd41-5190'));
  expect(getSignalDomains(d.boardMap.get('p')!)).toEqual([]);
  expect(evaluateProposedWire(d,'p.SDA','h.SDA')).toEqual({status:'ok'});
 });
 it('does not widen direct sensor outputs or3VO when main bus follows5V',()=>{
  for(const template of ['adafruit/adxl345-1231-qt','adafruit/bmp280-2651-qt','adafruit/bme680-3660-qt','adafruit/lsm6dsox-4438']){
   const spec=fixture(template),d=normalizeWiringSpec(spec);
   expect(evaluateProposedWire(d,'s.VCC','p.SDO').status,template).toBe('block');
   const signal=template.includes('bmp280')||template.includes('bme680')?'SDI':'SDA';
   expect(evaluateProposedWire(d,`p.${signal}`,'p.SDO')).toMatchObject({status:'block',ruleId:'signal-domain-voltage'});
  }
 });
 it('preserves declarations and all canonical terminals on library persistence',()=>{
  for(const [template]of records){const board=normalizeWiringSpec(fixture(template)).boardMap.get('p')!,reopened=normalizeWiringSpec({title:'Reopened domain',boards:[{id:'p',...boardToLibrarySpec(board)}]}).boards[0]!;
   expect(reopened.powerProfile).toEqual(board.powerProfile);expect(reopened.pins).toEqual(board.pins);expect(validatePowerProfileForPins(board.powerProfile,board.pins)).toEqual([]);
  }
 });
});
describe('signal-domain topology and unknown conditions',()=>{
 it('uses possible negotiated source ranges for static supply compatibility',()=>{
  registerComponent({kind:'signal-domain-negotiated-source-fixture',label:'Negotiated source range fixture',power:{sources:()=>[{pinId:'OUT',voltageV:5,voltageRange:{min:5,max:20},enabled:true}],returnPin:()=> 'GND'}});
  const spec:WiringSpecInput={title:'Negotiated source planning',boards:[{id:'s',kind:'signal-domain-negotiated-source-fixture',pins:{right:[{id:'OUT',role:'power_vcc'},{id:'GND',role:'gnd'}]}},{id:'target',kind:'module',pins:{left:[{id:'VIN',role:'power_vin',voltage:'6V-12V'},{id:'GND',role:'gnd'}]}}],wires:[{from:'s.GND',to:'target.GND'}]};
  expect(evaluateProposedWire(normalizeWiringSpec(spec),'s.OUT','target.VIN')).toEqual({status:'ok'});
  spec.boards[1]!.pins={left:[{id:'VIN',role:'power_vin',voltage:'21V-30V'},{id:'GND',role:'gnd'}]};
  expect(evaluateProposedWire(normalizeWiringSpec(spec),'s.OUT','target.VIN')).toMatchObject({status:'block',ruleId:'psu-port-voltage'});
 });
 it('blocks whichever finalwire makes an already wired3V3 host see5V',()=>{
  const complete=fixture();complete.wires!.push({from:'p.SDA',to:'h.SDA'});
  for(const remove of [0,1,2,3]){const final=complete.wires![remove]!,partial={...complete,wires:complete.wires!.filter((_,i)=>i!==remove)},d=normalizeWiringSpec(partial);
   expect(evaluateProposedWire(d,final.from,final.to)).toMatchObject({status:'block',ruleId:'signal-domain-voltage'});
  }
 });
 it('keeps unwired/disabled/missing-return supplies unknown and warns on bus attachment',()=>{
  for(const mode of ['missing-input','missing-return','disabled']as const){const spec=fixture();
   if(mode==='missing-input')spec.wires=spec.wires!.slice(1);
   if(mode==='missing-return')spec.wires=spec.wires!.filter(w=>w.from!=='s.GND');
   if(mode==='disabled'){spec.boards[0]={id:'s',kind:'psu',props:{benchPsu:true,dcVoltageV:5,dcEnabled:false},pins:{right:[{id:'V5',role:'power_vcc'},{id:'GND',role:'gnd'}]}};spec.wires![0]!.from='s.V5';}
   const d=normalizeWiringSpec(spec),state=createSignalDomainContext(d,input).byPin.get('p.SDA');
   expect(state,mode).toMatchObject({voltageV:null,status:'unknown'});
   expect(evaluateProposedWire(d,'p.SDA','h.SDA'),mode).toMatchObject({status:'warn',ruleId:'signal-domain-voltage'});
  }
 });
 it('detects a bus exposure through connector bonds without crossing isolated channels',()=>{
  registerComponent({kind:'signal-domain-bridge-fixture',label:'Two isolated copper channels',defaultPins:{left:['A_IN','B_IN'],right:['A_OUT','B_OUT']},simulation:{connections:()=>[['A_IN','A_OUT'],['B_IN','B_OUT']],continuity:()=>[['A_IN','A_OUT'],['B_IN','B_OUT']],stamp:ctx=>{ctx.resistor('A_IN','A_OUT',.01);ctx.resistor('B_IN','B_OUT',.01);}}});
  const spec=fixture();spec.boards.push({id:'j',kind:'signal-domain-bridge-fixture'});spec.wires!.push({from:'p.SDA',to:'j.A_IN'});
  const d=normalizeWiringSpec(spec);
  expect(evaluateProposedWire(d,'j.A_OUT','h.SDA')).toMatchObject({status:'block',ruleId:'signal-domain-voltage'});
  expect(evaluateProposedWire(d,'j.B_OUT','h.SDA')).toEqual({status:'ok'});
 });
 it('does not let a wirelabel claim provide translation',()=>{
  const spec=fixture();spec.wires!.push({from:'p.SDA',to:'h.SDA',note:'level shifter 5V tolerant'});
  expect(findSignalDomainIssues(normalizeWiringSpec(spec),input).some(i=>i.kind==='overvoltage')).toBe(true);
 });
 it('respects actual separate level-shifter terminal domains',()=>{
  const spec=fixture();spec.boards.push({id:'level',template:'adafruit/bss138-level-shifter-757'});
  spec.wires!.push({from:'p.SDA',to:'level.B1'},{from:'level.A1',to:'h.SDA'});
  expect(findSignalDomainIssues(normalizeWiringSpec(spec),input)).toEqual([]);
 });
 it('diagnoses conflicting liveVIN supplies rather than choosing the first voltage',()=>{
  const spec=fixture();spec.boards.push(source(3.3,'other'));spec.wires!.push({from:'other.VCC',to:'p.VIN'},{from:'other.GND',to:'p.GND'},{from:'p.SDA',to:'h.SDA'});
  const d=normalizeWiringSpec(spec);
  expect(createSignalDomainContext(d,input).byPin.get('p.SDA')).toMatchObject({status:'conflict',voltageV:null});
  expect(findSignalDomainIssues(d,input).some(i=>i.kind==='conflict')).toBe(true);
 });
 it('returns unknown from missing solved voltages without manufacturing zero',()=>{
  const board=normalizeWiringSpec(fixture()).boardMap.get('p')!;
  expect(resolveSignalDomains(board,()=>null)[0]).toMatchObject({status:'unknown',voltageV:null});
  expect(resolveSignalDomains(board,id=>id==='VIN'?5:0)[0]).toMatchObject({status:'known',voltageV:5});
 });
 it('validates unique canonical contacts and disallows silent aliases',()=>{
  expect(SignalDomainSchema.safeParse({supplyPinId:'VIN',returnPinId:'VIN',pinIds:['SDA']}).success).toBe(false);
  expect(SignalDomainSchema.safeParse({supplyPinId:'VIN',returnPinId:'GND',pinIds:['SDA','SDA']}).success).toBe(false);
  const p=structuredClone(getBoardDatabaseEntry(records[0][0])!.spec.powerProfile!);if(p.kind!=='system')throw new Error('fixture');
  p.signalDomains!.push({supplyPinId:'VIN',returnPinId:'GND',pinIds:['SDA']});expect(PowerProfileSchema.safeParse(p).success).toBe(false);
  p.signalDomains=[{supplyPinId:'VIN',returnPinId:'GND',pinIds:['MOSI']}];expect(validatePowerProfileForPins(p,normalizeWiringSpec(fixture()).boardMap.get('p')!.pins).join(' ')).toContain('missing terminal MOSI');
 });
});
