import {optocouplerLiveConnections} from "./deviceLiveConnections.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
import {optocouplerModel} from './deviceSoftwareModels.js';
import {installDeviceSoftwareModel,numeric} from './installDeviceSoftwareModel.js';

/**
 * 4N35 (DIP-6); exact pinout / package reference.
 * https://www.vishay.com/docs/81181/4n35.pdf
 */
export const board: BoardDatabaseEntry = {
    catalogCategory: "active",
    id: "vishay/4n35-dip6",
    silkscreenModel: "4N35",
    manufacturer: "Vishay",
    model: "4N35 (DIP-6)",
    sku: "4N35",
    revision: "DIP-6 top view · base connection exposed",
    datasheetUrl: "https://www.vishay.com/docs/81181/4n35.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false }, power: { returnPin: (_board, pinId) => ["A", "K"].includes(pinId) ? "K" : ["B", "C", "E"].includes(pinId) ? "E" : null }, },
    spec: {
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "ic-package",
        name: "4N35 (DIP-6)",
        subtitle: "Phototransistor optocoupler · Configured DC model",
        kind: "module",
        pins: {
            left: [
                pin("A", "A", {"role": "other", "row": "1", "aliases": ["LED_ANODE"], "note": "Infrared LED anode; external current-limiting resistor required."}),
                pin("K", "K", {"role": "other", "row": "2", "aliases": ["LED_CATHODE"], "note": "LED cathode; separate electrical domain from transistor emitter."}),
                pin("NC", "NC", {"role": "other", "row": "3", "unused": true}),
            ],
            right: [
                pin("B", "B", {"role": "other", "row": "6", "note": "Phototransistor base connection; optional external network per application."}),
                pin("C", "C", {"role": "other", "row": "5", "note": "Phototransistor collector; requires suitable load/pull-up."}),
                pin("E", "E", {"role": "other", "row": "4", "note": "Phototransistor emitter; not internally tied to LED cathode."}),
            ],
        },
    },
    profile: {
        id: "vishay/4n35-dip6",
        name: "4N35 (DIP-6)",
        manufacturer: "Vishay",
        revision: "DIP-6 top view · base connection exposed",
        mcu: "4N35 (DIP-6)",
        logicVoltage: "Current-driven LED input and isolated phototransistor output; no logic-supply pin",
        inputVoltage: "No VCC pin; LED and transistor circuits have independent references",
        memory: "No programmable memory",
        usb: "No USB; configured two-channel bridge model",
        gpioMaxCurrent: "LED and collector limits depend on temperature and test conditions; choose resistor and output pull-up from CTR requirements",
        strappingPins: [],
        notes: [
            "DIP-6 top view, notch up: 1 anode, 2 cathode, 3 NC, 4 emitter, 5 collector, 6 base. K avoids confusing the LED cathode with collector C.",
            "Use an LED series resistor. Current-transfer ratio depends on LED current, temperature and collector conditions; a threshold-only digital isolator model would be misleading.",
            "The input and output domains are galvanically separate. Do not join K and E automatically. The isolation test voltage is not a blanket permitted working voltage for an assembled circuit.",
            "Configured DC model: LED current produces isolated optical base drive with editable CTR, leakage and output compliance. Base bias/shunting is explicit; the LED and transistor circuits never gain a conductive bond. Timing and isolation certification require separate data and testing.",
            "Schematic overview layout; package/header order follows the cited source but dimensions and component placement are illustrative.",
        ],
        pins: [
            { keys: ["A", "LED_ANODE"], tags: [tag("A", "system")], gpioOutput: false, note: "Infrared LED anode; external current-limiting resistor required." },
            { keys: ["K", "LED_CATHODE"], tags: [tag("K", "system")], gpioOutput: false, note: "LED cathode; separate electrical domain from transistor emitter." },
            { keys: ["NC"], tags: [tag("NC", "system")], gpioOutput: false },
            { keys: ["B"], tags: [tag("B", "system")], gpioOutput: false, note: "Phototransistor base connection; optional external network per application." },
            { keys: ["C"], tags: [tag("C", "system")], gpioOutput: false, note: "Phototransistor collector; requires suitable load/pull-up." },
            { keys: ["E"], tags: [tag("E", "system")], gpioOutput: false, note: "Phototransistor emitter; not internally tied to LED cathode." },
        ],
    },
};
installDeviceSoftwareModel(board,optocouplerModel,"Isolated LED-to-phototransistor transfer, explicit CTR/base bias and output compliance; K and E are never bonded.",[
 numeric('ledOffsetV','LED voltage offset',1.2,0,6,'V'),numeric('ledResistanceOhms','LED dynamic resistance',10,.001,1e6,'Ω'),numeric('currentTransferRatio','Configured current transfer ratio',1,0,10),numeric('transistorGain','Configured transistor gain',100,10,10000),numeric('baseOffsetV','Base-emitter offset',.65,0,2,'V'),numeric('baseResistanceOhms','Base dynamic resistance',100,.001,1e9,'Ω'),numeric('baseLeakageResistanceOhms','Configured base leakage resistance',1e9,1,1e15,'Ω'),numeric('saturationV','Collector saturation voltage',.2,0,30,'V'),numeric('saturationResistanceOhms','Saturated collector resistance',10,.001,1e9,'Ω')]);

board.definition!.power={...board.definition!.power,liveConnections:optocouplerLiveConnections};
