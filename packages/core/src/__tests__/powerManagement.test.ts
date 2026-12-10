import {describe,expect,it} from 'vitest';
import {advancePowerManagement,applyPowerManagement,createPowerManagementState,powerManagementControlledIds,powerManagementPinReferences,PowerManagementCommandSchema,PowerManagementSchema,PowerManagementStateSchema,resolveManagementSource,resolvePowerManagement,type PowerManagementCommand,type PowerManagementInput,type PowerManagementState} from '../powerManagement.js';

const pd:Extract<PowerManagementInput,{kind:'usb-pd'}>={kind:'usb-pd',pinId:'USB',returnPinId:'GND',offers:[
 {id:'5v',type:'fixed',voltageV:5,maxCurrentMa:3000},{id:'9v',type:'fixed',voltageV:9,maxCurrentMa:3000},
 {id:'pps',type:'adjustable',minVoltageV:3.3,maxVoltageV:11,voltageStepV:.02,currentStepMa:50,maxCurrentMa:3000}],autoAccept:true,autoReady:true};
const poe:Extract<PowerManagementInput,{kind:'poe'}>={kind:'poe',pinId:'VDD',returnPinId:'RTN',classes:[{id:'type1',powerMw:13000},{id:'type2',powerMw:25000}],defaultClassId:'type1'};
const seq:Extract<PowerManagementInput,{kind:'sequencer'}>={kind:'sequencer',sourcePriority:[
 {id:'adapter',inputPathIds:['adapter-path'],sensePinId:'ADAPTER',returnPinId:'GND',minVoltageV:4.5,maxVoltageV:5.5},
 {id:'battery',inputPathIds:['battery-path'],sensePinId:'BAT',returnPinId:'GND',minVoltageV:3.5,maxVoltageV:4.5}],rails:[
 {id:'core',converterIds:['vcore'],delaySeconds:.01,riseSeconds:.02},
 {id:'io',converterIds:['vio'],dependsOn:['core'],delaySeconds:.005}]};
const command=(offerId='9v',voltageV=9,currentMa=1000):PowerManagementCommand=>({type:'request',offerId,voltageV,currentMa});
const step=(config:PowerManagementInput,state:PowerManagementState|undefined,timeSeconds:number,commands:PowerManagementCommand[]=[],extra:Record<string,unknown>={})=>advancePowerManagement(config,state,{timeSeconds,powered:true,commands,...extra});
const rails={ADAPTER:5,BAT:4.2,GND:0};

