import type {PartPowerRail} from './types.js';
export interface SelectableVoltageRange {min:number;max:number}
/** Compatibility envelopes are retained for consumers, but electrical overlap
 * must use the declared union so fixed5V+20V never masquerades as a9V offer. */
export function getPowerRailVoltageRanges(rail:PartPowerRail):readonly SelectableVoltageRange[]{
 const ranges=rail.voltageRanges??(rail.voltageRange?[rail.voltageRange]:[{min:rail.voltageV,max:rail.voltageV}]);
 if(!ranges.length||ranges.length>128||ranges.some(range=>!Number.isFinite(range.min)||!Number.isFinite(range.max)||range.min>range.max))throw new Error('Invalid selectable source voltage capabilities.');
 return ranges;
}
export function voltageCapabilitiesOverlap(source:readonly SelectableVoltageRange[],target:readonly SelectableVoltageRange[],offset=0):boolean{
 if(!Number.isFinite(offset))throw new Error('Voltage reference offset must be finite.');
 return source.some(a=>target.some(b=>{const epsilon=Math.max(1,Math.abs(a.min+offset),Math.abs(a.max+offset),Math.abs(b.min),Math.abs(b.max))*1e-7;return a.min+offset<=b.max+epsilon&&a.max+offset>=b.min-epsilon;}));
}
export function describeVoltageCapabilities(ranges:readonly SelectableVoltageRange[],offset=0):string{return ranges.map(range=>{const min=Number((range.min+offset).toFixed(6)),max=Number((range.max+offset).toFixed(6));return min===max?`${min}V`:`${min}–${max}V`;}).join(' or ');}
