import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.pololu.com/product/3798
 * https://a.pololu-files.com/picture/0J2566.1200.jpg
 */
export const board: BoardDatabaseEntry = {
    catalogCategory: "power",
    id: "pololu/d36v6alv-adjustable-buck-3798", manufacturer: "Pololu", model: "D36V6ALV Adjustable Buck 2.5–7.5V (#3798)", sku: "3798",
    revision: "D36V6ALV current product · manufacturer bottom view", silkscreenModel: "D36V6ALV", datasheetUrl: "https://www.pololu.com/product/3798",
    searchTerms: ["buck", "step down", "step-down", "stepdown", "adjustable converter", "dc dc", "dc-dc", "dcdc", "switching regulator"],
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
        visual: "module-overview",

        // Appearance: https://www.pololu.com/product/3798 (selected product photograph; coarse PCB hue only).
        color: "#15803D",
        name: "D36V6ALV Adjustable Buck 2.5–7.5V (#3798)", subtitle: "Step-down · configured 5V DC scenario", kind: "module", voltage: "4V-50V",
        powerProfile: {
            version: 1, kind: "converter", label: "D36V6ALV · configured 5V step-down",
            input: { pinId: "VIN", returnPinId: "GND", minVoltageV: 6.5, maxVoltageV: 50 },
            output: { pinId: "VOUT", returnPinId: "GND", voltageV: 5, maxCurrentMa: 600 },
            efficiency: 0.85, quiescentMa: 2, dropoutV: 1.5, outputResistanceOhms: 0.05,
            evidence: { basis: "estimate", source: "https://www.pololu.com/product/3798",
                conditions: "The physical board is adjustable 2.5–7.5V; 5V is an explicit software scenario, not a factory setting. VIN6.5–50V, 85% conversion-path efficiency, 1.5V dropout and 0.05Ω output resistance are conservative editable scenario assumptions; 2mA is a separate quiescent allowance. The 600mA family figure is conditional on voltage and cooling.",
                notes: "Set and measure the real trimmer separately. No SHDN pin transfer, LC spike, switching or thermal/protection dynamics. The modeled output is edited through the profile." },
        },
        pins: {
            right: [
                pin("SHDN", "SHDN", {"role":"other","row":"EDGE.TOP","note":"Drive below 1.25V to disable; enabled by default, may be left disconnected. Not a generic pull-up-to-VIN assumption."}),
                pin("VIN", "VIN", {"role":"power_vin","row":"EDGE.2","voltage":"4V-50V"}),
                pin("GND", "GND", {"role":"gnd","row":"EDGE.3"}),
                pin("VOUT", "VOUT", {"role":"other","row":"EDGE.BOTTOM","voltage":"2.5V-7.5V","note":"Adjustable output; set and measure with load disconnected before attaching equipment. No fixed default output is assumed."}),
            ],
        },
    },
    profile: {
        id: "pololu/d36v6alv-adjustable-buck-3798", name: "D36V6ALV Adjustable Buck 2.5–7.5V (#3798)", manufacturer: "Pololu", revision: "D36V6ALV current product · manufacturer bottom view",
        mcu: "D36V6ALV", logicVoltage: "High-voltage shutdown input; see manufacturer threshold", inputVoltage: "4V-50V operating profile; see individual supply domains",
        memory: "No simulated registers or programmable execution", usb: "No USB execution or automatic power-source model",
        gpioMaxCurrent: "No carrier draw or rail-current estimate; consult documented load, thermal and supply conditions", strappingPins: [],
        notes: ["Exact current D36V6ALV PID 3798 adjustable 2.5–7.5V step-down board, not fixed D24V5F5 or discontinued D24V6ALV. The manufacturer explicitly reuses the pictured D36V6Ax/D24V6Ax/D24V3Ax bottom connection drawing: right top-to-bottom SHDN,VIN,GND,VOUT. Board component placement is illustrative.","VIN 4–50V must exceed desired VOUT by the load-dependent dropout. Output adjustment is via the real trimmer, clockwise increasing voltage; remove the screwdriver before measuring. The catalog retains the physical output range; the default DC profile explicitly selects5V as a configurable scenario, not a factory setting or simulated trimmer.","SHDN below 1.25V disables; board is enabled by default and SHDN may be left open, per current manufacturer guide. No reverse-voltage protection. Allow for input LC spikes, thermal dissipation and derating; the 600mA headline is not a guaranteed current for every input/output condition.","The estimated DC model converts input power to the configured output with explicit loss/Iq assumptions. SHDN pin transfer, current-limit dynamics and overheating are not emulated. VIN and VOUT are not a passive short.","The DC model supplies no hardware adapter or firmware execution. The schematic overview preserves cited connector/pad identities; placement and dimensions are illustrative."],
        pins: [
            {"keys":["SHDN"],"tags":[{"label":"SHDN","category":"system"}],"gpioOutput":false,"note":"Drive below 1.25V to disable; enabled by default, may be left disconnected. Not a generic pull-up-to-VIN assumption."},
            {"keys":["VIN"],"tags":[{"label":"VIN","category":"power"}],"gpioOutput":false},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["VOUT"],"tags":[{"label":"VOUT","category":"system"}],"gpioOutput":false,"note":"Adjustable output; set and measure with load disconnected before attaching equipment. No fixed default output is assumed."},
        ],
    },
};
