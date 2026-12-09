import type { ComponentDefinition } from "../types.js";
import { PART_ICONS } from "../iconCatalog.js";
export const definition:ComponentDefinition={
  kind:"inductor",label:"Inductor",category:"passive",icon:PART_ICONS.resistor,terminals:{fixed:true},
  defaultPins:{left:[{id:"A",label:"A",role:"other"}],right:[{id:"B",label:"B",role:"other"}]},
  templates:[{templateId:"inductor-dc-reference",category:"passive",label:"Inductor DC reference",shortDesc:"Editable winding resistance; inductive transients unmodeled",spec:{kind:"inductor",name:"Inductor DC reference"}}],
  trace:"pair",power:{connections:()=>[["A","B"]]},
  simulation:{connections:()=>[["A","B"]],stamp:({numberProp,resistor})=>resistor("A","B",Math.max(.01,numberProp("windingOhms",1))),
    continuity:b=>Number(b.props?.windingOhms??1)<50?[["A","B"]]:[]},
  guide:{kind:"inductor",title:"Inductor at steady-state DC",designator:"L",category:"passive",summary:"Only the winding's DC resistance is modeled.",
    howItWorks:"No inductance, energy storage, current ramp, flyback or saturation is simulated. Add actual protection for switched inductive loads.",
    pinGuide:[{pin:"A/B",cue:"Logical winding terminals; check actual inductance, DCR and current/voltage limits."}],tips:["The1Ω default is a user-editable approximation."],
    properties:[{key:"windingOhms",label:"DC winding resistance",unit:"Ω",type:"number",min:.01,max:10000,step:.01,defaultValue:1}]},
};
