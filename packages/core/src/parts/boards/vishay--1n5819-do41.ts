import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

/** Exact Vishay 1N5819-E3/54 axial DO-41; band denotes cathode.
 * https://www.vishay.com/docs/88525/1n5817.pdf
 * https://www.vishay.com/en/product/88525/
 * Datasheet 88525: 40V repetitive reverse rating, 1A average under its lead/
 * temperature conditions, VF maximum 0.60V at 1A. These are not failure models.
 */
export const board: BoardDatabaseEntry = {
  powerSupport: {scope: "dc", detail: "Inherited diode DC model: configured0.60V constant forward offset and5Ω numerical series resistance. It is not a fitted Schottky I–V/temperature curve, reverse leakage/breakdown, surge or flyback-energy model; component ratings remain conditional references.", sources: ["https://www.vishay.com/docs/88525/1n5817.pdf"]},
    id: "vishay/1n5819-do41",
    silkscreenModel: "1N5819",
    manufacturer: "Vishay",
    model: "1N5819-E3/54 (DO-41)",
    sku: "1N5819-E3/54",
    revision: "DO-204AL axial package · banded cathode",
    datasheetUrl: "https://www.vishay.com/docs/88525/1n5817.pdf",
    definition: {
        terminals: { fixed: true },
        guide: {
            kind: "diode", title: "Vishay 1N5819 Schottky Rectifier", designator: "D", category: "active",
            summary: "Axial Schottky rectifier with a banded cathode; useful for low-voltage rectification and inductive-load clamp circuits.",
            howItWorks: "Conducts from A to K when forward biased. This part uses a constant-drop steady-state DC approximation; it does not simulate reverse breakdown, surge energy or flyback transients.",
            pinGuide: [{ pin: "A", cue: "Unbanded lead: anode." }, { pin: "K", cue: "Banded lead: cathode; connect toward load positive for a conventional low-side flyback clamp." }],
            tips: ["40V is a reverse-voltage rating, not a regulated output or a normal forward voltage.", "The 1A average rating depends on lead length and temperature; verify current, pulse energy and cooling for the real circuit.", "0.60V below is a conservative constant-drop model assumption based on the datasheet maximum at 1A; actual drop varies with current and temperature. Numerical model resistance is not a fitted device curve."],
            properties: [
                { key: "partNumber", label: "Part number", type: "text", defaultValue: "1N5819-E3/54" },
                { key: "forwardVoltageV", label: "DC model forward drop", type: "number", unit: "V", min: 0.1, max: 2, step: 0.05, defaultValue: 0.6 },
                { key: "maxReverseVoltageV", label: "Datasheet reverse rating", type: "number", unit: "V", min: 1, max: 40, defaultValue: 40, hint: "Reference only; reverse breakdown is not simulated." },
                { key: "maxCurrentA", label: "Datasheet average current", type: "number", unit: "A", min: 0.1, max: 1, defaultValue: 1, hint: "Subject to datasheet thermal/lead conditions; current failure is not simulated." },
            ],
        },
    },
    spec: {
        name: "Vishay 1N5819 (DO-41)", subtitle: "Schottky · 40V reverse · Approximate DC model",
        kind: "diode", value: "1N5819-E3/54", polarized: true,
        props: { partNumber: "1N5819-E3/54", forwardVoltageV: 0.6, maxReverseVoltageV: 40, maxCurrentA: 1 },
        pins: {
            left: [pin("A", "A", { role: "other", note: "Anode, unbanded lead." })],
            right: [pin("K", "K", { role: "other", aliases: ["CATHODE"], note: "Cathode, marked by the body band." })],
        },
    },
    profile: {
        id: "vishay/1n5819-do41", name: "Vishay 1N5819-E3/54", manufacturer: "Vishay",
        revision: "DO-41 / DO-204AL", mcu: "Schottky barrier rectifier", logicVoltage: "Not a logic interface",
        inputVoltage: "40V repetitive peak reverse rating; forward conduction is current/temperature dependent",
        memory: "None", usb: "None", gpioMaxCurrent: "1A average with specified 9.5mm lead / 90°C lead-temperature conditions; derating applies", strappingPins: [],
        notes: ["Band marks cathode K; the other lead is anode A.", "The inherited DC diode model is an approximation with numerical series resistance; it does not reproduce switching transients, reverse leakage/breakdown, thermal limits, avalanche or failure.", "Do not infer flyback energy or motor stall protection from a passing steady-state simulation."],
        pins: [
            { keys: ["A"], tags: [tag("ANODE", "system")], gpioOutput: false },
            { keys: ["K", "CATHODE"], tags: [tag("CATHODE / BAND", "system")], gpioOutput: false },
        ],
    },
};