describe('USB-PD logical power contracts',()=>{
 it('uses only default5V before negotiation and a declared current budget',()=>{
  const state=createPowerManagementState(pd),source=resolveManagementSource(pd,state)!;
  expect(state.phase).toBe('default');expect(source).toMatchObject({voltageV:5,maxCurrentMa:500,enabled:true});
  expect(resolveManagementSource({...pd,initialAttached:false},createPowerManagementState({...pd,initialAttached:false}))).toMatchObject({enabled:false,voltageV:0});
 });
 it('requires accepted+settledPS_RDY before exposing requested power',()=>{
  const config={...pd,autoAccept:false,autoReady:false};let r=step(config,undefined,0,[command()]);
  expect(r.state.phase).toBe('requested');expect(r.source!.voltageV).toBe(5);
  r=step(config,r.state,.01,[{type:'ps-ready'}]);expect(r.source!.voltageV).toBe(5);expect(r.issues[0]).toContain('PS_RDY ignored');
  r=step(config,r.state,.02,[{type:'accept'}]);expect(r.state.phase).toBe('transition');expect(r.source!.voltageV).toBe(5);
  r=step(config,r.state,.03,[{type:'ps-ready'}]);expect(r.source!.voltageV).toBe(5);
  r=step(config,r.state,.05,[{type:'ps-ready'}]);expect(r.state.phase).toBe('contract');expect(r.source!.voltageV).toBe(9);expect(r.source!.maxCurrentMa).toBe(1000);
 });
 it.each([500,1000,1500,2000,2500,3000])('settles fixed9V contracts with configured%s mA budget',current=>{
  let r=step(pd,undefined,0,[command('9v',9,current)]);expect(r.nextBoundarySeconds).toBe(.025);expect(r.source!.voltageV).toBe(5);
  r=step(pd,r.state,.025);expect(r.source).toMatchObject({enabled:true,voltageV:9,maxCurrentMa:current});expect(r.state.phase).toBe('contract');
 });
 it.each([[4.9,1000],[9.1,1000],[9,3001],[9,5000]])('rejects a fixed mismatched voltage/current %s/%s',(v,i)=>{
  const r=step(pd,undefined,0,[command('9v',v,i)]);expect(r.state.phase).toBe('default');expect(r.source!.voltageV).toBe(5);expect(r.issues.length).toBeGreaterThan(0);
 });
 it.each([3.3,3.5,4.1,5.5,7.3,9.9,11])('accepts advertised PPS lattice voltage%sV',v=>{
  const a=step(pd,undefined,0,[command('pps',v,1500)]),b=step(pd,a.state,.025);expect(b.source!.voltageV).toBe(v);expect(b.source!.maxCurrentMa).toBe(1500);
 });
 it.each([[3.31,1000],[4.1,1025],[11.02,1000],[3.28,1000]])('rejects PPS range/lattice mismatch %s/%s',(v,i)=>{
  const r=step(pd,undefined,0,[command('pps',v,i)]);expect(r.state.phase).toBe('default');expect(r.issues.length).toBeGreaterThan(0);
 });
 it('retains a prior contract through a rejected renegotiation',()=>{
  let r=step({...pd,autoAccept:false},undefined,0,[command()]);r=step({...pd,autoAccept:false},r.state,.01,[{type:'accept'}]);r=step({...pd,autoAccept:false},r.state,.04);
  expect(r.source!.voltageV).toBe(9);r=step({...pd,autoAccept:false},r.state,.05,[command('5v',5,500)]);expect(r.source!.voltageV).toBe(9);
  r=step({...pd,autoAccept:false},r.state,.06,[{type:'reject'}]);expect(r.state.phase).toBe('contract');expect(r.source!.voltageV).toBe(9);
 });
 it('request timeout retains default instead of supplying unaccepted power',()=>{
  const config={...pd,autoAccept:false};let r=step(config,undefined,0,[command()]);r=step(config,r.state,.05);expect(r.state.phase).toBe('default');expect(r.source!.voltageV).toBe(5);expect(r.issues.join()).toContain('timed out');
 });
 it('transition timeout removes power then returns to default after hard reset',()=>{
  const config={...pd,autoReady:false};let r=step(config,undefined,0,[command()]);r=step(config,r.state,.5);expect(r.state.phase).toBe('recovery');expect(r.source!.enabled).toBe(false);expect(r.nextBoundarySeconds).toBe(1);
  r=step(config,r.state,1);expect(r.state.phase).toBe('default');expect(r.source!.voltageV).toBe(5);
 });
 it('hard reset and detach clear contracts, with exact configured recovery/attach boundaries',()=>{
  let r=step(pd,undefined,0,[command()]);r=step(pd,r.state,.025);r=step(pd,r.state,.1,[{type:'hard-reset'}]);expect(r.source!.enabled).toBe(false);expect(r.nextBoundarySeconds).toBe(.6);
  r=step(pd,r.state,.6);expect(r.source!.voltageV).toBe(5);r=step(pd,r.state,.7,[{type:'detach'}]);expect(r.source!.enabled).toBe(false);
  r=step(pd,r.state,.8,[{type:'attach'}]);expect(r.state.phase).toBe('startup');expect(r.source!.enabled).toBe(false);r=step(pd,r.state,.9);expect(r.source!.voltageV).toBe(5);
 });
 it('expires adjustable contracts without a keep-alive and renews valid keep-alives',()=>{
  let r=step(pd,undefined,0,[command('pps',5.5,1500)]);r=step(pd,r.state,.025);expect(r.nextBoundarySeconds).toBe(10.025);
  r=step(pd,r.state,5,[{type:'keep-alive'}]);expect(r.nextBoundarySeconds).toBe(15);r=step(pd,r.state,15);expect(r.state.phase).toBe('recovery');expect(r.source!.enabled).toBe(false);
 });
 it('enforces cable/epr entry, including48V declared source capability',()=>{
  const config:PowerManagementInput={...pd,offers:[...pd.offers,{id:'48v',type:'fixed',voltageV:48,maxCurrentMa:5000}],allowEpr:true,eprCable:true,cableMaxVoltageV:50,cableMaxCurrentMa:5000};
  let r=step(config,undefined,0,[command('48v',48,5000)]);expect(r.source!.voltageV).toBe(5);expect(r.issues.join()).toContain('EPR');
  r=step(config,r.state,.1,[{type:'enter-epr'},command('48v',48,5000)]);r=step(config,r.state,.125);expect(r.source).toMatchObject({voltageV:48,maxCurrentMa:5000});
  r=step(config,r.state,.2,[{type:'exit-epr'}]);expect(r.source!.enabled).toBe(false);
 });
 it('trips a persistent overbudget after the configured delay and recovers only explicitly',()=>{
  let r=step(pd,undefined,0,[command()]);r=step(pd,r.state,.025);r=step(pd,r.state,.03,[],{sourceCurrentMa:1200});expect(r.state.phase).toBe('contract');expect(r.nextBoundarySeconds).toBeCloseTo(.035,10);
  r=step(pd,r.state,.035,[],{sourceCurrentMa:1200});expect(r.state.phase).toBe('fault');expect(r.source!.enabled).toBe(false);
  r=step(pd,r.state,.04,[{type:'clear-fault'}]);expect(r.state.phase).toBe('startup');
 });
 it('settles zero-duration attach/transition immediately in command order',()=>{
  const config={...pd,initialAttached:false,attachDelaySeconds:0,transitionSeconds:0};const r=step(config,undefined,0,[{type:'attach'},command()]);expect(r.state.phase).toBe('contract');expect(r.source!.voltageV).toBe(9);expect(r.nextBoundarySeconds).toBeUndefined();
 });
});

