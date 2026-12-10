import {describe,it,expect} from 'vitest';
import {normalizeWiringSpec,runPowerTimeline,simulateDiagram,DEFAULT_SIMULATION_INPUT,boardToLibrarySpec,type WiringSpecInput} from '../index.js';
import {bareRelayModel,pirMotionModel} from '../parts/boards/deviceSoftwareModels.js';
import type {PartRuntimeContext} from '../parts/types.js';
const source=(id:string,v:number):WiringSpecInput['boards'][number]=>({id,kind:'psu',props:{outputVoltageV:v,maxCurrentA:10,internalResistanceOhms:.001},pins:{right:[{id:'V',role:'power_vcc',voltage:`${v}V`},{id:'G',role:'gnd'}]}});
const wire=(id:string,from:string,to:string)=>({id,from,to,electrical:{resistanceOhms:.001}});
const solve=(spec:Omit<WiringSpecInput,'title'>)=>{const d=normalizeWiringSpec({title:'Independent device model reference',...spec});return{d,s:simulateDiagram(d,{...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true})};};
describe('Remaining configured device software models',()=>{
 it.each([0,3.3,5])('ULN2003 sinks load from its external supply at input %s V and charges input drive',input=>{
  const {s}=solve({boards:[source('p',12),source('logic',input),{id:'d',template:'ti/uln2003an-pdip16'},{id:'r',kind:'resistor',props:{resistanceOhms:100}}],wires:[wire('load','p.V','r.A'),wire('out','r.B','d.OUT1'),wire('g','d.GND','p.G'),wire('drive','logic.V','d.IN1'),wire('lg','logic.G','d.GND'),wire('clamp','p.V','d.COM')]});
  expect(s.converged).toBe(true);expect(s.shortCircuit).toBe(false);
  const expected=input===0?0:(12-.8)/101.003*1000;
  expect(s.wireStates.load!.currentMa).toBeCloseTo(expected,1);
  if(input>0)expect(s.wireStates.drive!.currentMa).toBeCloseTo((input-1.3)/2700*1000,2);
 });
 it('ULN2003 leaves each collector independent and directs clamp current into COM',()=>{
  const {s}=solve({boards:[source('p',8),source('com',5),{id:'d',template:'ti/uln2003an-pdip16'},{id:'r',kind:'resistor',props:{resistanceOhms:100}}],wires:[wire('load','p.V','r.A'),wire('out','r.B','d.OUT1'),wire('clamp','com.V','d.COM'),wire('g','p.G','d.GND'),wire('cg','com.G','d.GND')]});
  expect(s.converged).toBe(true);expect(s.wireStates.load!.currentMa).toBeCloseTo((8-5-1)/102.005*1000,1);expect(Math.abs(s.pinVoltages['d.OUT2']??0)).toBeLessThan(.01);
 });
 it.each([0,1.5,4,5])('MOSFET gate transfer at %s V retains threshold/overdrive distinction and upstream current',gate=>{
  const {s}=solve({boards:[source('p',12),source('gate',gate),{id:'d',template:'infineon/irlz44npbf-to220'},{id:'r',kind:'resistor',props:{resistanceOhms:100}}],wires:[wire('load','p.V','r.A'),wire('drain','r.B','d.D'),wire('return','d.S','p.G'),wire('gate','gate.V','d.G'),wire('gg','gate.G','d.S')]});
  expect(s.converged).toBe(true);expect(s.shortCircuit).toBe(false);
  if(gate<2)expect(s.wireStates.load!.currentMa).toBeLessThan(.001);else{expect(s.wireStates.load!.currentMa).toBeGreaterThan(119);expect(s.wireStates.gate!.currentMa).toBeLessThan(.001);}
 });
 it('MOSFET body diode conducts from source to drain with gate low',()=>{
  const {s}=solve({boards:[source('p',5),{id:'d',template:'infineon/irlz44npbf-to220'},{id:'r',kind:'resistor',props:{resistanceOhms:100}}],wires:[wire('load','p.V','r.A'),wire('s','r.B','d.S'),wire('d','d.D','p.G'),wire('gate','d.G','d.S')]});
  expect(s.converged).toBe(true);expect(s.wireStates.load!.currentMa).toBeCloseTo((5-.8)/100.024*1000,1);
 });
 it.each([{template:'vishay/bzx55c5v1-tap-do35',offset:4.925,r:35,v:12,load:1000},{template:'vishay/smbj5v0a-e3-52-smb',offset:7.07-.01*(9.2-7.07)/(65.2-.01),r:(9.2-7.07)/(65.2-.01),v:12,load:100}])('models reverse avalanche of $template with current limiting',({template,offset,r,v,load})=>{
  const {s}=solve({boards:[source('p',v),{id:'d',template},{id:'r',kind:'resistor',props:{resistanceOhms:load}}],wires:[wire('load','p.V','r.A'),wire('k','r.B','d.K'),wire('a','d.A','p.G')]});
  const expected=(v-offset)/(load+r+.003)*1000;expect(s.converged).toBe(true);expect(s.wireStates.load!.currentMa).toBeCloseTo(expected,2);expect(s.boardStates.d!.detail).toContain('AVALANCHE');
 });
 it('TVS stand-off5V is not a5V clamping source',()=>{
  const {s}=solve({boards:[source('p',5),{id:'d',template:'vishay/smbj5v0a-e3-52-smb'}],wires:[wire('k','p.V','d.K'),wire('a','d.A','p.G')]});expect(s.converged).toBe(true);expect(s.totalCurrentMa).toBeLessThan(.001);expect(s.boardStates.d!.detail).toBe('STAND-OFF');
 });
 it.each([false,true])('bare relay coil is floating and contacts remain isolated, energized=%s',energized=>{
  const {d,s}=solve({boards:[source('coil',energized?5:0),source('contacts',12),{id:'d',template:'omron/g5le-1-dc5-spdt'},{id:'r',kind:'resistor',props:{resistanceOhms:100}}],wires:[wire('coil','coil.V','d.COIL2'),wire('cr','d.COIL5','coil.G'),wire('com','contacts.V','d.COM'),wire('no',`d.${energized?'NO':'NC'}`,'r.A'),wire('r','r.B','contacts.G')]});
  expect(s.converged).toBe(true);expect(s.wireStates.coil!.currentMa).toBeCloseTo(energized?5/63.003*1000:0,1);expect(s.wireStates.com!.currentMa).toBeCloseTo(12/100.104*1000,1);
  expect(s.pinIslandIds['d.COIL5']).not.toBe(s.pinIslandIds['d.COM']);expect(s.boardStates.d!.active).toBe(energized);
  const restored=normalizeWiringSpec({title:'Reload',boards:[{id:'d',...boardToLibrarySpec(d.boardMap.get('d')!)}]});expect(restored.boards[0]!.pins.map(p=>p.id)).toEqual(d.boardMap.get('d')!.pins.map(p=>p.id));
 });
 it.each([0,.25,1])('opto CTR=%s scales isolated collector current with finite compliance',ctr=>{
  const {s}=solve({boards:[source('led',5),source('out',12),{id:'d',template:'vishay/4n35-dip6',props:{currentTransferRatio:ctr}},{id:'inputR',kind:'resistor',props:{resistanceOhms:370}},{id:'load',kind:'resistor',props:{resistanceOhms:100}}],wires:[wire('led','led.V','inputR.A'),wire('a','inputR.B','d.A'),wire('k','d.K','led.G'),wire('output','out.V','load.A'),wire('c','load.B','d.C'),wire('e','d.E','out.G')]});
  expect(s.converged).toBe(true);expect(s.pinIslandIds['d.K']).not.toBe(s.pinIslandIds['d.E']);
  expect(s.wireStates.led!.currentMa).toBeCloseTo(10,2);expect(s.wireStates.output!.currentMa).toBeCloseTo(10*ctr,1);
 });
 it('opto collector saturates at available load current and explicit base shunt inhibits it',()=>{
  const make=(shunt:boolean)=>solve({boards:[source('led',5),source('out',5),{id:'d',template:'vishay/4n35-dip6'},{id:'inputR',kind:'resistor',props:{resistanceOhms:370}},{id:'load',kind:'resistor',props:{resistanceOhms:10000}}],wires:[wire('led','led.V','inputR.A'),wire('a','inputR.B','d.A'),wire('k','d.K','led.G'),wire('output','out.V','load.A'),wire('c','load.B','d.C'),wire('e','d.E','out.G'),...(shunt?[wire('shunt','d.B','d.E')]:[])]}).s;
  const on=make(false),off=make(true);expect(on.converged).toBe(true);expect(off.converged).toBe(true);expect(on.wireStates.output!.currentMa).toBeGreaterThan(.47);expect(off.wireStates.output!.currentMa).toBeLessThan(.001);
 });
 it('USB cable starts disconnected and never injects a hidden host supply',()=>{
  const {s}=solve({boards:[{id:'d',template:'adafruit/usb-ttl-serial-cable-954'},{id:'r',kind:'resistor',props:{resistanceOhms:100}}],wires:[wire('red','d.USB_5V_OUT','r.A'),wire('g','r.B','d.GND')]});expect(s.sourcePower??[]).toHaveLength(0);expect(s.boardStates.d!.active).toBe(false);
 });
 it.each(['unknown','configured'])('USB explicit host charges red-lead and UART TX loading, current data=%s',currentData=>{
  const {s}=solve({boards:[{id:'d',template:'adafruit/usb-ttl-serial-cable-954',props:{hostConnected:true,currentData,bridgeCurrentMa:10}},{id:'red',kind:'resistor',props:{resistanceOhms:100}},{id:'tx',kind:'resistor',props:{resistanceOhms:330}}],wires:[wire('red','d.USB_5V_OUT','red.A'),wire('red-g','red.B','d.GND'),wire('tx','d.TX','tx.A'),wire('tx-g','tx.B','d.GND')]});
  expect(s.converged).toBe(true);expect(s.sourcePower).toHaveLength(1);expect(s.wireStates.tx!.currentMa).toBeCloseTo(3.3/430.002*1000,2);
  const own=currentData==='configured'?10:0;expect(s.sourcePower![0]!.currentMa).toBeCloseTo(s.wireStates.red!.currentMa+s.wireStates.tx!.currentMa+own,1);
  expect(s.alerts.some(a=>a.code==='profile-unknown'&&a.boardId==='d')).toBe(currentData==='unknown');
 });
 it('USB explicit physical input powers the red wire without a host fixture',()=>{
  const {s}=solve({boards:[source('p',5),{id:'d',template:'adafruit/usb-ttl-serial-cable-954',props:{currentData:'configured',bridgeCurrentMa:10}},{id:'r',kind:'resistor',props:{resistanceOhms:100}}],wires:[wire('host','p.V','d.USB'),wire('g','d.GND','p.G'),wire('red','d.USB_5V_OUT','r.A'),wire('rg','r.B','d.GND')]});expect(s.converged).toBe(true);expect(s.sourcePower).toHaveLength(1);expect(s.sourcePower![0]!.boardId).toBe('p');expect(s.wireStates.host!.currentMa).toBeCloseTo(s.wireStates.red!.currentMa+10,1);expect(s.wireStates.red!.currentMa).toBeGreaterThan(49);
 });
 it.each([false,true])('PIR output stimulus=%s charges driven load to its real supply',motionDetected=>{
  const {s}=solve({boards:[source('p',5),{id:'d',template:'adafruit/pir-motion-sensor-189',props:{currentData:'configured',idleCurrentMa:.05,motionDetected}},{id:'r',kind:'resistor',props:{resistanceOhms:10000}}],wires:[wire('feed','p.V','d.VCC'),wire('g','p.G','d.GND'),wire('out','d.OUT','r.A'),wire('rg','r.B','d.GND')]});expect(s.converged).toBe(true);expect(s.wireStates.feed!.currentMa).toBeCloseTo(s.wireStates.out!.currentMa+.05,2);expect(s.boardStates.d!.detail).toContain(motionDetected?'HIGH':'LOW');
 });
 it('PIR warm-up, hold, blocking and non-retrigger states use deterministic time boundaries',()=>{
  const board=normalizeWiringSpec({title:'PIR runtime',boards:[{id:'d',template:'adafruit/pir-motion-sensor-189',props:{warmupSeconds:1,holdSeconds:2,blockSeconds:1,triggerMode:'retrigger',motionDetected:true}}]}).boards[0]!;
  const runtime=pirMotionModel.runtime!;let state=runtime.initialState(board);
  const context=(time:number,dt=0):PartRuntimeContext=>({board,input:{...DEFAULT_SIMULATION_INPUT,powered:true},state,elapsedSeconds:dt,timeSeconds:time,voltage:id=>id==='VCC'?5:0,terminalConnected:()=>true,boardState:undefined,sourceCurrentMa:()=>0});
  state=runtime.advance(context(0));expect((state as{on:boolean}).on).toBe(false);expect(runtime.nextEventSeconds!(context(0))).toBe(1);
  state=runtime.advance(context(1,1));expect((state as{on:boolean}).on).toBe(true);
  board.props={...board.props,motionDetected:false};state=runtime.advance(context(2));expect(runtime.nextEventSeconds!(context(2))).toBe(2);
  state=runtime.advance(context(4,2));expect((state as{on:boolean}).on).toBe(false);
  board.props={...board.props,motionDetected:true};state=runtime.advance(context(4.5,.5));expect((state as{on:boolean}).on).toBe(false);
  state=runtime.advance(context(5,.5));expect((state as{on:boolean}).on).toBe(true);
 });
 it('bare relay schedules pickup and release without joining the coil/contact domains',()=>{
  const board=normalizeWiringSpec({title:'Relay runtime',boards:[{id:'d',template:'omron/g5le-1-dc5-spdt'}]}).boards[0]!;const runtime=bareRelayModel.runtime!;let state=runtime.initialState(board),voltage=5;
  const context=(time:number,dt=0):PartRuntimeContext=>({board,input:{...DEFAULT_SIMULATION_INPUT,powered:true},state,elapsedSeconds:dt,timeSeconds:time,voltage:id=>id==='COIL2'?voltage:0,terminalConnected:()=>true,boardState:undefined,sourceCurrentMa:()=>0});
  state=runtime.advance(context(0));expect(runtime.nextEventSeconds!(context(0))).toBeCloseTo(.01,9);
  state=runtime.advance(context(.009,.009));expect((state as{on:boolean}).on).toBe(false);state=runtime.advance(context(.01,.001));expect((state as{on:boolean}).on).toBe(true);
  voltage=0;state=runtime.advance(context(.02));expect(runtime.nextEventSeconds!(context(.02))).toBeCloseTo(.005,9);state=runtime.advance(context(.025,.005));expect((state as{on:boolean}).on).toBe(false);
 });
});

