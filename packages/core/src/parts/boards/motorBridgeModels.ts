import type {BoardDatabaseEntry} from '../../database/types.js';
import type {NormalizedBoard} from '../../schema.js';
import type {PartSimulationModel,PartSimulationContext,PartRuntimeContext} from '../types.js';
import {deviceNumber} from './deviceSoftwareModels.js';
import {installDeviceSoftwareModel,numeric} from './installDeviceSoftwareModel.js';

type Family='drv8833'|'tb6612';
interface WakeState {awakeAt:number|null}
const isRecord=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const wakeState=(value:unknown):WakeState=>{if(value===undefined)return{awakeAt:null};if(!isRecord(value)||(value.awakeAt!==null&&(typeof value.awakeAt!=='number'||!Number.isFinite(value.awakeAt)||value.awakeAt<0)))throw new Error('Invalid DRV8833 wake state.');return{awakeAt:value.awakeAt as number|null};};
const fault=(b:NormalizedBoard)=>{const f=b.props?.faultMode??'none';if(!['none','overcurrent','thermal'].includes(String(f)))throw new Error('Invalid configured motor-driver fault.');return f!=='none';};
const drvWakeRequested=(ctx:PartRuntimeContext)=>(ctx.voltage('VMM')??0)-(ctx.voltage('GND')??0)>=2.6&&(ctx.voltage('SLP')??0)-(ctx.voltage('GND')??0)>=2.5&&!fault(ctx.board);
const propertyNumber=(b:NormalizedBoard,key:string,fallback:number)=>{const v=Number(b.props?.[key]??fallback);if(!Number.isFinite(v)||v<0||v>1e6)throw new Error(`Invalid motor runtime parameter ${key}.`);return v;};
const rejectCommands=(_board:NormalizedBoard,value:unknown)=>{if(!isRecord(value)||Object.keys(value).length)throw new Error('Motor driver uses configured component properties and physical control pins; runtime command domain unsupported.');};
const drvRuntime:NonNullable<PartSimulationModel['runtime']>={initialState:()=>({awakeAt:null}),validateCommands:rejectCommands,advance(ctx){const prior=wakeState(ctx.state);if(!drvWakeRequested(ctx))return{awakeAt:null};return{awakeAt:prior.awakeAt??ctx.timeSeconds-ctx.elapsedSeconds+propertyNumber(ctx.board,'wakeTimeMs',1)/1000};},nextEventSeconds(ctx){const s=wakeState(ctx.state);return s.awakeAt!==null&&s.awakeAt>ctx.timeSeconds+1e-12?s.awakeAt-ctx.timeSeconds:undefined;}};
const grounds=(family:Family):readonly(readonly[string,string])[]=>family==='drv8833'?[['GND','GND_R'],['GND','AISEN'],['GND','BISEN']]:[['GND','GND_R4'],['GND','GND_R3'],['GND','GND_TERM'],['VM','VM_TERM']];
function makeBridgeModel(family:Family):PartSimulationModel {
 const drv=family==='drv8833',supply=drv?'VMM':'VM',inputPins=['AIN1','AIN2','BIN1','BIN2',...(drv?['SLP']:['PWMA','PWMB','STBY'])],outputs=drv?['AOUT1','AOUT2','BOUT1','BOUT2']:['A1','A2','B1','B2'];
 return{...(drv?{runtime:drvRuntime}:{}),connections:()=>[...grounds(family),...[supply,...inputPins,...outputs,...(drv?['VIN','FLT']:['VCC'])].map(p=>[p,'GND'] as const)],continuity:()=>grounds(family),
 stamp(ctx){
  let passiveLoss=0;const passive=(a:string,b:string,r:number,conductive=true)=>{ctx.resistor(a,b,r,conductive);passiveLoss+=(ctx.voltage(a)-ctx.voltage(b))**2/r;};
  const g=ctx.voltage('GND'),vm=ctx.voltage(supply)-g,vcc=drv?vm:ctx.voltage('VCC')-g;
  for(const[a,b]of grounds(family))passive(a,b,.01);
  if(drv){const delta=ctx.voltage('VIN')-ctx.voltage('VMM');passive('VIN','VMM',ctx.iteration>0&&delta>=-1e-7?deviceNumber(ctx,'protectionResistanceOhms',.05,.001):1e12,false);}
  const rIn=deviceNumber(ctx,'inputPulldownOhms',drv?150000:200000,1,1e12);
  for(const p of inputPins)passive(p,'GND',drv&&p==='SLP'?500000:rIn);
  const ctrl=drv?'SLP':'STBY',ctrlSupply=drv?'VMM':'VCC',pullup=deviceNumber(ctx,'controlPullupOhms',drv?47000:10000,1,1e12);
  passive(ctrlSupply,ctrl,pullup);
  if(drv&&ctx.voltage('SLP')-g>6.5)ctx.diode('SLP','GND',6.5,100);
  const logicPowered=drv?vm>=2.6&&vm<=10.8:vcc>=2.6&&vcc<=5.5;
  const controlVoltage=ctx.voltage(ctrl)-g,controlHigh=drv?2.5:vcc*.7,controlLow=drv?.5:vcc*.3,controlUndefined=logicPowered&&controlVoltage>controlLow&&controlVoltage<controlHigh;
  const requested=logicPowered&&controlVoltage>=controlHigh,inFault=fault(ctx.board);
  const awake=drv&&ctx.input.timeMs!==undefined?requested&&wakeState(ctx.runtimeState).awakeAt!==null&&(wakeState(ctx.runtimeState).awakeAt??Infinity)<=(ctx.input.simulationTimeSeconds??ctx.input.timeMs/1000)+1e-12:requested;
  const enabled=awake&&!inFault&&vm>=(drv?2.6:2.5)&&vm<=(drv?10.8:13.5);
  const own=logicPowered?deviceNumber(ctx,requested||controlUndefined?'operatingCurrentMa':'sleepCurrentMa',requested||controlUndefined?(drv?1.7:1.1):(drv?.0016:.001),0,1e6)/1000:0;
  if(own>0)ctx.current(drv?'VMM':'VCC','GND',own);
  const configured=ctx.board.props?.currentData==='configured',extra=deviceNumber(ctx,'assemblyCurrentMa',0,0,1e6)/1000,motorIdle=drv?0:deviceNumber(ctx,'motorIdleCurrentMa',0,0,1e6)/1000;
  if(configured&&logicPowered&&extra>0)ctx.current(drv?'VMM':'VCC','GND',extra);
  if(configured&&!drv&&vm>=2.5&&motorIdle>0)ctx.current('VM','GND',motorIdle);
  const highR=deviceNumber(ctx,'highSideResistanceOhms',drv?.2:.25,.001),lowR=deviceNumber(ctx,'lowSideResistanceOhms',drv?.16:.25,.001);
  const mode=ctx.board.props?.outputMode??'dc';if(mode!=='dc'&&mode!=='averaged')throw new Error('Invalid motor output mode.');
  let inputA=0,loss=passiveLoss+own*Math.max(0,vcc)+(configured?extra*Math.max(0,vcc)+motorIdle*Math.max(0,vm):0),reverse=false;const modes:string[]=[],live=new Set<string>();
  const low=(pin:string)=>{ctx.resistor(pin,'GND',lowR);loss+=(ctx.voltage(pin)-g)**2/lowR;};
  const high=(pin:string,duty:number)=>{
   live.add(pin);let amps=0;
   if(mode==='dc'||duty===1){ctx.resistor(supply,pin,highR);amps=(ctx.voltage(supply)-ctx.voltage(pin))/highR;inputA+=Math.max(0,amps);loss+=amps*amps*highR;}
   else {const previous=ctx.state[`set:${pin}`],set=duty*vm;amps=typeof previous==='number'?(previous-(ctx.voltage(pin)-g))/highR:0;ctx.source(pin,'GND',set,highR,{primary:false});if(amps>0)ctx.current(supply,'GND',duty*amps);inputA+=Math.max(0,duty*amps);loss+=amps*amps*highR;ctx.state[`set:${pin}`]=set;}
   reverse ||=amps<-.00005;
  };
  for(const[channel,index]of [['A',0],['B',2]] as const){
   const hi=drv?2:vcc*.7,lo=drv?.7:vcc*.3,a=ctx.voltage(channel+'IN1')-g,b=ctx.voltage(channel+'IN2')-g,p1=outputs[index]!,p2=outputs[index+1]!,pwmVoltage=drv?hi:ctx.voltage('PWM'+channel)-g,pwm=pwmVoltage>=hi,pwmUndefined=!drv&&pwmVoltage>lo&&pwmVoltage<hi,duty=deviceNumber(ctx,'duty'+channel,1,0,1);
   let state=controlUndefined?'UNDEFINED':'OFF';
   if(enabled&&pwmUndefined)state='UNDEFINED';
   else if(enabled){
    if((a>=hi&&b>=hi)||!drv&&!pwm){state='BRAKE';low(p1);low(p2);}
    else if(a>=hi&&b<=lo||b>=hi&&a<=lo){state=a>=hi?'FWD':'REV';const actual=mode==='averaged'?duty:1;if(actual===0){state='BRAKE';low(p1);low(p2);}else{high(a>=hi?p1:p2,actual);low(a>=hi?p2:p1);}}
    else if(a>lo||b>lo)state='UNDEFINED';
   }
   modes.push(channel+' '+state);
  }
  for(const p of outputs)if(!live.has(p))delete ctx.state[`set:${p}`];
  if(drv&&inFault)ctx.resistor('FLT','GND',deviceNumber(ctx,'faultResistanceOhms',100,1,1e6));
  Object.assign(ctx.state,{modes,enabled,awake,requested,inFault,logicPowered,vm,vcc,inputMa:inputA*1000,ownMa:(own+(configured?extra:0))*1000,lossMw:loss*1000,reverse});
 },readout(ctx){
  const s=ctx.state,configured=ctx.board.props?.currentData==='configured';
  if(s.logicPowered&&!configured)ctx.alerts.push({severity:'warning',code:'profile-unknown',boardId:ctx.board.id,message:`${ctx.board.name}: chip baseline and loaded outputs are modeled; exact carrier overhead${drv?'':' and motor-rail idle draw'} remains unspecified until currentData is configured.`});
  if(Number(s.vm)>(drv?10.8:13.5)||Number(s.vm)>0.1&&Number(s.vm)<(drv?2.69:4.49)||!drv&&Number(s.vcc)>5.5)ctx.alerts.push({severity:'warning',code:'profile-range',boardId:ctx.board.id,message:`${ctx.board.name}: supply is outside the selected carrier operating domain.`});
  if(s.reverse)ctx.alerts.push({severity:'warning',code:'profile-backfeed',boardId:ctx.board.id,message:`${ctx.board.name}: external voltage back-drives a high-side output; regenerative transient/protection behavior requires its declared transient model.`});
  const modes=Array.isArray(s.modes)?s.modes.join(' · '):'';
  if(modes.includes('UNDEFINED'))ctx.alerts.push({severity:'warning',code:'profile-range',boardId:ctx.board.id,message:`${ctx.board.name}: logic input lies between guaranteed LOW/HIGH bounds; output state is undefined.`});
  if(Number(s.inputMa)>2400)ctx.alerts.push({severity:'warning',code:'profile-overload',boardId:ctx.board.id,message:`${ctx.board.name}: summed bridge demand exceeds the configured2.4A two-channel reference; inspect individual channels and thermal/stall limits.`});
  return{boardId:ctx.board.id,status:s.enabled?'active':s.logicPowered?'powered':'idle',active:s.logicPowered===true,currentMa:Number(s.ownMa)||0,powerLossMw:Number(s.lossMw)||0,voltageV:Number(s.vm)||0,detail:s.inFault?'CONFIGURED FAULT · OUTPUTS OFF':s.awake?modes:s.requested?'WAKING · OUTPUTS OFF':'SLEEP · OUTPUTS OFF'};
 }};
}
export const drv8833MotorModel=makeBridgeModel('drv8833');
export const tb6612MotorModel=makeBridgeModel('tb6612');
export function motorBridgeDependentSources(family:Family,board:NormalizedBoard,input:PartSimulationContext['input'],voltage:(pinId:string)=>number|null,context?:{terminalConnected:(pinId:string)=>boolean}){
 const drv=family==='drv8833',supply=drv?'VMM':'VM',g=voltage('GND')??0,vm=(voltage(supply)??0)-g,vcc=drv?vm:(voltage('VCC')??0)-g;
 const sources:Array<{pinId:string;returnPinId:string;supplyPinId:string;supplyReturnPinId:string;voltageV:number}>=[];
 if(drv&&input.powered){const vin=(voltage('VIN')??0)-g;if(vin>0&&vin>=vm-1e-6&&context?.terminalConnected('VIN'))sources.push({pinId:'VMM',returnPinId:'GND',supplyPinId:'VIN',supplyReturnPinId:'GND',voltageV:vin});}
 if(!input.powered||fault(board)||vm<(drv?2.6:2.5)||vm>(drv?10.8:13.5)||!drv&&(vcc<2.6||vcc>5.5))return sources;
 const ctrl=(voltage(drv?'SLP':'STBY')??0)-g;if(ctrl<(drv?2.5:vcc*.7))return sources;
 if(drv&&input.timeMs!==undefined){const awake=wakeState(input.runtimeStates?.[board.id]).awakeAt;if(awake===null||awake>(input.simulationTimeSeconds??input.timeMs/1000)+1e-12)return sources;}
 for(const channel of ['A','B']){
  const hi=drv?2:vcc*.7,lo=drv?.7:vcc*.3,a=(voltage(channel+'IN1')??0)-g,b=(voltage(channel+'IN2')??0)-g;
  if(!drv&&(voltage('PWM'+channel)??0)-g<hi)continue;
  if(!(a>=hi&&b<=lo||b>=hi&&a<=lo))continue;
  const p1=drv?channel+'OUT1':channel+'1',p2=drv?channel+'OUT2':channel+'2',positive=a>=hi?p1:p2,negative=a>=hi?p2:p1,duty=board.props?.outputMode==='averaged'?propertyNumber(board,'duty'+channel,1):1;
  if(duty<=0)continue;
  for(const returnPinId of ['GND',negative])sources.push({pinId:positive,returnPinId,supplyPinId:supply,supplyReturnPinId:'GND',voltageV:vm*duty});
 }
 return sources;
}
export function installMotorBridge(board:BoardDatabaseEntry,family:Family):void{
 const drv=family==='drv8833';delete board.spec.powerProfile;
 installDeviceSoftwareModel(board,drv?drv8833MotorModel:tb6612MotorModel,'Exact carrier controls drive two loaded H bridges with supply-charged DC/averaged outputs, coast/brake, sleep/standby and configured fault state.',[
 {key:'currentData',label:'Carrier overhead data',type:'select',defaultValue:'unknown',options:[{value:'unknown',label:'Unspecified overhead'},{value:'configured',label:'Use configured overhead'}]},numeric('assemblyCurrentMa','Configured carrier overhead',0,0,1e6,'mA'),...(!drv?[numeric('motorIdleCurrentMa','Configured VM idle current',0,0,1e6,'mA')]:[]),
 {key:'outputMode',label:'Output equation mode',type:'select',defaultValue:'dc',options:[{value:'dc',label:'Instantaneous DC truth table'},{value:'averaged',label:'Configured averaged equivalent'}]},numeric('dutyA','A averaged duty',1,0,1),numeric('dutyB','B averaged duty',1,0,1),numeric('highSideResistanceOhms','High-side resistance',drv?.2:.25,.001,1e6,'Ω'),numeric('lowSideResistanceOhms','Low-side resistance',drv?.16:.25,.001,1e6,'Ω'),numeric('operatingCurrentMa','Configured active chip baseline',drv?1.7:1.1,0,1e6,'mA'),numeric('sleepCurrentMa','Configured sleep baseline',drv?.0016:.001,0,1e6,'mA'),numeric('controlPullupOhms','Carrier sleep/standby pull-up',drv?47000:10000,1,1e12,'Ω'),numeric('inputPulldownOhms','Control input pull-down',drv?150000:200000,1,1e12,'Ω'),...(drv?[numeric('protectionResistanceOhms','VIN protection path resistance',.05,.001,1e6,'Ω'),numeric('wakeTimeMs','Wake interval',1,0,1e6,'ms'),numeric('faultResistanceOhms','Fault LOW resistance',100,1,1e6,'Ω')]:[]),{key:'faultMode',label:'Configured fault stimulus',type:'select',defaultValue:'none',options:[{value:'none',label:'No injected fault'},{value:'overcurrent',label:'Injected overcurrent fault'},{value:'thermal',label:'Injected thermal fault'}]},
 ]);
 board.powerSupport={scope:'partial-dc',sources:[board.datasheetUrl!],detail:'Functional loaded DC and configured averaged H-bridge model. The exact carrier overhead and VM idle contribution remain unknown until explicitly configured. Actual switching loss, winding inductance/torque and thermal/protection thresholds require matching characterization.'};
 board.definition!.power={usb:false,characterized:b=>b.props?.currentData==='configured',connections:()=>grounds(family),dependentSources:(b,input,voltage,context)=>motorBridgeDependentSources(family,b,input,voltage,context)};
 board.profile.notes.push('DC mode follows the physical input truth table. Averaged mode is an explicit idealized filtered-output equivalent; use stepped physical inputs to compute resistive PWM intervals. No motor rotation or switching waveform is inferred.');
}

