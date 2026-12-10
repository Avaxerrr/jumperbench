import type { PartReadoutContext, PartSimulationContext, PartSimulationModel,PartRuntimeContext } from "../types.js";
import type { NormalizedBoard } from "../../schema.js";
import type {SimulationInputState} from '../../simulate.js';

/** Piecewise DC models. Numeric presets are declared engineering scenarios, not
 * independently characterized devices or a certification of hardware ratings. */
const OPEN=1e12;
export const deviceNumber=(ctx:Pick<PartSimulationContext,"numberProp"|"board">|Pick<PartReadoutContext,"numberProp"|"board">,key:string,fallback:number,min=0,max=1e12)=>{
  const raw=ctx.board.props?.[key];if(raw!==undefined&&typeof raw!=="number"&&(typeof raw!=="string"||raw.trim()===""||!Number.isFinite(Number(raw))))throw new Error(`Device parameter ${key} requires a numeric value.`);
  const value=ctx.numberProp(key,fallback);if(!Number.isFinite(value)||value<min||value>max)throw new Error(`Device parameter ${key} must be finite in ${min}..${max}.`);return value;
};
const difference=(ctx:PartReadoutContext,a:string,b:string)=>(ctx.voltage(a)??0)-(ctx.voltage(b)??0);
function threshold(ctx:PartSimulationContext,a:string,b:string,offset:number,resistance:number,key=`${a}:${b}`){
 const delta=ctx.voltage(a)-ctx.voltage(b),on=ctx.iteration>0&&delta>=offset-1e-7;
 ctx.state[`branch:${key}`]=on;
 if(on)ctx.diode(a,b,offset,resistance);else ctx.resistor(a,b,OPEN,false);
 return on?Math.max(0,(delta-offset)/resistance):0;
}
function warn(ctx:PartReadoutContext,code:"profile-range"|"profile-overload"|"profile-unknown"|"profile-backfeed",message:string){ctx.alerts.push({severity:"warning",code,boardId:ctx.board.id,message:`${ctx.board.name}: ${message}`});}

export const uln2003Model:PartSimulationModel={
 connections:()=>Array.from({length:7},(_,i)=>[[`IN${i+1}`,"GND"],[`OUT${i+1}`,"GND"],[`OUT${i+1}`,"COM"]] as const).flat(),
 continuity:()=>[],
 stamp(ctx){
  const rin=deviceNumber(ctx,"inputResistanceOhms",2700,.001),vinOffset=deviceNumber(ctx,"inputOffsetV",1.3),sat=deviceNumber(ctx,"collectorOffsetV",.8),ron=deviceNumber(ctx,"collectorResistanceOhms",1,.001),gain=deviceNumber(ctx,"configuredGain",1000,.001,1e6);
  for(let n=1;n<=7;n++){
   const input=`IN${n}`,output=`OUT${n}`,base=threshold(ctx,input,"GND",vinOffset,rin),vout=ctx.voltage(output)-ctx.voltage("GND");
   const limit=base*gain,r=limit>0?Math.max(ron,Math.max(0,vout-sat)/limit):OPEN;
   const amps=limit>0?threshold(ctx,output,"GND",sat,r):0;ctx.state[`collector:${n}`]=amps;
   ctx.state[`clamp:${n}`]=threshold(ctx,output,"COM",deviceNumber(ctx,"clampOffsetV",1),deviceNumber(ctx,"clampResistanceOhms",2,.001),`clamp:${n}`);
  }
 },
 readout(ctx){
  const rin=deviceNumber(ctx,"inputResistanceOhms",2700,.001),vinOffset=deviceNumber(ctx,"inputOffsetV",1.3);let loss=0,total=0,active=0;
  for(let n=1;n<=7;n++){
   const vin=difference(ctx,`IN${n}`,"GND"),vout=difference(ctx,`OUT${n}`,"GND"),amps=Math.max(0,Number(ctx.state[`collector:${n}`])||0);total+=amps;loss+=amps*Math.max(0,vout)+Math.max(0,vin)*Math.max(0,(vin-vinOffset)/rin);if(amps>1e-6)active++;loss+=(Number(ctx.state[`clamp:${n}`])||0)*Math.max(0,difference(ctx,`OUT${n}`,"COM"));
   if(amps>.5)warn(ctx,"profile-overload",`channel ${n} exceeds the 500mA single-channel rating; simultaneous-channel thermal limits are separate.`);
   if(vout>50||vout<-.5||vin>30)warn(ctx,"profile-range",`channel ${n} is outside the declared 50V collector / 30V input envelope.`);
  }
  return{boardId:ctx.board.id,status:active?"active":"idle",active:active>0,currentMa:total*1000,powerLossMw:loss*1000,detail:`${active}/7 SINKS · ${(total*1000).toFixed(1)}mA`};
 },
};

