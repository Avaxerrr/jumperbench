import type { ComponentDefinition } from "../types.js";
import { PART_ICONS } from "../iconCatalog.js";
const path=(b:{props?:Record<string,unknown>})=>b.props?.contactState==="open"?[]:[["A","B"] as const];
export const definition:ComponentDefinition={
    mechanical: { model: "fuse", width: 20, depth: 5, height: 5 },
  kind:"fuse",label:"Fuse reference",category:"power",icon:PART_ICONS.resistor,terminals:{fixed:true},
  defaultPins:{left:[{id:"A",label:"A",role:"other"}],right:[{id:"B",label:"B",role:"other"}]},
  templates:[["fuse-link","Fuse link"],["fuse-resettable","Resettable fuse reference"]].map(([templateId,label])=>({templateId:templateId!,category:"power" as const,label:label!,shortDesc:"Manual intact/open DC path · no trip/thermal simulation",spec:{kind:"fuse",name:label}})),
  trace:path,power:{connections:path,shortConnections:path},simulation:{connections:path,continuity:path,stamp:({board,resistor})=>{for(const[a,b]of path(board))resistor(a,b,.05);},
    readout:({board})=>({boardId:board.id,status:path(board).length?"closed":"open",active:false,detail:path(board).length?"Intact · no auto-trip":"Open"})},
  guide:{kind:"fuse",title:"Manual fuse continuity reference",designator:"F",category:"passive",
    summary:"An intact fuse carries DC; an explicitly open fuse breaks the path.",
    howItWorks:"Both fuse presets use a small contact-resistance approximation. Neither automatically trips, heats, cools, resets or limits fault current.",
    pinGuide:[{pin:"A/B",cue:"Nonpolarized logical terminals. Actual fuse voltage, interrupt capacity, hold current and time/current curve must suit the circuit."}],
    tips:["Choose and verify a real protective device. This DC reference does not establish protection under a fault."],
    properties:[{key:"contactState",label:"Manual state",type:"select",defaultValue:"closed",options:[{value:"closed",label:"Intact"},{value:"open",label:"Open"}]}]},
};
