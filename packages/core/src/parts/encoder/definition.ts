import type { ComponentDefinition } from "../types.js";
import { PART_ICONS } from "../iconCatalog.js";
const pairs=(board:{id:string;props?:Record<string,unknown>},input:{switchClosed:Record<string,boolean>})=>{
  const phase=String(board.props?.phase??"00");
  return [...(phase[0]==="1"?[["A","COM"] as const]:[]),...(phase[1]==="1"?[["B","COM"] as const]:[]),...(input.switchClosed[board.id]?[["SW1","SW2"] as const]:[])];
};
export const definition:ComponentDefinition={
  kind:"encoder",label:"Rotary encoder",category:"passive",icon:PART_ICONS.potentiometer,terminals:{fixed:true},controls:{switch:true},firmwareTarget:true,
  templates:[{templateId:"encoder-quadrature-push",category:"passive",label:"Rotary encoder + pushbutton",shortDesc:"Bare logical contacts · manually selected quadrature phase",spec:{kind:"encoder",name:"Rotary encoder",pins:{
    left:[{id:"A",label:"A",role:"gpio"},{id:"COM",label:"Common",role:"other"},{id:"B",label:"B",role:"gpio"}],
    right:[{id:"SW1",label:"Push1",role:"other"},{id:"SW2",label:"Push2",role:"other"}],
  }}}],
  simulation:{connections:pairs,continuity:pairs,stamp:({board,input,resistor})=>{for(const[a,b]of pairs(board,input))resistor(a,b,.1);},
    readout:({board})=>({boardId:board.id,status:"idle",active:false,detail:`Contacts ${String(board.props?.phase??"00")}`})},
  power:{connections:pairs},
  guide:{kind:"encoder",title:"Mechanical quadrature contacts",designator:"ENC",category:"electromechanical",
    summary:"Choose which A/B contacts close to COM, and use the switch control for the separate pushbutton.",
    howItWorks:"A/B phase is a held contact state. No rotation count, direction detection, frequency or debounce is simulated. A1 means A–COM closed, not a HIGH voltage.",
    pinGuide:[{pin:"A/COM/B and SW1/SW2",cue:"Logical bare encoder terminals, not a KY-040 module pinout. Pull up A/B and the switch input as required; verify physical pin order on the chosen encoder."}],
    tips:["Example Gray sequence00→01→11→10 describes contact closures; firmware reads inverse levels when COM is grounded."],
    properties:[{key:"phase",label:"A/B contact closures",type:"select",defaultValue:"00",options:["00","01","11","10"].map(value=>({value,label:value}))}],
  },
};