/** Existing configured L298 carrier: use its explicit enable-jumper and drop
 * assumptions; output metadata never creates a physical supply or copper bond. */
export const l298DependentSources:NonNullable<import('../types.js').PartPower['dependentSources']>=(board,input,voltage,context)=>{
 const g=voltage('GND')??0,v12=(voltage('12V')??0)-g,v5=(voltage('5V')??0)-g,supply=v12>=4.5?'12V':'5V',vm=v12>=4.5?v12:v5;
 const result:Array<{pinId:string;returnPinId:string;supplyPinId:string;supplyReturnPinId:string;voltageV:number}>=[];
 const predicted=Math.max(0,vm-propertyNumber(board,'bridgeOffsetV',1.4));if(!input.powered||vm<4.5||predicted<=0)return result;
 for(const [enable,a,b,o1,o2]of [['ENA','IN1','IN2','OUT1','OUT2'],['ENB','IN3','IN4','OUT3','OUT4']]){
  const wired=context.terminalConnected(enable!),value=board.props?.[enable!.toLowerCase()+'Jumper'],on=wired?(voltage(enable!)??0)-g>=2.3:value!==false&&value!=='false';if(!on)continue;
  const x=(voltage(a!)??0)-g,y=(voltage(b!)??0)-g;
  const emit=(pinId:string,returnPinId:string)=>result.push({pinId,returnPinId,supplyPinId:supply,supplyReturnPinId:'GND',voltageV:predicted});
  if(x>=2.3&&y>=2.3){emit(o1!,'GND');emit(o2!,'GND');}
  else if(x>=2.3&&y<=1.5){emit(o1!,'GND');emit(o1!,o2!);}
  else if(y>=2.3&&x<=1.5){emit(o2!,'GND');emit(o2!,o1!);}
 }
 return result;
};