/** Isolated LED and phototransistor. The optical base-current source transports
 * energy already included in LED input power; it is not a primary PSU. */
export const optocouplerModel:PartSimulationModel={
 connections:()=>[["A","K"],["B","E"],["C","E"]],continuity:()=>[],
 stamp(ctx){
  const ledOffset=deviceNumber(ctx,"ledOffsetV",1.2),ledR=deviceNumber(ctx,"ledResistanceOhms",10,.001),ctr=deviceNumber(ctx,"currentTransferRatio",1,0,10),beta=deviceNumber(ctx,"transistorGain",100,10,10000);
  const led=threshold(ctx,"A","K",ledOffset,ledR),photoBase=led*ctr/beta;
  if(photoBase>0)ctx.current("E","B",photoBase);
  ctx.resistor("B","E",deviceNumber(ctx,"baseLeakageResistanceOhms",1e9,1,1e15),false);
  const baseOffset=deviceNumber(ctx,"baseOffsetV",.65),baseR=deviceNumber(ctx,"baseResistanceOhms",100,.001),base=threshold(ctx,"B","E",baseOffset,baseR);
  const available=base*beta,vce=ctx.voltage("C")-ctx.voltage("E"),sat=deviceNumber(ctx,"saturationV",.2),ron=deviceNumber(ctx,"saturationResistanceOhms",10,.001);
  const collector=available>0?threshold(ctx,"C","E",sat,Math.max(ron,Math.max(0,vce-sat)/available)):0;
  ctx.state.ledA=led;ctx.state.collectorA=collector;ctx.state.photoBaseA=photoBase;
 },
 readout(ctx){
  const led=Number(ctx.state.ledA)||0,collector=Number(ctx.state.collectorA)||0,vled=difference(ctx,"A","K"),vce=difference(ctx,"C","E"),vbe=difference(ctx,"B","E"),photo=Number(ctx.state.photoBaseA)||0,base=Math.max(0,(vbe-deviceNumber(ctx,"baseOffsetV",.65))/deviceNumber(ctx,"baseResistanceOhms",100,.001)),leak=vbe/deviceNumber(ctx,"baseLeakageResistanceOhms",1e9,1,1e15);
  if(vled<-6||led>.06||vce>30||vce<-7)warn(ctx,"profile-range","LED/collector terminal conditions exceed the selected datasheet envelope; optical transfer and breakdown are provisional.");
  if(ctx.voltage("B")!==null&&vbe>1.2)warn(ctx,"profile-range","base-emitter drive exceeds this configured transistor model's supported range.");
  return{boardId:ctx.board.id,status:collector>1e-6?"active":"idle",active:collector>1e-6,currentMa:collector*1000,powerLossMw:Math.max(0,led*vled+collector*vce+(base+leak-photo)*vbe)*1000,detail:`CTR MODEL · LED ${(led*1000).toFixed(2)}mA`};
 },
};

