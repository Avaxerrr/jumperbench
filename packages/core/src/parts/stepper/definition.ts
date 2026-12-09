import type { NormalizedBoard } from "../../schema.js";
import type { ComponentDefinition } from "../types.js";
import { PART_ICONS } from "../iconCatalog.js";
const windings=(b:NormalizedBoard)=>b.pins.some(p=>p.id==="COM")?["A","B","C","D"].map(id=>["COM",id] as const):[["A_PLUS","A_MINUS"],["B_PLUS","B_MINUS"]] as const;
export const definition:ComponentDefinition={
  kind:"stepper",label:"Stepper windings",category:"actuator",icon:PART_ICONS.motor,terminals:{fixed:true},
  templates:[
    {templateId:"stepper-bipolar-4",category:"actuator",label:"Bipolar stepper winding reference",shortDesc:"Two independent coils · no steps/torque/mechanical simulation",spec:{kind:"stepper",name:"Bipolar stepper",pins:{left:[{id:"A_PLUS",label:"A+",role:"other"},{id:"A_MINUS",label:"A-",role:"other"}],right:[{id:"B_PLUS",label:"B+",role:"other"},{id:"B_MINUS",label:"B-",role:"other"}]}}},
    {templateId:"stepper-unipolar-5",category:"actuator",label:"Five-wire unipolar stepper reference",shortDesc:"Common + four half-windings · 28BYJ-style topology only",spec:{kind:"stepper",name:"Unipolar stepper winding reference",pins:{left:[{id:"COM",label:"Common",role:"other"}],right:["A","B","C","D"].map(id=>({id,label:`Coil ${id}`,role:"other" as const}))}}},
  ],
  simulation:{connections:windings,stamp:({board,resistor,numberProp})=>{for(const[a,b]of windings(board))resistor(a,b,Math.max(.1,numberProp("coilOhms",50)));}},
  trace:windings,
  guide:{kind:"stepper",title:"Stepper winding DC reference",designator:"M",category:"electromechanical",summary:"Independent bipolar coils or a common node with four unipolar half-windings.",
    howItWorks:"Each coil is modeled by editable winding resistance. No inductance, motor steps, speed, torque, gear ratio, heating or driver sequencing is simulated.",
    pinGuide:[{pin:"A+/A- and B+/B-",cue:"Each pair is one isolated bipolar winding; identify pairs from the actual motor."},{pin:"COM/A/B/C/D",cue:"Generic five-wire topology used by many28BYJ-style motors, not a universal plug/color order. Verify the selected motor's pinout."}],
    tips:["50Ω is a modeling preset, not a universal winding rating. Set measured resistance, then use the driver's specified supply/current limit and flyback protection."],
    properties:[{key:"coilOhms",label:"Each modeled winding",unit:"Ω",type:"number",min:.1,max:10000,step:.1,defaultValue:50}]},
};
