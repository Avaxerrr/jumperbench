import type {NormalizedBoard,NormalizedDiagram} from './schema.js';
import type {SimulationInputState,SimulatedBoardState} from './simulate.js';
import type {PartRuntimeContext,PartSimulationContext,PartReadoutContext} from './parts/types.js';
import {applyPowerManagement,advancePowerManagement,createPowerManagementState,PowerManagementStateSchema,PowerManagementCommandSchema,resolveManagementSource,resolvePowerManagement,type PowerManagementState} from './powerManagement.js';
import {initialChargingRuntime,advanceChargingRuntime,nextChargingRuntimeBoundary,stampCharging,readCharging,chargingConnections,ChargerCommandSchema,ProtectionCommandSchema} from './chargingSimulation.js';

const domains=(value:unknown):Record<string,unknown>=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
const originalDiagrams=new WeakMap<NormalizedDiagram,NormalizedDiagram>();
export function validatePowerRuntimeCommands(board:NormalizedBoard,value:unknown):void{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error(`Power runtime commands for ${board.id} need a domain object.`);
 const p=board.powerProfile;
 for(const[key,command]of Object.entries(value)){
  if(p?.kind!=='system'||!['management','charger','protection'].includes(key)||!p[key as 'management'|'charger'|'protection'])throw new Error(`Component ${board.id} does not support runtime command domain ${key}.`);
  if(key==='management'){
   if(!Array.isArray(command)||command.length>128)throw new Error('Management commands need an ordered array of at most128 entries.');
   command.forEach(item=>PowerManagementCommandSchema.parse(item));
  }else if(key==='charger')ChargerCommandSchema.parse(command);else ProtectionCommandSchema.parse(command);
 }
}
export function managementState(board:NormalizedBoard,input:SimulationInputState):PowerManagementState|undefined{
 const p=board.powerProfile;if(p?.kind!=='system'||!p.management)return undefined;
 const state=domains(input.runtimeStates?.[board.id]).management;
 return state===undefined?createPowerManagementState(p.management,input.simulationTimeSeconds??0):PowerManagementStateSchema.parse(state);
}
export function managedSource(board:NormalizedBoard,input:SimulationInputState){const p=board.powerProfile,state=managementState(board,input);return p?.kind==='system'&&p.management&&state?resolveManagementSource(p.management,state):undefined;}
export function resolveManagedDiagram(diagram:NormalizedDiagram,input:SimulationInputState):NormalizedDiagram{
 diagram=originalDiagrams.get(diagram)??diagram;
 let changed=false;
 const boards=diagram.boards.map(board=>{const p=board.powerProfile,state=managementState(board,input);if(p?.kind!=='system'||!p.management||!state)return board;
  const profile=applyPowerManagement(p,state);changed=true;
  return {...board,powerProfile:{...profile,converters:profile.converters.map(stage=>stage.output.voltageV>0?stage:{...stage,enabled:false})}};
 });
 if(!changed)return diagram;const result={...diagram,boards,boardMap:new Map(boards.map(board=>[board.id,board]))};originalDiagrams.set(result,diagram);return result;
}
export function initialPowerRuntime(board:NormalizedBoard):Record<string,unknown>{
 const p=board.powerProfile;return {...initialChargingRuntime(board),...(p?.kind==='system'&&p.management?{management:createPowerManagementState(p.management)}:{})};
}
function managementInput(ctx:PartRuntimeContext){
 if(ctx.input.runtimeCommands?.[ctx.board.id]!==undefined)validatePowerRuntimeCommands(ctx.board,ctx.input.runtimeCommands[ctx.board.id]);
 const command=domains(ctx.input.runtimeCommands?.[ctx.board.id]).management;
 const commands=command===undefined?[]:Array.isArray(command)?command:[command];commands.forEach(c=>PowerManagementCommandSchema.parse(c));
 const source=managedSource(ctx.board,{...ctx.input,runtimeStates:{...ctx.input.runtimeStates,[ctx.board.id]:ctx.state}});
 return {timeSeconds:ctx.timeSeconds,powered:ctx.input.powered,commands,sourceCurrentMa:source?ctx.sourceCurrentMa(source.pinId):0,pinVoltages:Object.fromEntries(ctx.board.pins.map(pin=>[pin.id,ctx.voltage(pin.id)]))};
}
export function advancePowerRuntime(ctx:PartRuntimeContext):Record<string,unknown>{
 const p=ctx.board.powerProfile,previous=domains(ctx.state),next={...previous,...advanceChargingRuntime(ctx)};
 if(p?.kind==='system'&&p.management)next.management=advancePowerManagement(p.management,managementState(ctx.board,{...ctx.input,runtimeStates:{...ctx.input.runtimeStates,[ctx.board.id]:ctx.state}}),managementInput(ctx)).state;
 return next;
}
export function nextPowerRuntimeBoundary(ctx:PartRuntimeContext):number|undefined{
 const p=ctx.board.powerProfile,times:number[]=[];const charging=nextChargingRuntimeBoundary(ctx);if(charging!==undefined)times.push(charging);
 if(p?.kind==='system'&&p.management){const result=advancePowerManagement(p.management,managementState(ctx.board,ctx.input),{...managementInput(ctx),commands:[]});if(result.nextBoundarySeconds!==undefined&&result.nextBoundarySeconds>ctx.timeSeconds)times.push(result.nextBoundarySeconds-ctx.timeSeconds);}
 return times.filter(t=>Number.isFinite(t)&&t>1e-12).sort((a,b)=>a-b)[0];
}
export function powerRuntimeConnections(board:NormalizedBoard):Array<readonly[string,string]>{const pairs=chargingConnections(board),p=board.powerProfile;if(p?.kind==='system'&&p.management&&p.management.kind!=='sequencer')pairs.push([p.management.pinId,p.management.returnPinId]);return pairs;}
export function stampPowerRuntime(ctx:PartSimulationContext):void{
 stampCharging(ctx);const source=managedSource(ctx.board,ctx.input);if(source?.enabled&&source.voltageV>0){const profile=ctx.board.powerProfile;ctx.source(source.pinId,source.returnPinId,source.voltageV,source.resistanceOhms,{shortCircuitMa:Math.max(source.maxCurrentMa*2,1),...(source.transitioning&&profile?.kind==='system'&&profile.management?.kind==='poe'?{currentLimitMa:source.maxCurrentMa}:{})});
  const p=ctx.board.powerProfile,state=managementState(ctx.board,ctx.input);if(p?.kind==='system'&&p.management&&state){const extra=resolvePowerManagement(p.management,state).additionalLoadMa;if(extra&&extra>0)ctx.current(source.pinId,source.returnPinId,extra/1000);}
 }
}
export function readPowerRuntime(ctx:PartReadoutContext):Partial<SimulatedBoardState>{
 const charging=readCharging(ctx),p=ctx.board.powerProfile,state=managementState(ctx.board,ctx.input);if(p?.kind!=='system'||!p.management||!state)return charging;
 const snapshot=resolvePowerManagement(p.management,state),source=snapshot.source;
 for(const message of snapshot.issues)ctx.alerts.push({severity:'warning',code:'profile-range',boardId:ctx.board.id,message:`${ctx.board.name}: ${message}`});
 if(source?.enabled&&ctx.sourceCurrentMa(source.pinId)>source.maxCurrentMa+.01)ctx.alerts.push({severity:'warning',code:'profile-overload',boardId:ctx.board.id,message:`${ctx.board.name}: source demand exceeds the negotiated/configured ${source.maxCurrentMa}mA allocation.`});
 return {...charging,...(source?{active:source.enabled&&source.voltageV>0,status:source.enabled?'powered' as const:'idle' as const,voltageV:source.voltageV,currentMa:ctx.sourceCurrentMa(source.pinId)}:{}),detail:`${p.management.kind.toUpperCase()} · ${state.phase.toUpperCase()}`};
}
