import type { ComponentDefinition } from "../types.js";
import { PART_ICONS } from "../iconCatalog.js";
const keys=[["1","2","3","A"],["4","5","6","B"],["7","8","9","C"],["*","0","#","D"]];
const contact=(board:{props?:Record<string,unknown>})=>{
  const key=String(board.props?.pressedKey??"none");
  for(let r=0;r<4;r++){const c=keys[r]!.indexOf(key);if(c>=0)return [[`R${r+1}`,`C${c+1}`] as const];}
  return [];
};
export const definition:ComponentDefinition={
  kind:"keypad",label:"Matrix keypad",category:"passive",icon:PART_ICONS.button,terminals:{fixed:true},
  templates:[{templateId:"keypad-4x4",category:"passive",label:"4×4 matrix keypad",shortDesc:"Logical row/column contacts · one selected key",spec:{kind:"keypad",name:"4×4 keypad",pins:{
    left:[1,2,3,4].map(n=>({id:`R${n}`,label:`Row ${n}`,role:"gpio"})),
    right:[1,2,3,4].map(n=>({id:`C${n}`,label:`Col ${n}`,role:"gpio"})),
  }}}],
  simulation:{connections:contact,continuity:contact,stamp:({board,resistor})=>{for(const[a,b]of contact(board))resistor(a,b,.1);},
    readout:({board})=>({boardId:board.id,status:contact(board).length?"closed":"open",active:contact(board).length>0,detail:String(board.props?.pressedKey??"none")})},
  power:{connections:contact},trace:contact,firmwareTarget:true,
  guide:{kind:"keypad",title:"4×4 keypad contact matrix",designator:"KEY",category:"electromechanical",
    summary:"Choose a held key in properties to close exactly one row/column contact.",
    howItWorks:"Rows are 123A / 456B / 789C / *0#D. Firmware scans rows and columns; scanning, debounce, simultaneous keys and ghosting are not simulated.",
    pinGuide:[{pin:"R1..R4 / C1..C4",cue:"Logical row/column IDs. Physical ribbon order varies by keypad; map it from the actual continuity table."}],
    tips:["Use firmware pull-ups or external resistors. Avoid driving opposing row/column outputs into a held contact."],
    properties:[{key:"pressedKey",label:"Held key",type:"select",defaultValue:"none",options:["none",...keys.flat()].map(value=>({value,label:value}))}],
  },
};
