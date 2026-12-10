import type {PartPower} from '../types.js';

const truth=(value:unknown)=>value===true||value==='true';
/** Availability mirrors the physical driver model; no signal-to-VCC copper bond. */
export const pirControlledOutputs:NonNullable<PartPower['dependentSources']>=(board,input,voltage)=>{
 const vin=(voltage('VCC')??0)-(voltage('GND')??0),minimum=Number(board.props?.minimumOperatingV??4.5);
 const runtime=input.runtimeStates?.[board.id] as {on?:boolean}|undefined;
 const high=input.timeMs===undefined?truth(board.props?.motionDetected):runtime?.on===true;
 return input.powered&&high&&vin>=minimum&&vin<=12?[{pinId:'OUT',returnPinId:'GND',supplyPinId:'VCC',supplyReturnPinId:'GND',voltageV:3.3}]:[];
};
export const usbTtlControlledOutputs:NonNullable<PartPower['dependentSources']>=(board,input,voltage,context)=>{
 const vin=(voltage('USB')??0)-(voltage('GND')??0),external=context.terminalConnected('USB',{direct:true}),fixture=truth(board.props?.hostConnected);
 const connected=(fixture&&!external||external)&&vin>=4.3&&vin<=5.5;
 return input.powered&&connected&&(board.props?.txLevel??'high')==='high'?[{pinId:'TX',returnPinId:'GND',supplyPinId:'USB',supplyReturnPinId:'GND',voltageV:3.3}]:[];
};
