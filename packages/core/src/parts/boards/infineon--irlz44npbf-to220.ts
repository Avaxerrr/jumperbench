import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

/**
 * IRLZ44NPBF (TO-220AB); exact pinout / package reference.
 * https://www.infineon.com/assets/row/public/documents/24/49/infineon-irlz44n-datasheet-en.pdf
 * https://www.infineon.com/part/IRLZ44N
 */
export const board: BoardDatabaseEntry = {
  powerSupport: {"scope": "reference", "detail": "No independent supply pair. Device conduction, transfer, temperature, switching or surge behavior needs an exact component model; pinout alone is not a verified power calculation.", "sources": ["https://www.infineon.com/assets/row/public/documents/24/49/infineon-irlz44n-datasheet-en.pdf"]},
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
        subtitle: "N-channel MOSFET · G / D / S · Reference only",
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
        usb: "No USB; reference pinout only",
        gpioMaxCurrent: "47A headline requires specified case temperature/gate drive; wiring, heatsink and safe operating area govern real load",
        strappingPins: [],
        notes: [
            "Marking side facing you, leads downward: 1 gate, 2 drain, 3 source. Metal tab is electrically the drain and is represented by the D/TAB terminal identity.",
            "The cited datasheet guarantees RDS(on) at VGS=4V, 5V and 10V; a low threshold does not guarantee low resistance or the rated current at 3.3V gate drive. Use a suitable gate driver or a MOSFET specified for your logic voltage.",
            "Add a gate series resistor and gate-source pull-down as appropriate. Inductive loads need a correctly selected recirculation/clamp path; current, pulse energy, SOA and temperature are separate constraints.",
            "Reference only: nonlinear gate drive, channel resistance, body-diode behavior, switching charge, heating and avalanche are not simulated. This record does not inherit a threshold-equals-fully-on switch model.",
            "Schematic overview layout; package/header order follows the cited source but dimensions and component placement are illustrative.",
        ],
        pins: [
            { keys: ["G", "GATE"], tags: [tag("G", "system")], gpioOutput: false },
            { keys: ["D", "DRAIN", "TAB"], tags: [tag("D", "system")], gpioOutput: false, note: "Center lead and exposed metal tab are the drain, not ground." },
            { keys: ["S", "SOURCE"], tags: [tag("S", "system")], gpioOutput: false },
        ],
    },
};
