import {z} from 'zod';
import type {NormalizedBoard,VoltageRange} from './schema.js';

const pin=z.string().trim().min(1).max(256);
/** Host-facing pull-up/logic HIGH follows this actual supply relative to its
 * declared return. This is not a DC bond between a signal and the supply. */
export const SignalDomainSchema=z.object({supplyPinId:pin,returnPinId:pin,pinIds:z.array(pin).min(1).max(128)}).strict().superRefine((domain,ctx)=>{
 if(domain.supplyPinId===domain.returnPinId)ctx.addIssue({code:'custom',message:'Signal domain supply and return must be distinct.'});
 const seen=new Set<string>();for(const id of domain.pinIds){if(seen.has(id)||id===domain.supplyPinId||id===domain.returnPinId)ctx.addIssue({code:'custom',path:['pinIds'],message:'Signal terminals must be unique and separate from supply/return.'});seen.add(id);}
});
export type SignalDomain=z.output<typeof SignalDomainSchema>;
export interface SignalDomainState extends SignalDomain {voltageV:number|null;status:'known'|'unknown'|'conflict';sourceRefs?:string[]}
type DomainBoard=Pick<NormalizedBoard,'powerProfile'>;
export function getSignalDomains(board:DomainBoard):readonly SignalDomain[]{return board.powerProfile?.kind==='system'?board.powerProfile.signalDomains??[]:[];}
export function getPinSignalDomain(board:DomainBoard,pinId:string):SignalDomain|undefined{return getSignalDomains(board).find(domain=>domain.pinIds.includes(pinId));}
/** Shared readout adapter. Missing/ambiguous voltage stays unknown, never zero. */
export function resolveSignalDomains(board:DomainBoard,voltage:(pinId:string)=>number|null):SignalDomainState[]{return getSignalDomains(board).map(domain=>{const a=voltage(domain.supplyPinId),b=voltage(domain.returnPinId),v=a!==null&&b!==null?a-b:null;return {...domain,pinIds:[...domain.pinIds],voltageV:v!==null&&Number.isFinite(v)?v:null,status:v!==null&&Number.isFinite(v)?'known':'unknown'};});}
export function signalDomainVoltageRange(domain:Pick<SignalDomainState,'status'|'voltageV'>):VoltageRange|null{return domain.status==='known'&&domain.voltageV!==null?{min:domain.voltageV,max:domain.voltageV,raw:`${Number(domain.voltageV.toFixed(6))}V supply-following domain`}:null;}