export const irlz44nModel:PartSimulationModel={
 connections:()=>[["G","S"],["D","S"]],continuity:()=>[],
 stamp(ctx){
  const vgs=ctx.voltage("G")-ctx.voltage("S"),vds=ctx.voltage("D")-ctx.voltage("S"),thresholdV=deviceNumber(ctx,"thresholdV",2,0,15),beta=deviceNumber(ctx,"channelBetaAperV2",100/7,.000001,1e6),overdrive=Math.max(0,vgs-thresholdV);
  const magnitude=Math.abs(vds),conductance=overdrive>0?(magnitude>overdrive?beta*overdrive*overdrive/(2*magnitude):beta*(overdrive-.5*magnitude)):0;
  ctx.resistor("D","S",conductance>0?Math.max(.0001,1/conductance):OPEN,conductance>0);
  ctx.resistor("G","S",deviceNumber(ctx,"gateLeakageResistanceOhms",1e12,1,1e15),false);
  const body=threshold(ctx,"S","D",deviceNumber(ctx,"bodyDiodeOffsetV",.8),deviceNumber(ctx,"bodyDiodeResistanceOhms",.02,.001));
  ctx.state.channelA=vds*conductance;ctx.state.bodyA=body;ctx.state.vgs=vgs;
 },
 readout(ctx){
  const vgs=difference(ctx,"G","S"),vds=difference(ctx,"D","S"),channel=Number(ctx.state.channelA)||0,body=Number(ctx.state.bodyA)||0;
  if(Math.abs(vgs)>16||vds>55)warn(ctx,"profile-range","terminal voltage exceeds the selected ±16V gate / 55V drain domain; avalanche or damage is not inferred.");
  if(vgs>0&&vgs<4&&Math.abs(channel)>.001)warn(ctx,"profile-range","channel current at gate drive below 4V is a configured transfer extrapolation, not a guaranteed RDS(on) rating.");
  return{boardId:ctx.board.id,status:Math.abs(channel)+body>1e-6?"active":"idle",active:Math.abs(channel)+body>1e-6,currentMa:Math.abs(channel)*1000,powerLossMw:(Math.abs(channel*vds)+body*Math.max(0,-vds))*1000,voltageV:vgs,detail:`VGS ${vgs.toFixed(2)}V · ${Math.abs(channel*1000).toFixed(1)}mA`};
 },
};

export function avalancheModel(defaults:{testVoltageV:number;testCurrentMa:number;dynamicResistanceOhms:number;standOffV:number;continuousPowerMw?:number;pulsePowerW?:number}):PartSimulationModel{
 return{connections:()=>[["A","K"]],continuity:()=>[],stamp(ctx){
   const r=deviceNumber(ctx,"dynamicResistanceOhms",defaults.dynamicResistanceOhms,.001),test=deviceNumber(ctx,"testVoltageV",defaults.testVoltageV,.001),testA=deviceNumber(ctx,"testCurrentMa",defaults.testCurrentMa)/1000,offset=test-testA*r;if(offset<0)throw new Error("Avalanche test point requires a nonnegative voltage intercept; reduce resistance/test current or increase test voltage.");
   const reverse=threshold(ctx,"K","A",offset,r,"avalanche"),forward=threshold(ctx,"A","K",deviceNumber(ctx,"forwardOffsetV",.7),deviceNumber(ctx,"forwardResistanceOhms",1,.001),"forward");
   ctx.state.reverseA=reverse;ctx.state.forwardA=forward;
  },readout(ctx){
   const v=difference(ctx,"K","A"),reverse=Number(ctx.state.reverseA)||0,forward=Number(ctx.state.forwardA)||0,p=Math.max(0,v*reverse-v*forward)*1000;
   if(defaults.continuousPowerMw!==undefined&&p>defaults.continuousPowerMw)warn(ctx,"profile-overload",`modeled dissipation exceeds ${defaults.continuousPowerMw}mW reference ceiling; mounting/temperature derating must be supplied.`);
   if(defaults.pulsePowerW!==undefined&&reverse>0)warn(ctx,"profile-range","TVS DC avalanche point is an electrical clamp estimate, not a sustainable continuous operating point. Pulse waveform/temperature derating determines protection.");
   return{boardId:ctx.board.id,status:reverse>1e-7?"active":forward>1e-7?"active":"idle",active:reverse+forward>1e-7,currentMa:(reverse+forward)*1000,powerLossMw:p,voltageV:v,detail:reverse>1e-7?`AVALANCHE ${v.toFixed(2)}V`:forward>1e-7?"FORWARD":"STAND-OFF"};
  }};
}
export const zener5v1Model=avalancheModel({testVoltageV:5.1,testCurrentMa:5,dynamicResistanceOhms:35,standOffV:4,continuousPowerMw:500});
// Conservative envelope through upper VBR=7.07V@10mA and VC=9.2V@65.2A;
// the two maximum points do not establish one unit's measured avalanche curve.
export const tvs5v0Model=avalancheModel({testVoltageV:7.07,testCurrentMa:10,dynamicResistanceOhms:(9.2-7.07)/(65.2-.01),standOffV:5,pulsePowerW:600});

