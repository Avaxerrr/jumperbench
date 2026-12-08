import { resolveComponentProps } from "../properties.js";
import type { ComponentDefinition } from "../types.js";
import type { PartPackage } from "../register.js";

/** Fictional supply. Fill in verified ratings before using this as a real catalog part. */
export const source: ComponentDefinition = {
  kind: "example-source", label: "Example DC supply", category: "power",
  defaultPins: { left: [{id:"NEG",role:"gnd"}], right: [{id:"POS",role:"power_vcc"}] },
  icon: { paths: ["M4 8h16v8H4z M8 12h8 M12 9v6"] },
  terminals: { fixed:true },
  guide: {kind:"example-source",title:"Example DC supply",designator:"PS",category:"power",summary:"A configurable DC supply.",
    howItWorks:"A floating voltage source with series resistance.",pinGuide:[{pin:"POS / NEG",cue:"Positive output / return"}],tips:[],
    properties:[{key:"outputVoltageV",label:"Output voltage",type:"number",unit:"V",min:0.1,max:24,defaultValue:5}]},
  templates:[{templateId:"example-source-5v",category:"power",label:"Example DC supply (5V)",shortDesc:"Primary source with static ratings and a DC model",
    spec:{name:"Example supply",kind:"example-source",props:{outputVoltageV:5}}}],
  formatValue: props => `${props.outputVoltageV}V`,
  power: { sources: board => [{pinId:"POS",voltageV:Number(resolveComponentProps(board).outputVoltageV),maxCurrentMa:500,label:"DC output"}] },
  simulation: {
    connections: () => [["POS","NEG"]],
    // Independent supplies count toward bench current and short detection by default.
    // Regulator/driver outputs instead use { primary:false } because their upstream supply is counted.
    stamp: ({source,numberProp}) => source("POS","NEG",numberProp("outputVoltageV",5),0.5),
  },
};
export const sourceExample: PartPackage = {components:[source]};
