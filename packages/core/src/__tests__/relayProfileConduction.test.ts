import {describe,it,expect} from 'vitest';
import {normalizeWiringSpec,simulateDiagram,runPowerTimeline,DEFAULT_SIMULATION_INPUT,type WiringSpecInput} from '../index.js';
const input={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
const source=(id:string,volts:number):WiringSpecInput['boards'][number]=>({id,kind:'psu',props:{outputVoltageV:volts,internalResistanceOhms:.001,maxCurrentA:1},pins:{right:[{id:'VCC',role:'power_vcc',voltage:`${volts}V`},{id:'GND',role:'gnd'}]}});
const w=(from:string,to:string)=>({from,to,electrical:{resistanceOhms:.001}});
type Family='bare'|'module';
function fixture(family:Family,contact:'NO'|'NC',energized:boolean):WiringSpecInput {
 const bare=family==='bare';
 return{title:'Isolated relay-switched profile return',boards:[source('rail',5),source('coil',bare?(energized?5:0):5),...(!bare?[source('control',energized?5:0)]:[]),{id:'d',template:bare?'omron/g5le-1-dc5-spdt':'songle/relay-1ch-5v'},
  {id:'load',kind:'module',pins:{left:[{id:'VCC',role:'power_vcc'},{id:'GND',role:'gnd'}]},powerProfile:{version:1,kind:'load',selectedMode:'active',modes:[{id:'active',loads:[{id:'own',pinId:'VCC',returnPinId:'GND',nominalVoltageV:5,minVoltageV:1,maxVoltageV:6,model:{type:'constant-current',typicalMa:100,peakMa:100}}]}]}},
 ],wires:[w('rail.VCC','load.VCC'),w('load.GND','d.COM'),w(`d.${contact}`,'rail.GND'),...(bare?[w('coil.VCC','d.COIL2'),w('coil.GND','d.COIL5')]:[w('coil.VCC','d.VCC'),w('coil.GND','d.GND'),w('control.VCC','d.IN'),w('control.GND','d.GND')])]};
}
describe.each(['bare','module']as const)('%s relay live conductive profile-load path',family=>{
 it.each([false,true].flatMap(energized=>(['NO','NC']as const).map(contact=>({energized,contact}))))('feeds5V → profileload → COM/$contact → return only in state $energized',({energized,contact})=>{
  const sim=simulateDiagram(normalizeWiringSpec(fixture(family,contact,energized)),input),closed=contact===(energized?'NO':'NC');
  expect(sim.converged,JSON.stringify(sim.alerts)).not.toBe(false);
  expect(sim.boardStates.load?.currentMa??0).toBeCloseTo(closed?100:0,4);
  expect(sim.sourcePower?.find(s=>s.boardId==='rail')?.currentMa??0).toBeCloseTo(closed?100:0,3);
  expect(sim.sourcePower?.some(s=>s.boardId==='d')).toBe(false);
  if(closed)expect(sim.pinVoltages['load.VCC']!-sim.pinVoltages['load.GND']!).toBeCloseTo(4.9896,3);
 });
 it.each(['NO','NC']as const)('respects10ms pickup/5ms release boundaries for profileload through%s',contact=>{
  const spec=fixture(family,contact,true),target=family==='bare'?'coil':'control',result=runPowerTimeline(spec,input,{durationSeconds:.03,stepSeconds:.03,events:[{timeSeconds:.02,componentProps:{[target]:{outputVoltageV:0}}}]});
  expect(result.samples.map(s=>Number(s.timeSeconds.toFixed(6)))).toEqual([0,.01,.02,.025,.03]);
  expect(result.samples.map(s=>(s.runtimeStates!.d as{on:boolean}).on)).toEqual([false,true,true,false,false]);
  expect(result.samples.every(s=>s.valid),JSON.stringify(result.issues)).toBe(true);
  const baseline=family==='bare'?25/63.003*.02:25/70.003*.02+25/2500.003*.01,contactJ=.49999*.015;
  expect(result.energyWh/((baseline+contactJ)/3600)).toBeCloseTo(1,3);
  expect(result.samples[1]!.inputPowerMw-result.samples[0]!.inputPowerMw).toBeCloseTo(contact==='NO'?499.99:-499.99,0);
 });
});
it.each([false,true])('uses explicit initial bare-relay hysteresis branch at1V coil (on=%s) in stamps and availability',initial=>{
 const spec=fixture('bare','NO',false);spec.boards[1]!.props={outputVoltageV:1,internalResistanceOhms:.001};spec.boards.find(b=>b.id==='d')!.props={initialEnergized:initial};
 const sim=simulateDiagram(normalizeWiringSpec(spec),input);
 expect(sim.converged).not.toBe(false);expect(sim.boardStates.load?.currentMa??0).toBeCloseTo(initial?100:0,4);
});
it('retains strict threshold validation while sharing hysteresis between stamps and availability',()=>{
 const spec=fixture('bare','NO',true);spec.boards.find(b=>b.id==='d')!.props={initialEnergized:true,pickupVoltageV:-1};
 expect(()=>simulateDiagram(normalizeWiringSpec(spec),input)).toThrow(/pickupVoltageV/);
});
