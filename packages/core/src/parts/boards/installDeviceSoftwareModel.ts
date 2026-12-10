import type { BoardDatabaseEntry } from "../../database/types.js";
import type { ComponentPropertyDef } from "../propertyUtils.js";
import type { PartSimulationModel } from "../types.js";

/** Keep exact contacts/identity while registering an explicitly parameterized
 * device model. Source references establish bounds; defaults remain scenarios. */
export function installDeviceSoftwareModel(board:BoardDatabaseEntry,simulation:PartSimulationModel,summary:string,properties:readonly ComponentPropertyDef[]=[]):void {
 board.simulation=simulation;
 board.powerSupport={scope:"dc",sources:[board.datasheetUrl??""].filter(Boolean),detail:`Configured device DC model. ${summary} Numeric curve/transfer parameters are editable scenario assumptions; physical tolerance, temperature and safe operating area require characterized data.`};
 board.definition={...board.definition,guide:{kind:board.spec.kind??"module",title:board.model,designator:"U",category:"active",summary,
  howItWorks:"The solver evaluates the declared piecewise device equations against actual terminal voltages. It retains external source/return paths and does not inject a hidden energy supply.",pinGuide:[],tips:["Use the exact datasheet's operating conditions and derating. A successful configured calculation is not hardware certification.","All settings are explicit model inputs; the app does not identify the fitted device or calibrate its transfer curve."],properties}};
 board.spec.subtitle=board.spec.subtitle?.replace(/reference only|wiring reference|power wiring reference/ig,"configured DC model");
 board.profile.notes=[`Software model: ${summary} Its editable values are configured electrical assumptions, not a measured device curve.`,...board.profile.notes.filter(note=>!/^Reference only:|^Wiring reference only:|^This is a wiring reference only\./i.test(note))];
}
export const numeric=(key:string,label:string,defaultValue:number,min=0,max=1e12,unit?:string):ComponentPropertyDef=>({key,label,type:"number",defaultValue,min,max,unit,advanced:true,hint:"Configured model parameter; match measured/datasheet conditions."});
