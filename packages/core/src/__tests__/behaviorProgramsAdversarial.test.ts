import {describe,expect,it} from 'vitest';
import {normalizeWiringSpec,simulateDiagram,DEFAULT_SIMULATION_INPUT,type WiringSpecInput} from '../index.js';
import {BehaviorProgramSchema,executeBehaviorProgram,initialBehaviorState,type BehaviorProgramInput,type BehaviorProgramState} from '../behaviorPrograms.js';
const input={...DEFAULT_SIMULATION_INPUT,powered:true,requireExplicitPowerSource:true};
function fixture(program:BehaviorProgramInput):WiringSpecInput{return{title:'Adversarial behavior fixture',boards:[
 {id:'s',kind:'psu',props:{outputVoltageV:3.3}},
 {id:'m',kind:'mcu',voltage:'3.3V',behaviorProgram:program,pins:{left:[{id:'VCC',role:'power_vcc',voltage:'3.3V'},{id:'GND',role:'gnd'}],right:[{id:'OUT',role:'gpio',voltage:'3.3V'}]},powerProfile:{version:1,kind:'system',selectedMode:'normal',logic:{supplyPinId:'VCC',returnPinId:'GND',minVoltageV:2,maxVoltageV:4},modes:[{id:'normal',loads:[{id:'own',pinId:'VCC',returnPinId:'GND',nominalVoltageV:3.3,minVoltageV:2,maxVoltageV:4,model:{type:'constant-current',typicalMa:1,peakMa:1}}]}]}},
 {id:'r',kind:'resistor',props:{resistanceOhms:100}},
],wires:[{from:'s.V5',to:'m.VCC'},{from:'s.GND',to:'m.GND'}]};}
function execute(program:BehaviorProgramInput,state?:BehaviorProgramState){const d=normalizeWiringSpec(fixture(program)),b=d.boardMap.get('m')!,point=simulateDiagram(d,input);return executeBehaviorProgram(d,b,input,point,0,state);}
describe('behavior VM adversarial bounds and atomic output actions',()=>{
 it('does not bypass the128registerlimit through inherited Object names',()=>{
  const program:BehaviorProgramInput={version:1,registers:Object.fromEntries(Array.from({length:128},(_,i)=>[`r${i}`,i])),instructions:[{op:'write',pinId:'OUT',value:'high'},{op:'set',register:'toString',value:1},{op:'halt'}]};
  const result=execute(program);expect(result.state.halted).toBe(true);expect(result.issues.join(' ')).toMatch(/register|reserved/i);expect(result.actions.gpioDrive).toEqual({});expect(Object.keys(result.state.registers).length).toBeLessThanOrEqual(128);
 });
 it('rejects oversized savedregistermaps before executing writes',()=>{
  const program:BehaviorProgramInput={version:1,instructions:[{op:'write',pinId:'OUT',value:'high'}]},state=initialBehaviorState(program);
  state.registers=Object.fromEntries(Array.from({length:129},(_,i)=>[`r${i}`,i]));expect(()=>execute(program,state)).toThrow(/state|register/i);
 });
 it('rejects reserved names in operand register references as well as destinations',()=>{
  for(const register of ['__proto__','constructor','prototype'])expect(BehaviorProgramSchema.safeParse({version:1,instructions:[{op:'set',register:'r',value:{register}},{op:'halt'}]}).success).toBe(false);
 });
 it.each([{boardId:'r',key:'resistanceOhms',value:-1},{boardId:'s',key:'outputVoltageV',value:49}])('discards earlier actions when a property violates its target component domain: $key',property=>{
  const result=execute({version:1,instructions:[{op:'write',pinId:'OUT',value:'high'},{op:'property',...property},{op:'halt'}]});
  expect(result.state.halted).toBe(true);expect(result.state.error).toBeTruthy();expect(result.actions.gpioDrive).toEqual({});expect(result.actions.componentProps).toEqual({});
 });
 it('does not overflow its lifetime instruction counter beyond safe integers',()=>{
  const program:BehaviorProgramInput={version:1,instructions:[{op:'write',pinId:'OUT',value:'high'},{op:'halt'}]},state=initialBehaviorState(program);state.executed=Number.MAX_SAFE_INTEGER;
  const result=execute(program,state);expect(Number.isSafeInteger(result.state.executed)).toBe(true);expect(result.state.error).toBeTruthy();expect(result.actions.gpioDrive).toEqual({});
 });
 it('keeps previous valid wake actions unchanged when the later wake faults',()=>{
  const program:BehaviorProgramInput={version:1,instructions:[{op:'write',pinId:'OUT',value:'high'},{op:'wait',seconds:1},{op:'write',pinId:'OUT',value:'low'},{op:'math',register:'bad',left:1,right:0,operator:'divide'}]};
  const first=execute(program),d=normalizeWiringSpec(fixture(program)),b=d.boardMap.get('m')!,prior=JSON.stringify(first.state),next=executeBehaviorProgram(d,b,{...input,gpioDrive:{'m.OUT':'high'}},simulateDiagram(d,input),1,first.state);
  expect(first.actions.gpioDrive).toEqual({'m.OUT':'high'});expect(next.actions.gpioDrive).toEqual({});expect(next.state.halted).toBe(true);expect(JSON.stringify(first.state)).toBe(prior);
 });
});
