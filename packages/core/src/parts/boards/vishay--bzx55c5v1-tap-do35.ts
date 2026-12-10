import {avalancheLiveConnections} from "./deviceLiveConnections.js";
import { protectionReference } from "./protectionReference.js";
import {zener5v1Model} from './deviceSoftwareModels.js';
import {installDeviceSoftwareModel,numeric} from './installDeviceSoftwareModel.js';
export const board=protectionReference({id:"vishay/bzx55c5v1-tap-do35",model:"BZX55C5V1-TAP Zener",sku:"BZX55C5V1-TAP",revision:"DO-35/DO-204AH · datasheetRev2.0 2024-11-07",
  source:"https://www.vishay.com/docs/85604/bzx55.pdf",description:"Bare axial5.1V nominal Zener · wiring reference",
  notes:["Table:4.8–5.4V at5mA test current. This is not a5.1V regulated output or a universal maximum voltage.",
    "Use current limiting and verify dissipation/temperature. The500mW absolute power figure depends on specified mounting conditions; no failure or protection simulation is supplied."]});
installDeviceSoftwareModel(board,zener5v1Model,"Forward conduction and reverse Zener avalanche through a configured5.1V-at5mA reference and dynamic resistance.",[
 numeric('testVoltageV','Zener voltage at test current',5.1,.001,100,'V'),numeric('testCurrentMa','Reference test current',5,0,1e6,'mA'),numeric('dynamicResistanceOhms','Zener dynamic resistance',35,.001,1e9,'Ω'),numeric('forwardOffsetV','Forward offset',.7,0,10,'V'),numeric('forwardResistanceOhms','Forward dynamic resistance',1,.001,1e9,'Ω')]);

board.definition!.power={...board.definition!.power,liveConnections:avalancheLiveConnections};