describe('Device timeline integration and bridge enable boundaries',()=>{
 const input={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
 it('PIR warm-up and falling-motion hold split a coarse timeline and conserve source energy',()=>{
  const result=runPowerTimeline({title:'PIR energy reference',boards:[source('p',5),{id:'d',template:'adafruit/pir-motion-sensor-189',props:{currentData:'configured',idleCurrentMa:.05,motionDetected:true,warmupSeconds:1,holdSeconds:2,blockSeconds:1}},{id:'r',kind:'resistor',props:{resistanceOhms:10000}}],wires:[wire('feed','p.V','d.VCC'),wire('g','p.G','d.GND'),wire('out','d.OUT','r.A'),wire('rg','r.B','d.GND')]},input,{durationSeconds:5,stepSeconds:5,events:[{timeSeconds:2,componentProps:{d:{motionDetected:false}}}]});
  expect(result.samples.map(s=>s.timeSeconds)).toEqual([0,1,2,4,5]);
  expect(result.samples.map(s=>(s.runtimeStates!.d as{on:boolean}).on)).toEqual([false,true,true,false,false]);
  const expectedWh=(5*.00005*5+5*(3.3/10100.002)*3)/3600;
  expect(result.energyWh/expectedWh).toBeCloseTo(1,2);expect(result.samples.every(s=>s.valid)).toBe(true);
 });
 it('bare coil/contact timing splits intervals without moving isolated contact energy to the coil source',()=>{
  const result=runPowerTimeline({title:'Isolated relay timeline',boards:[source('coil',5),source('contacts',12),{id:'switch',kind:'switch'},{id:'d',template:'omron/g5le-1-dc5-spdt'},{id:'r',kind:'resistor',props:{resistanceOhms:100}}],wires:[wire('sw','coil.V','switch.A'),wire('coil','switch.B','d.COIL2'),wire('cr','d.COIL5','coil.G'),wire('com','contacts.V','d.COM'),wire('no','d.NO','r.A'),wire('r','r.B','contacts.G')]},{...input,switchClosed:{switch:true}},{durationSeconds:.03,stepSeconds:.03,events:[{timeSeconds:.02,switchClosed:{switch:false}}]});
  expect(result.samples.map(s=>Number(s.timeSeconds.toFixed(6)))).toEqual([0,.01,.02,.025,.03]);
  expect(result.samples.map(s=>(s.runtimeStates!.d as{on:boolean}).on)).toEqual([false,true,true,false,false]);
  const expectedWh=((25/63.003)*.02+(144/100.104)*.015)/3600;
  expect(result.energyWh/expectedWh).toBeCloseTo(1,2);expect(result.samples.every(s=>s.valid)).toBe(true);
 });
 it.each(['high','low'])('generic relay %s trigger charges actual coil current and delays contact transfer',polarity=>{
  const on=polarity==='high'?5:0;
  const result=runPowerTimeline({title:'Generic relay timing',boards:[source('p',5),source('signal',on),{id:'d',template:'songle/relay-1ch-5v',props:{triggerPolarity:polarity}}],wires:[wire('v','p.V','d.VCC'),wire('g','p.G','d.GND'),wire('signal','signal.V','d.IN'),wire('sg','signal.G','d.GND')]},input,{durationSeconds:.02,stepSeconds:.02});
  expect(result.samples.map(s=>Number(s.timeSeconds.toFixed(6)))).toEqual([0,.01,.02]);expect((result.samples[0]!.runtimeStates!.d as{on:boolean}).on).toBe(false);expect((result.samples[1]!.runtimeStates!.d as{on:boolean}).on).toBe(true);
  expect(result.energyWh/((25/70.003)*.02/3600)).toBeCloseTo(1,2);
 });
 it.each([0,1.5,1.9,2.4,3.3,5])('L298 wired enable at %s V overrides the default jumper and controls each physical channel',enable=>{
  const {s}=solve({boards:[source('p',12),source('logic',5),source('enable',enable),{id:'d',template:'st/l298n-motor-driver'},{id:'r',kind:'resistor',props:{resistanceOhms:100}}],wires:[wire('v','p.V','d.12V'),wire('g','p.G','d.GND'),wire('signal','logic.V','d.IN1'),wire('low','d.IN2','d.GND'),wire('lg','logic.G','d.GND'),wire('en','enable.V','d.ENA'),wire('eg','enable.G','d.GND'),wire('load','d.OUT1','r.A'),wire('lr','r.B','d.OUT2')]});
  expect(s.converged).toBe(true);expect(s.shortCircuit).toBe(false);
  if(enable<2.3){expect(s.wireStates.load!.currentMa).toBeLessThan(.001);expect(s.wireStates.v!.currentMa).toBeCloseTo(36,1);}else{expect(s.wireStates.load!.currentMa).toBeGreaterThan(100);expect(s.wireStates.v!.currentMa).toBeCloseTo(36+s.wireStates.load!.currentMa,1);}
 });
 it.each([false,'false'])('L298 explicitly removed enable jumper=%s leaves an unwired bridge high impedance',jumper=>{
  const {s}=solve({boards:[source('p',12),source('logic',5),{id:'d',template:'st/l298n-motor-driver',props:{enaJumper:jumper}},{id:'r',kind:'resistor',props:{resistanceOhms:100}}],wires:[wire('v','p.V','d.12V'),wire('g','p.G','d.GND'),wire('signal','logic.V','d.IN1'),wire('low','d.IN2','d.GND'),wire('lg','logic.G','d.GND'),wire('load','d.OUT1','r.A'),wire('lr','r.B','d.OUT2')]});
  expect(s.converged).toBe(true);expect(s.wireStates.load!.currentMa).toBeLessThan(.001);
 });
 it.each([1,2])('L298 channel %s equal HIGH inputs brakes through high sides and charges an externally grounded load',channel=>{
  const a=channel===1?1:3,b=a+1;
  const {s}=solve({boards:[source('p',12),source('logic',5),{id:'d',template:'st/l298n-motor-driver'},{id:'r',kind:'resistor',props:{resistanceOhms:100}}],wires:[wire('v','p.V','d.12V'),wire('g','p.G','d.GND'),wire('a','logic.V',`d.IN${a}`),wire('b','logic.V',`d.IN${b}`),wire('lg','logic.G','d.GND'),wire('load',`d.OUT${a}`,'r.A'),wire('lr','r.B','d.GND')]});
  expect(s.converged).toBe(true);expect(s.wireStates.load!.currentMa).toBeGreaterThan(100);expect(s.wireStates.v!.currentMa).toBeCloseTo(36+s.wireStates.load!.currentMa,1);
 });
});

describe('Adversarial device numerical boundaries',()=>{
 it.each([.01,.05,.1])('MOSFET saturation current uses overdrive=%s V rather than rising linearly with drain voltage',overdrive=>{
  const run=(volts:number)=>solve({boards:[source('p',volts),source('gate',2+overdrive),{id:'d',template:'infineon/irlz44npbf-to220'},{id:'r',kind:'resistor',props:{resistanceOhms:10}}],wires:[wire('load','p.V','r.A'),wire('d','r.B','d.D'),wire('s','d.S','p.G'),wire('gate','gate.V','d.G'),wire('gg','gate.G','d.S')]}).s;
  const low=run(5),high=run(12),expected=100/7*overdrive*overdrive/2*1000;expect(low.converged).toBe(true);expect(high.converged).toBe(true);expect(low.wireStates.load!.currentMa).toBeCloseTo(expected,1);expect(high.wireStates.load!.currentMa).toBeCloseTo(expected,1);
 });
 it.each([1,100,10000])('opto collector transfer retains compliance and isolation at %s ohms',load=>{
  const {s}=solve({boards:[source('led',5),source('out',5),{id:'d',template:'vishay/4n35-dip6',props:{currentTransferRatio:.5}},{id:'inputR',kind:'resistor',props:{resistanceOhms:370}},{id:'load',kind:'resistor',props:{resistanceOhms:load}}],wires:[wire('led','led.V','inputR.A'),wire('a','inputR.B','d.A'),wire('k','d.K','led.G'),wire('load','out.V','load.A'),wire('c','load.B','d.C'),wire('e','d.E','out.G')]});
  expect(s.converged).toBe(true);expect(s.pinIslandIds['d.K']).not.toBe(s.pinIslandIds['d.E']);expect(s.wireStates.load!.currentMa).toBeCloseTo(Math.min(5,4.8/(load+10.003)*1000),1);
 });
 it.each([0,1.3,2.5,5])('ULN input=%s V respects input-gain-limited current under a strong collector load',input=>{
  const {s}=solve({boards:[source('p',5),source('logic',input),{id:'d',template:'ti/uln2003an-pdip16',props:{configuredGain:10}},{id:'r',kind:'resistor',props:{resistanceOhms:100}}],wires:[wire('load','p.V','r.A'),wire('d','r.B','d.OUT1'),wire('g','d.GND','p.G'),wire('signal','logic.V','d.IN1'),wire('sg','logic.G','d.GND'),wire('clamp','d.COM','p.V')]});
  expect(s.converged).toBe(true);expect(s.wireStates.load!.currentMa).toBeCloseTo(Math.max(0,(input-1.3)/2700*10*1000),1);
 });
 it.each([-1,0,'bad',true])('rejects invalid coil resistance=%s instead of disguising it as a valid default',coilResistanceOhms=>{
  expect(()=>solve({boards:[{id:'d',template:'omron/g5le-1-dc5-spdt',props:{coilResistanceOhms}}]})).toThrow(/parameter|numeric/);
 });
 it('rejects inconsistent avalanche intercepts and malformed saved mechanical/PIR states',()=>{
  expect(()=>solve({boards:[{id:'d',template:'vishay/bzx55c5v1-tap-do35',props:{testVoltageV:1,testCurrentMa:1000,dynamicResistanceOhms:35}}]})).toThrow(/intercept/);
  const board=normalizeWiringSpec({title:'Invalid state',boards:[{id:'d',template:'omron/g5le-1-dc5-spdt'}]}).boards[0]!;
  const ctx={board,input:DEFAULT_SIMULATION_INPUT,state:{on:true},elapsedSeconds:0,timeSeconds:0,voltage:()=>0,terminalConnected:()=>false,boardState:undefined,sourceCurrentMa:()=>0} satisfies PartRuntimeContext;
  expect(()=>bareRelayModel.runtime!.advance(ctx)).toThrow(/runtime state/);expect(()=>pirMotionModel.runtime!.advance(ctx)).toThrow(/runtime state/);
 });
});
