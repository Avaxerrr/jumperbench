import type { ComponentDefinition } from "../types.js";
import { PART_ICONS } from "../iconCatalog.js";
const paths=[["E_PLUS","S_PLUS"],["S_PLUS","E_MINUS"],["E_PLUS","S_MINUS"],["S_MINUS","E_MINUS"]] as const;
export const definition:ComponentDefinition={
  kind:"load-cell",label:"Four-wire bridge load cell",category:"sensor",icon:PART_ICONS.sensor,terminals:{fixed:true},firmwareTarget:true,
  templates:[{templateId:"load-cell-bridge-350",category:"sensor",label:"Four-wire350Ω bridge load cell",shortDesc:"Manual bridge imbalance · no weight calibration/model",spec:{kind:"load-cell",name:"Bridge load cell",pins:{left:[
    {id:"E_PLUS",label:"Excitation+",role:"power_vcc",voltage:"0V-5V"},{id:"E_MINUS",label:"Excitation-",role:"gnd"},
    {id:"S_PLUS",label:"Signal+",role:"analog",voltage:"0V-5V"},{id:"S_MINUS",label:"Signal-",role:"analog",voltage:"0V-5V"},
  ]}}}],
  simulation:{connections:()=>paths,stamp:({numberProp,resistor})=>{
    const r=Math.max(10,numberProp("bridgeOhms",350)),e=Math.max(-.01,Math.min(.01,numberProp("imbalancePct",0)/100));
    paths.forEach(([a,b],i)=>resistor(a,b,r*(i===0||i===3?1-e:1+e)));
  },readout:({board,voltage})=>({boardId:board.id,status:"idle",active:false,detail:voltage("S_PLUS")!==null&&voltage("S_MINUS")!==null?`Bridge ${(((voltage("S_PLUS")??0)-(voltage("S_MINUS")??0))*1000).toFixed(2)}mV`:"Bridge unpowered"})},
  guide:{kind:"load-cell",title:"Four-wire Wheatstone bridge",designator:"LC",category:"passive",
    summary:"Four nominal350Ω bridge legs with a manually selected small imbalance. Connect signal pairs to a suitable differential ADC such as HX711.",
    howItWorks:"Excitation powers the bridge; signal outputs sit near half excitation and differ by the selected imbalance. No weight, force, mechanical response or ADC protocol is emulated.",
    pinGuide:[{pin:"E+/E- and S+/S-",cue:"Logical bridge terminals. Wire colors differ between manufacturers. Selected5V excitation is a simulation fixture, not a universal load-cell rating."}],
    tips:["Check the actual cell's excitation, sensitivity, bridge resistance and ADC common-mode/differential limits. Calibrate against real weights in firmware."],
    properties:[{key:"bridgeOhms",label:"Each bridge leg",unit:"Ω",type:"number",min:10,max:10000,defaultValue:350},{key:"imbalancePct",label:"Manual bridge imbalance",unit:"%",type:"number",min:-1,max:1,step:.01,defaultValue:0}]},
};
