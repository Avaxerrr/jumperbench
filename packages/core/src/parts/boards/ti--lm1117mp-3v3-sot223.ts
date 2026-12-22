import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

/**
 * LM1117MP-3.3/NOPB (SOT-223); exact pinout / package reference.
 * https://www.ti.com/lit/ds/symlink/lm1117.pdf
 * https://www.ti.com/product/LM1117/part-details/LM1117MP-3.3/NOPB
 */
export const board: BoardDatabaseEntry = {
    catalogCategory: "power",
    id: "ti/lm1117mp-3v3-sot223",
    silkscreenModel: "LM1117-3.3",
    manufacturer: "Texas Instruments",
    model: "LM1117MP-3.3/NOPB (SOT-223)",
    sku: "LM1117MP-3.3/NOPB",
    revision: "DCY four-terminal SOT-223 · fixed 3.3V",
    datasheetUrl: "https://www.ti.com/lit/ds/symlink/lm1117.pdf",
    searchTerms: ["linear regulator", "LDO", "step down", "3.3V regulator"],
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false }, bonds: () => [["OUT", "OUT_TAB"]] },
    spec: {
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "ic-package",
        name: "LM1117MP-3.3/NOPB (SOT-223)",
        subtitle: "3.3V linear DC model · Pin 4 = output tab",
        kind: "module",
        voltage: "3.3V",
        powerProfile: {
            version: 1, kind: "converter", topology: "linear", label: "LM1117-3.3 · linear DC scenario",
            input: { pinId: "IN", returnPinId: "GND", minVoltageV: 4.5, maxVoltageV: 15 },
            output: { pinId: "OUT", returnPinId: "GND", voltageV: 3.3, maxCurrentMa: 800 },
            efficiency: 1, quiescentMa: 5, dropoutV: 1.2, outputResistanceOhms: 0.05,
            evidence: { basis: "estimate", source: "https://www.ti.com/lit/ds/symlink/lm1117.pdf",
                conditions: "Linear model Iin=Iout+5mA typical quiescent current; 1.2V headroom uses the datasheet800mA condition. The 0.05Ω numerical output resistance is configured. 800mA is a device planning cap subject to package/PCB thermal conditions, not guaranteed dissipation capability.",
                notes: "Stability capacitors/ESR, load-transient response, current limiting and thermal shutdown require separate verification. OUT and OUT_TAB are the same physical output node." },
        },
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
        usb: "No USB; standalone linear regulator package",
        gpioMaxCurrent: "800mA device capability is subject to dropout and thermal limits, not a guaranteed breadboard/module output",
        strappingPins: [],
        notes: [
            "Exact active TI LM1117MP-3.3/NOPB DCY/SOT-223 orderable, not an AMS1117 clone or TO-220 package. Three small leads are 1 GND, 2 OUT, 3 IN; tab/terminal 4 is also OUT.",
            "The fixed 3.3V version uses ground on pin 1; the adjustable version uses ADJ there and is a different part. Output/tab is not ground.",
            "Datasheet dropout is about 1.2V at 800mA; required headroom varies with load and temperature. At high load use approximately 4.5V or more, within recommended input/thermal limits.",
            "Provide the datasheet-stated output capacitor and ESR for stability (minimum 10uF tantalum in the cited design) plus appropriate input bypassing. Arbitrary ceramic replacements are not automatically stable.",
            "Power loss is (VIN−VOUT)×load current plus quiescent loss. Check PCB copper, junction temperature and derating before relying on 800mA.",
            "Estimated linear DC model conserves input/output current plus typical quiescent demand and checks configured dropout. Stability, current limiting and thermal shutdown require separate validation. Leads2and4 are explicitly bonded to the same output node.",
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
