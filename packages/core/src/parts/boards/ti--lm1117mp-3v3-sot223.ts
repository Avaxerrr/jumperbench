import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

/**
 * LM1117MP-3.3/NOPB (SOT-223); exact pinout / package reference.
 * https://www.ti.com/lit/ds/symlink/lm1117.pdf
 * https://www.ti.com/product/LM1117/part-details/LM1117MP-3.3/NOPB
 */
export const board: BoardDatabaseEntry = {
    id: "ti/lm1117mp-3v3-sot223",
    silkscreenModel: "LM1117-3.3",
    manufacturer: "Texas Instruments",
    model: "LM1117MP-3.3/NOPB (SOT-223)",
    sku: "LM1117MP-3.3/NOPB",
    revision: "DCY four-terminal SOT-223 · fixed 3.3V",
    datasheetUrl: "https://www.ti.com/lit/ds/symlink/lm1117.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false },  },
    spec: {
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "ic-package",
        name: "LM1117MP-3.3/NOPB (SOT-223)",
        subtitle: "Fixed 3.3V LDO · Pin 4 = output tab · Reference only",
        kind: "module",
        voltage: "3.3V",
        pins: {
            bottom: [
                pin("GND", "GND", {"role": "gnd", "row": "1"}),
                pin("OUT", "OUT", {"role": "other", "voltage": "3.3V", "row": "2", "aliases": ["VOUT"]}),
                pin("IN", "IN", {"role": "power_vin", "voltage": "4.5V-15V", "row": "3", "aliases": ["VIN"]}),
            ],
            top: [
                pin("OUT_TAB", "VOUT TAB", {"role": "other", "voltage": "3.3V", "row": "4", "note": "Large tab is VOUT, same electrical node as lead 2; not ground."}),
            ],
        },
    },
    profile: {
        id: "ti/lm1117mp-3v3-sot223",
        name: "LM1117MP-3.3/NOPB (SOT-223)",
        manufacturer: "Texas Instruments",
        revision: "DCY four-terminal SOT-223 · fixed 3.3V",
        mcu: "LM1117MP-3.3/NOPB (SOT-223)",
        logicVoltage: "Not a logic interface; fixed 3.3V output regulator",
        inputVoltage: "Recommended VIN ≤15V; sufficient dropout headroom required; 4.5V is a practical lower planning value at high load",
        memory: "No programmable memory",
        usb: "No USB; reference pinout only",
        gpioMaxCurrent: "800mA device capability is subject to dropout and thermal limits, not a guaranteed breadboard/module output",
        strappingPins: [],
        notes: [
            "Exact active TI LM1117MP-3.3/NOPB DCY/SOT-223 orderable, not an AMS1117 clone or TO-220 package. Three small leads are 1 GND, 2 OUT, 3 IN; tab/terminal 4 is also OUT.",
            "The fixed 3.3V version uses ground on pin 1; the adjustable version uses ADJ there and is a different part. Output/tab is not ground.",
            "Datasheet dropout is about 1.2V at 800mA; required headroom varies with load and temperature. At high load use approximately 4.5V or more, within recommended input/thermal limits.",
            "Provide the datasheet-stated output capacitor and ESR for stability (minimum 10uF tantalum in the cited design) plus appropriate input bypassing. Arbitrary ceramic replacements are not automatically stable.",
            "Power loss is (VIN−VOUT)×load current plus quiescent loss. Check PCB copper, junction temperature and derating before relying on 800mA.",
            "Reference only: dropout, regulation, current limiting, stability and thermal shutdown are not simulated; this record does not create a fabricated 3.3V source. Leads 2 and 4 physically share the output node; their internal continuity is not modeled in this reference entry.",
            "Schematic overview layout; package/header order follows the cited source but dimensions and component placement are illustrative.",
        ],
        pins: [
            { keys: ["GND"], tags: [tag("GND", "gnd")], gpioOutput: false },
            { keys: ["OUT", "VOUT"], tags: [tag("OUT", "system")], gpioOutput: false },
            { keys: ["IN", "VIN"], tags: [tag("IN", "power")], gpioOutput: false },
            { keys: ["OUT_TAB"], tags: [tag("VOUT TAB", "system")], gpioOutput: false, note: "Large tab is VOUT, same electrical node as lead 2; not ground." },
        ],
    },
};
