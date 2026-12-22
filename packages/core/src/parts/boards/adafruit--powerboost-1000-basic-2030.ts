import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.adafruit.com/product/2030
 * https://learn.adafruit.com/adafruit-powerboost-1000-basic/pinouts
 * https://github.com/adafruit/Adafruit-PowerBoost-1000-PCB/blob/master/Adafruit%20PowerBoost%201000%20Basic.brd
 */
const bonds: ReadonlyArray<readonly [string, string]> = [["GND","GND_JP1_5"],["GND","GND_JST"],["GND","GND_IN_TERM"],["GND","GND_OUT_TERM"],["GND","USB_GND"],["BAT","BAT_JST"],["BAT","BAT_IN_TERM"],["VOUT","VOUT_TERM"],["VOUT","USB_VBUS"]];

export const board: BoardDatabaseEntry = {
    catalogCategory: "power",
    id: "adafruit/powerboost-1000-basic-2030", manufacturer: "Adafruit", model: "PowerBoost 1000 Basic (#2030)", sku: "2030",
    revision: "TPS61030 Basic Eagle · connector pad reference", silkscreenModel: "POWERBOOST 1000", datasheetUrl: "https://www.adafruit.com/product/2030",
    searchTerms: ["boost", "step up", "step-up", "stepup", "dc dc", "dc-dc", "dcdc", "5.2V converter", "battery converter"],
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false }, trace: () => bonds, bonds: board => board.powerProfile ? bonds : [], power: { connections: () => bonds } },
    simulation: { connections: () => bonds, continuity: () => bonds, stamp: ({ resistor }) => { for (const [a, b] of bonds) resistor(a, b, 0.01); } },
    spec: {
        visual: "module-overview",

    // Appearance: https://www.adafruit.com/product/2030 (product photograph; coarse PCB hue, not a calibrated color).
    color: "#1565A8",
        name: "PowerBoost 1000 Basic (#2030)", subtitle: "5.2V step-up · estimated DC model", kind: "module", voltage: "3.7V",
        powerProfile: {
            version: 1, kind: "converter", label: "PowerBoost 1000 Basic · enabled DC scenario",
            input: { pinId: "BAT", returnPinId: "GND", minVoltageV: 1.8, maxVoltageV: 5 },
            output: { pinId: "VOUT", returnPinId: "GND", voltageV: 5.2, maxCurrentMa: 1000 },
            efficiency: 0.85, quiescentMa: 5, dropoutV: 0, outputResistanceOhms: 0.05,
            evidence: { basis: "estimate", source: "https://www.adafruit.com/product/2030",
                conditions: "Enabled steady-state scenario with manufacturer's 5.2V output and 5mA enabled/LED quiescent current. An 85% conversion path and 0.05Ω output resistance are editable assumptions. Maximum achievable load depends on input current, battery, wiring and cooling; the 1A label is not a universal guarantee.",
                notes: "EN/LBO transfer and disabled20µA behavior are not emulated by this enabled profile. JST input is rated2A; verify source/connector current separately. No charger or battery-state model is implied." },
        },
        pins: {
            top: [
                pin("BAT", "BAT", {"role":"power_vin","row":"JP1.1","voltage":"1.8V-5V"}),
                pin("GND", "GND", {"role":"gnd","row":"JP1.2"}),
                pin("EN", "EN", {"role":"other","row":"JP1.3","voltage":"0V-5V","note":"Pulled to BAT; LOW disables converter."}),
                pin("LBO", "LBO", {"role":"other","row":"JP1.4","voltage":"0V-5V","note":"Low-battery output references BAT; verify pull-up/interfacing for a 3.3V-only host."}),
                pin("GND_JP1_5", "GND_JP1_5", {"role":"gnd","row":"JP1.5"}),
                pin("VOUT", "VOUT", {"role":"other","row":"JP1.6","voltage":"5.2V","aliases":["5V"],"note":"Boosted output approximately5.2V. Enabled DC profile uses explicit efficiency/current assumptions."}),
            ],
            left: [
                pin("BAT_JST", "BAT_JST", {"role":"power_vin","row":"B1.2","voltage":"1.8V-5V"}),
                pin("GND_JST", "GND_JST", {"role":"gnd","row":"B1.1"}),
                pin("BAT_IN_TERM", "BAT_IN_TERM", {"role":"power_vin","row":"X2.2","voltage":"1.8V-5V"}),
                pin("GND_IN_TERM", "GND_IN_TERM", {"role":"gnd","row":"X2.1"}),
            ],
            right: [
                pin("GND_OUT_TERM", "GND_OUT_TERM", {"role":"gnd","row":"X1.1"}),
                pin("VOUT_TERM", "VOUT_TERM", {"role":"other","row":"X1.2","voltage":"5.2V"}),
            ],
            bottom: [
                pin("USB_VBUS", "USB_VBUS", {"role":"other","row":"CN1.VBUS","voltage":"5.2V"}),
                pin("USB_DM", "USB_DM", {"role":"other","row":"CN1.D-"}),
                pin("USB_DP", "USB_DP", {"role":"other","row":"CN1.D+"}),
                pin("USB_GND", "USB_GND", {"role":"gnd","row":"CN1.GND"}),
            ],
        },
    },
    profile: {
        id: "adafruit/powerboost-1000-basic-2030", name: "PowerBoost 1000 Basic (#2030)", manufacturer: "Adafruit", revision: "TPS61030 Basic Eagle · connector pad reference",
        mcu: "POWERBOOST 1000", logicVoltage: "EN and low-battery circuitry reference BAT, not an assumed 3.3V domain", inputVoltage: "3.7V nominal profile; see each supply, output and sense terminal",
        memory: "No programmable memory or simulated battery state", usb: "Only explicitly listed physical USB contacts; no automatic source or protocol model",
        gpioMaxCurrent: "Estimated DC profile: inspect its configured current/loss assumptions; real capacity depends on source, load, thermal and external circuit conditions", strappingPins: [],
        notes: ["Exact PowerBoost1000 Basic PID2030 TPS61030 boost carrier, not the PowerBoost1000C charger. BAT input is 1.8–5V; boosted output is approximately 5.2V. This board does not charge a battery.","JP1 left-to-right is BAT,GND,EN,LBO,GND,5V in the published Eagle view. JST/terminal-block/USB-A connector pads are exposed separately; loose supplied connectors are not all factory installed and alternative footprints may be mutually exclusive.","All input BAT pads are bonded, all output VOUT pads are bonded, and grounds are common. USB data pins have charging-identification resistor networks; they are not USB communication or direct data pass-through.","EN is pulled to BAT and LOW disables the boost. LBO indicates low battery near 3.2V and references the battery domain; protect 3.3V-only GPIO from a higher battery-side pull-up.","Input current can exceed output current considerably. The internal switch current is not an output-current rating; verify cell, wiring and connector limits, especially JST-PH input current.","Estimated enabled DC boost profile with explicit conversion/Iq assumptions and duplicate-pad bonds. Charging, battery cutoff, LBO/EN transfer and USB charging negotiation are not emulated.","Schematic layout is illustrative; connector/package view and numbered pad identities must be followed. No hardware adapter is supplied."],
        pins: [
            {"keys":["BAT"],"tags":[{"label":"BAT","category":"power"}],"gpioOutput":false},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["EN"],"tags":[{"label":"EN","category":"system"}],"gpioOutput":false,"note":"Pulled to BAT; LOW disables converter."},
            {"keys":["LBO"],"tags":[{"label":"LBO","category":"system"}],"gpioOutput":false,"note":"Low-battery output references BAT; verify pull-up/interfacing for a 3.3V-only host."},
            {"keys":["GND_JP1_5"],"tags":[{"label":"GND_JP1_5","category":"gnd"}],"gpioOutput":false},
            {"keys":["VOUT","5V"],"tags":[{"label":"VOUT","category":"system"}],"gpioOutput":false,"note":"Boosted output approximately5.2V; estimated enabled DC conversion profile."},
            {"keys":["BAT_JST"],"tags":[{"label":"BAT_JST","category":"power"}],"gpioOutput":false},
            {"keys":["GND_JST"],"tags":[{"label":"GND_JST","category":"gnd"}],"gpioOutput":false},
            {"keys":["BAT_IN_TERM"],"tags":[{"label":"BAT_IN_TERM","category":"power"}],"gpioOutput":false},
            {"keys":["GND_IN_TERM"],"tags":[{"label":"GND_IN_TERM","category":"gnd"}],"gpioOutput":false},
            {"keys":["GND_OUT_TERM"],"tags":[{"label":"GND_OUT_TERM","category":"gnd"}],"gpioOutput":false},
            {"keys":["VOUT_TERM"],"tags":[{"label":"VOUT_TERM","category":"system"}],"gpioOutput":false},
            {"keys":["USB_VBUS"],"tags":[{"label":"USB_VBUS","category":"system"}],"gpioOutput":false},
            {"keys":["USB_DM"],"tags":[{"label":"USB_DM","category":"system"}],"gpioOutput":false},
            {"keys":["USB_DP"],"tags":[{"label":"USB_DP","category":"system"}],"gpioOutput":false},
            {"keys":["USB_GND"],"tags":[{"label":"USB_GND","category":"gnd"}],"gpioOutput":false},
        ],
    },
};