export function relayContacts(board:NormalizedBoard,energized:boolean):readonly(readonly[string,string])[]{return [["COM",energized?"NO":"NC"]];}
const truth=(value:unknown)=>value===true||value==='true'||value===1||value==='1';
const boardNumber=(board:NormalizedBoard,key:string,value:number,min=0,max=1e12)=>{const n=board.props?.[key]===undefined?value:Number(board.props[key]);if(!Number.isFinite(n)||n<min||n>max)throw new Error(`Invalid ${key} runtime parameter.`);return n;};
const rejectDeviceCommands=(_board:NormalizedBoard,value:unknown)=>{if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length)throw new Error('This timed device uses componentProps and physical pins; runtime command domain unsupported.');};
interface RelayRuntime {on:boolean;target:boolean|null;due:number|null}
const relayState=(board:NormalizedBoard,value:unknown):RelayRuntime=>{if(value!==undefined){const v=value as RelayRuntime;if(!v||typeof v!=='object'||typeof v.on!=='boolean'||(v.target!==null&&typeof v.target!=='boolean')||(v.due!==null&&(!Number.isFinite(v.due)||v.due<0)))throw new Error('Invalid relay runtime state.');return{...v};}return{on:truth(board.props?.initialEnergized),target:null,due:null};};
function bareRelayTarget(board:NormalizedBoard,voltage:(id:string)=>number|null,wasOn:boolean){const v=Math.abs((voltage('COIL2')??0)-(voltage('COIL5')??0)),numeric={board,numberProp:(key:string,fallback:number)=>Number(board.props?.[key]??fallback)},pickup=deviceNumber(numeric,'pickupVoltageV',3.75),release=deviceNumber(numeric,'releaseVoltageV',.5);return wasOn?v>release:v>=pickup;}
function relayTarget(ctx:PartRuntimeContext,state:RelayRuntime){return bareRelayTarget(ctx.board,ctx.voltage,state.on);}
export function bareRelayEnergized(board:NormalizedBoard,input:SimulationInputState,voltage:(id:string)=>number|null):boolean{return input.timeMs!==undefined?relayState(board,input.runtimeStates?.[board.id]).on:bareRelayTarget(board,voltage,truth(board.props?.initialEnergized));}
export const bareRelayLiveConnections=(board:NormalizedBoard,input:SimulationInputState,voltage:(id:string)=>number|null)=>relayContacts(board,bareRelayEnergized(board,input,voltage));
export function moduleRelayTarget(board:NormalizedBoard,voltage:(id:string)=>number|null):boolean{const v=(voltage('VCC')??0)-(voltage('GND')??0),signal=(voltage('IN')??0)-(voltage('GND')??0);return v>=3.8&&(board.props?.triggerPolarity==='low'?signal<=1:signal>=2);}
export function moduleRelayEnergized(board:NormalizedBoard,input:SimulationInputState,voltage:(id:string)=>number|null):boolean{return input.timeMs!==undefined?moduleRelayOn(board,input.runtimeStates?.[board.id]):moduleRelayTarget(board,voltage);}
export const moduleRelayLiveConnections=(board:NormalizedBoard,input:SimulationInputState,voltage:(id:string)=>number|null)=>relayContacts(board,moduleRelayEnergized(board,input,voltage));
/** Contact inertia shared with the configured transistor-driven module. */
export const moduleRelayRuntime: NonNullable<PartSimulationModel['runtime']> = {
 validateCommands:rejectDeviceCommands,initialState:board=>relayState(board,undefined),
 advance(ctx){
  const next={...relayState(ctx.board,ctx.state)},target=moduleRelayTarget(ctx.board,ctx.voltage);
  if(target===next.on)return{...next,target:null,due:null};
  if(next.target!==target||next.due===null){next.target=target;next.due=ctx.timeSeconds-ctx.elapsedSeconds+boardNumber(ctx.board,target?'operateTimeMs':'releaseTimeMs',target?10:5)/1000;}
  if(next.due<=ctx.timeSeconds+1e-12){next.on=target;next.target=null;next.due=null;}
  return next;
 },
 nextEventSeconds(ctx){const state=relayState(ctx.board,ctx.state);return state.due!==null&&state.due>ctx.timeSeconds+1e-12?state.due-ctx.timeSeconds:undefined;}
};
export const moduleRelayOn=(board:NormalizedBoard,value:unknown)=>relayState(board,value).on;
export const bareRelayModel:PartSimulationModel={
 runtime:{validateCommands:rejectDeviceCommands,initialState:board=>relayState(board,undefined),advance(ctx){
  const previous=relayState(ctx.board,ctx.state),next={...previous},target=relayTarget(ctx,next);
  if(target===next.on)return{...next,target:null,due:null};
  if(next.target!==target||next.due===null){next.target=target;next.due=ctx.timeSeconds-ctx.elapsedSeconds+boardNumber(ctx.board,target?'operateTimeMs':'releaseTimeMs',target?10:5)/1000;}
  if(next.due<=ctx.timeSeconds+1e-12){next.on=target;next.target=null;next.due=null;}
  return next;
 },nextEventSeconds(ctx){const state=relayState(ctx.board,ctx.state);if(state.due!==null&&state.due>ctx.timeSeconds+1e-12)return state.due-ctx.timeSeconds;if(relayTarget(ctx,state)!==state.on)return boardNumber(ctx.board,relayTarget(ctx,state)?'operateTimeMs':'releaseTimeMs',relayTarget(ctx,state)?10:5)/1000;return undefined;}},
 connections:()=>[["COIL2","COIL5"],["COM","NO"],["COM","NC"]],
 continuity:(board,input)=>relayContacts(board,input.timeMs===undefined?truth(board.props?.initialEnergized):relayState(board,input.runtimeStates?.[board.id]).on),
 stamp(ctx){
  const r=deviceNumber(ctx,"coilResistanceOhms",63,.001),v=Math.abs(ctx.voltage("COIL2")-ctx.voltage("COIL5"));
  const energized=bareRelayEnergized(ctx.board,ctx.input,ctx.voltage);ctx.state.energized=energized;ctx.state.coilMa=v/r*1000;
  ctx.resistor("COIL2","COIL5",r);
  ctx.resistor("COM",energized?"NO":"NC",deviceNumber(ctx,"contactResistanceOhms",.1,.0001));
 },
 readout(ctx){const v=difference(ctx,"COIL2","COIL5"),r=deviceNumber(ctx,"coilResistanceOhms",63,.001),on=Boolean(ctx.state.energized);if(Math.abs(v)>5.5)warn(ctx,"profile-range","coil voltage exceeds the configured nominal 5V coil scenario by over10%; consult temperature/maximum-voltage conditions rather than treating an absolute maximum as continuous-use permission.");return{boardId:ctx.board.id,status:on?"closed":"open",active:on,currentMa:Math.abs(v)/r*1000,powerLossMw:v*v/r*1000,detail:on?"COIL ON · COM–NO":"COIL OFF · COM–NC"};},
};

