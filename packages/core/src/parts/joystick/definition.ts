import type { ComponentDefinition } from "../types.js";
import { PART_ICONS } from "../iconCatalog.js";
const switchPair=(board:{id:string},input:{switchClosed:Record<string,boolean>})=>input.switchClosed[board.id]?[["SW","GND"] as const]:[];
export const definition:ComponentDefinition={
  kind:"joystick",label:"Analog joystick",category:"sensor",icon:PART_ICONS.potentiometer,terminals:{fixed:true},
  templates:[{templateId:"joystick-dual-10k",category:"sensor",label:"Two-axis analog joystick",shortDesc:"Two10kΩ potentiometers + push contact · logical terminals",spec:{kind:"joystick",name:"Analog joystick",pins:{left:[
    {id:"VCC",label:"VCC",role:"power_vcc",voltage:"3.3V"},{id:"GND",label:"GND",role:"gnd"},
    {id:"X",label:"X wiper",role:"analog",voltage:"0V-3.3V"},{id:"Y",label:"Y wiper",role:"analog",voltage:"0V-3.3V"},{id:"SW",label:"Push switch",role:"gpio",voltage:"3.3V"},
  ]}}}],
  controls:{switch:true},firmwareTarget:true,power:{connections:switchPair},
  simulation:{
    connections:(b,i)=>[["VCC","X"],["X","GND"],["VCC","Y"],["Y","GND"],...switchPair(b,i)],
    continuity:switchPair,
    stamp:({board,input,numberProp,resistor})=>{
      const total=Math.max(100,numberProp("resistanceOhms",10000));
      for(const axis of ["X","Y"]){const p=Math.max(0,Math.min(1,numberProp(axis==="X"?"xPct":"yPct",50)/100));resistor("VCC",axis,Math.max(1,total*(1-p)));resistor(axis,"GND",Math.max(1,total*p));}
      for(const[a,b]of switchPair(board,input))resistor(a,b,.1);
    },
    readout:({board,numberProp})=>({boardId:board.id,status:"idle",active:false,detail:`X ${numberProp("xPct",50)}% · Y ${numberProp("yPct",50)}%`}),
  },
  guide:{kind:"joystick",title:"Two-axis potentiometer joystick",designator:"JOY",category:"electromechanical",
    summary:"Independent adjustable X and Y dividers plus a pushbutton to ground.",
    howItWorks:"Set X/Y positions in properties and actuate the switch control. This is a static divider model; no spring mechanics, ADC conversion or game input is emulated.",
    pinGuide:[{pin:"VCC/GND",cue:"Selected3.3V reference to match3.3V ADC inputs; do not feed5V into a3.3V ADC."},{pin:"X/Y/SW",cue:"Logical terminal names; breakout header order varies. SW requires an input pull-up."}],
    tips:["The10kΩ value is an editable modeling assumption. Calibrate the actual joystick's center and travel."],
    properties:[{key:"resistanceOhms",label:"Each potentiometer",unit:"Ω",type:"number",min:100,max:1000000,defaultValue:10000},
      ...["xPct","yPct"].map((key,i)=>({key,label:i?"Y position":"X position",unit:"%",type:"number" as const,min:0,max:100,step:1,defaultValue:50}))],
  },
};
