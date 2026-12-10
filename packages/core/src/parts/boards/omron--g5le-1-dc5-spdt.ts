import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://omronfs.omron.com/en_US/ecb/products/pdf/en-g5le.pdf
 */
export const board: BoardDatabaseEntry = {
  powerSupport: {"scope": "reference", "detail": "No independent supply pair. Device conduction, transfer, temperature, switching or surge behavior needs an exact component model; pinout alone is not a verified power calculation.", "sources": ["https://omronfs.omron.com/en_US/ecb/products/pdf/en-g5le.pdf"]},
    id: "omron/g5le-1-dc5-spdt", manufacturer: "Omron", model: "G5LE-1 DC5 (SPDT bare relay)", sku: "G5LE-1 DC5",
    revision: "Standard flux-protected 5V coil · manufacturer bottom view", silkscreenModel: "G5LE-1 / DC5", datasheetUrl: "https://omronfs.omron.com/en_US/ecb/products/pdf/en-g5le.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "package-reference",
        name: "G5LE-1 DC5 (SPDT bare relay)", subtitle: "Power wiring reference", kind: "module", voltage: "5V",
        pins: {
            left: [
                pin("COIL2", "COIL2", {"role":"other","row":"2","voltage":"5V","note":"Floating coil terminal; apply rated 5V across COIL2–COIL5, not to contact COM."}),
                pin("COM", "COM", {"role":"other","row":"1"}),
                pin("COIL5", "COIL5", {"role":"other","row":"5","voltage":"5V"}),
            ],
            right: [
                pin("NO", "NO", {"role":"other","row":"3"}),
                pin("NC", "NC", {"role":"other","row":"4"}),
            ],
        },
    },
    profile: {
        id: "omron/g5le-1-dc5-spdt", name: "G5LE-1 DC5 (SPDT bare relay)", manufacturer: "Omron", revision: "Standard flux-protected 5V coil · manufacturer bottom view",
        mcu: "G5LE-1 / DC5", logicVoltage: "No logic input: floating 5V coil on pins 2/5 needs an external driver", inputVoltage: "5V nominal profile; see each supply, output and sense terminal",
        memory: "No programmable memory or simulated battery state", usb: "Only explicitly listed physical USB contacts; no automatic source or protocol model",
        gpioMaxCurrent: "No board draw or rail estimate; real current depends on the cell, load, thermal and external circuit conditions", strappingPins: [],
        notes: ["Exact standard Omron G5LE-1 DC5 5V-coil SPDT PCB relay, not G5LE-1A SPST, sealed -14, high-capacity -E or a driven carrier.","Manufacturer bottom-view arrangement: coil terminals 2 and 5, contact common 1, normally-open 3, normally-closed 4. Do not mirror this bottom view when making a PCB top view.","The coil has no logic interface, transistor or onboard flyback suppression. Use a suitable external driver and suppression; the floating coil terminals are not silently tied to circuit ground or contact terminals.","Contact carry/switch ratings depend on load type, voltage and conditions; a printed current value is not a universal safe load rating.","Reference only: coil resistance/magnetics, motion, COM–NC default continuity, switched contacts, arcing and release timing are not simulated.","Schematic layout is illustrative; connector/package view and numbered pad identities must be followed. No hardware adapter is supplied."],
        pins: [
            {"keys":["COIL2"],"tags":[{"label":"COIL2","category":"system"}],"gpioOutput":false,"note":"Floating coil terminal; apply rated 5V across COIL2–COIL5, not to contact COM."},
            {"keys":["COM"],"tags":[{"label":"COM","category":"system"}],"gpioOutput":false},
            {"keys":["COIL5"],"tags":[{"label":"COIL5","category":"system"}],"gpioOutput":false},
            {"keys":["NO"],"tags":[{"label":"NO","category":"system"}],"gpioOutput":false},
            {"keys":["NC"],"tags":[{"label":"NC","category":"system"}],"gpioOutput":false},
        ],
    },
};
