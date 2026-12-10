import {z} from 'zod';
import type {BoardDatabaseEntry} from '../../database/types.js';
import type {NormalizedBoard} from '../../schema.js';
import type {ComponentPropertyDef} from '../propertyUtils.js';
import type {PartConnections,PartReadoutContext,PartRuntimeContext,PartSimulationContext,PartSimulationModel} from '../types.js';

const number=(board:NormalizedBoard,key:string,fallback:number,min:number,max:number)=>{
 const value=board.props?.[key]??fallback;
 if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max)throw new Error(`PCA9685 ${key} must be numeric in ${min}..${max}.`);
 return value;
};
const choice=<T extends string>(board:NormalizedBoard,key:string,fallback:T,values:readonly T[]):T=>{
 const value=board.props?.[key]??fallback;if(typeof value!=='string'||!values.includes(value as T))throw new Error(`Invalid PCA9685 ${key}.`);return value as T;
};
const bit=(board:NormalizedBoard,key:string)=>{const v=board.props?.[key]??false;if(v!==true&&v!==false&&v!=='true'&&v!=='false')throw new Error(`PCA9685 ${key} needs true or false.`);return v===true||v==='true';};
const tick=(value:number)=>Math.round(value*4096)/4096;
export function pca9685Channel(board:NormalizedBoard,index:number){
 if(!Number.isInteger(index)||index<0||index>15)throw new Error('Invalid PWM channel.');
 const mode=choice(board,`channel${index}State`,'pwm',['pwm','full-on','full-off']);
 const duty=mode==='full-on'?1:mode==='full-off'?0:tick(number(board,`channel${index}Duty`,0,0,1));
 const phase=tick(number(board,`channel${index}Phase`,0,0,1))%1,inverted=bit(board,'outputInverted');
 return {duty:inverted?1-duty:duty,phase:inverted?(phase+duty)%1:phase};
}
const configuration=(board:NormalizedBoard)=>({
 mode:choice(board,'pwmModel','mean',['mean','timed']),driver:choice(board,'outputDriver','totem-pole',['totem-pole','open-drain']),
 disabled:choice(board,'disabledOutput','low',['low','high','high-z']),frequency:number(board,'pwmFrequencyHz',50,24,1526),
 resistance:number(board,'outputResistanceOhms',25,.001,1e6),logicMa:bit(board,'oscillatorSleep')?number(board,'standbyCurrentMa',.0022,0,1000):number(board,'logicCurrentMa',6,0,1000),sleep:bit(board,'oscillatorSleep'),
 channels:Array.from({length:16},(_,i)=>pca9685Channel(board,i)),
});
const elapsed=(input:{timeMs?:number;simulationTimeSeconds?:number})=>{const seconds=input.timeMs===undefined?input.simulationTimeSeconds??0:input.timeMs/1000;if(!Number.isFinite(seconds)||seconds<0)throw new Error('PCA9685 clock must be finite and nonnegative.');return seconds;};
const fraction=(t:number,frequency:number,phase:number)=>((t*frequency-phase)%1+1)%1;
const highAt=(t:number,frequency:number,channel:{duty:number;phase:number})=>channel.duty===1||channel.duty>0&&fraction(t,frequency,channel.phase)<channel.duty-1e-9;
interface Options {supply:string;ground:string;oe:string;outputPrefix:string;seriesOhms:number;bonds?:PartConnections;carrier?:boolean}
const runtimeState=z.object({kind:z.literal('pca9685'),timeSeconds:z.number().finite().nonnegative(),clockSeconds:z.number().finite().nonnegative(),powered:z.boolean(),asleep:z.boolean(),levels:z.array(z.union([z.literal(0),z.literal(1)])).length(16)}).strict();
const initialState=()=>({kind:'pca9685' as const,timeSeconds:0,clockSeconds:0,powered:false,asleep:false,levels:Array.from({length:16},()=>0 as 0|1)});
const effectiveClock=(ctx:{runtimeState?:unknown;input:{simulationTimeSeconds?:number;timeMs?:number}})=>{
 if(ctx.runtimeState===undefined)return elapsed(ctx.input);const state=runtimeState.parse(ctx.runtimeState);
 return state.clockSeconds+(state.powered&&!state.asleep?Math.max(0,(ctx.input.simulationTimeSeconds??state.timeSeconds)-state.timeSeconds):0);
};
function nextEdge(ctx:PartRuntimeContext,options:Options):number|undefined{
 const config=configuration(ctx.board);if(!ctx.input.powered||config.mode!=='timed'||config.sleep||ctx.boardState?.active!==true)return;
 const now=effectiveClock({runtimeState:ctx.state,input:ctx.input}),period=1/config.frequency;let next=Infinity;
 for(const channel of config.channels){if(channel.duty===0||channel.duty===1)continue;
  for(const phase of [channel.phase,(channel.phase+channel.duty)%1]){
   const base=phase*period,cycles=Math.floor((now-base)/period+1e-8)+1,edge=base+cycles*period;
   next=Math.min(next,edge-now);
  }
 }
 return Number.isFinite(next)?next:undefined;
}
function outputLevel(ctx:Pick<PartSimulationContext,'board'|'voltage'|'terminalConnected'|'input'|'runtimeState'>,config:ReturnType<typeof configuration>,options:Options,index:number):number|null{
 const vcc=ctx.voltage(options.supply)-ctx.voltage(options.ground),oe=ctx.voltage(options.oe)-ctx.voltage(options.ground);
 const connected=options.carrier||ctx.terminalConnected?.(options.oe);
 if(!connected||oe>.3*vcc&&oe<.7*vcc)return null;
 if(oe>=.7*vcc)return config.disabled==='low'?0:config.disabled==='high'&&config.driver==='totem-pole'?1:null;
 if(config.sleep)return ctx.runtimeState===undefined?0:runtimeState.parse(ctx.runtimeState).levels[index]!;
 const channel=config.channels[index]!;
 return config.mode==='timed'?(highAt(effectiveClock(ctx),config.frequency,channel)?1:0):channel.duty;
}
export function createPca9685Simulation(options:Options):PartSimulationModel{
 const bonds=options.bonds??[],output=(n:number)=>options.outputPrefix+n;
 return {
  runtime:{initialState,advance:ctx=>{
   const previous=runtimeState.parse(ctx.state??initialState());if(ctx.timeSeconds<previous.timeSeconds)throw new Error('PWM clock must be monotonic.');
   const config=configuration(ctx.board),powered=ctx.input.powered&&ctx.boardState?.active===true,clock=powered?previous.clockSeconds+(previous.powered&&!previous.asleep?ctx.timeSeconds-previous.timeSeconds:0):0;
   const levels=powered?(config.sleep?previous.levels:config.channels.map(channel=>highAt(clock,config.frequency,channel)?1 as const:0 as const)):initialState().levels;
   return {kind:'pca9685',timeSeconds:ctx.timeSeconds,clockSeconds:clock,powered,asleep:config.sleep,levels};
  },nextEventSeconds:ctx=>nextEdge(ctx,options),validateCommands:()=>{throw new Error('PCA9685 uses configured componentProps events, not runtime command domains.');}},
  connections:()=>[...bonds,[options.supply,options.ground],...Array.from({length:16},(_,i)=>[options.supply,output(i)]as const),...(options.carrier?[["VIN_SERVO","VPLUS_JP3"],[options.supply,"SCL_JP3"],[options.supply,"SDA_JP3"],[options.oe,options.ground]]as const:[])],
  continuity:()=>bonds,
  stamp(ctx){
   const config=configuration(ctx.board);for(const[a,b]of bonds)ctx.resistor(a,b,.01);
   if(options.carrier){
    ctx.resistor(options.oe,options.ground,10000);ctx.resistor(options.supply,'SCL_JP3',10000);ctx.resistor(options.supply,'SDA_JP3',10000);
    const ledVf=number(ctx.board,'powerLedForwardV',2.1,.1,5),vin=ctx.voltage(options.supply)-ctx.voltage(options.ground);
    if(ctx.iteration>0&&vin>ledVf)ctx.current(options.supply,options.ground,(vin-ledVf)/470);
    const source=ctx.voltage('VPLUS_JP3')-ctx.voltage(options.ground),drain=ctx.voltage('VIN_SERVO')-ctx.voltage(options.ground),threshold=number(ctx.board,'servoGateThresholdV',1,.1,5),ron=number(ctx.board,'servoPathResistanceOhms',.05,.001,1e6);
    if(ctx.iteration>0&&source>threshold)ctx.resistor('VIN_SERVO','VPLUS_JP3',ron);
    else if(ctx.iteration>0&&drain-source>.7)ctx.diode('VIN_SERVO','VPLUS_JP3',.7,ron);
   }
   const vcc=ctx.voltage(options.supply)-ctx.voltage(options.ground),powered=ctx.input.powered&&ctx.supplyConnected(options.supply,options.ground)&&vcc>=2.3&&vcc<=5.5;
   ctx.state.powered=powered;if(!powered)return;
   if(config.logicMa>0)ctx.current(options.supply,options.ground,config.logicMa/1000);
   if(options.carrier&&typeof ctx.board.props?.assemblyOverheadMa==='number')ctx.current(options.supply,options.ground,number(ctx.board,'assemblyOverheadMa',0,0,1000)/1000);
   let totalSourceA=0;
   for(let i=0;i<16;i++){
    const pin=output(i),level=outputLevel(ctx,config,options,i),r=config.resistance+options.seriesOhms,out=ctx.voltage(pin)-ctx.voltage(options.ground);
    ctx.state[`level:${i}`]=level??-1;ctx.state[`current:${i}`]=0;
    if(level===null)continue;
    if(config.driver==='open-drain'){
     if(level<1){const resistance=r/(1-level);ctx.resistor(pin,options.ground,resistance);ctx.state[`current:${i}`]=-out/resistance;}
    }else if(level===1){ctx.resistor(options.supply,pin,r);ctx.state[`current:${i}`]=(vcc-out)/r;}
    else if(level===0){ctx.resistor(pin,options.ground,r);ctx.state[`current:${i}`]=-out/r;}
    else {
     // Mean-voltage approximation only. Real PWM energy uses the timed mode.
     const previous=Number(ctx.state[`meanSetpoint:${i}`]??level*vcc),wasActive=ctx.state[`meanActive:${i}`]===true;
     const amps=wasActive?(previous-out)/r:0;ctx.state[`meanActive:${i}`]=true;ctx.state[`meanSetpoint:${i}`]=level*vcc;
     ctx.source(pin,options.ground,level*vcc,r,{primary:false});
     totalSourceA+=Math.max(0,amps);ctx.state[`current:${i}`]=amps;
    }
   }
   if(totalSourceA>0)ctx.current(options.supply,options.ground,totalSourceA);
  },
  readout(ctx){
   const config=configuration(ctx.board),powered=ctx.state.powered===true,vcc=(ctx.voltage(options.supply)??0)-(ctx.voltage(options.ground)??0);
   const issues=(message:string,code:'profile-range'|'profile-overload'|'profile-backfeed'|'profile-unknown'='profile-range')=>ctx.alerts.push({severity:'warning',code,boardId:ctx.board.id,message:`${ctx.board.name}: ${message}`});
   let sourceA=0,sinkA=0,fractional=false;for(let i=0;i<16;i++){
    const amps=Number(ctx.state[`current:${i}`]??0),level=Number(ctx.state[`level:${i}`]??-1);sourceA+=Math.max(0,amps);sinkA+=Math.max(0,-amps);fractional||=level>0&&level<1;
    if(amps>.01+1e-6||amps<-.025-1e-6)issues(`channel${i} exceeds10mA source /25mA sink guidance; an averaged current is not a pulse-current check.`,'profile-overload');
    if(config.mode==='mean'&&level>0&&level<1&&amps<-.000001&&config.driver==='totem-pole')issues(`channel${i} is backfed beyond the mean-source approximation.`,'profile-backfeed');
   }
   if(sourceA+sinkA>.4)issues('Total driver current exceeds400mA package guidance.','profile-overload');
   if(vcc>0&&!powered)issues('Logic supply is missing a closed return or lies outside2.3–5.5V.');
   if(powered&&fractional&&config.mode==='mean')issues('Mean-voltage PWM is approximate: meanV×meanI is not true PWM load power or RMS heating. Use timed mode for pulse source energy.','profile-unknown');
   if(powered&&options.carrier&&typeof ctx.board.props?.assemblyOverheadMa!=='number')issues('Residual carrier leakage and uncharacterized assembly overhead remain unspecified; enter assemblyOverheadMa to declare a configured residual.','profile-unknown');
   if(powered){const oe=(ctx.voltage(options.oe)??0)-(ctx.voltage(options.ground)??0);if(oe>.3*vcc&&oe<.7*vcc)issues('OE is indeterminate between0.3×VCC and0.7×VCC; outputs are high-impedance.');}
   if(!options.carrier&&powered&&!ctx.terminalConnected?.(options.oe))issues('Bare OE is floating: outputs are high-impedance until it is wired.');
   const carrierA=options.carrier?Math.max(0,(vcc-number(ctx.board,'powerLedForwardV',2.1,.1,5))/470)+['SCL_JP3','SDA_JP3'].reduce((sum,pin)=>sum+Math.max(0,((ctx.voltage(options.supply)??0)-(ctx.voltage(pin)??0))/10000),0)+(typeof ctx.board.props?.assemblyOverheadMa==='number'?number(ctx.board,'assemblyOverheadMa',0,0,1000)/1000:0):0;
   return {boardId:ctx.board.id,status:powered?'active':'idle',active:powered,voltageV:vcc,currentMa:powered?config.logicMa+(sourceA+carrierA)*1000:0,detail:powered?`PWM ${config.sleep?'SLEEP HOLD':config.mode.toUpperCase()} · ${config.frequency}Hz · ${(sourceA*1000).toFixed(2)}mA OUT`:'PWM UNPOWERED'};
  },
 };
}
const numeric=(key:string,label:string,value:number,min:number,max:number,unit?:string):ComponentPropertyDef=>({key,label,type:'number',defaultValue:value,min,max,unit,advanced:true,hint:'Configured device parameter; match selected operating conditions.'});
export function installPca9685Simulation(board:BoardDatabaseEntry,options:Options):void{
 const previous=board.definition;
 delete board.spec.powerProfile;
 const properties:ComponentPropertyDef[]=[
  {key:'pwmModel',label:'PWM electrical mode',type:'select',defaultValue:'mean',options:[{value:'mean',label:'Mean voltage approximation'},{value:'timed',label:'Timed quasi-static PWM pulses'}]},
  numeric('pwmFrequencyHz','Shared PWM frequency',50,24,1526,'Hz'),
  {key:'outputDriver',label:'Output driver',type:'select',defaultValue:'totem-pole',options:[{value:'totem-pole',label:'Totem pole'},{value:'open-drain',label:'Open drain'}]},
  {key:'disabledOutput',label:'OE HIGH output state',type:'select',defaultValue:'low',options:[{value:'low',label:'LOW (OUTNE00)'},{value:'high',label:'HIGH / open-drain HiZ (OUTNE01)'},{value:'high-z',label:'High impedance (OUTNE1x)'}]},
  {key:'outputInverted',label:'Invert enabled outputs',type:'select',defaultValue:false,options:[{value:'false',label:'Normal'},{value:'true',label:'Inverted'}]},
  numeric('outputResistanceOhms','Configured driver resistance',25,.001,1e6,'Ω'),numeric('logicCurrentMa','Configured logic supply current',6,0,1000,'mA'),
  {key:'oscillatorSleep',label:'Oscillator sleep',type:'select',defaultValue:false,options:[{value:'false',label:'Running'},{value:'true',label:'Sleep; hold prior outputs'}]},numeric('standbyCurrentMa','Configured sleep supply current',.0022,0,1000,'mA'),
  ...Array.from({length:16},(_,i)=>[
   numeric(`channel${i}Duty`,`Channel${i} HIGH duty`,0,0,1),numeric(`channel${i}Phase`,`Channel${i} phase fraction`,0,0,1),
   {key:`channel${i}State`,label:`Channel${i} override`,type:'select' as const,defaultValue:'pwm',advanced:true,options:[{value:'pwm',label:'12-bit duty'},{value:'full-on',label:'Full ON'},{value:'full-off',label:'Full OFF'}]},
  ]).flat(),
  ...(options.carrier?[numeric('powerLedForwardV','Configured green powerLED drop',2.1,.1,5,'V'),numeric('servoGateThresholdV','Configured servoMOSFET gate threshold',1,.1,5,'V'),numeric('servoPathResistanceOhms','Configured servoMOSFET path resistance',.05,.001,1e6,'Ω'),{...numeric('assemblyOverheadMa','Residual assembly overhead (blank unknown)',0,0,1000,'mA'),defaultValue:''}]:[]),
 ];
 board.simulation=createPca9685Simulation(options);
 const detail='Configured 16-channel12-bit PWM: exact DC endpoints and timed quasi-static pulses, optional approximate mean voltage, OE and output-driver modes. Driver current draws from real VCC; servoV+ remains separate. No I2C byte/ACK, switching-edge or mechanical model.';
 board.powerSupport={scope:options.carrier?'partial-dc':'dc',detail,sources:['https://www.nxp.com/docs/en/data-sheet/PCA9685.pdf',...(options.carrier?['https://learn.adafruit.com/16-channel-pwm-servo-driver/pinouts']:[])]};
 board.definition={...previous,power:{...previous?.power,inputPins:[options.supply],characterized:part=>!options.carrier||typeof part.props?.assemblyOverheadMa==='number'&&Number.isFinite(part.props.assemblyOverheadMa)&&part.props.assemblyOverheadMa>=0,connections:()=>options.bonds??[],shortConnections:()=>options.bonds??[],returnPin:()=>options.ground},guide:{kind:'module',title:board.model,designator:'U',category:'active',summary:detail,howItWorks:'Configure channel duty, phase and shared frequency. Timed scenarios insert PWM edges and solve each DC level, charging output loads to VCC. Mean mode approximates voltages; its reported product of means is not PWM/RMS power.',pinGuide:[],tips:['OE must be LOW to enable outputs. BareOE requires wiring; carrier10k pulldown is modeled.','Use timed mode for pulse energy; runs remain bounded to2000 operating points.','Current ratings are diagnostics, not an invented per-pin current clamp. Characterize the configured resistance and actual assembly.'],properties}};
 board.definition.power!.dependentSources=(part,input,voltage,context)=>{
  const c=configuration(part),vcc=(voltage(options.supply)??0)-(voltage(options.ground)??0);
  if(!input.powered)return [];
  const servo=[];
  if(options.carrier){
   const reference=voltage(options.ground)??0,post=(voltage('VPLUS_JP3')??reference)-reference,vin=(voltage('VIN_SERVO')??reference)-reference,threshold=number(part,'servoGateThresholdV',1,.1,5);
   if(post>0&&(post>threshold||vin-post>.7))servo.push({pinId:'VPLUS_JP3',returnPinId:options.ground,supplyPinId:'VIN_SERVO',supplyReturnPinId:options.ground,voltageV:post});
   // Q1 protects against negative input polarity; once its source/gate turns it
   // on, its channel conducts both ways. It is not an ideal reverse-current OR.
   if(vin>0&&post>threshold)servo.push({pinId:'VIN_SERVO',returnPinId:options.ground,supplyPinId:'VPLUS_JP3',supplyReturnPinId:options.ground,voltageV:vin});
  }
  if(vcc<2.3||vcc>5.5||!options.carrier&&!context.terminalConnected(options.oe)||c.driver!=='totem-pole')return servo;
  const ctx={board:part,input,runtimeState:input.runtimeStates?.[part.id],voltage:(id:string)=>voltage(id)??NaN,terminalConnected:context.terminalConnected};
  return [...servo,...c.channels.flatMap((_,i)=>{const level=outputLevel(ctx,c,options,i);return level!==null&&level>0?[{pinId:options.outputPrefix+i,returnPinId:options.ground,supplyPinId:options.supply,supplyReturnPinId:options.ground,voltageV:level*vcc,maxCurrentMa:10}]:[];})];
 };
 board.spec.subtitle='Configured PWM · mean / timed DC model';
 board.profile.notes=[detail,...board.profile.notes.filter(note=>!/^Reference only:|^Wiring reference only:|^No I2C register, PWM generation/i.test(note)).map(note=>note.replace('No simulated Q1 transfer is provided.','The configured Q1 DC transfer uses declared gate threshold and path resistance; characterize the selected assembly.'))];
}