describe('PoE logical delivery and budget state',()=>{
 it('does not energize before signature detection/classification and configured inrush envelope',()=>{
  let r=step(poe,undefined,0,[{type:'attach'}]);expect(r.source!.enabled).toBe(false);expect(r.nextBoundarySeconds).toBe(.01);
  r=step(poe,r.state,.01);expect(r.state.phase).toBe('classification');expect(r.source!.enabled).toBe(false);
  r=step(poe,r.state,.03);expect(r.state.phase).toBe('inrush');expect(r.source!.voltageV).toBe(0);expect(r.source!.maxCurrentMa).toBe(140);
  r=step(poe,r.state,.08);expect(r.source!.voltageV).toBeCloseTo(24,10);r=step(poe,r.state,.13);expect(r.state.phase).toBe('powered');expect(r.source!.voltageV).toBe(48);expect(r.source!.maxCurrentMa).toBeCloseTo(13000/48,10);
 });
 it.each([100,10000,18999,26501,1000000])('rejects an invalid%dΩ detection signature',signatureOhms=>{
  const config={...poe,signatureOhms};let r=step(config,undefined,0,[{type:'attach'}]);r=step(config,r.state,.01);expect(r.state.phase).toBe('fault');expect(r.source!.enabled).toBe(false);
 });
 it.each([19000,20000,24900,25000,26500])('accepts configured%dΩ signature interval',signatureOhms=>{
  const config={...poe,signatureOhms};let r=step(config,undefined,0,[{type:'attach'}]);r=step(config,r.state,.03);expect(r.state.phase).toBe('inrush');
 });
 it('negotiates configured class budget and rejects absent classes without power',()=>{
  let r=step(poe,undefined,0,[{type:'attach'}]);r=step(poe,r.state,.01,[{type:'classify',classId:'type2'}]);r=step(poe,r.state,.13);expect(r.source!.maxCurrentMa).toBeCloseTo(25000/48,10);
  let bad=step(poe,undefined,0,[{type:'attach'}]);bad=step(poe,bad.state,.01,[{type:'classify',classId:'fictional'}]);expect(bad.state.phase).toBe('fault');expect(bad.source!.enabled).toBe(false);
 });
 it('removes power after missing MPS and observes explicit retry delay',()=>{
  let r=step(poe,undefined,0,[{type:'attach'}]);r=step(poe,r.state,.13);r=step(poe,r.state,.43);expect(r.state.phase).toBe('fault');expect(r.source!.enabled).toBe(false);
  r=step(poe,r.state,.5,[{type:'clear-fault'}]);expect(r.state.phase).toBe('fault');r=step(poe,r.state,.93,[{type:'clear-fault'}]);expect(r.state.phase).toBe('detection');
 });
 it('manual MPS, automatic MPS and sustained load maintain delivery',()=>{
  for(const method of ['command','automatic','load']){
   const config={...poe,automaticMps:method==='automatic'};let r=step(config,undefined,0,[{type:'attach'}]);r=step(config,r.state,.13);
   r=step(config,r.state,.3,method==='command'?[{type:'mps'}]:[],method==='load'?{sourceCurrentMa:20}:{});
   r=step(config,r.state,.5,method==='command'?[{type:'mps'}]:[],method==='load'?{sourceCurrentMa:20}:{});expect(r.state.phase,method).toBe('powered');
  }
 });
 it('class/source overload and explicit detach remove the source',()=>{
  let r=step(poe,undefined,0,[{type:'attach'}]);r=step(poe,r.state,.13);r=step(poe,r.state,.14,[],{sourceCurrentMa:500});r=step(poe,r.state,.15,[],{sourceCurrentMa:500});expect(r.state.phase).toBe('fault');expect(r.source!.enabled).toBe(false);
  r=step(poe,r.state,.2,[{type:'detach'}]);expect(r.state.phase).toBe('disconnected');expect(r.source!.enabled).toBe(false);
 });
 it('coarse time steps preserve detection/classification/inrush endpoints',()=>{
  const config={...poe,automaticMps:true};let r=step(config,undefined,0,[{type:'attach'}]);r=step(config,r.state,1);expect(r.state.phase).toBe('powered');expect(r.state.phaseStartedSeconds).toBe(.13);
 });
 it('automatic MPS consumes a configured pulse and exports exact pulse boundaries',()=>{
  const config={...poe,automaticMps:true};let r=step(config,undefined,0,[{type:'attach'}]);r=step(config,r.state,.13);expect(r.additionalLoadMa).toBe(12);expect(r.nextBoundarySeconds).toBeCloseTo(.205,10);
  r=step(config,r.state,.205,[],{sourceCurrentMa:12});expect(r.additionalLoadMa).toBe(0);expect(r.nextBoundarySeconds).toBeCloseTo(.38,10);
  r=step(config,r.state,.38,[],{sourceCurrentMa:0});expect(r.additionalLoadMa).toBe(12);expect(r.state.phase).toBe('powered');
 });
});

