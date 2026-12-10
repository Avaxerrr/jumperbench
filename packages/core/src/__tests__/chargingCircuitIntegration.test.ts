import {beforeAll,describe,expect,it} from 'vitest';
import {DEFAULT_SIMULATION_INPUT,simulateDiagram} from '../simulate.js';
import {normalizeWiringSpec,type WiringSpecInput} from '../schema.js';
import {runPowerTimeline} from '../powerScenarios.js';
import {getBoardDatabaseEntry,registerBoardDatabaseEntry} from '../boardDatabase.js';
import {board as charger} from '../parts/boards/adafruit--usb-lipo-charger-259-v1-2.js';
import {board as protector} from '../parts/boards/ti--bq29700dser-wson6.js';
import {board as mosfet} from '../parts/boards/infineon--irlz44npbf-to220.js';
const input={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
beforeAll(()=>{for(const part of [charger,protector,mosfet])if(!getBoardDatabaseEntry(part.id))registerBoardDatabaseEntry(part);});
const wire=(from:string,to:string)=>({from,to,electrical:{resistanceOhms:.001}});
function chargingFixture(volts=3.6):WiringSpecInput {
 return {title:'Analytical charger circuit; synthetic cell curve',boards:[
  {id:'s',kind:'psu',props:{outputVoltageV:5,internalResistanceOhms:.001,maxCurrentA:2},pins:{right:['VCC','GND']}},
  {id:'c',template:charger.id},
  {id:'b',kind:'battery',pins:{right:['VCC','GND']},powerProfile:{version:1,kind:'battery',positivePinId:'VCC',negativePinId:'GND',model:{capacityMah:1000,initialSoc:.5,internalResistanceOhms:.01,maxDischargeMa:2000,maxChargeMa:1000,ocvCurve:[{soc:0,voltageV:volts-.01},{soc:1,voltageV:volts+.01}]}}},
 ],wires:[wire('s.VCC','c.VIN_5V'),wire('s.GND','c.GND_DC'),wire('b.VCC','c.BAT_JST'),wire('b.GND','c.GND_BATT_JST')]};
}
function protectionFixture(cell=3.7,sense=0):WiringSpecInput {
 return {title:'Analytical bare protector fixture',boards:[
  {id:'s',kind:'psu',props:{outputVoltageV:cell,internalResistanceOhms:.001,maxCurrentA:2},pins:{right:['VCC','GND']}},
  {id:'v',kind:'psu',props:{outputVoltageV:Math.abs(sense),internalResistanceOhms:.001,maxCurrentA:2},pins:{right:['VCC','GND']}},
  {id:'p',template:protector.id},
 ],wires:[wire('s.VCC','p.BAT'),wire('s.GND','p.VSS'),wire(sense<0?'v.GND':'v.VCC','p.V_MINUS'),wire(sense<0?'v.VCC':'v.GND','p.VSS')]};
}
describe('charger circuit integration',()=>{
 it.each([[3.6,500],[2.7,50]])('solves real stock JST/bond wiring at %sV without creating energy',(volts,ma)=>{
  const sim=simulateDiagram(normalizeWiringSpec(chargingFixture(volts)),input);
  expect(sim.converged,JSON.stringify(sim.alerts)).not.toBe(false);
  expect(sim.boardStates.c?.currentMa).toBeCloseTo(ma,2);
  expect(sim.sourcePower?.find(s=>s.boardId==='b')?.currentMa).toBeCloseTo(-ma,1);
  expect(sim.sourcePower?.find(s=>s.boardId==='s')?.currentMa).toBeCloseTo(ma+2,1);
  expect(sim.boardStates.c?.powerLossMw).toBeGreaterThan(0);
 });
 it('solves CV taper against configured cell resistance',()=>{
  const sim=simulateDiagram(normalizeWiringSpec(chargingFixture(4.19)),input);
  expect(sim.converged,JSON.stringify(sim.alerts)).not.toBe(false);
  expect(sim.boardStates.c?.detail).toContain('CONSTANT-VOLTAGE');
  const ma=sim.sourcePower!.find(s=>s.boardId==='b')!.currentMa;
  expect(ma).toBeLessThan(-25);expect(ma).toBeGreaterThan(-40);
  expect(sim.sourcePower!.find(s=>s.boardId==='s')!.currentMa).toBeCloseTo(-ma+2,1);
 });
 it('integrates net signed battery current and persists disabled control',()=>{
  const run=runPowerTimeline(chargingFixture(),input,{durationSeconds:100,stepSeconds:25,events:[{timeSeconds:50,runtimeCommands:{c:{charger:{enabled:false}}}}]});
  expect(run.samples[1]!.batterySoc.b).toBeCloseTo(.5+500*25/3600000,6);
  expect(run.samples.at(-1)!.batterySoc.b).toBeCloseTo(.5+500*50/3600000,6);
  expect((run.samples.at(-1)!.runtimeStates?.c as any).chargerControls.enabled).toBe(false);
 });
 it('charges an initially depleted rechargeable cell instead of deadlocking at cutoff',()=>{
  const spec=chargingFixture(2.7),profile=spec.boards[2]!.powerProfile!;if(profile.kind!=='battery')throw new Error('fixture');profile.model.initialSoc=0;
  const run=runPowerTimeline(spec,input,{durationSeconds:10,stepSeconds:5});
  expect(run.samples.at(-1)!.batterySoc.b).toBeGreaterThan(.0001);
 });
 it('subtracts an external BAT load before integrating battery charge',()=>{
  const spec=chargingFixture();spec.boards.push({id:'l',kind:'module',pins:{left:['VCC','GND']},powerProfile:{version:1,kind:'load',selectedMode:'normal',modes:[{id:'normal',loads:[{id:'draw',pinId:'VCC',returnPinId:'GND',nominalVoltageV:3.6,minVoltageV:2,maxVoltageV:5,model:{type:'constant-current',typicalMa:100,peakMa:100}}]}]}});
  spec.wires!.push(wire('c.BAT_LOAD_JST','l.VCC'),wire('c.GND_LOAD_JST','l.GND'));
  const sim=simulateDiagram(normalizeWiringSpec(spec),input);
  expect(sim.sourcePower?.find(s=>s.boardId==='b')?.currentMa).toBeCloseTo(-400,1);
  const run=runPowerTimeline(spec,input,{durationSeconds:100,stepSeconds:50});
  expect(run.samples.at(-1)!.batterySoc.b).toBeCloseTo(.5+400*100/3600000,6);
  expect(sim.boardStates.c?.detail).toContain('AUX DRAW UNKNOWN');
 });
 it('inserts termination and configured safety deadlines without counting solver iterations as time',()=>{
  const complete=runPowerTimeline(chargingFixture(4.19),input,{durationSeconds:1,stepSeconds:1});
  const at=complete.samples.find(s=>s.timeSeconds===.001);
  expect((at?.runtimeStates?.c as any).charger.complete).toBe(true);
  expect((complete.samples[0]!.runtimeStates?.c as any).charger.complete).toBe(false);
  const spec=chargingFixture(),normalized=normalizeWiringSpec(spec),p=structuredClone(normalized.boardMap.get('c')!.powerProfile!);
  if(p.kind!=='system'||!p.charger)throw new Error('fixture');p.charger.model.safetyTimeoutSeconds=.25;spec.boards[1]!.powerProfile=p;
  const timed=runPowerTimeline(spec,input,{durationSeconds:1,stepSeconds:1});
  expect((timed.samples.find(s=>s.timeSeconds===.25)?.runtimeStates?.c as any).charger.timerFault).toBe(true);
  expect(timed.samples.at(-1)!.batterySoc.b).toBeCloseTo(.5+500*.25/3600000,7);
 });
 it('can reset a latched timer exactly once and retain subsequent elapsed time',()=>{
  const spec=chargingFixture(),p=structuredClone(normalizeWiringSpec(spec).boardMap.get('c')!.powerProfile!);
  if(p.kind!=='system'||!p.charger)throw new Error('fixture');p.charger.model.safetyTimeoutSeconds=.25;spec.boards[1]!.powerProfile=p;
  const run=runPowerTimeline(spec,input,{durationSeconds:1,stepSeconds:.125,events:[{timeSeconds:.5,runtimeCommands:{c:{charger:{reset:true}}}}]});
  expect((run.samples.find(s=>s.timeSeconds===.5)?.runtimeStates?.c as any).charger.timerFault).toBe(false);
  expect((run.samples.find(s=>s.timeSeconds===.75)?.runtimeStates?.c as any).charger.timerFault).toBe(true);
  expect((run.samples.at(-1)!.runtimeStates?.c as any).chargerControls.reset).toBeUndefined();
 });
});
describe('bare BQ29700 circuit integration',()=>{
 it('accounts normal quiescent supply while driving unloaded gates high',()=>{
  const sim=simulateDiagram(normalizeWiringSpec(protectionFixture()),input);
  expect(sim.converged,JSON.stringify(sim.alerts)).not.toBe(false);
  expect(sim.boardStates.p?.detail).toContain('NORMAL');
  expect(sim.sourcePower?.find(s=>s.boardId==='s')?.currentMa).toBeCloseTo(.004,4);
  expect(sim.pinVoltages['p.COUT']).toBeCloseTo(3.7,4);expect(sim.pinVoltages['p.DOUT']).toBeCloseTo(3.7,4);
 });
 it('draws loaded gate energy upstream from BAT rather than creating it',()=>{
  const spec=protectionFixture();spec.boards.push({id:'r',kind:'resistor',props:{resistanceOhms:10000},pins:{left:['A'],right:['B']}});
  spec.wires!.push(wire('p.COUT','r.A'),wire('r.B','p.VSS'));
  const sim=simulateDiagram(normalizeWiringSpec(spec),input);
  expect(sim.converged,JSON.stringify(sim.alerts)).not.toBe(false);
  expect(sim.sourcePower?.find(s=>s.boardId==='s')?.currentMa).toBeCloseTo(3.7/10100*1000+.004,3);
  expect(sim.pinVoltages['p.COUT']).toBeCloseTo(3.7*10000/10100,3);
 });
 it('cuts actual load current through explicitly wired external back-to-back MOSFETs',()=>{
  const spec=protectionFixture(2.7);spec.boards=spec.boards.filter(b=>b.id!=='v');spec.wires=spec.wires!.filter(w=>!w.from.startsWith('v.'));
  spec.boards.push({id:'qd',template:mosfet.id},{id:'qc',template:mosfet.id},{id:'load',kind:'resistor',props:{resistanceOhms:100},pins:{left:['A'],right:['B']}});
  spec.wires.push(wire('s.VCC','load.A'),wire('load.B','p.V_MINUS'),wire('p.DOUT','qd.G'),wire('p.COUT','qc.G'),wire('qd.S','p.VSS'),wire('qd.D','qc.D'),wire('qc.S','p.V_MINUS'));
  const d=normalizeWiringSpec(spec),before=simulateDiagram(d,input),run=runPowerTimeline(spec,input,{durationSeconds:.2,stepSeconds:.2});
  const after=simulateDiagram(d,{...input,runtimeStates:run.samples.at(-1)!.runtimeStates});
  expect(before.converged,JSON.stringify(before.alerts)).not.toBe(false);expect(after.converged,JSON.stringify(after.alerts)).not.toBe(false);
  // At 2.7V the configured 2V-threshold charge FET conducts through its
  // 0.8V body diode. Approximately (2.7−0.8)/100 = 19mA precedes cutoff;
  // assuming both FETs were fully on would incorrectly predict 27mA.
  expect(before.sourcePower?.find(s=>s.boardId==='s')?.currentMa).toBeCloseTo(19,1);
  expect(after.sourcePower?.find(s=>s.boardId==='s')?.currentMa).toBeLessThan(.01);
  expect(after.pinVoltages['p.DOUT']).toBeCloseTo(0,3);
 });
 it.each([[4.3,0,1.25,'overvoltage'],[2.7,0,.144,'undervoltage'],[3.7,.12,.020,'discharge-overcurrent'],[3.7,.6,.00025,'short-circuit'],[3.7,-.12,.008,'charge-overcurrent']])('inserts exact configured fault delay for cell %s sense %s',(cell,sense,delay,fault)=>{
  const run=runPowerTimeline(protectionFixture(cell as number,sense as number),input,{durationSeconds:2,stepSeconds:2});
  const at=run.samples.find(s=>Math.abs(s.timeSeconds-(delay as number))<1e-9);
  expect(at,JSON.stringify(run.samples.map(s=>[s.timeSeconds,s.runtimeStates]))).toBeDefined();
  expect((at!.runtimeStates?.p as any).protection.faults).toContain(fault);
 });
});
