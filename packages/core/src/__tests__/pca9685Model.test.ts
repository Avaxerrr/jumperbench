import {describe,it,expect} from 'vitest';
import {DEFAULT_SIMULATION_INPUT,normalizeWiringSpec,simulateDiagram,runPowerTimeline,runPowerTimelineAsync,getPartCapabilities,boardToLibrarySpec,type WiringSpecInput} from '../index.js';
import {pca9685Channel} from '../parts/boards/pca9685.simulation.js';
const input={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
const bare='nxp/pca9685pw-tssop28',carrier='adafruit/pca9685-servo-driver-815-rev-c';
function fixture(template=bare,props:Record<string,number|string|boolean>={},oe:'low'|'high'|'floating'='low'):WiringSpecInput{
 const isCarrier=template===carrier,vcc=isCarrier?'VCC_JP3':'VDD',gnd=isCarrier?'GND_JP3':'VSS',out=isCarrier?'PWM0':'LED0',oePin=isCarrier?'OE_JP3':'OE';
 return {title:'Explicit PCA9685 DC/PWM circuit',boards:[{id:'s',kind:'psu',props:{outputVoltageV:5,maxCurrentA:2,internalResistanceOhms:.01}},{id:'p',template,props:{logicCurrentMa:0,...props}},{id:'r',kind:'resistor',props:{resistanceOhms:1000}}],wires:[{from:'s.V5',to:'p.'+vcc},{from:'s.GND',to:'p.'+gnd},{id:'load',from:'p.'+out,to:'r.A'},{from:'r.B',to:'p.'+gnd},...(oe==='floating'?[]:[{from:'p.'+oePin,to:'p.'+(oe==='low'?gnd:vcc)}])]};
}
const run=(spec:WiringSpecInput,extra={})=>simulateDiagram(normalizeWiringSpec(spec),{...input,...extra});
describe('PCA9685 connected output model',()=>{
 it.each([bare,carrier])('sources a DCfullHIGH load from real logicVCC only (%s)',template=>{
  const s=run(fixture(template,{channel0State:'full-on'})),pin=template===bare?'LED0':'PWM0';expect(s.converged).toBe(true);expect(s.sourcePower).toHaveLength(1);expect(s.sourcePower![0]!.boardId).toBe('s');expect(s.pinVoltages['p.'+pin]).toBeGreaterThan(template===bare?4.8:3.9);expect(s.sourcePower![0]!.currentMa).toBeGreaterThan(3.9);
 });
 it.each([0,.125,.5,.875,1])('uses explicit12bit duty formean voltage at %s duty',duty=>{
  const s=run(fixture(bare,{channel0Duty:duty}));expect(s.converged).toBe(true);expect(s.pinVoltages['p.LED0']).toBeCloseTo(duty*5*1000/1025.41,2);expect(s.sourcePower).toHaveLength(1);
  if(duty>0&&duty<1){expect(s.alerts.some(a=>/RMS heating/.test(a.message))).toBe(true);expect(s.boardStates.p!.powerLossMw).toBeUndefined();}
 });
 it('quantizes phase/duty, fullon/off andinversion independently',()=>{
  const board=normalizeWiringSpec(fixture(bare,{channel0Duty:.3333333,channel0Phase:.49999})).boards[1]!;expect(pca9685Channel(board,0)).toEqual({duty:1365/4096,phase:.5});
  const forced={...board,props:{channel0Duty:1,channel0State:'full-off',outputInverted:true}};expect(pca9685Channel(forced,0).duty).toBe(1);
 });
 it('OE HIGH appliesdeclared OUTNE states, includingopen-drainHiZ',()=>{
  for(const disabledOutput of ['low','high','high-z']){const s=run(fixture(bare,{channel0Duty:1,disabledOutput},'high'));if(disabledOutput==='high')expect(s.pinVoltages['p.LED0']).toBeGreaterThan(4.8);else expect(s.pinVoltages['p.LED0']).toBeCloseTo(0,4);}
  const s=run(fixture(bare,{channel0Duty:0,outputDriver:'open-drain',disabledOutput:'high'},'high'));expect(s.wireStates.load!.currentMa).toBeLessThan(.001);
 });
 it('barefloatingOE never enables outputs; carrierphysical10kpulldown does',()=>{
  const b=run(fixture(bare,{channel0Duty:1},'floating'));expect(b.wireStates.load!.currentMa).toBeLessThan(.001);expect(b.alerts.some(a=>/OE is floating/.test(a.message))).toBe(true);
  const c=run(fixture(carrier,{channel0Duty:1},'floating'));expect(c.wireStates.load!.currentMa).toBeGreaterThan(3.9);
 });
 it('an open-drainoutput sinks an externalpullup but never sources a disconnectedload',()=>{
  for(const duty of [0,1]){const spec=fixture(bare,{channel0Duty:duty,outputDriver:'open-drain'});spec.wires!.push({from:'s.V5',to:'r.B'});spec.wires=spec.wires!.filter(w=>!(w.from==='r.B'&&w.to==='p.VSS'));const s=run(spec);expect(s.converged).toBe(true);expect(s.pinVoltages['p.LED0']).toBeLessThan(duty===0?.2:5.01);if(duty===0)expect(s.wireStates.load!.currentMa).toBeGreaterThan(4.8);else expect(s.wireStates.load!.currentMa).toBeLessThan(.001);}
 });
 it('requiresactualVCCclosedreturn andkeepsservoV+ separatefromlogic',()=>{
  const spec=fixture(carrier,{channel0Duty:1});spec.wires=spec.wires!.filter(w=>w.to!=='p.VCC_JP3');spec.wires!.push({from:'s.V5',to:'p.VPLUS0'});const s=run(spec);expect(s.wireStates.load!.currentMa).toBeLessThan(.001);expect(s.boardStates.p!.active).toBe(false);
 });
 it('cannotbootstrap its own VCC from a configuredHIGHoutput',()=>{
  const spec=fixture(bare,{channel0State:'full-on'});spec.boards=spec.boards!.filter(b=>b.id!=='s');spec.wires=spec.wires!.filter(w=>!w.from.startsWith('s.')&&!w.to.startsWith('s.'));spec.wires.push({from:'p.LED0',to:'p.VDD'});
  const s=run(spec);expect(s.converged).toBe(true);expect(s.sourcePower??[]).toHaveLength(0);expect(s.totalInputPowerMw??0).toBe(0);expect(s.wireStates.load!.currentMa).toBeLessThan(.001);
 });
 it('modelsrevCservoinputreverseprotection pathwithoutturningV+ intoVCC',()=>{
  const spec=fixture(carrier);spec.boards!.push({id:'servo',kind:'psu',props:{outputVoltageV:6,internalResistanceOhms:.01}},{id:'servo_load',kind:'resistor',props:{resistanceOhms:100}});spec.wires!.push({from:'servo.V5',to:'p.VIN_SERVO'},{from:'servo.GND',to:'p.GND_TERM'},{id:'servo_current',from:'p.VPLUS15',to:'servo_load.A'},{from:'servo_load.B',to:'p.GND15'});
  const s=run(spec);expect(s.converged).toBe(true);expect(s.pinVoltages['p.VPLUS15']).toBeGreaterThan(5.9);expect(s.pinVoltages['p.VCC_JP3']).toBeLessThan(5.01);expect(s.sourcePower).toHaveLength(2);expect(s.wireStates.servo_current!.currentMa).toBeGreaterThan(59);
 });
 it.each(['forward','backfeed','negative','below-gate'] as const)('carries servo profileloads onlythrough the actualQ1 conduction direction (%s)',direction=>{
  const reverse=direction==='negative',backfeed=direction==='backfeed'||direction==='below-gate',volts=direction==='below-gate'?.5:6;
  const spec:WiringSpecInput={title:'PCAcarrierQ1 profileload',boards:[{id:'s',kind:'psu',props:{outputVoltageV:volts,internalResistanceOhms:.01}},{id:'p',template:carrier,props:{assemblyOverheadMa:0}},{id:'load',kind:'module',pins:{left:[{id:'VIN',role:'power_vcc'},{id:'GND',role:'gnd'}]},powerProfile:{version:1,kind:'load',selectedMode:'on',modes:[{id:'on',loads:[{id:'load',pinId:'VIN',returnPinId:'GND',nominalVoltageV:6,minVoltageV:1,maxVoltageV:12,model:{type:'constant-current',typicalMa:1,peakMa:1}}]}]}}],wires:[
   {from:reverse?'s.GND':'s.V5',to:backfeed?'p.VPLUS0':'p.VIN_SERVO'},
   {from:reverse?'s.V5':'s.GND',to:'p.GND_TERM'},
   {id:'servo_load',from:backfeed?'p.VIN_SERVO':'p.VPLUS15',to:'load.VIN'},{from:'load.GND',to:'p.GND15'},
  ]};
  const s=run(spec),conducting=direction==='forward'||direction==='backfeed';expect(s.converged).toBe(true);expect(s.sourcePower).toHaveLength(1);expect(s.sourcePower![0]!.currentMa).toBeCloseTo(conducting?1:0,3);expect(s.wireStates.servo_load!.currentMa).toBeCloseTo(conducting?1:0,2);expect(s.boardStates.p!.active).toBe(false);
 });
 it.each<Record<string,number|string|boolean>>([{channel0Duty:1.1},{pwmFrequencyHz:1527},{outputResistanceOhms:0},{channel0Duty:'0.5'},{channel0State:'invalid'}])('strictly rejects invaliddevice settings',props=>{
  expect(()=>run(fixture(bare,props))).toThrow(/PCA9685/);
 });
 it('retainsallcanonicalpins androundtripssettings withouta competingprofile',()=>{
  const d=normalizeWiringSpec(fixture(carrier,{pwmModel:'timed',channel15Duty:.25})),board=d.boards[1]!;expect(board.pins).toHaveLength(62);expect(board.powerProfile).toBeUndefined();expect(getPartCapabilities(board).simulation).toBe('model');expect(boardToLibrarySpec(board).props?.channel15Duty).toBe(.25);
 });
 it.each(['high','low','disabled','open-drain'] as const)('makes a profileload available only behind an actual sourcingoutput (%s)',state=>{
  const spec=fixture(bare,{channel0Duty:state==='low'?0:1,...(state==='open-drain'?{outputDriver:'open-drain'}:{})},state==='disabled'?'high':'low');
  spec.boards![2]={id:'r',kind:'module',pins:{left:[{id:'A',role:'power_vcc'},{id:'B',role:'gnd'}]},powerProfile:{version:1,kind:'load',selectedMode:'active',modes:[{id:'active',loads:[{id:'load',pinId:'A',returnPinId:'B',nominalVoltageV:5,minVoltageV:1,maxVoltageV:5.5,model:{type:'constant-current',typicalMa:2,peakMa:2}}]}]}};
  const s=run(spec);expect(s.converged).toBe(true);expect(s.sourcePower).toHaveLength(1);if(state==='high')expect(s.sourcePower![0]!.currentMa).toBeGreaterThan(1.99);else expect(s.sourcePower![0]!.currentMa).toBeLessThan(.001);
 });
});
describe('timed quasi-static PWM pulses',()=>{
 it('insertsactualedgesandintegratesrealVCCsourceenergy independentlyofcoarseinterval',()=>{
  const spec=fixture(bare,{pwmModel:'timed',pwmFrequencyHz:50,channel0Duty:.25}),result=runPowerTimeline(spec,input,{durationSeconds:.04,stepSeconds:.04});
  expect(result.complete).toBe(true);for(const t of [.005,.02,.025,.04])expect(result.samples.some(s=>Math.abs(s.timeSeconds-t)<1e-9)).toBe(true);
  const i=5/1025.41,expected=i*i*1025.4*.01/3600;expect(result.energyWh).toBeCloseTo(expected,10);expect(result.samples.find(s=>Math.abs(s.timeSeconds-.005)<1e-9)!.inputPowerMw).toBeLessThan(.001);
 });
 it('supportsphaseandinversion withdeterministic replay',()=>{
  const spec=fixture(bare,{pwmModel:'timed',channel0Duty:.25,channel0Phase:.5,outputInverted:true});const options={durationSeconds:.04,stepSeconds:.04};const a=runPowerTimeline(spec,input,options),b=runPowerTimeline(spec,input,options);expect(a).toEqual(b);expect(a.samples.some(s=>Math.abs(s.timeSeconds-.01)<1e-9)).toBe(true);
 });
 it('honorsdutypropertyevents andclearsPWMafterpoweroff',()=>{
  const result=runPowerTimeline(fixture(bare,{pwmModel:'timed',channel0Duty:1}),input,{durationSeconds:.05,stepSeconds:.05,events:[{timeSeconds:.01,componentProps:{p:{channel0Duty:0}}},{timeSeconds:.02,powered:false}]});expect(result.samples[0]!.inputPowerMw).toBeGreaterThan(20);expect(result.samples.find(s=>s.timeSeconds===.01)!.inputPowerMw).toBeLessThan(.001);expect(result.samples.at(-1)!.inputPowerMw).toBe(0);
 });
 it('sleep draws declared standbycurrent, holds prior output and resumes its stopped PWM clock',()=>{
  const result=runPowerTimeline(fixture(bare,{pwmModel:'timed',channel0Duty:.5,logicCurrentMa:0}),input,{durationSeconds:.04,stepSeconds:.04,events:[
   {timeSeconds:.005,componentProps:{p:{oscillatorSleep:true}}},{timeSeconds:.025,componentProps:{p:{oscillatorSleep:false}}},
  ]});
  expect(result.complete).toBe(true);expect(result.samples.some(s=>Math.abs(s.timeSeconds-.03)<1e-9)).toBe(true);
  const middle=result.samples.find(s=>Math.abs(s.timeSeconds-.025)<1e-9)!;expect(middle.inputPowerMw).toBeGreaterThan(20);
  const sleeping=result.samples.find(s=>Math.abs(s.timeSeconds-.005)<1e-9)!.runtimeStates as Record<string,{clockSeconds:number;asleep:boolean;levels:number[]}>;expect(sleeping.p!.asleep).toBe(true);expect(sleeping.p!.levels[0]).toBe(1);expect(sleeping.p!.clockSeconds).toBeCloseTo(.005,8);
  const standby=run(fixture(bare,{oscillatorSleep:true}));expect(standby.boardStates.p!.currentMa).toBeCloseTo(.0022,9);expect(standby.sourcePower![0]!.currentMa).toBeCloseTo(.0022,4);
 });
 it('carrier residual overhead remains unknown until explicitly configured, includingzero',()=>{
  const unknown=run(fixture(carrier)),known=run(fixture(carrier,{assemblyOverheadMa:0}));
  expect(unknown.alerts.some(a=>/Residual carrier/.test(a.message))).toBe(true);expect(known.alerts.some(a=>/Residual carrier/.test(a.message))).toBe(false);
  expect(known.sourcePower![0]!.currentMa).toBeGreaterThan(6);
 });
 it('boundsdensePWMtimelinesandcancelsasync runs',async()=>{
  const spec=fixture(bare,{pwmModel:'timed',pwmFrequencyHz:1526,channel0Duty:.5});expect(()=>runPowerTimeline(spec,input,{durationSeconds:2,stepSeconds:2})).toThrow(/2000/);
  const signal={aborted:false};let count=0;await expect(runPowerTimelineAsync(spec,input,{durationSeconds:.1,stepSeconds:.1},{signal,onProgress:()=>{if(++count===3)signal.aborted=true;}})).rejects.toMatchObject({name:'AbortError'});expect(count).toBe(3);
 },15000);
});
