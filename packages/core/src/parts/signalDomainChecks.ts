import type {NormalizedBoard,NormalizedDiagram,NormalizedPin,NormalizedWire,VoltageRange} from '../schema.js';
import type {SimulationInputState} from '../simulate.js';
import {buildPowerAvailability} from '../powerAccounting.js';
import {getSignalDomains,getPinSignalDomain,signalDomainVoltageRange,type SignalDomainState} from '../signalDomains.js';
import {buildContinuityGraph} from './connectivity.js';
import {buildSourceReferences} from './sourceReferences.js';
import {getPartCableReturn} from './power.js';

/** Evaluate the proposed complete topology without mutating the working circuit. */
function proposedDiagram(diagram:NormalizedDiagram,proposed?:readonly[string,string]):NormalizedDiagram {
 if(!proposed)return diagram;const [a,b]=proposed.map(ref=>diagram.pinMap.get(ref));if(!a||!b)return diagram;
 const wire:NormalizedWire={id:'__signal_domain_proposed__',stableKey:'__signal_domain_proposed__',fromRef:a.ref,toRef:b.ref,fromBoardId:a.boardId,toBoardId:b.boardId,fromPinId:a.id,toPinId:b.id,inferredPresetId:null,groups:[],isPower:false};
 return {...diagram,wires:[...diagram.wires,wire]};
}
/** Nominal planning resolves actual enabled supply paths and common returns.
 * A printed VIN range does not assert that any particular voltage is present. */
export function createSignalDomainContext(original:NormalizedDiagram,input:SimulationInputState,proposed?:readonly[string,string],voltage?:(ref:string)=>number|null,terminalConnected?:(board:NormalizedBoard,id:string,options?:{direct?:boolean})=>boolean){
 const diagram=proposedDiagram(original,proposed),availability=buildPowerAvailability(diagram,input,voltage,terminalConnected),references=buildSourceReferences(diagram,input),byPin=new Map<string,SignalDomainState>();
 const byBoard=new Map<string,SignalDomainState[]>();
 for(const board of diagram.boards){
  const states=getSignalDomains(board).map(domain=>{
   const positive=`${board.id}.${domain.supplyPinId}`,negative=`${board.id}.${domain.returnPinId}`,sources=availability.findSupplies(positive,negative);
   const values=sources.map(source=>source.voltageV+(references.difference(source.returnRef,negative)??0));
   const conflict=values.length>1&&values.some(v=>Math.abs(v-values[0]!)>1e-6);
   const nominal=availability.hasClosedSupplyPath(positive,negative)?references.difference(positive,negative):null;
   const resolved=values[0]??nominal;
   const voltageV=!conflict&&availability.hasClosedSupplyPath(positive,negative)&&resolved!==null&&Number.isFinite(resolved)?resolved:null;
   const state:SignalDomainState={...domain,pinIds:[...domain.pinIds],voltageV,status:conflict?'conflict':voltageV!==null?'known':'unknown',sourceRefs:sources.map(source=>source.pinRef)};
   for(const id of domain.pinIds)byPin.set(`${board.id}.${id}`,state);return state;
  });if(states.length)byBoard.set(board.id,states);
 }
 return {diagram,availability,references,byPin,byBoard,range:(pin:NormalizedPin):VoltageRange|null=>{const domain=byPin.get(pin.ref);return domain?signalDomainVoltageRange(domain):null;}};
}
export type SignalDomainContext=ReturnType<typeof createSignalDomainContext>;
export interface SignalDomainIssue {key:string;kind:'overvoltage'|'unknown'|'conflict';message:string;boardIds:string[];wireIds:string[]}

/** Net-level high-state exposure, including connector bonds. Level shifters do
 * not merge their isolated host domains through this conductive graph. */
export function findSignalDomainIssues(diagram:NormalizedDiagram,input:SimulationInputState,proposed?:readonly[string,string],provided?:SignalDomainContext):SignalDomainIssue[]{
 if(!diagram.boards.some(board=>getSignalDomains(board).length))return [];
 const context=provided??createSignalDomainContext(diagram,input,proposed),graph=buildContinuityGraph(context.diagram,input),issues:SignalDomainIssue[]=[],seen=new Set<string>();
 for(const board of context.diagram.boards)for(const domain of context.byBoard.get(board.id)??[])for(const pinId of domain.pinIds){
  const ref=`${board.id}.${pinId}`,path=graph.walk([ref]);
  const targets=[...path.refs].map(ref=>context.diagram.pinMap.get(ref)!).filter(pin=>pin.ref!==ref&&!pin.role.startsWith('power_')&&pin.role!=='gnd');
  if(!targets.length)continue;
  if(domain.status!=='known'){
   const key=JSON.stringify([board.id,domain.supplyPinId,domain.status,...[...path.refs].sort()]);if(seen.has(key))continue;seen.add(key);
   issues.push({key,kind:domain.status==='conflict'?'conflict':'unknown',message:`${board.name} ${pinId} follows ${domain.supplyPinId} relative to ${domain.returnPinId}, but its ${domain.status==='conflict'?'conflicting supplies do not establish one bus voltage':'wired supply/return does not establish a known bus voltage'}. Connect a known compatible supply and shared return before validating the host bus.`,boardIds:[...new Set([board.id,...targets.map(pin=>pin.boardId)])],wireIds:[...path.wireIds]});continue;
  }
  for(const target of targets){
   const targetBoard=context.diagram.boardMap.get(target.boardId)!,targetDomain=context.byPin.get(target.ref);
   const limit=targetDomain?signalDomainVoltageRange(targetDomain):target.voltage??targetBoard.voltage;
   if(!limit)continue;
   const grounds=targetBoard.pins.filter(pin=>pin.role==='gnd');
   const commonGround=grounds[0]&&grounds.every(pin=>context.references.difference(pin.ref,grounds[0]!.ref)===0)?grounds[0]!.id:undefined;
   const targetReturn=getPinSignalDomain(targetBoard,target.id)?.returnPinId??getPartCableReturn(targetBoard,target.id)?.id??commonGround;
   const offset=targetReturn?context.references.difference(`${board.id}.${domain.returnPinId}`,`${targetBoard.id}.${targetReturn}`):null;
   if(offset===null)continue; // The independent missing-common-ground rule diagnoses this.
   const high=domain.voltageV!+offset;if(high<=limit.max+Math.max(1,Math.abs(high))*1e-7)continue;
   const key=JSON.stringify([ref,target.ref].sort());if(seen.has(key))continue;seen.add(key);
   issues.push({key,kind:'overvoltage',message:`${board.name} ${pinId} HIGH follows ${domain.supplyPinId}: ${Number(high.toFixed(6))}V relative to ${targetBoard.name}'s return, above ${target.label}'s declared ${limit.max}V maximum. Use a compatible supply or an actual level shifter; a wire note does not provide voltage translation.`,boardIds:[...new Set([board.id,target.boardId])],wireIds:[...path.wireIds]});
  }
 }
 return issues;
}
