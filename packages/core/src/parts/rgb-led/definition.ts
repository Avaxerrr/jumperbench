import type { ComponentDefinition } from "../types.js";
import { PART_ICONS } from "../iconCatalog.js";
const channels=["R","G","B"], vf:Record<string,number>={R:2,G:3,B:3.2};
export const definition:ComponentDefinition={
    mechanical: { model: "led", width: 5, depth: 5, height: 8.5 },
  kind:"rgb-led",label:"RGB LED",category:"active",icon:PART_ICONS.led,terminals:{fixed:true},firmwareTarget:true,
  defaultPins:{left:[{id:"COM",label:"Common",role:"other"}],right:channels.map(id=>({id,label:id,role:"other"}))},
  templates:["cathode","anode"].map(common=>({templateId:`rgb-led-common-${common}`,category:"active" as const,label:`RGB LED (common ${common})`,shortDesc:"Three separate DC LED channels · logical pin order",spec:{kind:"rgb-led",name:`RGB LED (common ${common})`,props:{common}}})),
  simulation:{
    connections:()=>channels.map(c=>["COM",c] as const),
    stamp:({iteration,voltage,stringProp,numberProp,resistor,diode})=>{
      const anode=stringProp("common","cathode")==="anode";
      for(const c of channels){const a=anode?"COM":c,k=anode?c:"COM",forward=numberProp(`vf${c}`,vf[c]!);
        if(iteration>0&&voltage(a)-voltage(k)>=forward-.08)diode(a,k,forward,15);else resistor(a,k,1e8);}
    },
    readout:({board,voltage,stringProp,numberProp,driven})=>{
      const anode=stringProp("common","cathode")==="anode";
      const currents=channels.map(c=>{const a=anode?"COM":c,k=anode?c:"COM";return driven(a)&&driven(k)?Math.max(0,((voltage(a)??0)-(voltage(k)??0)-numberProp(`vf${c}`,vf[c]!))/15*1000):0;});
      const current=currents.reduce((a,b)=>a+b,0);
      return {boardId:board.id,status:current>.4?"active":"idle",active:current>.4,currentMa:Number(current.toFixed(1)),brightness:Math.min(1,Math.max(...currents)/20),detail:`RGB ${current.toFixed(1)}mA`};
    },
  },
  guide:{kind:"rgb-led",title:"RGB LED with shared electrode",designator:"LED",category:"active",
    summary:"Three LED junctions share either their cathodes or their anodes. Each color needs its own current-limiting resistor.",
    howItWorks:"The model uses editable constant-forward-drop DC approximations. It does not model optical color mixing, PWM, temperature or a manufacturer's package pin order.",
    pinGuide:[{pin:"R/G/B/COM",cue:"Logical channel names, not universal lead numbers. Common-cathode returns COM to ground; common-anode sources COM. Verify the actual datasheet and use one resistor per channel."}],
    tips:["Forward voltage defaults are planning approximations, not ratings. Select resistors and drive currents from the real LED datasheet."],
    properties:[{key:"common",label:"Shared electrode",type:"select",defaultValue:"cathode",options:[{value:"cathode",label:"Common cathode"},{value:"anode",label:"Common anode"}]},
      ...channels.map(c=>({key:`vf${c}`,label:`${c} forward drop`,unit:"V",type:"number" as const,min:1,max:4,step:.1,defaultValue:vf[c]!}))]},
};