interface PirRuntime {poweredAt:number|null;on:boolean;until:number|null;blockedUntil:number|null;lastMotion:boolean}
const pirState=(value:unknown):PirRuntime=>{if(value===undefined)return{poweredAt:null,on:false,until:null,blockedUntil:null,lastMotion:false};const v=value as PirRuntime;if(!v||typeof v!=='object'||typeof v.on!=='boolean'||typeof v.lastMotion!=='boolean'||[v.poweredAt,v.until,v.blockedUntil].some(n=>n!==null&&(!Number.isFinite(n)||n<0)))throw new Error('Invalid PIR runtime state.');return{...v};};
const pirPowered=(ctx:PartRuntimeContext)=>(ctx.voltage('VCC')??0)-(ctx.voltage('GND')??0)>=boardNumber(ctx.board,'minimumOperatingV',4.5);
export const pirMotionModel:PartSimulationModel={
 runtime:{validateCommands:rejectDeviceCommands,initialState:()=>pirState(undefined),advance(ctx){
  const s={...pirState(ctx.state)};if(!pirPowered(ctx))return pirState(undefined);
  s.poweredAt??=ctx.timeSeconds-ctx.elapsedSeconds;
  const ready=s.poweredAt+boardNumber(ctx.board,'warmupSeconds',60),motion=truth(ctx.board.props?.motionDetected),hold=boardNumber(ctx.board,'holdSeconds',2.5),retrigger=ctx.board.props?.triggerMode!=='single';
  if(ctx.timeSeconds<ready-1e-12)return{...s,on:false,lastMotion:false};
  if(retrigger&&s.on){if(motion)s.until=null;else if(s.lastMotion)s.until=ctx.timeSeconds-ctx.elapsedSeconds+hold;}
  if(s.on&&s.until!==null&&ctx.timeSeconds>=s.until-1e-12){const end=s.until;s.on=false;s.until=null;s.blockedUntil=end+boardNumber(ctx.board,'blockSeconds',2.5);}
  if(motion&&!s.on&&(s.blockedUntil===null||ctx.timeSeconds>=s.blockedUntil)&&(!s.lastMotion||retrigger)){s.on=true;const triggerAt=Math.max(ready,ctx.timeSeconds-ctx.elapsedSeconds,s.blockedUntil??0);s.until=retrigger?null:triggerAt+hold;}
  s.lastMotion=motion;return s;
 },nextEventSeconds(ctx){const s=pirState(ctx.state);if(!pirPowered(ctx))return undefined;const boundaries=[s.poweredAt===null?ctx.timeSeconds+boardNumber(ctx.board,'warmupSeconds',60):s.poweredAt+boardNumber(ctx.board,'warmupSeconds',60),s.until,s.blockedUntil].filter((v):v is number=>v!==null&&v>ctx.timeSeconds+1e-12);return boundaries.length?Math.min(...boundaries)-ctx.timeSeconds:undefined;}},
 connections:()=>[['VCC','GND'],['OUT','GND']],continuity:()=>[],
 stamp(ctx){
  const vin=ctx.voltage('VCC')-ctx.voltage('GND'),powered=vin>=deviceNumber(ctx,'minimumOperatingV',4.5,.001,12)&&vin<=12;
  const configured=ctx.board.props?.currentData==='configured',idle=deviceNumber(ctx,'idleCurrentMa',.05,0,1e6);
  if(powered&&configured)ctx.current('VCC','GND',idle/1000);
  const on=powered&&(ctx.input.timeMs===undefined?truth(ctx.board.props?.motionDetected):pirState(ctx.runtimeState).on),volts=on?3.3:0,r=deviceNumber(ctx,'outputResistanceOhms',100,.001),previous=Number(ctx.state.outputSetpoint??volts);
  let outputA=0;if(powered){const signed=ctx.state.outputSetpoint===undefined?0:(previous-(ctx.voltage('OUT')-ctx.voltage('GND')))/r;outputA=on?Math.max(0,signed):0;ctx.state.outputSignedMa=signed*1000;ctx.source('OUT','GND',volts,r,{primary:false});if(outputA>0)ctx.current('VCC','GND',outputA);}
  ctx.state.outputSetpoint=volts;ctx.state.outputA=outputA;ctx.state.on=on;ctx.state.powered=powered;
 },
 readout(ctx){const powered=ctx.state.powered===true,on=ctx.state.on===true,vin=difference(ctx,'VCC','GND'),configured=ctx.board.props?.currentData==='configured';if(powered&&!configured)warn(ctx,'profile-unknown','assembly idle/sensing current is unspecified; output-load power is modeled separately. Set a measured current scenario before using a complete source total.');if(vin>12||powered&&vin<4.99)warn(ctx,'profile-range','stock PIR carrier rated supply is 5–12V; operation below 5V uses the configured dropout assumption.');if(on&&Number(ctx.state.outputSignedMa)<-.05)warn(ctx,'profile-backfeed','external voltage drives current into the active PIR output; reverse power behavior is unsupported.');return{boardId:ctx.board.id,status:powered?on?'active':'powered':'idle',active:powered,voltageV:difference(ctx,'OUT','GND'),...(configured?{currentMa:deviceNumber(ctx,'idleCurrentMa',.05)+(Number(ctx.state.outputA)||0)*1000}:{}),detail:powered?on?'MOTION MODEL · HIGH':'MOTION MODEL · LOW':'UNPOWERED'};},
};

