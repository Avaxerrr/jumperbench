import type { ComponentDefinition } from "../types.js";
import { PART_ICONS } from "../iconCatalog.js";
const contacts=(board:{pins:readonly{id:string}[];props?:Record<string,unknown>})=>board.props?.mated==="no"?[]:board.pins.filter(p=>/^A\d+$/.test(p.id)).map(p=>[p.id,p.id.replace("A","B")] as const);
export const definition:ComponentDefinition={
  kind:"connector",label:"Connector contacts",category:"connector",icon:PART_ICONS.connector,terminals:{fixed:true},
  bonds:contacts,simulation:{connections:()=>[],stamp:()=>{},continuity:()=>[]},
  templates:[["terminal-block-2",2,"2-position terminal block"],["terminal-block-3",3,"3-position terminal block"],["terminal-block-4",4,"4-position terminal block"],["header-1x4",4,"1×4 header"],["header-2x20",40,"2×20 header"],["connector-ph-2-pair",2,"PH-style2-position connector pair"]].map(([id,count,name])=>({
    templateId:String(id),category:"connector" as const,label:String(name),shortDesc:"Each contact maps A(n) to B(n); adjacent positions stay isolated",
    spec:{kind:"connector",name:String(name),pins:{left:Array.from({length:Number(count)},(_,i)=>({id:`A${i+1}`,label:`Contact ${i+1}`,role:"other" as const})),
      right:Array.from({length:Number(count)},(_,i)=>({id:`B${i+1}`,label:`Tail ${i+1}`,role:"other" as const}))}},
  })),
  guide:{kind:"connector",title:"Independent connector contacts",designator:"J",category:"electromechanical",
    summary:"Each numbered contact connects to its matching PCB tail or mate. No neighboring contacts are internally joined.",
    howItWorks:"A1–B1, A2–B2 and so on are separate contact paths. The symbol is a logical contact/tail reference; it is not a mechanical footprint or universal mating-face drawing.",
    pinGuide:[{pin:"A(n)/B(n)",cue:"Verify connector numbering, mating-face orientation and harness polarity from the actual drawing. PH-style battery harness polarity is not standardized by this symbol."}],
    tips:["No voltage, current, contact heating or mating compatibility rating is asserted. A disconnected configuration opens all modeled paths."],
    properties:[{key:"mated",label:"Connection state",type:"select",defaultValue:"yes",options:[{value:"yes",label:"Connected"},{value:"no",label:"Disconnected"}]}]},
};
