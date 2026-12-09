import { protectionReference } from "./protectionReference.js";
export const board=protectionReference({id:"vishay/smbj5v0a-e3-52-smb",model:"SMBJ5.0A-E3/52 TVS",sku:"SMBJ5.0A-E3/52",revision:"Unidirectional SMB/DO-214AA · datasheet2024-01-09",
  source:"https://www.vishay.com/docs/88392/smbj.pdf",description:"Bare5V stand-off unidirectional TVS · wiring reference",
  notes:["5V is the reverse stand-off rating, not a5V clamp. Table: breakdown6.40–7.07V at10mA, maximum9.2V clamp at65.2A under the specified pulse conditions.",
    "600W is a10/1000µs peak-pulse condition with derating, not continuous load power. CA suffix denotes a different bidirectional device; this A device has a banded cathode."]});