describe('PMIC sequence/source priority',()=>{
 it('selects one source with break-before-make and starts dependency-ordered rails',()=>{
  let r=step(seq,undefined,0,[],{pinVoltages:rails});expect(r.enabledInputPathIds).toEqual([]);expect(r.enabledConverterIds).toEqual([]);expect(r.nextBoundarySeconds).toBe(.001);
  r=step(seq,r.state,.001,[],{pinVoltages:rails});expect(r.enabledInputPathIds).toEqual(['adapter-path']);expect(r.enabledConverterIds).toEqual([]);
  r=step(seq,r.state,.011,[],{pinVoltages:rails});expect(r.enabledConverterIds).toEqual(['vcore']);expect(r.converterScales!.vcore).toBeCloseTo(0,10);
  r=step(seq,r.state,.021,[],{pinVoltages:rails});expect(r.converterScales!.vcore).toBeCloseTo(.5,10);
  r=step(seq,r.state,.031,[],{pinVoltages:rails});expect(r.enabledConverterIds).toEqual(['vcore']);r=step(seq,r.state,.036,[],{pinVoltages:rails});expect(r.state.phase).toBe('on');expect(r.enabledConverterIds).toEqual(['vcore','vio']);expect(r.source).toBeUndefined();
 });
 it('source loss switches priority with a real break and resets dependent sequencing',()=>{
  let r=step(seq,undefined,0,[],{pinVoltages:rails});r=step(seq,r.state,.036,[],{pinVoltages:rails});const battery={...rails,ADAPTER:0};r=step(seq,r.state,.04,[],{pinVoltages:battery});expect(r.enabledConverterIds).toEqual([]);expect(r.enabledInputPathIds).toEqual([]);
  r=step(seq,r.state,.041,[],{pinVoltages:battery});expect(r.enabledInputPathIds).toEqual(['battery-path']);r=step(seq,r.state,.076,[],{pinVoltages:battery});expect(r.state.phase).toBe('on');
 });
 it('power-good gating and loss prevent dependent power rather than merely changing text',()=>{
  const config:PowerManagementInput={kind:'sequencer',rails:[{id:'main',converterIds:['a'],riseSeconds:.01,powerGood:{pinId:'VA',returnPinId:'GND',minVoltageV:3.1,maxVoltageV:3.5,settleSeconds:.005}},{id:'secondary',converterIds:['b'],dependsOn:['main']}]};
  let r=step(config,undefined,0,[],{pinVoltages:{VA:0,GND:0}});r=step(config,r.state,.01,[],{pinVoltages:{VA:3.3,GND:0}});expect(r.enabledConverterIds).toEqual(['a']);
  r=step(config,r.state,.015,[],{pinVoltages:{VA:3.3,GND:0}});expect(r.state.phase).toBe('on');expect(r.enabledConverterIds).toEqual(['a','b']);
  r=step(config,r.state,.016,[],{pinVoltages:{VA:2.9,GND:0}});expect(r.enabledConverterIds).toEqual(['a']);expect(r.issues.join()).toContain('power-good lost');
 });
 it('shuts rails down in reverse dependency order and removes selected input last',()=>{
  let r=step(seq,undefined,0,[],{pinVoltages:rails});r=step(seq,r.state,.036,[],{pinVoltages:rails});r=step(seq,r.state,.04,[{type:'disable'}],{pinVoltages:rails});expect(r.state.phase).toBe('shutting-down');
  r=step(seq,r.state,.041,[],{pinVoltages:rails});expect(r.enabledConverterIds).toEqual(['vcore']);r=step(seq,r.state,.042,[],{pinVoltages:rails});expect(r.enabledConverterIds).toEqual([]);expect(r.enabledInputPathIds).toEqual([]);
 });
 it('latches configured brownout faults, without enabling a fictional rail',()=>{
  const config={...seq,brownoutPolicy:'latch-off' as const};let r=step(config,undefined,0,[],{pinVoltages:rails});r=step(config,r.state,.036,[],{pinVoltages:rails});r=step(config,r.state,.04,[],{pinVoltages:{ADAPTER:0,BAT:0,GND:0}});expect(r.state.phase).toBe('fault');expect(r.enabledConverterIds).toEqual([]);
  r=step(config,r.state,.05,[],{pinVoltages:rails});expect(r.state.phase).toBe('fault');r=step(config,r.state,.06,[{type:'clear-fault'}],{pinVoltages:rails});expect(r.state.phase).toBe('sequencing');
 });
 it('gates only authored controlled IDs, keeps unowned stages/paths and never mutates input',()=>{
  let r=step(seq,undefined,0,[],{pinVoltages:rails});r=step(seq,r.state,.021,[],{pinVoltages:rails});const profile={management:seq,converters:[{id:'vcore',enabled:true,output:{voltageV:3.3}},{id:'vio',enabled:true,output:{voltageV:1.8}},{id:'always',enabled:true,output:{voltageV:5}}],inputPaths:[{id:'adapter-path'},{id:'battery-path'},{id:'unmanaged'}]};
  const snapshot=structuredClone(profile),applied=applyPowerManagement(profile,r.state);expect(applied.converters[0]!.output.voltageV).toBeCloseTo(1.65,10);expect(applied.converters[1]!.enabled).toBe(false);expect(applied.converters[2]!.enabled).toBe(true);expect(applied.inputPaths.map(p=>p.id)).toEqual(['adapter-path','unmanaged']);expect(profile).toEqual(snapshot);
  expect(resolvePowerManagement(seq,r.state).enabledConverterIds).toEqual(['vcore']);
 });
 it('exports exact contact and controlled-ID requirements for shared profile validation',()=>{
  expect(powerManagementPinReferences(seq)).toEqual(['ADAPTER','GND','BAT']);expect(powerManagementControlledIds(seq)).toEqual({converterIds:['vcore','vio'],inputPathIds:['adapter-path','battery-path']});
  expect(powerManagementPinReferences(pd)).toEqual(['USB','GND']);expect(powerManagementControlledIds(poe)).toEqual({converterIds:[],inputPathIds:[]});
 });
});

