import {z} from 'zod';
import {boardToLibrarySpec,normalizeWiringSpec,type NormalizedBoard,type NormalizedDiagram} from './schema.js';
import {simulateDiagram,type SimulationInputState,type SimulationResult} from './simulate.js';
import {getComponentGuide} from './parts/properties.js';
import {validateRuntimeData,validateCircuitRuntimeCommands} from './runtimeModels.js';
import {isPartGpioPin} from './parts/registry.js';
import {BehaviorProgramSchema,type BehaviorProgramInput,type BehaviorProgram} from "./behaviorProgramSchema.js";
export * from "./behaviorProgramSchema.js";


export interface BehaviorProgramState{pc:number;wakeAtSeconds:number;registers:Record<string,number>;halted:boolean;powered:boolean;executed:number;error?:string}
export interface BehaviorActions{gpioDrive:Record<string,'high'|'low'>;clearGpio:string[];selectedMode?:string;componentProps:Record<string,Record<string,string|number|boolean>>;runtimeCommands:Record<string,Record<string,unknown>>}
export function initialBehaviorState(program:BehaviorProgramInput):BehaviorProgramState{const p=BehaviorProgramSchema.parse(program);return{pc:0,wakeAtSeconds:0,registers:{...p.registers},halted:false,powered:false,executed:0};}
export function validateBehaviorProgram(board:NormalizedBoard):string[]{
 const p=board.behaviorProgram;if(!p)return [];
 const errors:string[]=[];
 for(const[i,instruction]of p.instructions.entries()){
  if(instruction.op==='read'||instruction.op==='write'){
   const pin=board.pins.find(pin=>pin.id===instruction.pinId);
   if(!pin||pin.unused)errors.push(`Instruction${i} references a missing/unused contact ${instruction.pinId}.`);
   else if(instruction.op==='write'&&!isPartGpioPin(board,pin))errors.push(`Instruction${i} cannot drive ${instruction.pinId}.`);
   if(instruction.op==='read'&&instruction.returnPinId&&!board.pins.some(pin=>pin.id===instruction.returnPinId&&!pin.unused))errors.push(`Instruction${i} references an invalid return.`);
  }
  if(instruction.op==='mode'){const profile=board.powerProfile;if(!profile||!('modes'in profile)||!profile.modes.some(mode=>mode.id===instruction.modeId))errors.push(`Instruction${i} references unknown mode ${instruction.modeId}.`);}
 }
 return errors;
}
export function executeBehaviorProgram(diagram:NormalizedDiagram,board:NormalizedBoard,input:SimulationInputState,point:SimulationResult,timeSeconds:number,previous?:BehaviorProgramState):{state:BehaviorProgramState;actions:BehaviorActions;issues:string[]}{
 const p=board.behaviorProgram;if(!p)throw new Error('No behavior program assigned.');
 if(!Number.isFinite(timeSeconds)||timeSeconds<0)throw new Error('Program time must be finite and nonnegative.');
 const errors=validateBehaviorProgram(board);if(errors.length)throw new Error(errors.join(' '));
 if(previous)validateRuntimeData(previous);
 let state=previous?structuredClone(previous):initialBehaviorState(p);
 if(!state.registers||typeof state.registers!=='object'||Array.isArray(state.registers)||state.error!==undefined&&typeof state.error!=='string')throw new Error('Invalid saved behavior state.');
 if(!Number.isInteger(state.pc)||state.pc<0||state.pc>p.instructions.length||!Number.isSafeInteger(state.executed)||state.executed<0||typeof state.halted!=='boolean'||typeof state.powered!=='boolean'||!Number.isFinite(state.wakeAtSeconds)||state.wakeAtSeconds<0||Object.keys(state.registers).length>128||Object.keys(state.registers).some(key=>['__proto__','constructor','prototype'].includes(key))||Object.values(state.registers).some(v=>!Number.isFinite(v)||Math.abs(v)>1e12))throw new Error('Invalid saved behavior state.');
 const actions:BehaviorActions={gpioDrive:{},clearGpio:[],componentProps:{},runtimeCommands:{}},issues:string[]=[];
 const finish=()=>{
  if(!state.error&&Object.keys(actions.componentProps).length)try{
   const candidate=normalizeWiringSpec({title:diagram.title,boards:diagram.boards.map(b=>({...boardToLibrarySpec(b),id:b.id,props:{...b.props,...actions.componentProps[b.id]}})),wires:diagram.wires.map(w=>({from:w.fromRef,to:w.toRef,electrical:w.electrical}))});
   simulateDiagram(candidate,{...input,runtimeCommands:{}});
  }catch(error){state.error=error instanceof Error?error.message:String(error);state.halted=true;issues.push(`${board.id}: ${state.error}`);}
  return{state,actions:state.error?{gpioDrive:{},clearGpio:[],componentProps:{},runtimeCommands:{}}:actions,issues};
 };
 const powered=input.powered&&point.boardStates[board.id]?.active===true;
 if(!p.enabled)return{state,actions,issues};
 if(!powered){if(p.resetOnPowerLoss){state=initialBehaviorState(p);actions.clearGpio=[...new Set(p.instructions.flatMap(i=>i.op==='write'?[`${board.id}.${i.pinId}`]:[]))];}else state.powered=false;return{state,actions,issues};}
 state.powered=true;if(state.halted||state.wakeAtSeconds>timeSeconds+1e-12)return{state,actions,issues};
 const value=(o:number|{register:string})=>typeof o==='number'?o:Object.hasOwn(state.registers,o.register)?state.registers[o.register]!:0;
 const readRegister=(register:string,v:number)=>{if(!Number.isFinite(v)||Math.abs(v)>1e12)throw new Error('Program arithmetic is outside its finite numerical domain.');if(!Object.hasOwn(state.registers,register)&&Object.keys(state.registers).length>=128)throw new Error('Program register limit exceeded.');state.registers[register]=v;};
 try{for(let n=0;n<4096;n++){
  const instruction=p.instructions[state.pc];if(!instruction){state.halted=true;break;}state.pc++;if(state.executed>=1e12)throw new Error('Program lifetime instruction limit exceeded.');state.executed++;
  if(instruction.op==='set')readRegister(instruction.register,value(instruction.value));
  else if(instruction.op==='math'){const a=value(instruction.left),b=value(instruction.right);readRegister(instruction.register,instruction.operator==='add'?a+b:instruction.operator==='subtract'?a-b:instruction.operator==='multiply'?a*b:instruction.operator==='divide'?a/b:instruction.operator==='min'?Math.min(a,b):Math.max(a,b));}
  else if(instruction.op==='read'){
   const ref=`${board.id}.${instruction.pinId}`,ret=`${board.id}.${instruction.returnPinId??board.pins.find(pin=>pin.role==='gnd')?.id}`;
   const a=point.pinVoltages[ref],b=point.pinVoltages[ret];
   if(a==null||b==null||point.pinIslandIds[ref]!==point.pinIslandIds[ret]){issues.push(`Program ${board.id} read an undriven or isolated input ${instruction.pinId}.`);state.error=issues.at(-1);state.halted=true;break;}
   readRegister(instruction.register,instruction.mode==='voltage'?a-b:a-b>=(instruction.thresholdV??(board.voltage?.min??3.3)/2)?1:0);
  }
  else if(instruction.op==='input'){const target=diagram.boardMap.get(instruction.boardId??board.id);if(!target)throw new Error('Unknown behavior input component.');const raw=target.props?.[instruction.key];if(typeof raw!=='number'&&typeof raw!=='boolean')throw new Error('Behavior input must be a configured numeric/boolean property.');readRegister(instruction.register,Number(raw));}
  else if(instruction.op==='write'){const ref=`${board.id}.${instruction.pinId}`,old=actions.gpioDrive[ref]??input.gpioDrive[ref]??'low';actions.gpioDrive[ref]=instruction.value==='toggle'?(old==='high'?'low':'high'):instruction.value;}
  else if(instruction.op==='mode')actions.selectedMode=instruction.modeId;
  else if(instruction.op==='property'){const id=instruction.boardId??board.id;const target=diagram.boardMap.get(id);if(!target)throw new Error('Unknown behavior property target.');const def=getComponentGuide(target)?.properties.find(p=>p.key===instruction.key);if(def){const v=instruction.value;if(def.type==='number'&&(typeof v!=='number'||def.min!==undefined&&v<def.min||def.max!==undefined&&v>def.max)||def.type==='select'&&typeof def.defaultValue!=='boolean'&&!def.options?.some(o=>o.value===v))throw new Error(`Property ${instruction.key} is outside its declared domain.`);}actions.componentProps[id]={...actions.componentProps[id],[instruction.key]:instruction.value};}
  else if(instruction.op==='command'){const id=instruction.boardId??board.id;if(!diagram.boardMap.has(id))throw new Error('Unknown behavior command target.');validateCircuitRuntimeCommands(diagram,{[id]:{[instruction.domain]:instruction.domain==='management'?[instruction.value]:instruction.value}});const prior=actions.runtimeCommands[id]??{};actions.runtimeCommands[id]={...prior,[instruction.domain]:instruction.domain==='management'?[...(Array.isArray(prior.management)?prior.management:[]),instruction.value]:instruction.value};}
  else if(instruction.op==='wait'){state.wakeAtSeconds=timeSeconds+instruction.seconds;return finish();}
  else if(instruction.op==='jump')state.pc=instruction.target;
  else if(instruction.op==='branch'){const a=Object.hasOwn(state.registers,instruction.register)?state.registers[instruction.register]!:0,b=instruction.value;if(instruction.operator==='eq'?a===b:instruction.operator==='ne'?a!==b:instruction.operator==='lt'?a<b:instruction.operator==='le'?a<=b:instruction.operator==='gt'?a>b:a>=b)state.pc=instruction.target;}
  else if(instruction.op==='halt'){state.halted=true;break;}
  if(n===4095)throw new Error('Program instruction budget exhausted; insert a wait or halt.');
 }}catch(error){state.error=error instanceof Error?error.message:String(error);state.halted=true;issues.push(`${board.id}: ${state.error}`);}
 return finish();
}
