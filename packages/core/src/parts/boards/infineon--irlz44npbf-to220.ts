import {irlz44nLiveConnections} from "./deviceLiveConnections.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
import {irlz44nModel} from './deviceSoftwareModels.js';
import {installDeviceSoftwareModel,numeric} from './installDeviceSoftwareModel.js';

/**
 * IRLZ44NPBF (TO-220AB); exact pinout / package reference.
 * https://www.infineon.com/assets/row/public/documents/24/49/infineon-irlz44n-datasheet-en.pdf
 * https://www.infineon.com/part/IRLZ44N
 */
export const board: BoardDatabaseEntry = {
    catalogCategory: "active",
    id: "infineon/irlz44npbf-to220",
    silkscreenModel: "IRLZ44N",
    manufacturer: "Infineon Technologies",
    model: "IRLZ44NPBF (TO-220AB)",
    sku: "IRLZ44NPBF",
    revision: "TO-220AB front/marking-side view",
    datasheetUrl: "https://www.infineon.com/assets/row/public/documents/24/49/infineon-irlz44n-datasheet-en.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false },  },
    spec: {
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "ic-package",
        name: "IRLZ44NPBF (TO-220AB)",
        subtitle: "N-channel MOSFET · G / D / S · Configured DC model",
        kind: "module",
        pins: {
            bottom: [
                pin("G", "G", {"role": "other", "row": "1", "aliases": ["GATE"]}),
                pin("D", "D", {"role": "other", "row": "2", "aliases": ["DRAIN", "TAB"], "note": "Center lead and exposed metal tab are the drain, not ground."}),
                pin("S", "S", {"role": "other", "row": "3", "aliases": ["SOURCE"]}),
            ],
        },
    },
    profile: {
        id: "infineon/irlz44npbf-to220",
        name: "IRLZ44NPBF (TO-220AB)",
        manufacturer: "Infineon Technologies",
        revision: "TO-220AB front/marking-side view",
        mcu: "IRLZ44NPBF (TO-220AB)",
        logicVoltage: "Gate-to-source drive; VGS(th) 1–2V is measured at only 250uA, not full turn-on",
        inputVoltage: "55V drain-source device rating; gate-source absolute maximum ±16V; neither is a supply recommendation",
        memory: "No programmable memory",
        usb: "No USB; configured two-channel bridge model",
        gpioMaxCurrent: "47A headline requires specified case temperature/gate drive; wiring, heatsink and safe operating area govern real load",
        strappingPins: [],
        notes: [
            "Marking side facing you, leads downward: 1 gate, 2 drain, 3 source. Metal tab is electrically the drain and is represented by the D/TAB terminal identity.",
            "The cited datasheet guarantees RDS(on) at VGS=4V, 5V and 10V; a low threshold does not guarantee low resistance or the rated current at 3.3V gate drive. Use a suitable gate driver or a MOSFET specified for your logic voltage.",
            "Add a gate series resistor and gate-source pull-down as appropriate. Inductive loads need a correctly selected recirculation/clamp path; current, pulse energy, SOA and temperature are separate constraints.",
            "Configured DC model: gate overdrive controls triode/saturation conduction, with explicit gate leakage and body diode. Gate threshold is distinct from a guaranteed fully-on RDS(on) condition. Switching charge, thermal/SOA and avalanche require separate characterized data.",
            "Schematic overview layout; package/header order follows the cited source but dimensions and component placement are illustrative.",
        ],
        pins: [
            { keys: ["G", "GATE"], tags: [tag("G", "system")], gpioOutput: false },
            { keys: ["D", "DRAIN", "TAB"], tags: [tag("D", "system")], gpioOutput: false, note: "Center lead and exposed metal tab are the drain, not ground." },
            { keys: ["S", "SOURCE"], tags: [tag("S", "system")], gpioOutput: false },
        ],
    },
};
installDeviceSoftwareModel(board,irlz44nModel,"Gate-overdrive/channel transfer with triode and saturation regions, body diode and gate leakage; threshold is not treated as fully-on.",[
 numeric('thresholdV','Configured threshold voltage',2,0,15,'V'),numeric('channelBetaAperV2','Configured channel beta',100/7,.000001,1e6,'A/V²'),numeric('bodyDiodeOffsetV','Body diode offset',.8,0,5,'V'),numeric('bodyDiodeResistanceOhms','Body diode resistance',.02,.001,1e6,'Ω'),numeric('gateLeakageResistanceOhms','Gate leakage resistance',1e12,1,1e15,'Ω')]);

board.definition!.power={...board.definition!.power,liveConnections:irlz44nLiveConnections};