export const usbTtlModel:PartSimulationModel={
 connections:()=>[['USB','GND'],['USB','USB_5V_OUT'],['TX','GND']],continuity:()=>[],
 stamp(ctx){
  const fixture=truth(ctx.board.props?.hostConnected),external=ctx.terminalConnected?.('USB',{direct:true})===true,v=deviceNumber(ctx,'hostVoltageV',5,.001,5.5),r=deviceNumber(ctx,'hostResistanceOhms',.2,.001),path=deviceNumber(ctx,'cableResistanceOhms',.1,.001);
  const vin=ctx.voltage('USB')-ctx.voltage('GND'),connected=(fixture&&!external||external)&&vin>=4.3&&vin<=5.5;
  ctx.state.connected=connected;ctx.state.hostConflict=fixture&&external;
  ctx.resistor('USB','USB_5V_OUT',path);
  if(fixture&&!external)ctx.source('USB','GND',v,r);
  if(!connected)return;
  if(ctx.board.props?.currentData==='configured')ctx.current('USB','GND',deviceNumber(ctx,'bridgeCurrentMa',10)/1000);
  const level=ctx.board.props?.txLevel??'high',drive=level==='low'?0:3.3;
  if(level!=='hi-z'){
   const resistance=deviceNumber(ctx,'txResistanceOhms',100,.001),previous=Number(ctx.state.txSetpoint??drive),signed=ctx.state.txSetpoint===undefined?0:(previous-(ctx.voltage('TX')-ctx.voltage('GND')))/resistance,load=Math.max(0,signed);
   ctx.source('TX','GND',drive,resistance,{primary:false});if(level!=='low'&&load>0)ctx.current('USB','GND',load);ctx.state.txSetpoint=drive;ctx.state.txSignedMa=signed*1000;
  }
 },
 readout(ctx){const on=ctx.state.connected===true;if(on&&ctx.board.props?.currentData!=='configured')warn(ctx,'profile-unknown','USB–UART bridge own draw is unspecified; red-lead/TX load power is modeled. The host is an explicit configured fixture.');if(ctx.state.hostConflict)warn(ctx,'profile-range','A physical USB input feed replaces the enabled host fixture; disable the fixture when using an explicit external supply.');if(Number(ctx.state.txSignedMa)<-.05&&ctx.board.props?.txLevel!=='low')warn(ctx,'profile-backfeed','external voltage drives current into UART TX; reverse bridge power is unsupported.');if(!on&&difference(ctx,'USB','GND')>.1)warn(ctx,'profile-backfeed','red-lead voltage back-powers the USB boundary while no host input is selected.');const v=difference(ctx,'USB_5V_OUT','GND'),vin=difference(ctx,'USB','GND'),red=(vin-v)/deviceNumber(ctx,'cableResistanceOhms',.1,.001),tx=ctx.board.props?.txLevel==='hi-z'?0:Math.max(0,Number(ctx.state.txSignedMa)||0)/1000,own=on&&ctx.board.props?.currentData==='configured'?deviceNumber(ctx,'bridgeCurrentMa',10)/1000:0;return{boardId:ctx.board.id,status:on?'powered':'idle',active:on,currentMa:(own+Math.max(0,red)+tx)*1000,powerLossMw:(own*Math.max(0,vin)+red*red*deviceNumber(ctx,'cableResistanceOhms',.1,.001)+tx*Math.max(0,vin-difference(ctx,'TX','GND')))*1000,voltageV:v,detail:on?'HOST USB · 3.3V UART MODEL':'HOST DISCONNECTED'};},
};
