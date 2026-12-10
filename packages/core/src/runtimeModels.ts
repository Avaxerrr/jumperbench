import type {NormalizedBoard,NormalizedDiagram} from './schema.js';
import type {SimulationInputState,SimulationResult} from './simulate.js';
import type {PartRuntimeContext} from './parts/types.js';
import {getPartPowerConnections,getPartCableReturn} from './parts/power.js';
import {getPartSimulation} from './parts/registry.js';

/** Runtime state is bounded JSON data, never source code or a solver workspace. */
export function validateRuntimeData(value:unknown):void {
 let size=0;
 const visit=(node:unknown,depth:number):void=>{
  if(++size>32768||depth>16)throw new Error('Device runtime data exceeds the supported size/depth.');
  if(node===null||typeof node==='string'&&node.length<=8192||typeof node==='boolean')return;
  if(typeof node==='number'&&Number.isFinite(node))return;
  if(Array.isArray(node)){if(node.length>4096)throw new Error('Runtime array too large.');node.forEach(item=>visit(item,depth+1));return;}
  if(typeof node==='object'&&node&&(Object.getPrototypeOf(node)===Object.prototype||Object.getPrototypeOf(node)===null)){
   for(const[key,item]of Object.entries(node)){if(['__proto__','constructor','prototype'].includes(key))throw new Error('Unsafe runtime key.');visit(item,depth+1);}return;
  }
  throw new Error('Runtime data must contain finite JSON values.');
 };visit(value,0);
}

/** Preserve command order when multiple events target one board at one instant.
 * Command arrays append; independent domains and declared control fields merge. */
export function mergeRuntimeCommands(previous:Record<string,unknown>|undefined,next:Record<string,unknown>):Record<string,unknown>{
 const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
 const merge=(a:unknown,b:unknown):unknown=>{
  if(Array.isArray(a)&&Array.isArray(b))return [...a,...b];
  if(record(a)&&record(b)){const out={...a};for(const[key,value]of Object.entries(b))out[key]=key in out?merge(out[key],value):structuredClone(value);return out;}
  return structuredClone(b);
 };
 validateRuntimeData(previous??{});validateRuntimeData(next);
 const merged=merge(previous??{},next) as Record<string,unknown>;validateRuntimeData(merged);return merged;
}

export function validateCircuitRuntimeCommands(diagram:NormalizedDiagram,commands:Record<string,unknown>|undefined):void{
 validateRuntimeData(commands??{});
 for(const[id,value]of Object.entries(commands??{})){
  const board=diagram.boardMap.get(id);if(!board)throw new Error(`Unknown runtime command target ${id}.`);
  validateRuntimeData(value);const runtime=getPartSimulation(board)?.runtime;
  if(!runtime)throw new Error(`Component ${id} has no runtime command model.`);
  if(!runtime.validateCommands)throw new Error(`Component ${id} has no runtime command interface; configure its properties or wired inputs instead.`);
  runtime.validateCommands(board,value);
 }
}

export function initialCircuitRuntime(diagram:NormalizedDiagram,input:SimulationInputState):Record<string,unknown>{
 const states:Record<string,unknown>={};
 for(const[id,value]of Object.entries(input.runtimeStates??{})){if(!diagram.boardMap.has(id))throw new Error(`Unknown runtime component ${id}.`);validateRuntimeData(value);states[id]=structuredClone(value);}
 for(const board of diagram.boards){const runtime=getPartSimulation(board)?.runtime;if(runtime&&states[board.id]===undefined){const value=runtime.initialState(board);validateRuntimeData(value);states[board.id]=value;}}
 validateCircuitRuntimeCommands(diagram,input.runtimeCommands);
 return states;
}

/** Conductive reachability excludes the component's own consuming ports. */
export function externallyConnectedTerminal(diagram:NormalizedDiagram,input:SimulationInputState,board:NormalizedBoard,pinId:string,options:{direct?:boolean}={}):boolean{
 if(options.direct)return diagram.wires.some(w=>w.fromRef===`${board.id}.${pinId}`&&w.toBoardId!==board.id||w.toRef===`${board.id}.${pinId}`&&w.fromBoardId!==board.id);
 const graph=new Map<string,string[]>(),connect=(a:string,b:string)=>{graph.set(a,[...(graph.get(a)??[]),b]);graph.set(b,[...(graph.get(b)??[]),a]);};
 for(const wire of diagram.wires){const a=diagram.pinMap.get(wire.fromRef)!,b=diagram.pinMap.get(wire.toRef)!;
  if(a.role==='usb_power'&&b.role==='usb_power'&&[a,b].some(pin=>input.mcuUsbPower?.[pin.boardId]===false))continue;connect(a.ref,b.ref);}
 for(const other of diagram.boards)for(const[a,b]of getPartPowerConnections(other,input))connect(`${other.id}.${a}`,`${other.id}.${b}`);
 const queue=[`${board.id}.${pinId}`],seen=new Set<string>();
 for(let i=0;i<queue.length;i++){const ref=queue[i]!;if(seen.has(ref))continue;seen.add(ref);const pin=diagram.pinMap.get(ref);if(pin&&pin.boardId!==board.id)return true;queue.push(...(graph.get(ref)??[]));}
 return false;
}

export function circuitRuntimeContext(diagram:NormalizedDiagram,input:SimulationInputState,result:SimulationResult,board:NormalizedBoard,elapsedSeconds:number,timeSeconds:number):PartRuntimeContext{
 return {board,input,state:input.runtimeStates?.[board.id],elapsedSeconds,timeSeconds,
  voltage:id=>result.pinVoltages[`${board.id}.${id}`]??null,
  terminalConnected:(id,options)=>externallyConnectedTerminal(diagram,input,board,id,options),
  boardState:result.boardStates[board.id],sourceCurrentMa:id=>result.sourcePower?.filter(source=>source.pinRef===`${board.id}.${id}`).reduce((sum,source)=>sum+source.currentMa,0)??0};
}
export function advanceCircuitRuntime(diagram:NormalizedDiagram,input:SimulationInputState,result:SimulationResult,elapsedSeconds:number,timeSeconds:number):Record<string,unknown>{
 if(!Number.isFinite(elapsedSeconds)||elapsedSeconds<0||!Number.isFinite(timeSeconds)||timeSeconds<0)throw new Error('Runtime time must be finite and nonnegative.');
 const states=initialCircuitRuntime(diagram,input);
 for(const board of diagram.boards){const runtime=getPartSimulation(board)?.runtime;if(!runtime)continue;const context=circuitRuntimeContext(diagram,{...input,runtimeStates:states},result,board,elapsedSeconds,timeSeconds);const next=runtime.advance(context);validateRuntimeData(next);states[board.id]=next;}
 return states;
}
export function nextCircuitRuntimeBoundary(diagram:NormalizedDiagram,input:SimulationInputState,result:SimulationResult,timeSeconds:number):number|undefined{
 let next=Infinity;
 for(const board of diagram.boards){const runtime=getPartSimulation(board)?.runtime;if(!runtime?.nextEventSeconds)continue;const delay=runtime.nextEventSeconds(circuitRuntimeContext(diagram,input,result,board,0,timeSeconds));if(delay!==undefined){if(!Number.isFinite(delay)||delay<=0)throw new Error(`Invalid next runtime boundary for ${board.id}.`);next=Math.min(next,delay);}}
 return Number.isFinite(next)?next:undefined;
}
