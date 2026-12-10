import type {NormalizedBoard} from '../../schema.js';
import type {PartPower,PartConnections} from '../types.js';
type Live=NonNullable<PartPower['liveConnections']>;
const parameter=(board:NormalizedBoard,key:string,fallback:number)=>{const raw=board.props?.[key]??fallback,value=typeof raw==='number'?raw:typeof raw==='string'&&raw.trim()?Number(raw):NaN;if(!Number.isFinite(value)||value<0)throw new Error(`Invalid live device parameter ${key}.`);return value;};
export const uln2003LiveConnections:Live=(board,_input,voltage)=>{
 const pairs:Array<readonly[string,string]>=[],v=(id:string)=>voltage(id)??0,g=v('GND'),offset=parameter(board,'inputOffsetV',1.3),clamp=parameter(board,'clampOffsetV',1);
 for(let n=1;n<=7;n++){if(v(`IN${n}`)-g>offset+1e-8)pairs.push([`OUT${n}`,'GND']);if(v(`OUT${n}`)-v('COM')>=clamp-1e-7)pairs.push([`OUT${n}`,'COM']);}
 return pairs;
};
export const irlz44nLiveConnections:Live=(board,_input,voltage)=>{
 const v=(id:string)=>voltage(id)??0;
 return v('G')-v('S')>parameter(board,'thresholdV',2)+1e-8||v('S')-v('D')>=parameter(board,'bodyDiodeOffsetV',.8)-1e-7?[['D','S']]:[];
};
export const optocouplerLiveConnections:Live=(board,_input,voltage)=>{
 const v=(id:string)=>voltage(id)??0;
 // Only the transistor island is connected; optical transfer never bonds K/E.
 return v('B')-v('E')>parameter(board,'baseOffsetV',.65)+1e-8?[['C','E']]:[];
};
/** Uncontrolled bidirectional diode can acquire forward/avalanche bias from a
 * series load. Mark its potential return path, never a copper/source-short bond;
 * actual piecewise voltage/current and load compliance remain solver-owned. */
export const avalancheLiveConnections:Live=()=>[['A','K']] satisfies PartConnections;
