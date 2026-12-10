import {describe,expect,it} from 'vitest';
import {normalizeWiringSpec,simulateDiagram,runPowerTimeline,DEFAULT_SIMULATION_INPUT,type WiringSpecInput} from '../index.js';
import {a4988PhaseFractions,a4988StepStride} from '../parts/boards/a4988Model.js';
const input={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
const source=(id:string,v:number):WiringSpecInput['boards'][number]=>({id,kind:'psu',props:{outputVoltageV:v,internalResistanceOhms:.001,maxCurrentA:5},pins:{right:[{id:'VCC',role:'power_vcc',voltage:`${v}V`},{id:'GND',role:'gnd'}]}});
const w=(from:string,to:string)=>({from,to,electrical:{resistanceOhms:.001}});
function fixture(resistance=10):WiringSpecInput{return{title:'A4988 synthetic fixed winding fixture',boards:[source('logic',3.3),source('motor',12),source('step',0),{id:'d',template:'pololu/a4988-carrier-1182',props:{currentData:'configured'}},{id:'a',kind:'resistor',props:{resistanceOhms:resistance}},{id:'b',kind:'resistor',props:{resistanceOhms:resistance}}],wires:[w('logic.VCC','d.VDD'),w('logic.GND','d.GND'),w('motor.VCC','d.VMOT'),w('motor.GND','d.GND_M'),w('d.RST','d.SLP'),w('d.EN','d.GND'),w('d.DIR','d.VDD'),w('step.VCC','d.STEP'),w('step.GND','d.GND'),w('d.1A','a.A'),w('a.B','d.1B'),w('d.2A','b.A'),w('b.B','d.2B')]};}
describe('A4988 exact translator and averaged current-limited circuit',()=>{
 it('uses Table1 truth table and Table2 home/current symmetry',()=>{
  expect(a4988PhaseFractions(8)).toEqual([.7071,.7071]);expect(a4988PhaseFractions(24)).toEqual([-.7071,.7071]);expect(a4988PhaseFractions(16)).toEqual([0,1]);
  for(let n=0;n<64;n++){const[a,b]=a4988PhaseFractions(n);expect(a*a+b*b).toBeCloseTo(1,3);}
  expect([[false,false,false],[true,false,false],[false,true,false],[true,true,false],[true,true,true]].map(v=>a4988StepStride(v[0]!,v[1]!,v[2]!))).toEqual([16,8,4,2,1]);expect(a4988StepStride(false,false,true)).toBeNull();
 });
 it('limits each fullstep winding to70.71% of configuredItrip and charges actual motor-supply power',()=>{
  const diagram=normalizeWiringSpec(fixture()),sim=simulateDiagram(diagram,input);
  expect(sim.converged,JSON.stringify(sim.alerts)).not.toBe(false);
  expect(sim.wireStates[diagram.wires[9]!.id]?.currentMa).toBeCloseTo(353.55,1);expect(sim.wireStates[diagram.wires[11]!.id]?.currentMa).toBeCloseTo(353.55,1);
  const motor=sim.sourcePower!.find(s=>s.boardId==='motor')!,a=(sim.boardStates.a!.voltageV??0),b=(sim.boardStates.b!.voltageV??0),coilMw=(a*a+b*b)/10*1000;
  expect(motor.currentMa).toBeLessThan(350);expect(motor.currentMa).toBeGreaterThan(200);
  expect(motor.currentMa).toBeCloseTo((2*.35355**2*(10+.64)/.9/12+.004)*1000,0);
  expect(motor.powerMw).toBeGreaterThan(coilMw);expect(sim.boardStates.d?.detail).toContain('HOLD/STEP');
 });
 it('uses voltage compliance instead of demanding impossible current through high-resistance windings',()=>{
  const sim=simulateDiagram(normalizeWiringSpec(fixture(100)),input);
  expect(sim.converged,JSON.stringify(sim.alerts)).not.toBe(false);
  expect(sim.boardStates.a?.currentMa).toBeGreaterThan(115);expect(sim.boardStates.a?.currentMa).toBeLessThan(121);
 });
 it('does not energize outputs with floatingRESET or absent motor supply',()=>{
  for(const missing of ['reset','motor']){const spec=fixture();spec.wires=spec.wires!.filter(w=>missing==='reset'?w.from!=='d.RST':w.from!=='motor.VCC');const sim=simulateDiagram(normalizeWiringSpec(spec),input);expect(sim.boardStates.a?.currentMa).toBe(0);expect(sim.boardStates.d?.detail).toContain('OUTPUTS OFF');}
 });
 it('observes real risingSTEP once per event and inserts the1ms wake boundary',()=>{
  const spec=fixture(),run=runPowerTimeline(spec,input,{durationSeconds:.01,stepSeconds:.01,events:[{timeSeconds:.002,componentProps:{step:{outputVoltageV:3.3}}},{timeSeconds:.004,componentProps:{step:{outputVoltageV:0}}},{timeSeconds:.006,componentProps:{step:{outputVoltageV:3.3}}}]});
  expect(run.samples.map(s=>s.timeSeconds)).toContain(.001);
  expect((run.samples[0]!.runtimeStates?.d as any).index).toBe(8);
  expect((run.samples.find(s=>s.timeSeconds===.002)?.runtimeStates?.d as any).index).toBe(24);
  expect((run.samples.find(s=>s.timeSeconds===.006)?.runtimeStates?.d as any).index).toBe(40);
  expect((run.samples.at(-1)!.runtimeStates?.d as any).fault).toBeNull();
 });
 it.each([[['MS1'],16],[['MS2'],12],[['MS1','MS2'],10],[['MS1','MS2','MS3'],9]]as const)('selects microstep resolution through actualwired pins %s',(pins,expected)=>{
  const spec=fixture();for(const pin of pins)spec.wires!.push(w(`d.${pin}`,'d.VDD'));
  const run=runPowerTimeline(spec,input,{durationSeconds:.003,stepSeconds:.003,events:[{timeSeconds:.002,componentProps:{step:{outputVoltageV:3.3}}}]});
  expect((run.samples.at(-1)!.runtimeStates?.d as any).index).toBe(expected);
 });
 it('continues translator sequencing with outputENABLE high',()=>{
  const spec=fixture();spec.wires=spec.wires!.filter(w=>w.from!=='d.EN');spec.wires.push(w('d.EN','d.VDD'));
  const run=runPowerTimeline(spec,input,{durationSeconds:.003,stepSeconds:.003,events:[{timeSeconds:.002,componentProps:{step:{outputVoltageV:3.3}}}]});
  expect((run.samples.at(-1)!.runtimeStates?.d as any).index).toBe(24);
  const sim=simulateDiagram(normalizeWiringSpec(spec),input);expect(sim.boardStates.a?.currentMa).toBe(0);
 });
 it('reverses direction, resets home during sleep and waits again after waking',()=>{
  const spec=fixture();spec.boards.push(source('dir',0),source('sleep',3.3));spec.wires=spec.wires!.filter(w=>w.from!=='d.DIR');spec.wires.push(w('dir.VCC','d.DIR'),w('dir.GND','d.GND'),w('sleep.VCC','d.SLP'),w('sleep.GND','d.GND'));
  const run=runPowerTimeline(spec,input,{durationSeconds:.01,stepSeconds:.01,events:[{timeSeconds:.002,componentProps:{step:{outputVoltageV:3.3}}},{timeSeconds:.003,componentProps:{step:{outputVoltageV:0}}},{timeSeconds:.004,componentProps:{sleep:{outputVoltageV:0}}},{timeSeconds:.006,componentProps:{sleep:{outputVoltageV:3.3}}},{timeSeconds:.008,componentProps:{step:{outputVoltageV:3.3}}}]});
  expect((run.samples.find(s=>s.timeSeconds===.002)?.runtimeStates?.d as any).index).toBe(56);
  expect((run.samples.find(s=>s.timeSeconds===.004)?.runtimeStates?.d as any).index).toBe(8);
  expect(run.samples.map(s=>s.timeSeconds)).toContain(.007);
  expect((run.samples.at(-1)!.runtimeStates?.d as any).index).toBe(56);
 });
 it('diagnoses an illegal shortSTEP pulse and stops unsupported sequence prediction',()=>{
  const run=runPowerTimeline(fixture(),input,{durationSeconds:.003,stepSeconds:.003,events:[{timeSeconds:.002,componentProps:{step:{outputVoltageV:3.3}}},{timeSeconds:.0020001,componentProps:{step:{outputVoltageV:0}}}]});
  expect((run.samples.at(-1)!.runtimeStates?.d as any).fault).toContain('1µs');expect(run.complete).toBe(false);
 });
 it('solves openwindings without injecting unbounded current or inventing delivered power',()=>{
  const spec=fixture();spec.wires=spec.wires!.filter(w=>w.from!=='a.B');const sim=simulateDiagram(normalizeWiringSpec(spec),input);
  expect(sim.converged,JSON.stringify(sim.alerts)).not.toBe(false);expect(sim.boardStates.a?.currentMa).toBe(0);expect(sim.sourcePower!.find(s=>s.boardId==='motor')!.currentMa).toBeLessThan(150);
 });
 it('rejects invalidparameters and honors explicit thermal shutdown rather than claiming a measured temperature',()=>{
  const hot=fixture();hot.boards[3]!.props={currentData:'configured',junctionTemperatureC:170};const sim=simulateDiagram(normalizeWiringSpec(hot),input);expect(sim.boardStates.a?.currentMa).toBe(0);expect(sim.alerts.some(a=>a.message.includes('shutdown'))).toBe(true);
  const invalid:Record<string,number>[]=[{senseResistanceOhms:0},{conversionEfficiency:2},{vrefFraction:NaN}];
  for(const props of invalid){const spec=fixture();spec.boards[3]!.props=props;expect(()=>simulateDiagram(normalizeWiringSpec(spec),input)).toThrow();}
 });
 it('supplies explicit constantcurrent profile loads from VMOT through conditional winding outputs',()=>{
  const spec=fixture();for(const id of ['a','b'])spec.boards[spec.boards.findIndex(b=>b.id===id)]={id,kind:'module',pins:{left:[{id:'VCC',role:'power_vcc'},{id:'GND',role:'gnd'}]},powerProfile:{version:1,kind:'load',selectedMode:'active',modes:[{id:'active',loads:[{id:'load',pinId:'VCC',returnPinId:'GND',nominalVoltageV:12,minVoltageV:1,maxVoltageV:35,model:{type:'constant-current',typicalMa:100,peakMa:100}}]}]}};
  spec.wires=spec.wires!.map(w=>({...w,from:w.from.replace(/^([ab])\.B$/,'$1.GND'),to:w.to.replace(/^([ab])\.A$/,'$1.VCC')}));
  const sim=simulateDiagram(normalizeWiringSpec(spec),input);
  expect(sim.converged,JSON.stringify(sim.alerts)).not.toBe(false);expect(sim.boardStates.a?.currentMa).toBeCloseTo(100,3);expect(sim.boardStates.b?.currentMa).toBeCloseTo(100,3);
  expect(sim.sourcePower?.some(s=>s.boardId==='d')).toBe(false);
  const motor=sim.sourcePower!.find(s=>s.boardId==='motor')!;expect(motor.currentMa).toBeGreaterThan(200);expect(motor.currentMa).toBeLessThan(300);
  for(const off of ['enabled-high','enabled-floating','motor-disconnected']){
   const stopped=structuredClone(spec);stopped.wires=stopped.wires!.filter(w=>off==='motor-disconnected'?w.from!=='motor.VCC':w.from!=='d.EN');if(off==='enabled-high')stopped.wires.push(w('d.EN','d.VDD'));
   const disabled=simulateDiagram(normalizeWiringSpec(stopped),input);expect(disabled.converged,off).not.toBe(false);expect(disabled.boardStates.a?.currentMa??0,off).toBe(0);expect(disabled.boardStates.b?.currentMa??0,off).toBe(0);
   expect(disabled.sourcePower?.find(s=>s.boardId==='motor')?.currentMa??0,off).toBeLessThan(5);
  }
 });
});
