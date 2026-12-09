import type { ComponentDefinition } from "../types.js";
import { PART_ICONS } from "../iconCatalog.js";
export const definition:ComponentDefinition={
  kind:"piezo",label:"Passive piezo",category:"actuator",icon:PART_ICONS.buzzer,terminals:{fixed:true},
  defaultPins:{left:[{id:"A",label:"A",role:"other"}],right:[{id:"B",label:"B",role:"other"}]},
  templates:[{templateId:"piezo-passive",category:"actuator",label:"Passive piezo transducer",shortDesc:"Open at steady-state DC · audio/transients unmodeled",spec:{kind:"piezo",name:"Passive piezo"}}],
  simulation:{connections:()=>[],stamp:()=>{},continuity:()=>[],readout:({board})=>({boardId:board.id,status:"idle",active:false,detail:"DC open · no audio model"})},
  firmwareTarget:true,
  guide:{kind:"piezo",title:"Passive piezo transducer",designator:"BZ",category:"electromechanical",summary:"A passive piezo needs a changing voltage to produce sound.",
    howItWorks:"This steady-state DC model is open circuit and does not emit a beep. AC impedance, resonance, transient charge and audio playback are outside the model.",
    pinGuide:[{pin:"A/B",cue:"Logical electrodes. Check polarity marks and voltage/drive requirements on the actual part."}],tips:["Use a suitable firmware waveform and driver for the chosen transducer."],properties:[]},
};
