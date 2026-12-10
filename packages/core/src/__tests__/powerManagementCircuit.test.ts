import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {DEFAULT_SIMULATION_INPUT,getAllComponentTemplates,getPartCapabilities,normalizeWiringSpec,simulateDiagram,computePowerAccounting,runPowerTimeline,runPowerTimelineAsync,type PowerProfileInput,type WiringSpecInput} from '../index.js';
import {advancePowerManagement,type PowerManagementInput} from '../powerManagement.js';
import {advanceCircuitRuntime,initialCircuitRuntime,nextCircuitRuntimeBoundary,mergeRuntimeCommands} from '../runtimeModels.js';

const pd:PowerManagementInput={kind:'usb-pd',pinId:'VBUS',returnPinId:'GND',offers:[{id:'9v',type:'fixed',voltageV:9,maxCurrentMa:3000}],resistanceOhms:.1};
const poe:PowerManagementInput={kind:'poe',pinId:'VBUS',returnPinId:'GND',classes:[{id:'type1',powerMw:13000}],defaultClassId:'type1',automaticMps:true};
const managementProfile=(management:PowerManagementInput):PowerProfileInput=>({version:1,kind:'system',selectedMode:'ready',modes:[{id:'ready',loads:[]}],converters:[],connections:[],management});
const fixture=(management:PowerManagementInput=pd):WiringSpecInput=>({id:'managed-source-test',title:'Configured protocol source and resistive load',boards:[{id:'p',kind:'module',pins:{left:[{id:'VBUS',role:'power_vcc'},{id:'GND',role:'gnd'}]},powerProfile:managementProfile(management)},{id:'r',kind:'resistor',props:{resistanceOhms:1000}}],wires:[{id:'feed',from:'p.VBUS',to:'r.A'},{from:'r.B',to:'p.GND'}]});
const input={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
const active9=advancePowerManagement(pd,advancePowerManagement(pd,undefined,{timeSeconds:.1,powered:true,commands:[{type:'request',offerId:'9v',voltageV:9,currentMa:1000}]}).state,{timeSeconds:.125,powered:true});

describe('Management drives actual circuit stamps and accounting',()=>{
 it('instantiates an explicit default5V source and preserves its own source terminal boundary',()=>{
  const d=normalizeWiringSpec(fixture()),s=simulateDiagram(d,input),accounting=computePowerAccounting(d,input);
  expect(s.converged).toBe(true);expect(s.sourcePower).toHaveLength(1);expect(s.sourcePower![0]!.boardId).toBe('p');expect(s.sourcePower![0]!.currentMa).toBeCloseTo(5000/1000.3,3);
  expect(s.pinVoltages['p.VBUS']).toBeCloseTo(4.9995,2);expect(accounting.sources.filter(source=>source.primary)).toHaveLength(1);
 });
 it('changes real voltages/current only after the negotiated9V state, without a duplicate legacyUSB fixture',()=>{
  const d=normalizeWiringSpec(fixture()),s=simulateDiagram(d,{...input,runtimeStates:{p:{management:active9.state}}});
  expect(s.converged).toBe(true);expect(s.sourcePower).toHaveLength(1);expect(s.sourcePower![0]!.currentMa).toBeCloseTo(9000/1000.3,3);expect(s.pinVoltages['p.VBUS']).toBeCloseTo(8.9991,2);
  const detached=advancePowerManagement(pd,active9.state,{timeSeconds:.2,powered:true,commands:[{type:'detach'}]});const off=simulateDiagram(d,{...input,runtimeStates:{p:{management:detached.state}}});expect(off.sourcePower??[]).toHaveLength(0);expect(off.wireStates.feed!.currentMa).toBeLessThan(.001);
 });
 it('inserts a PD transition boundary and integrates negotiated source energy once',()=>{
  const timeline=runPowerTimeline(fixture(),input,{durationSeconds:.3,stepSeconds:.3,events:[{timeSeconds:.1,runtimeCommands:{p:{management:[{type:'request',offerId:'9v',voltageV:9,currentMa:1000}]}}}]});
  expect(timeline.samples.some(sample=>Math.abs(sample.timeSeconds-.125)<1e-9)).toBe(true);
  const watts=(v:number)=>v*v*1000.2/(1000.3*1000.3),expected=(watts(5)*.125+watts(9)*.175)/3600;
  expect(timeline.energyWh).toBeCloseTo(expected,9);expect(timeline.samples.at(-1)!.inputPowerMw).toBeGreaterThan(80);
 });
 it('PoE does not energize the load during detection/classification and powers it after configured inrush',()=>{
  const d=normalizeWiringSpec(fixture(poe));let r=advancePowerManagement(poe,undefined,{timeSeconds:0,powered:true,commands:[{type:'attach'}]});
  const off=simulateDiagram(d,{...input,runtimeStates:{p:{management:r.state}}});expect(off.sourcePower??[]).toHaveLength(0);
  r=advancePowerManagement(poe,r.state,{timeSeconds:.13,powered:true});const on=simulateDiagram(d,{...input,runtimeStates:{p:{management:r.state}}});
  expect(on.converged).toBe(true);expect(on.wireStates.feed!.currentMa).toBeCloseTo((48000-.1*12)/1000.3,2);expect(on.sourcePower).toHaveLength(1);
  // Additional automaticMPS demand belongs to the same primary source, not a second source.
  expect(on.sourcePower![0]!.currentMa).toBeGreaterThan(on.wireStates.feed!.currentMa+11.9);
 });
 it('PoE inrush physically limits a heavy load at its configured source boundary',()=>{
  const spec=fixture(poe);spec.boards![1]!.props={resistanceOhms:10};const d=normalizeWiringSpec(spec);
  let r=advancePowerManagement(poe,undefined,{timeSeconds:0,powered:true,commands:[{type:'attach'}]});r=advancePowerManagement(poe,r.state,{timeSeconds:.08,powered:true});
  const s=simulateDiagram(d,{...input,runtimeStates:{p:{management:r.state}}});expect(s.converged).toBe(true);expect(s.sourcePower).toHaveLength(1);
  expect(s.sourcePower![0]!.currentMa).toBeCloseTo(140,1);expect(s.pinVoltages['p.VBUS']).toBeLessThan(2);
 });
 it.each([1,10,100,170,171.2,171.5,180,1000,10000])('conserves actual terminal power across inrush CC/CV at %sΩ',ohms=>{
  const spec=fixture(poe);spec.boards![1]!.props={resistanceOhms:ohms};const d=normalizeWiringSpec(spec);
  let r=advancePowerManagement(poe,undefined,{timeSeconds:0,powered:true,commands:[{type:'attach'}]});r=advancePowerManagement(poe,r.state,{timeSeconds:.08,powered:true});
  const s=simulateDiagram(d,{...input,runtimeStates:{p:{management:r.state}}}),i=Math.min(.14,24/(ohms+.3)),source=s.sourcePower![0]!;
  expect(s.converged).toBe(true);expect(source.currentMa).toBeCloseTo(i*1000,4);expect(source.voltageV).toBeCloseTo(i*(ohms+.2),4);
  // The solver's1nS nodal regularization adds at most a few micro-watts here.
  expect(Math.abs(source.powerMw-i*i*(ohms+.2)*1000)).toBeLessThan(.003);expect(s.wireStates.feed!.currentMa).toBeCloseTo(i*1000,2);
 });
 it('does not advance or consume commands while finding runtime boundaries',()=>{
  const d=normalizeWiringSpec(fixture()),initial={...input,runtimeStates:initialCircuitRuntime(d,input),runtimeCommands:{p:{management:[{type:'request',offerId:'9v',voltageV:9,currentMa:1000}]}}};
  const sample=simulateDiagram(d,initial),before=structuredClone(initial);expect(nextCircuitRuntimeBoundary(d,initial,sample,0)).toBeUndefined();expect(initial).toEqual(before);
  const advanced=advanceCircuitRuntime(d,initial,sample,0,0) as Record<string,{management:{phase:string;log:string[]}}>;
  expect(advanced.p!.management.phase).toBe('transition');expect(advanced.p!.management.log.filter(line=>line.startsWith('Request:'))).toHaveLength(1);
  const nextInput={...initial,runtimeCommands:{},runtimeStates:advanced};for(let i=0;i<3;i++)expect(nextCircuitRuntimeBoundary(d,nextInput,simulateDiagram(d,nextInput),0)).toBe(.025);
  expect(advanced.p!.management.log.filter(line=>line.startsWith('Request:'))).toHaveLength(1);
 });
 it('preserves same-time ordered command arrays across separate timeline events',()=>{
  const config={...pd,initialAttached:false,attachDelaySeconds:0};const result=runPowerTimeline(fixture(config),input,{durationSeconds:.05,stepSeconds:.05,events:[
   {timeSeconds:0,runtimeCommands:{p:{management:[{type:'attach'}]}}},
   {timeSeconds:0,runtimeCommands:{p:{management:[{type:'request',offerId:'9v',voltageV:9,currentMa:1000}]}}},
  ]});const final=result.samples.at(-1)!.runtimeStates as Record<string,{management:{phase:string;contract:{voltageV:number};log:string[]}}>;
  expect(final.p!.management.phase).toBe('contract');expect(final.p!.management.contract.voltageV).toBe(9);expect(final.p!.management.log.filter(line=>line.startsWith('Request:'))).toHaveLength(1);
 });
 it('merges independent runtime domains and control fields without mutating caller commands',()=>{
  const first={p:{management:[{type:'attach'}],charger:{enabled:false}}},second={p:{management:[{type:'detach'}],charger:{reset:true}}};const snapshot=structuredClone(first);
  expect(mergeRuntimeCommands(first,second)).toEqual({p:{management:[{type:'attach'},{type:'detach'}],charger:{enabled:false,reset:true}}});expect(first).toEqual(snapshot);
 });
 it.each(['event','initial'] as const)('rejects commands targeting an unsupported domain/component in %s input',where=>{
  for(const commands of [{p:{charger:{enabled:false}}},{r:{management:[{type:'attach'}]}},{p:{unknown:{enabled:false}}}]){
   const state=where==='initial'?{...input,runtimeCommands:commands}:input,events=where==='event'?[{timeSeconds:.05,runtimeCommands:commands}]:[];
   expect(()=>runPowerTimeline(fixture(),state,{durationSeconds:.1,stepSeconds:.1,events})).toThrow(/runtime command (domain|model)/);
  }
 });
 it('overcurrent faults at its configured boundary and retries once without command replay',()=>{
  const config={...pd,defaultCurrentMa:100,overcurrentDelaySeconds:.005,attachDelaySeconds:0};const spec=fixture(config);spec.boards![1]!.props={resistanceOhms:20};
  const result=runPowerTimeline(spec,input,{durationSeconds:.04,stepSeconds:.04,events:[
   {timeSeconds:.02,componentProps:{r:{resistanceOhms:1000}},runtimeCommands:{p:{management:[{type:'clear-fault'}]}}},
  ]});
  const phase=(t:number)=>(result.samples.find(s=>Math.abs(s.timeSeconds-t)<1e-9)!.runtimeStates as Record<string,{management:{phase:string}}>).p!.management.phase;
  expect(phase(.005)).toBe('fault');expect(phase(.02)).toBe('default');expect(phase(.04)).toBe('default');expect(result.samples.at(-1)!.inputPowerMw).toBeGreaterThan(24);
  expect(result.samples.filter(s=>s.timeSeconds>.005&&s.timeSeconds<.02).every(s=>s.inputPowerMw<.001)).toBe(true);
 });
 it('does not energize a load when the managed source return is physically disconnected',()=>{
  const spec=fixture();spec.wires=spec.wires!.slice(0,1);const s=simulateDiagram(normalizeWiringSpec(spec),input);
  expect(s.converged).toBe(true);expect(s.sourcePower![0]!.currentMa).toBeLessThan(.001);expect(s.wireStates.feed!.currentMa).toBeLessThan(.001);
 });
 it('cancels asynchronous management timelines after the current solve without mutating circuit input',async()=>{
  const spec=fixture(poe),snapshot=structuredClone(spec),signal={aborted:false};let points=0;
  await expect(runPowerTimelineAsync(spec,input,{durationSeconds:1,stepSeconds:.01,events:[{timeSeconds:0,runtimeCommands:{p:{management:[{type:'attach'}]}}}]},{signal,onProgress:()=>{points++;if(points===4)signal.aborted=true;}})).rejects.toMatchObject({name:'AbortError'});
  expect(points).toBe(4);expect(spec).toEqual(snapshot);
 });
});

const sequenced=():WiringSpecInput=>({id:'sequence-energy',title:'Configured powergood cascade',boards:[
 {id:'source',kind:'psu',props:{outputVoltageV:5,maxCurrentA:2,internalResistanceOhms:.01}},
 {id:'pmic',kind:'module',pins:{left:[{id:'VIN',role:'power_vin'},{id:'GND',role:'gnd'}],right:[{id:'VCORE',role:'power_3v3'},{id:'VIO',role:'power_vcc'}]},powerProfile:{version:1,kind:'system',selectedMode:'ready',modes:[{id:'ready',loads:[]}],connections:[],
 converters:[{id:'core',input:{pinId:'VIN',returnPinId:'GND',minVoltageV:4,maxVoltageV:5.5},output:{pinId:'VCORE',returnPinId:'GND',voltageV:3.3},topology:'linear',efficiency:1,quiescentMa:0,outputResistanceOhms:.05},
 {id:'io',input:{pinId:'VCORE',returnPinId:'GND',minVoltageV:3,maxVoltageV:3.6},output:{pinId:'VIO',returnPinId:'GND',voltageV:1.8},topology:'linear',efficiency:1,quiescentMa:0,outputResistanceOhms:.05}],
 management:{kind:'sequencer',rails:[{id:'core',converterIds:['core'],delaySeconds:.01,riseSeconds:.01,powerGood:{pinId:'VCORE',returnPinId:'GND',minVoltageV:3.1,maxVoltageV:3.5}},{id:'io',converterIds:['io'],dependsOn:['core'],delaySeconds:.002}]}}},
 {id:'r',kind:'resistor',props:{resistanceOhms:180}}],wires:[{id:'input',from:'source.V5',to:'pmic.VIN'},{from:'source.GND',to:'pmic.GND'},{id:'output',from:'pmic.VIO',to:'r.A'},{from:'r.B',to:'pmic.GND'}]});

describe('PMIC gates real dependent stages',()=>{
 it('gates configured rails off before startup and preserves the physical input source',()=>{
  const d=normalizeWiringSpec(sequenced()),s=simulateDiagram(d,input);expect(s.sourcePower).toHaveLength(1);expect(s.sourcePower![0]!.boardId).toBe('source');expect(s.pinVoltages['pmic.VIO']??0).toBeLessThan(.01);expect(s.wireStates.output!.currentMa).toBeLessThan(.001);
 });
 it('waits for actual powergood then draws the external load through both linear stages',()=>{
  const timeline=runPowerTimeline(sequenced(),input,{durationSeconds:.04,stepSeconds:.04});expect(timeline.samples.some(s=>Math.abs(s.timeSeconds-.01)<1e-9)).toBe(true);expect(timeline.samples.at(-1)!.inputPowerMw).toBeGreaterThan(49);
  expect(timeline.samples.filter(s=>s.timeSeconds<.02).every(s=>s.inputPowerMw<.01)).toBe(true);
 });
 it('a runtime fault removes downstream power without creating extra source energy',()=>{
  const timeline=runPowerTimeline(sequenced(),input,{durationSeconds:.08,stepSeconds:.08,events:[{timeSeconds:.05,runtimeCommands:{pmic:{management:[{type:'fault',reason:'Configured test fault'}]}}}]});expect(timeline.samples.find(s=>Math.abs(s.timeSeconds-.022)<1e-9)!.inputPowerMw).toBeGreaterThan(49);expect(timeline.samples.at(-1)!.inputPowerMw).toBeLessThan(.01);
 });
});

describe('discoverable configured management fixtures',()=>{
 it.each(['supply-usb-pd-configured','supply-poe-configured','pmic-sequencer-configured'])('normalizes %s with explicit contacts and no bench PSU props',id=>{
  const template=getAllComponentTemplates().find(item=>item.templateId===id)!;expect(template).toBeDefined();
  const diagram=normalizeWiringSpec({title:id,boards:[{id:'fixture',...template.spec}]});const board=diagram.boards[0]!;
  expect(board.kind).toBe('module');expect(board.powerProfile?.kind).toBe('system');expect(getPartCapabilities(board).simulation).toBe('profile-dc');
  expect(board.props??{}).not.toHaveProperty('outputVoltageV');expect(board.props??{}).not.toHaveProperty('maxCurrentA');
  expect(simulateDiagram(diagram,input).converged).toBe(true);
 });
 it('runs the published example through negotiation, maintenance and live source handover',()=>{
  const spec=JSON.parse(readFileSync(new URL('../../../../examples/power-management-bench.json',import.meta.url),'utf8'));
  const result=runPowerTimeline(spec,input,{durationSeconds:.5,stepSeconds:.01,events:[
   {timeSeconds:0,switchClosed:{adapter_switch:true},runtimeCommands:{poe:{management:[{type:'attach'}]}}},
   {timeSeconds:.01,runtimeCommands:{poe:{management:[{type:'classify',classId:'type1'}]}}},
   {timeSeconds:.05,runtimeCommands:{pd:{management:[{type:'request',offerId:'fixed9',voltageV:9,currentMa:1000}]}}},
   {timeSeconds:.2,switchClosed:{adapter_switch:false}},
  ]});
  expect(result.complete).toBe(true);expect(result.energyWh).toBeGreaterThan(0);
  const state=result.samples.at(-1)!.runtimeStates as Record<string,{management:Record<string,unknown>}>;
  expect(state.pd!.management.phase).toBe('contract');expect(state.poe!.management.phase).toBe('powered');expect(state.pmic!.management.phase).toBe('on');expect(state.pmic!.management.selectedSourceId).toBe('backup');
  expect((result.samples[0]!.runtimeStates as Record<string,{management:{selectedSourceId?:string}}>).pmic!.management.selectedSourceId).toBe('adapter');
 });
});
