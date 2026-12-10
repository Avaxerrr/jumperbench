import {describe,it,expect} from 'vitest';
import {normalizeWiringSpec,simulateDiagram,DEFAULT_SIMULATION_INPUT,boardToLibrarySpec,runPowerTimeline,type WiringSpecInput} from '../index.js';
import {BehaviorProgramSchema,executeBehaviorProgram,initialBehaviorState,type BehaviorProgramInput,type BehaviorProgramState} from '../behaviorPrograms.js';
const input={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
const wire=(from:string,to:string)=>({from,to,electrical:{resistanceOhms:.001}});
const program=(instructions:BehaviorProgramInput['instructions'],extra:Partial<BehaviorProgramInput>={}):BehaviorProgramInput=>({version:1,instructions,...extra});
function fixture(p:BehaviorProgramInput):WiringSpecInput{return{title:'Behavior numerical reference',boards:[
 {id:'s',kind:'psu',voltage:'3.3V',props:{outputVoltageV:3.3,internalResistanceOhms:.001,maxCurrentA:1}},
 {id:'m',kind:'mcu',voltage:'3.3V',behaviorProgram:p,props:{commanded:2,motion:false},pins:{left:[{id:'VCC',role:'power_vcc',voltage:'3.3V'},{id:'GND',role:'gnd'}],right:[{id:'OUT',role:'gpio',voltage:'3.3V'},{id:'IN',role:'gpio',voltage:'3.3V'}]},powerProfile:{version:1,kind:'system',logic:{supplyPinId:'VCC',returnPinId:'GND',minVoltageV:2,maxVoltageV:4,outputResistanceOhms:25},selectedMode:'idle',modes:[{id:'idle',loads:[{id:'own',pinId:'VCC',returnPinId:'GND',nominalVoltageV:3.3,minVoltageV:2,maxVoltageV:4,model:{type:'constant-current',typicalMa:1,peakMa:1}}]},{id:'run',loads:[{id:'own',pinId:'VCC',returnPinId:'GND',nominalVoltageV:3.3,minVoltageV:2,maxVoltageV:4,model:{type:'constant-current',typicalMa:10,peakMa:10}}]}]}},
 {id:'load',kind:'resistor',props:{resistanceOhms:330}},
 {id:'pd',catalogId:'supply-usb-pd-configured'},
],wires:[wire('s.V5','m.VCC'),wire('s.GND','m.GND'),wire('m.OUT','load.A'),wire('load.B','m.GND')]};}
function run(p:BehaviorProgramInput,at=0,previous?:BehaviorProgramState){const diagram=normalizeWiringSpec(fixture(p)),board=diagram.boardMap.get('m')!,point=simulateDiagram(diagram,input);return executeBehaviorProgram(diagram,board,input,point,at,previous);}
describe('Declarative behavior VM independent semantics',()=>{
 it.each([{operator:'add',expected:10},{operator:'subtract',expected:4},{operator:'multiply',expected:21},{operator:'divide',expected:7/3},{operator:'min',expected:3},{operator:'max',expected:7}] as const)('computes finite $operator arithmetic using literals and registers',({operator,expected})=>{
  const result=run(program([{op:'set',register:'a',value:7},{op:'math',register:'r',left:{register:'a'},right:3,operator},{op:'halt'}]));expect(result.state.registers.r).toBe(expected);expect(result.state.halted).toBe(true);expect(result.issues).toEqual([]);
 });
 it.each([{operator:'eq',left:2,right:2,take:true},{operator:'ne',left:2,right:2,take:false},{operator:'lt',left:1,right:2,take:true},{operator:'le',left:2,right:2,take:true},{operator:'gt',left:2,right:1,take:true},{operator:'ge',left:1,right:2,take:false}] as const)('branches with comparison $operator',({operator,left,right,take})=>{
  const result=run(program([{op:'set',register:'a',value:left},{op:'branch',register:'a',operator,value:right,target:4},{op:'set',register:'taken',value:0},{op:'halt'},{op:'set',register:'taken',value:1},{op:'halt'}]));expect(result.state.registers.taken).toBe(take?1:0);
 });
 it('applies sequential toggles against earlier writes in the same event and retains input/program immutability',()=>{
  const p=program([{op:'write',pinId:'OUT',value:'high'},{op:'write',pinId:'OUT',value:'toggle'},{op:'write',pinId:'OUT',value:'toggle'},{op:'halt'}]),before=JSON.stringify(p);const result=run(p);expect(result.actions.gpioDrive).toEqual({'m.OUT':'high'});expect(JSON.stringify(p)).toBe(before);
 });
 it('waits until its exact absolute wake time and resumes serializable register/instruction state',()=>{
  const p=program([{op:'set',register:'r',value:5},{op:'wait',seconds:2},{op:'math',register:'r',left:{register:'r'},right:1,operator:'add'},{op:'halt'}]);
  const first=run(p,1),state=JSON.parse(JSON.stringify(first.state)) as BehaviorProgramState,before=JSON.stringify(state);expect(state.wakeAtSeconds).toBe(3);expect(run(p,2,state).state.registers.r).toBe(5);expect(run(p,3,state).state.registers.r).toBe(6);expect(JSON.stringify(state)).toBe(before);
 });
 it('reads voltage and digital signals relative to explicit return and reads configured numeric/boolean inputs',()=>{
  const result=run(program([{op:'read',pinId:'VCC',returnPinId:'GND',mode:'voltage',register:'v'},{op:'read',pinId:'VCC',returnPinId:'GND',mode:'digital',thresholdV:2,register:'d'},{op:'input',key:'commanded',register:'cmd'},{op:'input',key:'motion',register:'motion'},{op:'halt'}]));
  expect(result.state.registers.v).toBeCloseTo(3.3,2);expect(result.state.registers.d).toBe(1);expect(result.state.registers.cmd).toBe(2);expect(result.state.registers.motion).toBe(0);expect(result.issues).toEqual([]);
 });
 it('returns explicit mode/property/typed command actions without executing JavaScript or changing the input diagram',()=>{
  const result=run(program([{op:'mode',modeId:'run'},{op:'property',boardId:'load',key:'resistanceOhms',value:1000},{op:'command',boardId:'pd',domain:'management',value:{type:'attach'}},{op:'command',boardId:'pd',domain:'management',value:{type:'request',offerId:'fixed9',voltageV:9,currentMa:1000}},{op:'halt'}]));
  expect(result.actions.selectedMode).toBe('run');expect(result.actions.componentProps).toEqual({load:{resistanceOhms:1000}});expect(result.actions.runtimeCommands.pd!.management).toHaveLength(2);
 });
 it.each([{operator:'divide',left:1,right:0},{operator:'multiply',left:1e12,right:1e12}] as const)('halts on arithmetic $operator failure and retains an explicit diagnostic',instruction=>{const result=run(program([{op:'math',register:'r',...instruction},{op:'write',pinId:'OUT',value:'high'}]));expect(result.state.halted).toBe(true);expect(result.issues.join(' ')).toContain('arithmetic');expect(result.actions.gpioDrive).toEqual({});});
 it('bounds a nonyielding loop and rejects floating input reads',()=>{
  const looping=run(program([{op:'jump',target:0}]));expect(looping.state.halted).toBe(true);expect(looping.state.executed).toBe(4096);expect(looping.issues.join(' ')).toContain('budget');
  const floating=run(program([{op:'read',pinId:'IN',register:'r'}]));expect(floating.state.halted).toBe(true);expect(floating.issues.join(' ')).toMatch(/undriven|isolated/);
 });
 it('keeps a disabled program inert and reports unknown targets/inputs instead of executing later writes',()=>{
  expect(run(program([{op:'write',pinId:'OUT',value:'high'}],{enabled:false})).actions.gpioDrive).toEqual({});
  for(const instruction of [{op:'property',boardId:'missing',key:'x',value:1},{op:'input',key:'missing',register:'r'}] as BehaviorProgramInput['instructions']){const result=run(program([instruction,{op:'write',pinId:'OUT',value:'high'}]));expect(result.state.halted).toBe(true);expect(result.actions.gpioDrive).toEqual({});expect(result.issues).not.toEqual([]);}
 });
 it('rejects invalid ports, modes, jumps, unsafe registers and code-shaped unknown instructions',()=>{
  for(const p of [program([{op:'write',pinId:'VCC',value:'high'}]),program([{op:'mode',modeId:'missing'}])])expect(()=>normalizeWiringSpec(fixture(p))).toThrow();
  for(const p of [program([{op:'jump',target:1}]),program([{op:'set',register:'__proto__',value:1}]),{version:1,instructions:[{op:'eval',code:'globalThis.x=1'}]}])expect(BehaviorProgramSchema.safeParse(p).success).toBe(false);
 });
 it('preserves a saved program through library serialization',()=>{const diagram=normalizeWiringSpec(fixture(program([{op:'wait',seconds:1},{op:'halt'}]))),board=diagram.boardMap.get('m')!;const reopened=normalizeWiringSpec({title:'Library program',boards:[{id:'m',...boardToLibrarySpec(board)}]});expect(reopened.boards[0]!.behaviorProgram).toEqual(board.behaviorProgram);});
});
describe('Behavior-driven connected power scenarios',()=>{
 const blink=program([{op:'write',pinId:'OUT',value:'high'},{op:'wait',seconds:.5},{op:'write',pinId:'OUT',value:'low'},{op:'wait',seconds:.5},{op:'jump',target:0}]);
 it('executes a repeating GPIO program at its own boundaries and charges source energy for real output loading',()=>{
  const spec=fixture(blink),before=JSON.stringify(spec),result=runPowerTimeline(spec,input,{durationSeconds:2,stepSeconds:2});expect(result.samples.map(s=>s.timeSeconds)).toEqual([0,.5,1,1.5,2]);
  const idle=3.3*.001,high=idle+3.3*(3.3/355.002);expect(result.energyWh/((high+idle)/3600)).toBeCloseTo(1,2);expect(result.samples.every(s=>s.valid)).toBe(true);expect(result.samples[0]!.inputPowerMw).toBeGreaterThan(result.samples[1]!.inputPowerMw*5);expect(JSON.stringify(spec)).toBe(before);
 });
 it('changes the operating mode and a resistor property at a wait boundary with no early energy application',()=>{
  const result=runPowerTimeline(fixture(program([{op:'wait',seconds:1},{op:'mode',modeId:'run'},{op:'property',boardId:'load',key:'resistanceOhms',value:1000},{op:'write',pinId:'OUT',value:'high'},{op:'halt'}])),input,{durationSeconds:2,stepSeconds:2});
  expect(result.samples.map(s=>s.timeSeconds)).toEqual([0,1,2]);expect(result.samples[0]!.inputPowerMw).toBeCloseTo(3.3,1);const high=3.3*.01+3.3*(3.3/1025.002);expect(result.samples[1]!.inputPowerMw).toBeCloseTo(high*1000,1);expect(result.energyWh/((.0033+high)/3600)).toBeCloseTo(1,2);
 });
 it('resets GPIO and instruction state on power loss, then schedules a fresh wait after power returns',()=>{
  const result=runPowerTimeline(fixture(blink),input,{durationSeconds:1.5,stepSeconds:1.5,events:[{timeSeconds:.25,powered:false},{timeSeconds:.75,powered:true}]});
  expect(result.samples.map(s=>s.timeSeconds)).toEqual([0,.25,.75,1.25,1.5]);expect(result.samples[1]!.inputPowerMw).toBe(0);expect(result.samples[2]!.programStates!.m!.wakeAtSeconds).toBe(1.25);expect(result.samples[2]!.inputPowerMw).toBeGreaterThan(result.samples[4]!.inputPowerMw*5);
 });
 it('flags a program fault as an invalid scenario and bounds loops without hanging the solver',()=>{
  const result=runPowerTimeline(fixture(program([{op:'jump',target:0}])),input,{durationSeconds:1,stepSeconds:1});expect(result.complete).toBe(false);expect(result.samples.every(s=>!s.valid)).toBe(true);expect(result.issues.join(' ')).toContain('budget');
 });
});

it('behavior-issued PD request is consumed once, changes real load voltage after transition and charges both primary sources',()=>{
 const spec=fixture(program([{op:'wait',seconds:.1},{op:'command',boardId:'pd',domain:'management',value:{type:'request',offerId:'fixed9',voltageV:9,currentMa:1000}},{op:'halt'}]));
 spec.boards.push({id:'pdload',kind:'resistor',props:{resistanceOhms:1000}});spec.wires!.push(wire('pd.VOUT','pdload.A'),wire('pdload.B','pd.GND'));
 const result=runPowerTimeline(spec,input,{durationSeconds:.3,stepSeconds:.3});expect(result.samples.map(s=>s.timeSeconds)).toEqual([0,.1,.125,.3]);
 const watts=(v:number)=>v*v*1000.002/(1000.102*1000.102),expected=(.0033*.3+watts(5)*.125+watts(9)*.175)/3600;
 expect(result.energyWh/expected).toBeCloseTo(1,3);const state=result.samples.at(-1)!.runtimeStates!.pd as{management:{phase:string;contract:{voltageV:number};log:string[]}};expect(state.management.phase).toBe('contract');expect(state.management.contract.voltageV).toBe(9);expect(state.management.log.filter(line=>line.startsWith('Request:'))).toHaveLength(1);
});
