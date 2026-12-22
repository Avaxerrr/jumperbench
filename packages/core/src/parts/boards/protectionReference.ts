import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin,tag } from "../../database/types.js";
export function protectionReference(c:{id:string;model:string;sku:string;revision:string;source:string;description:string;notes:string[]}):BoardDatabaseEntry {
  return {id:c.id,catalogCategory:"active",manufacturer:"Vishay",model:c.model,sku:c.sku,revision:c.revision,datasheetUrl:c.source,silkscreenModel:c.model,
    // Bare diode package terminal reference; no carrier PCB is implied.
    definition:{controller:false,terminals:{fixed:true}},spec:{name:c.model,subtitle:c.description,kind:"module",visual:"package-reference",pins:{
      left:[pin("A","Anode",{role:"other",note:"Unbanded end."})],right:[pin("K","Cathode",{role:"other",note:"Band identifies the cathode; schematic orientation is illustrative."})]}},
    profile:{id:c.id,name:c.model,manufacturer:"Vishay",revision:c.revision,mcu:"Discrete voltage-clamp diode",logicVoltage:"Not a logic device",inputVoltage:"Use the manufacturer's actual operating and pulse conditions",
      memory:"Not applicable",usb:"None",gpioMaxCurrent:"No GPIO or safe rail-current budget",strappingPins:[],
      notes:[c.description,"Wiring reference only: no forward conduction, reverse breakdown, clamping, transient, surge-energy or thermal model. Catalog presence does not establish circuit protection.",...c.notes],
      pins:[{keys:["A"],tags:[tag("ANODE","system")],gpioOutput:false},{keys:["K"],tags:[tag("CATHODE","system")],gpioOutput:false}]}};
}
