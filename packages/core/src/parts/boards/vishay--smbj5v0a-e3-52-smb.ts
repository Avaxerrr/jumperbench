import {avalancheLiveConnections} from "./deviceLiveConnections.js";
import { protectionReference } from "./protectionReference.js";
import {tvs5v0Model} from './deviceSoftwareModels.js';
import {installDeviceSoftwareModel,numeric} from './installDeviceSoftwareModel.js';
export const board=protectionReference({id:"vishay/smbj5v0a-e3-52-smb",model:"SMBJ5.0A-E3/52 TVS",sku:"SMBJ5.0A-E3/52",revision:"Unidirectional SMB/DO-214AA · datasheet2024-01-09",
  source:"https://www.vishay.com/docs/88392/smbj.pdf",description:"Bare5V stand-off unidirectional TVS · wiring reference",
  notes:["5V is the reverse stand-off rating, not a5V clamp. Table: breakdown6.40–7.07V at10mA, maximum9.2V clamp at65.2A under the specified pulse conditions.",
    "600W is a10/1000µs peak-pulse condition with derating, not continuous load power. CA suffix denotes a different bidirectional device; this A device has a banded cathode."]});
installDeviceSoftwareModel(board,tvs5v0Model,"Unidirectional forward and avalanche branches; configured upper-envelope curve through7.07V-at10mA and9.2V-at65.2A, distinct from5V stand-off.",[
 numeric('testVoltageV','Breakdown voltage at test current',7.07,.001,1000,'V'),numeric('testCurrentMa','Reference test current',10,0,1e6,'mA'),numeric('dynamicResistanceOhms','Avalanche dynamic resistance',(9.2-7.07)/(65.2-.01),.001,1e9,'Ω'),numeric('forwardOffsetV','Forward offset',.7,0,10,'V'),numeric('forwardResistanceOhms','Forward dynamic resistance',1,.001,1e9,'Ω')]);

board.definition!.power={...board.definition!.power,liveConnections:avalancheLiveConnections};
