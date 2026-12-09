import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.pololu.com/product/2843
 * https://a.pololu-files.com/picture/0J5237.1200.jpg?871e92934fd5c93cd85d78aee5264736
 */
export const board: BoardDatabaseEntry = {
    id: "pololu/d24v5f5-2843", manufacturer: "Pololu", model: "D24V5F5 5V Buck Regulator (#2843)", sku: "2843",
    revision: "reg16a · manufacturer bottom-view edge labels", silkscreenModel: "D24V5F5 5V", datasheetUrl: "https://www.pololu.com/product/2843",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
        visual: "module-overview",

        // Appearance: https://www.pololu.com/product/2843 (selected product photograph; coarse PCB hue only).
        color: "#15803D",
        name: "D24V5F5 5V Buck Regulator (#2843)", subtitle: "Power wiring reference", kind: "module", voltage: "5V",
        pins: {
            bottom: [
                pin("VOUT", "VOUT", {"role":"other","row":"EDGE.LEFT1","voltage":"5V","note":"Fixed 5V output; reference only, no regulator/source model."}),
                pin("GND", "GND", {"role":"gnd","row":"EDGE.LEFT2"}),
                pin("VIN", "VIN", {"role":"power_vin","row":"EDGE.LEFT3","voltage":"5.1V-36V"}),
                pin("SHDN", "SHDN", {"role":"other","row":"EDGE.LEFT4","voltage":"0V-36V","aliases":["nSHDN"],"note":"LOW below 0.4V disables; onboard 100kΩ pull-up to VIN can expose the control to input voltage. Use appropriate interfacing."}),
            ],
        },
    },
    profile: {
        id: "pololu/d24v5f5-2843", name: "D24V5F5 5V Buck Regulator (#2843)", manufacturer: "Pololu", revision: "reg16a · manufacturer bottom-view edge labels",
        mcu: "D24V5F5 5V", logicVoltage: "SHDN active-low, pulled up to VIN through 100kΩ; not a low-voltage logic supply pin", inputVoltage: "5V nominal profile; see each supply, output and sense terminal",
        memory: "No programmable memory or simulated battery state", usb: "Only explicitly listed physical USB contacts; no automatic source or protocol model",
        gpioMaxCurrent: "No board draw or rail estimate; real current depends on the cell, load, thermal and external circuit conditions", strappingPins: [],
        notes: ["Exact Pololu item2843 D24V5F5 fixed 5V/500mA-family buck, not an adjustable regulator. Bottom view with edge holes along the bottom is VOUT,GND,VIN,SHDN left-to-right; EDGE rows are catalog positions, not printed pin numbers.","VIN is up to 36V and must exceed VOUT by the load-dependent dropout. Product lists 5.1V minimum subject to dropout; this is not a guarantee of 5V at maximum load from 5.1V.","SHDN is pulled to VIN through 100kΩ; leave open to enable or use a suitable low-side/open-drain control. Never assume a high-voltage VIN pull-up is safe on an MCU GPIO.","No reverse-voltage protection. The manufacturer warns about destructive input LC spikes and recommends close input capacitance for high-inductance leads; verify the source circuit.","Reference only: no switching/regulation, efficiency, dropout, SHDN transfer, output current limit or thermal model. The product-family 500mA figure is not inserted as a guaranteed simulated rail budget.","Schematic layout is illustrative; connector/package view and numbered pad identities must be followed. No hardware adapter is supplied."],
        pins: [
            {"keys":["VOUT"],"tags":[{"label":"VOUT","category":"system"}],"gpioOutput":false,"note":"Fixed 5V output; reference only, no regulator/source model."},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["VIN"],"tags":[{"label":"VIN","category":"power"}],"gpioOutput":false},
            {"keys":["SHDN","nSHDN"],"tags":[{"label":"SHDN","category":"system"}],"gpioOutput":false,"note":"LOW below 0.4V disables; onboard 100kΩ pull-up to VIN can expose the control to input voltage. Use appropriate interfacing."},
        ],
    },
};
