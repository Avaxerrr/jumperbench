import {z} from 'zod';
import type {NormalizedBoard} from '../../schema.js';
import type {SimulationInputState} from '../../simulate.js';
import type {PartSimulationModel,PartRuntimeContext,PartSimulationContext} from '../types.js';
import {deviceNumber} from './deviceSoftwareModels.js';

export const A4988StateSchema=z.object({index:z.number().int().min(0).max(63),lastStep:z.boolean().nullable(),signature:z.string().max(32),changedAt:z.number().finite().nonnegative(),lastEdgeAt:z.number().finite().nonnegative().nullable(),awake:z.boolean(),readyAt:z.number().finite().nonnegative().nullable(),thermal:z.boolean().default(false),fault:z.string().max(256).nullable()}).strict();
export type A4988State=z.output<typeof A4988StateSchema>;
export const initialA4988State=():A4988State=>({index:8,lastStep:null,signature:'',changedAt:0,lastEdgeAt:null,awake:false,readyAt:null,thermal:false,fault:null});
const state=(value:unknown)=>value===undefined?initialA4988State():A4988StateSchema.parse(value);
/** Allegro4988-DSrev5 Table2 percentages; quadrants preserve exact listed DAC values. */
const quarter=[0,.098,.1951,.2903,.3827,.4714,.5556,.6344,.7071,.773,.8315,.8819,.9239,.9569,.9808,.9952,1];
function sine(index:number):number{const n=((index%64)+64)%64,q=Math.floor(n/16),r=n%16;return(q===0?quarter[r]:q===1?quarter[16-r]:q===2?-quarter[r]!: -quarter[16-r]!)!||0;}
export function a4988PhaseFractions(index:number):readonly[number,number]{if(!Number.isInteger(index)||index<0||index>63)throw new Error('Invalid A4988 translator position.');return[sine(index+16),sine(index)];}
export function a4988StepStride(ms1:boolean,ms2:boolean,ms3:boolean):number|null{return({0:16,1:8,2:4,3:2,7:1}as Record<number,number>)[Number(ms1)+2*Number(ms2)+4*Number(ms3)]??null;}
type Conditions={vdd:number;vmot:number;logic:boolean;motor:boolean;en:boolean|null;rst:boolean|null;sleep:boolean|null;step:boolean|null;dir:boolean|null;stride:number|null;signature:string};
function conditions(ctx:{voltage:(id:string)=>number|null;terminalConnected?:(id:string)=>boolean;input:{powered:boolean}}):Conditions{
 const g=ctx.voltage('GND')??0,vdd=(ctx.voltage('VDD')??0)-g,vmot=(ctx.voltage('VMOT')??0)-(ctx.voltage('GND_M')??g);
 const level=(id:string,fallback?:boolean):boolean|null=>{const v=(ctx.voltage(id)??0)-g;
  if(!ctx.terminalConnected?.(id)){
   if(fallback!==undefined)return fallback;
   // RESET may be jumpered to this carrier's internally pulled-up SLEEP
   // terminal. Other unpulled controls cannot acquire LOW from GMIN zero.
   return id==='RST'&&vdd>=3&&v>=.7*vdd?true:null;
  }
  return v>=.7*vdd?true:v<=.3*vdd?false:null;
 };
 const en=level('EN'),rst=level('RST'),sleep=level('SLP',true),step=level('STEP'),dir=level('DIR'),ms=[level('MS1',false),level('MS2',false),level('MS3',false)],stride=ms.some(v=>v===null)?null:a4988StepStride(ms[0]!,ms[1]!,ms[2]!);
 return{vdd,vmot,logic:ctx.input.powered&&vdd>=3&&vdd<=5.5,motor:ctx.input.powered&&vmot>=8&&vmot<=35,en,rst,sleep,step,dir,stride,signature:[dir,...ms,rst].map(v=>v===null?'?':v?'1':'0').join('')};
}
export function advanceA4988(ctx:PartRuntimeContext):A4988State{
 const previous=state(ctx.state),next={...previous},p=conditions(ctx);
 const temperature=Number(ctx.input.temperaturesC?.[ctx.board.id]??ctx.board.props?.junctionTemperatureC??25);if(!Number.isFinite(temperature)||temperature< -100||temperature>1000)throw new Error('Invalid A4988 junction temperature.');
 if(temperature>=165||previous.thermal&&temperature>150)return{...initialA4988State(),thermal:true,lastStep:p.step};
 if(!p.logic||p.rst===false||p.sleep===false)return{...initialA4988State(),lastStep:p.step};
 if(p.signature!==next.signature){if(previous.lastStep===true&&previous.lastEdgeAt!==null&&ctx.timeSeconds-previous.lastEdgeAt<2e-7-1e-12)next.fault='DIR/MS/RESET hold time after STEP is below200ns.';next.signature=p.signature;next.changedAt=ctx.timeSeconds;}
 const awake=p.rst===true&&p.sleep===true;
 if(!awake)return{...next,awake:false,readyAt:null,lastStep:p.step};
 if(!previous.awake){next.awake=true;next.index=8;next.readyAt=ctx.timeSeconds+.001;next.lastStep=p.step;next.lastEdgeAt=ctx.timeSeconds;return next;}
 if(p.step!==next.lastStep&&p.step!==null){
  const width=next.lastEdgeAt===null?Infinity:ctx.timeSeconds-next.lastEdgeAt;
  if(width<1e-6-1e-12)next.fault='STEP pulse width is below the1µs input requirement.';
  if(p.step&&next.lastStep===false){
   if(ctx.timeSeconds<(next.readyAt??0)-1e-12)next.fault='STEP arrived before the1ms wake-up interval.';
   else if(ctx.timeSeconds-next.changedAt<2e-7-1e-12)next.fault='DIR/MS/RESET setup time before STEP is below200ns.';
   else if(p.dir===null||p.stride===null)next.fault='STEP has unresolved DIR or unsupported microstep selection.';
   else if(!next.fault){const offset=p.stride===16?8:0,direction=p.dir?1:-1,nextIndex=offset+(direction>0?Math.floor((next.index-offset)/p.stride)+1:Math.ceil((next.index-offset)/p.stride)-1)*p.stride;next.index=((nextIndex%64)+64)%64;}
  }
  next.lastEdgeAt=ctx.timeSeconds;next.lastStep=p.step;
 }
 return next;
}
const runtime:NonNullable<PartSimulationModel['runtime']>={initialState:()=>initialA4988State(),advance:advanceA4988,nextEventSeconds:ctx=>{const s=state(ctx.state);return s.readyAt!==null&&s.readyAt>ctx.timeSeconds+1e-12?s.readyAt-ctx.timeSeconds:undefined;},validateCommands:(_board,value)=>{if(value&&typeof value==='object'&&!Array.isArray(value)&&!Object.keys(value).length)return;throw new Error('A4988 is controlled by its wired STEP/DIR/control pins, not runtime commands.');}};
const currentLimit=(ctx:Pick<PartSimulationContext,'board'|'numberProp'>,vdd:number)=>vdd*deviceNumber(ctx,'vrefFraction',.272/3.3,0,1)/(8*deviceNumber(ctx,'senseResistanceOhms',.068,.001,1));
type OperatingContext=Pick<PartSimulationContext,'board'|'input'|'runtimeState'|'numberProp'>&{voltage:(id:string)=>number|null;terminalConnected?:(id:string)=>boolean};
function operatingPoint(ctx:OperatingContext){
 const p=conditions(ctx),s=state(ctx.runtimeState),timed=ctx.input.simulationTimeSeconds!==undefined||ctx.input.timeMs!==undefined,ready=!timed||s.readyAt!==null&&(ctx.input.simulationTimeSeconds??ctx.input.timeMs!/1000)>=s.readyAt-1e-12;
 const temperature=ctx.input.temperaturesC?.[ctx.board.id]??deviceNumber(ctx,'junctionTemperatureC',25,-100,1000),hot=temperature>=165||s.thermal&&temperature>150;
 const limit=currentLimit(ctx,p.vdd),enabled=p.logic&&p.motor&&p.en===false&&p.rst===true&&p.sleep===true&&p.stride!==null&&ready&&!s.fault&&limit<=2&&!hot;
 return {p,s,hot,limit,enabled};
}
/** Availability is conditional on the same operating state as physical stamps.
 * A winding output is a dependent source, never a copper bond to VMOT. */