describe('determinism, strict serialization and bounds',()=>{
 it.each([pd,poe,seq])('round trips states and never mutates the caller for $kind',config=>{
  const state=createPowerManagementState(config),snapshot=structuredClone(state);const result=step(config,state,.001,[],{pinVoltages:rails});expect(state).toEqual(snapshot);expect(PowerManagementStateSchema.parse(JSON.parse(JSON.stringify(result.state)))).toEqual(result.state);
 });
 it.each([pd,poe,seq])('power off/on clears delivery state without resetting the absolute clock for $kind',config=>{
  let r=step(config,undefined,0,[],{pinVoltages:rails});r=advancePowerManagement(config,r.state,{timeSeconds:10,powered:false});expect(r.source?.enabled??false).toBe(false);r=step(config,r.state,11,[],{pinVoltages:rails});expect(r.state.timeSeconds).toBe(11);expect(r.state.wasPowered).toBe(true);
 });
 it.each([pd,poe,seq])('rejects backward, nonfinite and excessive time for $kind',config=>{
  const state=step(config,undefined,1,[],{pinVoltages:rails}).state;expect(()=>step(config,state,.9)).toThrow(/monotonic/);expect(()=>step(config,state,Infinity)).toThrow();expect(()=>step(config,state,32*86400)).toThrow();
 });
 it('rejects schema ambiguity, unknown commands and dependency cycles',()=>{
  expect(PowerManagementSchema.safeParse({...pd,pinId:'GND'}).success).toBe(false);expect(PowerManagementSchema.safeParse({...poe,defaultClassId:'missing'}).success).toBe(false);
  expect(PowerManagementSchema.safeParse({...seq,rails:[{id:'a',converterIds:['x'],dependsOn:['b']},{id:'b',converterIds:['y'],dependsOn:['a']}]}).success).toBe(false);
  expect(PowerManagementSchema.safeParse({...seq,rails:[{id:'a',converterIds:['x']},{id:'b',converterIds:['x']}]}).success).toBe(false);
  expect(PowerManagementCommandSchema.safeParse({type:'ps-ready',execute:'anything'}).success).toBe(false);expect(PowerManagementSchema.safeParse({...pd,offers:[...pd.offers,pd.offers[0]]}).success).toBe(false);
 });
 it('replays the same absolute-time command trace independently of external objects',()=>{
  const replay=()=>{let state:PowerManagementState|undefined;const out=[];for(const[t,commands]of [[0,[command()]], [.025,[]],[.1,[command('pps',5.5,1500)]],[.125,[]],[.2,[{type:'detach'}]]] as Array<[number,PowerManagementCommand[]]>){const r=step(pd,state,t,commands);state=r.state;out.push(r);}return out;};expect(replay()).toEqual(replay());
 });
 it('rejects authored priority paths shared by different inputs',()=>{
  expect(PowerManagementSchema.safeParse({...seq,sourcePriority:seq.sourcePriority!.map(source=>({...source,inputPathIds:['same']}))}).success).toBe(false);
 });
 it('rejects forged contracts, classes and sequence rail identities before stamping',()=>{
  const state=createPowerManagementState(pd);if(state.kind!=='usb-pd')throw Error();state.phase='contract';state.contract={offerId:'9v',voltageV:48,currentMa:5000};expect(()=>resolveManagementSource(pd,state)).toThrow(/configured offer/);
  const p=createPowerManagementState(poe);if(p.kind!=='poe')throw Error();p.classId='unadvertised';expect(()=>resolveManagementSource(poe,p)).toThrow(/class/);
  const s=createPowerManagementState(seq);if(s.kind!=='sequencer')throw Error();delete s.rails.core;expect(()=>resolvePowerManagement(seq,s)).toThrow(/rail IDs/);
 });
 it('serializes source-loss state without undefined values',()=>{
  let r=step(seq,undefined,0,[],{pinVoltages:rails});r=step(seq,r.state,.1,[],{pinVoltages:{ADAPTER:0,BAT:0,GND:0}});
  expect(JSON.parse(JSON.stringify(r.state))).toEqual(r.state);expect(r.state).not.toHaveProperty('selectedSourceId');
 });
 it('keeps future deadlines serializable at the bounded clock horizon',()=>{
  const config={...pd,initialAttached:false};let r=step(config,undefined,31*86400,[{type:'attach'}]);expect(PowerManagementStateSchema.parse(r.state)).toEqual(r.state);
  expect(r.nextBoundarySeconds).toBeGreaterThan(31*86400);
 });
 it('exiting EPR while a high-voltage request is pending cancels it safely',()=>{
  const config:PowerManagementInput={kind:'usb-pd',pinId:'USB',returnPinId:'GND',allowEpr:true,eprCable:true,cableMaxVoltageV:50,offers:[{id:'28v',type:'fixed',voltageV:28,maxCurrentMa:3000}]};
  const r=step(config,undefined,0,[{type:'enter-epr'},{type:'request',offerId:'28v',voltageV:28,currentMa:1000},{type:'exit-epr'}]);expect(r.state.phase).toBe('recovery');expect(r.source!.enabled).toBe(false);expect(()=>resolvePowerManagement(config,r.state)).not.toThrow();
 });
});
