import {uln2003LiveConnections} from "./deviceLiveConnections.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
import {uln2003Model} from './deviceSoftwareModels.js';
import {installDeviceSoftwareModel,numeric} from './installDeviceSoftwareModel.js';

/**
 * ULN2003AN (PDIP-16); exact pinout / package reference.
 * https://www.ti.com/lit/ds/symlink/uln2003a.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "ti/uln2003an-pdip16",
    silkscreenModel: "ULN2003A",
    manufacturer: "Texas Instruments",
    model: "ULN2003AN (PDIP-16)",
    sku: "ULN2003AN",
    revision: "N package · top view, notch up",
    datasheetUrl: "https://www.ti.com/lit/ds/symlink/uln2003a.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false },  },
    spec: {
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "ic-package",
        name: "ULN2003AN (PDIP-16)",
        subtitle: "Seven Darlington low-side sinks · Configured DC model",
        kind: "module",
        voltage: "3.3V-5V",
        pins: {
            left: [
                pin("IN1", "1B", {"role": "gpio", "voltage": "3.3V-5V", "row": "1", "aliases": ["1B"]}),
                pin("IN2", "2B", {"role": "gpio", "voltage": "3.3V-5V", "row": "2", "aliases": ["2B"]}),
                pin("IN3", "3B", {"role": "gpio", "voltage": "3.3V-5V", "row": "3", "aliases": ["3B"]}),
                pin("IN4", "4B", {"role": "gpio", "voltage": "3.3V-5V", "row": "4", "aliases": ["4B"]}),
                pin("IN5", "5B", {"role": "gpio", "voltage": "3.3V-5V", "row": "5", "aliases": ["5B"]}),
                pin("IN6", "6B", {"role": "gpio", "voltage": "3.3V-5V", "row": "6", "aliases": ["6B"]}),
                pin("IN7", "7B", {"role": "gpio", "voltage": "3.3V-5V", "row": "7", "aliases": ["7B"]}),
                pin("GND", "E", {"role": "gnd", "row": "8", "aliases": ["E"]}),
            ],
            right: [
                pin("OUT1", "1C", {"role": "other", "row": "16", "aliases": ["1C"]}),
                pin("OUT2", "2C", {"role": "other", "row": "15", "aliases": ["2C"]}),
                pin("OUT3", "3C", {"role": "other", "row": "14", "aliases": ["3C"]}),
                pin("OUT4", "4C", {"role": "other", "row": "13", "aliases": ["4C"]}),
                pin("OUT5", "5C", {"role": "other", "row": "12", "aliases": ["5C"]}),
                pin("OUT6", "6C", {"role": "other", "row": "11", "aliases": ["6C"]}),
                pin("OUT7", "7C", {"role": "other", "row": "10", "aliases": ["7C"]}),
                pin("COM", "COM", {"role": "other", "row": "9", "note": "Common cathodes of output clamp diodes; connect to positive inductive-load supply, not ground. Not an IC VCC supply."}),
            ],
        },
    },
    profile: {
        id: "ti/uln2003an-pdip16",
        name: "ULN2003AN (PDIP-16)",
        manufacturer: "Texas Instruments",
        revision: "N package · top view, notch up",
        mcu: "ULN2003AN (PDIP-16)",
        logicVoltage: "2.7k input resistors; TTL/5V CMOS and suitable 3.3V drive subject to load-current conditions",
        inputVoltage: "No VCC pin; E is ground, COM is the clamp-diode return to the load supply",
        memory: "No programmable memory",
        usb: "No USB; configured two-channel bridge model",
        gpioMaxCurrent: "500mA is the single-channel collector rating; total dissipation and duty cycle restrict simultaneous channels",
        strappingPins: [],
        notes: [
            "PDIP-16 top view with notch up: left pins 1–8, right pins 16–9. Inputs 1B–7B correspond to collectors 1C–7C; all emitters share pin 8.",
            "This is the bare TI ULN2003AN IC, not a five-wire 28BYJ-48 driver board. Coil connector order, LEDs and supply headers of those modules are not implied.",
            "Outputs sink current; they do not source the positive motor supply. COM connects the internal clamp diodes to the inductive-load positive supply. It is not ground or an ordinary VCC pin.",
            "Check saturation loss, duty cycle and package thermal limits; seven channels cannot each be assumed to sustain 500mA simultaneously.",
            "Configured DC model: independent input-loaded Darlington sinks and output-to-COM clamp diodes use editable transfer parameters. External loads determine current; motor motion, switching loss and thermal/protection ratings require an appropriate characterized model.",
            "Schematic overview layout; package/header order follows the cited source but dimensions and component placement are illustrative.",
        ],
        pins: [
            { keys: ["IN1", "1B"], tags: [tag("1B", "system")], gpioOutput: false },
            { keys: ["IN2", "2B"], tags: [tag("2B", "system")], gpioOutput: false },
            { keys: ["IN3", "3B"], tags: [tag("3B", "system")], gpioOutput: false },
            { keys: ["IN4", "4B"], tags: [tag("4B", "system")], gpioOutput: false },
            { keys: ["IN5", "5B"], tags: [tag("5B", "system")], gpioOutput: false },
            { keys: ["IN6", "6B"], tags: [tag("6B", "system")], gpioOutput: false },
            { keys: ["IN7", "7B"], tags: [tag("7B", "system")], gpioOutput: false },
            { keys: ["GND", "E"], tags: [tag("E", "gnd")], gpioOutput: false },
            { keys: ["OUT1", "1C"], tags: [tag("1C", "system")], gpioOutput: false },
            { keys: ["OUT2", "2C"], tags: [tag("2C", "system")], gpioOutput: false },
            { keys: ["OUT3", "3C"], tags: [tag("3C", "system")], gpioOutput: false },
            { keys: ["OUT4", "4C"], tags: [tag("4C", "system")], gpioOutput: false },
            { keys: ["OUT5", "5C"], tags: [tag("5C", "system")], gpioOutput: false },
            { keys: ["OUT6", "6C"], tags: [tag("6C", "system")], gpioOutput: false },
            { keys: ["OUT7", "7C"], tags: [tag("7C", "system")], gpioOutput: false },
            { keys: ["COM"], tags: [tag("COM", "system")], gpioOutput: false, note: "Common cathodes of output clamp diodes; connect to positive inductive-load supply, not ground. Not an IC VCC supply." },
        ],
    },
};
installDeviceSoftwareModel(board,uln2003Model,"Seven current-limited Darlington sinks,2.7k input paths and independent output-to-COM clamp diodes.",[
 numeric('inputResistanceOhms','Input resistance',2700,.001,1e9,'Ω'),numeric('inputOffsetV','Darlington input offset',1.3,0,30,'V'),numeric('configuredGain','Configured collector/input gain',1000,.001,1e6),numeric('collectorOffsetV','Collector saturation offset',.8,0,50,'V'),numeric('collectorResistanceOhms','Collector dynamic resistance',1,.001,1e6,'Ω'),numeric('clampOffsetV','Clamp diode offset',1,0,50,'V'),numeric('clampResistanceOhms','Clamp dynamic resistance',2,.001,1e6,'Ω')]);

board.definition!.power={...board.definition!.power,liveConnections:uln2003LiveConnections};