export function a4988DependentSources(board:NormalizedBoard,input:SimulationInputState,voltage:(id:string)=>number|null,context:{terminalConnected:(id:string)=>boolean}){
 const {p,s,limit,enabled}=operatingPoint({board,input,voltage,terminalConnected:context.terminalConnected,runtimeState:input.runtimeStates?.[board.id],numberProp:(key,fallback)=>Number(board.props?.[key]??fallback)});
 if(!enabled)return [];
 const result:Array<{pinId:string;returnPinId:string;supplyPinId:string;supplyReturnPinId:string;voltageV:number;maxCurrentMa:number}>=[];
 a4988PhaseFractions(s.index).forEach((fraction,n)=>{
  const pinId=`${n+1}${fraction>=0?'A':'B'}`,returnPinId=`${n+1}${fraction>=0?'B':'A'}`,a=voltage(pinId),b=voltage(returnPinId),maxCurrentMa=Math.abs(fraction)*limit*1000;
  if(a===null||b===null||maxCurrentMa<=1e-9)return;
  const voltageV=Math.min(p.vmot,Math.max(0,a-b));
  if(voltageV>1e-9)result.push({pinId,returnPinId,supplyPinId:'VMOT',supplyReturnPinId:'GND_M',voltageV,maxCurrentMa});
 });return result;
}
export const a4988Model:PartSimulationModel={
 runtime,
 connections:()=>[['GND','GND_M'],['VDD','GND'],['VMOT','GND_M'],...['EN','MS1','MS2','MS3','RST','SLP','STEP','DIR','1A','1B','2A','2B'].map(id=>[id,'GND']as const)],continuity:()=>[['GND','GND_M']],
 stamp(ctx){
  ctx.resistor('GND','GND_M',.01);ctx.resistor('MS1','GND',100000);ctx.resistor('MS2','GND',50000);ctx.resistor('MS3','GND',100000);ctx.resistor('SLP','VDD',100000);
  const {p,s,hot,limit,enabled}=operatingPoint(ctx);
  const sleep=p.sleep===false,ownVdd=p.logic?deviceNumber(ctx,sleep?'sleepLogicMa':enabled?'activeLogicMa':'disabledLogicMa',sleep?.01:enabled?8:5):0,ownMotor=p.motor?deviceNumber(ctx,sleep?'sleepMotorMa':enabled?'activeMotorMa':'disabledMotorMa',sleep?.01:enabled?4:2):0;
  if(ownVdd>0)ctx.current('VDD','GND',ownVdd/1000);
  const fraction=a4988PhaseFractions(s.index),ron=deviceNumber(ctx,'bridgePathResistanceOhms',.64,.002,1e6)/2,eff=deviceNumber(ctx,'conversionEfficiency',.9,.001,1);let outputPower=0,pathLoss=0;
  for(let n=0;n<2;n++){
   const f=fraction[n]!,a=`${n+1}A`,b=`${n+1}B`,pos=f>=0?a:b,neg=f>=0?b:a,key=`phase:${n}:`,target=Math.abs(f)*limit;
   let amps=0;
   if(enabled&&target>1e-12){
    const previousTarget=Number(ctx.state[key+'target']??p.vmot),was=ctx.state[key+'active']===true;
    ctx.source(pos,'GND_M',p.vmot,ron,{primary:false,currentLimitMa:target*1000});ctx.resistor(neg,'GND_M',ron);
    amps=was?ctx.state[`limited-source:${pos}:GND_M`]===true?target:Math.max(0,Math.min(target,(previousTarget-(ctx.voltage(pos)-ctx.voltage('GND_M')))/ron)):0;
    ctx.state[key+'target']=p.vmot;ctx.state[key+'active']=true;
    outputPower+=Math.max(0,(ctx.voltage(pos)-ctx.voltage(neg))*amps);pathLoss+=2*ron*amps*amps;
   }else ctx.state[key+'active']=false;
   ctx.state[key+'ma']=amps*1000;ctx.state[key+'sign']=Math.sign(f);
  }
  const motorA=ownMotor/1000+(outputPower+pathLoss)/eff/Math.max(p.vmot,1e-9);if(p.motor&&motorA>0)ctx.current('VMOT','GND_M',motorA);
  Object.assign(ctx.state,{enabled,logic:p.logic,motor:p.motor,vdd:p.vdd,vmot:p.vmot,sleep,hot,limitA:limit,vddMa:ownVdd,motorMa:motorA*1000,outputMw:outputPower*1000,lossMw:((outputPower+pathLoss)/eff-outputPower)*1000+ownMotor*p.vmot+ownVdd*p.vdd,unresolved:p.rst===null||p.en===null||p.step===null||p.dir===null,modeInvalid:p.stride===null});
 },
 readout(ctx){
  const s=state(ctx.runtimeState),active=ctx.state.enabled===true,warn=(message:string,code:'profile-unknown'|'profile-range'='profile-range')=>ctx.alerts.push({severity:'warning',code,boardId:ctx.board.id,message:`${ctx.board.name}: ${message}`});
  if(ctx.state.logic&&ctx.board.props?.currentData!=='configured')warn('Configured VREF trim, own-current ceilings and conversion efficiency are scenario assumptions; characterize the actual carrier/motor before treating the source total as complete.','profile-unknown');
  if(ctx.state.logic&&ctx.state.unresolved)warn('RST, EN, STEP or DIR is floating/indeterminate. Wire explicit control levels; RESET is not pulled HIGH by this model.');
  if(ctx.state.modeInvalid&&ctx.state.logic)warn('MS1/MS2/MS3 select a combination outside the documented resolution table.');
  if(Number(ctx.state.limitA)>2)warn('VREF/sense configuration requests more than the2A modeled phase-current domain; outputs are disabled rather than predicting an unsupported current.');
  if(s.fault)warn(s.fault);
  if(ctx.state.hot)warn('Configured junction temperature invokes165°C shutdown /150°C recovery; no board thermal resistance or measured temperature is inferred.');
  if(Number(ctx.state.vdd)>.05&&!ctx.state.logic)warn('VDD is outside the3–5.5V modeled operating range; logic consumption is not predicted.');
  if(Number(ctx.state.vmot)>.05&&!ctx.state.motor)warn('VMOT is outside the8–35V modeled operating range; motor-rail consumption is not predicted.');
  return{boardId:ctx.board.id,status:active?'active':ctx.state.logic?'powered':'idle',active:ctx.state.logic===true,currentMa:Number(ctx.state.vddMa)||0,powerLossMw:Number(ctx.state.lossMw)||0,detail:`A4988 · ${active?'HOLD/STEP':ctx.state.sleep?'SLEEP':'OUTPUTS OFF'} · phase ${s.index}/64 · ${(Number(ctx.state['phase:0:ma'])||0).toFixed(1)}/${(Number(ctx.state['phase:1:ma'])||0).toFixed(1)}mA`};
 },
};
