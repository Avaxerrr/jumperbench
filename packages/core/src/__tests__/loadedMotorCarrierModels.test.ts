import {describe,it,expect} from 'vitest';
import {normalizeWiringSpec,simulateDiagram,DEFAULT_SIMULATION_INPUT,runPowerTimeline,boardToLibrarySpec,getPartPowerSupport,type WiringSpecInput} from '../index.js';
const input={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
type Family='drv8833'|'tb6612';
const source=(id:string,v:number):WiringSpecInput['boards'][number]=>({id,kind:'psu',voltage:`${v}V`,props:{outputVoltageV:v,maxCurrentA:20,internalResistanceOhms:.001},pins:{right:[{id:'V',role:'power_vcc',voltage:`${v}V`},{id:'G',role:'gnd'}]}});
const wire=(id:string,from:string,to:string)=>({id,from,to,electrical:{resistanceOhms:.001}});
function fixture(family:Family,{channel='A',a=1,b=0,vm=5,resistance=100,pwm=true,sleep=false,props={}}:{channel?:'A'|'B';a?:number;b?:number;vm?:number;resistance?:number;pwm?:boolean;sleep?:boolean;props?:Record<string,string|number|boolean>}={}):WiringSpecInput{
 const drv=family==='drv8833',out1=drv?channel+'OUT1':channel+'1',out2=drv?channel+'OUT2':channel+'2';
 return{title:'Loaded exact H bridge',boards:[source('motor',vm),source('logic',3.3),{id:'d',template:drv?'pololu/drv8833-carrier-2130':'adafruit/tb6612-breakout-2448',props:{currentData:'configured',...props}},{id:'r',kind:'resistor',props:{resistanceOhms:resistance}}],wires:[wire('vm','motor.V',drv?'d.VIN':'d.VM'),wire('mg','motor.G','d.GND'),wire('lg','logic.G','d.GND'),...(drv?[]:[wire('vcc','logic.V','d.VCC'),wire('pwm',pwm?'logic.V':'d.GND','d.PWM'+channel)]),wire('a',a?'logic.V':'d.GND','d.'+channel+'IN1'),wire('b',b?'logic.V':'d.GND','d.'+channel+'IN2'),...(sleep?[wire('sleep','d.GND',drv?'d.SLP':'d.STBY')]:[]),wire('load','d.'+out1,'r.A'),wire('lr','r.B','d.'+out2)]};
}
const solve=(spec:WiringSpecInput)=>{const d=normalizeWiringSpec(spec);return{d,s:simulateDiagram(d,input)};};
describe.each(['drv8833','tb6612'] as const)('%s functional loaded carrier',family=>{
 const drv=family==='drv8833';
 it.each([5,9].flatMap(vm=>[10,100,1000].flatMap(resistance=>['A','B'].flatMap(channel=>[false,true].map(reverse=>({vm,resistance,channel:channel as'A'|'B',reverse}))))))('uses actual motor-supply current for $channel direction=$reverse at $vm V/$resistance ohms',({vm,resistance,channel,reverse})=>{
  const {d,s}=solve(fixture(family,{vm,resistance,channel,a:reverse?0:1,b:reverse?1:0}));expect(s.converged).toBe(true);expect(s.shortCircuit).toBe(false);
  const supply=(s.pinVoltages['d.'+(drv?'VMM':'VM')]??0)-(s.pinVoltages['d.GND']??0),expected=supply/(resistance+(drv?.36:.5)+.002)*1000;
  expect(s.wireStates.load!.currentMa).toBeCloseTo(expected,1);expect(s.boardStates.d!.detail).toContain(channel+(reverse?' REV':' FWD'));expect(s.pinVoltages['r.A']!-s.pinVoltages['r.B']!>0).toBe(!reverse);
  expect(s.wireStates.vm!.currentMa).toBeCloseTo(expected+(drv?1.7+supply/547000*1000:0),1);expect(getPartPowerSupport(d.boardMap.get('d')!).complete).toBe(true);
 });
 it.each([{a:0,b:0,mode:'OFF'},{a:1,b:1,mode:'BRAKE'}])('follows coast/brake truth table $a/$b without fictitious load current',({a,b,mode})=>{
  const {s}=solve(fixture(family,{a,b}));expect(s.converged).toBe(true);expect(s.wireStates.load!.currentMa).toBeLessThan(.001);expect(s.boardStates.d!.detail).toContain('A '+mode);
 });
 it('sleep/standby disables outputs while retaining input pull-up current and selected low-power draw',()=>{
  const {s}=solve(fixture(family,{sleep:true}));expect(s.converged).toBe(true);expect(s.wireStates.load!.currentMa).toBeLessThan(.001);expect(s.boardStates.d!.detail).toContain('SLEEP');expect(s.boardStates.d!.currentMa).toBeLessThan(.01);
 });
 it('keeps missing carrier overhead unknown while loaded functional outputs continue to work',()=>{
  const {d,s}=solve(fixture(family,{props:{currentData:'unknown'}}));expect(s.wireStates.load!.currentMa).toBeGreaterThan(45);expect(s.alerts.some(a=>a.code==='profile-unknown'&&a.boardId==='d')).toBe(true);expect(getPartPowerSupport(d.boardMap.get('d')!).complete).toBe(false);
 });
 it.each([.1,.25,.5,.75,1])('averaged equivalent duty=%s conserves delivered DC power plus transistor loss',duty=>{
  const {s}=solve(fixture(family,{props:{outputMode:'averaged',dutyA:duty}}));expect(s.converged).toBe(true);const vm=s.pinVoltages['d.'+(drv?'VMM':'VM')]!-s.pinVoltages['d.GND']!,i=s.wireStates.load!.currentMa/1000;
  expect(i).toBeCloseTo(duty*vm/(100+(drv?.36:.5)+.002),4);expect(s.wireStates.vm!.currentMa).toBeCloseTo(duty*i*1000+(drv?1.7+vm/547000*1000:0),1);
  const motorIn=vm*duty*i,load=i*i*100,bridge=i*i*(drv?.36:.5),wirePower=i*i*.002;expect(Math.abs(motorIn-load-bridge-wirePower)).toBeLessThan(.0001);
 });
 it('configured fault disables both channels and survives serialization as an explicit stimulus',()=>{
  const spec=fixture(family,{props:{faultMode:'thermal'}}),{d,s}=solve(spec);expect(s.wireStates.load!.currentMa).toBeLessThan(.001);expect(s.boardStates.d!.detail).toContain('CONFIGURED FAULT');const part=d.boardMap.get('d')!;expect(boardToLibrarySpec(part).props!.faultMode).toBe('thermal');
 });
 it('rejects invalid duty/resistance/fault inputs without publishing a clean operating point',()=>{
  const invalid:Record<string,string|number|boolean>[]=[{dutyA:-.01},{dutyA:1.01},{highSideResistanceOhms:0},{faultMode:'imaginary'}];for(const props of invalid)expect(()=>solve(fixture(family,{props}))).toThrow();
 });
});
it('DRV8833 wake delay is inserted into a coarse timeline and consumes output energy only after1ms',()=>{
 const spec=fixture('drv8833'),result=runPowerTimeline(spec,input,{durationSeconds:.005,stepSeconds:.005});expect(result.samples.map(s=>s.timeSeconds),JSON.stringify(result)).toEqual([0,.001,.005]);expect(result.samples[0]!.inputPowerMw).toBeLessThan(15);expect(result.samples[1]!.inputPowerMw).toBeGreaterThan(250);
 const idle=5*(.0017+5/547000)+3.3*(3.3/150000),active=idle+25/100.413;
 expect(result.energyWh/((idle*.001+active*.004)/3600)).toBeCloseTo(1,2);
});
it('DRV8833 open-drain fault output requires pull-up and does not act as a5V source',()=>{
 const spec=fixture('drv8833',{props:{faultMode:'overcurrent'}});spec.boards.push({id:'pull',kind:'resistor',props:{resistanceOhms:10000}});spec.wires!.push(wire('pull','logic.V','pull.A'),wire('flt','pull.B','d.FLT'));const {s}=solve(spec);expect(s.converged).toBe(true);expect(s.pinVoltages['d.FLT']).toBeLessThan(.04);expect(s.wireStates.pull!.currentMa).toBeCloseTo(3.3/10100.003*1000,2);
});
it('TB6612 requires both VCC and VM and does not feed motor power from its logic rail',()=>{
 const spec=fixture('tb6612');spec.wires=spec.wires!.filter(w=>w.id!=='vm');const {s}=solve(spec);expect(s.wireStates.load!.currentMa).toBeLessThan(.001);expect(s.wireStates.vcc!.currentMa).toBeLessThan(2);
});
it('TB6612 LOW PWM brakes and both channels remain independent',()=>{
 const {s}=solve(fixture('tb6612',{pwm:false}));expect(s.wireStates.load!.currentMa).toBeLessThan(.001);expect(s.boardStates.d!.detail).toContain('A BRAKE');
});

it('TB6612 physical PWM changes brake/drive load energy at exact events without scaling resistive power by mean-voltage squared',()=>{
 const spec=fixture('tb6612');spec.wires=spec.wires!.filter(w=>w.id!=='pwm');spec.boards.push(source('pwmSource',3.3));spec.wires.push(wire('pwm','pwmSource.V','d.PWMA'),wire('pg','pwmSource.G','d.GND'));
 const result=runPowerTimeline(spec,input,{durationSeconds:.003,stepSeconds:.003,events:[{timeSeconds:.001,componentProps:{pwmSource:{outputVoltageV:0}}},{timeSeconds:.002,componentProps:{pwmSource:{outputVoltageV:3.3}}}]});
 expect(result.samples.map(s=>s.timeSeconds)).toEqual([0,.001,.002,.003]);expect(result.samples[0]!.inputPowerMw).toBeGreaterThan(result.samples[1]!.inputPowerMw*20);
 const baseline=3.3*(.0011+3.3/210000+3.3/200000),motor=25/100.503,pwm=3.3*3.3/200000;
 expect(result.energyWh/((baseline*.003+(motor+pwm)*.002)/3600)).toBeCloseTo(1,2);
});
it.each(['drv8833','tb6612'] as const)('%s simultaneous channels retain one real motor supply and sum loaded currents',family=>{
 const spec=fixture(family),drv=family==='drv8833';spec.boards.push({id:'r2',kind:'resistor',props:{resistanceOhms:220}});spec.wires!.push(wire('b1','logic.V','d.BIN1'),wire('b2','d.GND','d.BIN2'),wire('load2',drv?'d.BOUT1':'d.B1','r2.A'),wire('lr2','r2.B',drv?'d.BOUT2':'d.B2'),...(!drv?[wire('pwmb','logic.V','d.PWMB')]:[]));const {s}=solve(spec),vm=s.pinVoltages['d.'+(drv?'VMM':'VM')]!-s.pinVoltages['d.GND']!,expected=s.wireStates.load!.currentMa+s.wireStates.load2!.currentMa+(drv?1.7+vm/547000*1000:0);
 expect(s.converged).toBe(true);expect(s.wireStates.vm!.currentMa).toBeCloseTo(expected,1);expect(s.sourcePower!.some(source=>source.boardId==='d')).toBe(false);
});

describe('Controlled motor-output power-profile availability',()=>{
 it.each((['drv8833','tb6612'] as const).flatMap(family=>[false,true].flatMap(reverse=>['GND','opposing'].map(ground=>({family,reverse,ground})))) )('$family direction=$reverse powers a20mA configured load with return=$ground without creating a primarysource',({family,reverse,ground})=>{
  const drv=family==='drv8833',positive=drv?(reverse?'AOUT2':'AOUT1'):(reverse?'A2':'A1'),negative=drv?(reverse?'AOUT1':'AOUT2'):(reverse?'A1':'A2'),spec=fixture(family,{a:reverse?0:1,b:reverse?1:0});
  spec.boards[3]={id:'r',kind:'module',pins:{left:[{id:'VCC',role:'power_vcc'},{id:'GND',role:'gnd'}]},powerProfile:{version:1,kind:'load',selectedMode:'run',modes:[{id:'run',loads:[{id:'own',pinId:'VCC',returnPinId:'GND',nominalVoltageV:5,minVoltageV:1,maxVoltageV:6,model:{type:'constant-current',typicalMa:20,peakMa:20}}]}]}};
  spec.wires=spec.wires!.filter(w=>w.id!=='load'&&w.id!=='lr');spec.wires.push(wire('load','d.'+positive,'r.VCC'),wire('lr','r.GND','d.'+(ground==='GND'?'GND':negative)));
  const {s}=solve(spec);expect(s.converged).toBe(true);expect(s.wireStates.load!.currentMa).toBeCloseTo(20,2);expect(s.wireStates.vm!.currentMa).toBeCloseTo(drv?21.709:20,1);expect(s.sourcePower!.some(source=>source.boardId==='d')).toBe(false);expect(s.boardStates.r!.active).toBe(true);
  const asleep=fixture(family,{a:reverse?0:1,b:reverse?1:0,sleep:true});asleep.boards[3]=spec.boards[3]!;asleep.wires=asleep.wires!.filter(w=>w.id!=='load'&&w.id!=='lr');asleep.wires.push(wire('load','d.'+positive,'r.VCC'),wire('lr','r.GND','d.'+(ground==='GND'?'GND':negative)));const off=solve(asleep).s;expect(off.wireStates.load!.currentMa).toBeLessThan(.001);expect(off.boardStates.r!.active).toBe(false);
 });
 it('an explicit saved supply-only profile overrides functional output capability instead of advertising a phantom source',()=>{
  const spec=fixture('tb6612');spec.boards[2]!.powerProfile={version:1,kind:'load',selectedMode:'idle',modes:[{id:'idle',loads:[{id:'own',pinId:'VCC',returnPinId:'GND',nominalVoltageV:3.3,minVoltageV:2.7,maxVoltageV:5.5,model:{type:'constant-current',typicalMa:1.1,peakMa:1.1}}]}]};const {d,s}=solve(spec);expect(s.wireStates.load!.currentMa).toBeLessThan(.001);expect(getPartPowerSupport(d.boardMap.get('d')!).complete).toBe(true);
 });
});

it.each(['GND','OUT2'])('L298 supplies a configured20mA constant-current load relative to%s and honors a same-board grounded enable',returnPin=>{
 const spec:WiringSpecInput={title:'L298 controlled output boundary',boards:[source('motor',12),source('logic',5),{id:'d',template:'st/l298n-motor-driver'},{id:'r',kind:'module',pins:{left:[{id:'VCC',role:'power_vcc'},{id:'GND',role:'gnd'}]},powerProfile:{version:1,kind:'load',selectedMode:'run',modes:[{id:'run',loads:[{id:'own',pinId:'VCC',returnPinId:'GND',nominalVoltageV:10,minVoltageV:1,maxVoltageV:15,model:{type:'constant-current',typicalMa:20,peakMa:20}}]}]}}],wires:[wire('vm','motor.V','d.12V'),wire('mg','motor.G','d.GND'),wire('lg','logic.G','d.GND'),wire('a','logic.V','d.IN1'),wire('b','d.GND','d.IN2'),wire('load','d.OUT1','r.VCC'),wire('lr','r.GND','d.'+returnPin)]};
 const {s}=solve(spec);expect(s.converged).toBe(true);expect(s.wireStates.load!.currentMa).toBeCloseTo(20,2);expect(s.wireStates.vm!.currentMa).toBeCloseTo(56,1);expect(s.sourcePower!.some(p=>p.boardId==='d')).toBe(false);
 spec.wires!.push(wire('en','d.GND','d.ENA'));const off=solve(spec).s;expect(off.wireStates.load!.currentMa).toBeLessThan(.001);expect(off.wireStates.vm!.currentMa).toBeCloseTo(36,1);
});
