import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.pololu.com/product/2843
 * https://a.pololu-files.com/picture/0J5237.1200.jpg?871e92934fd5c93cd85d78aee5264736
 */
export const board: BoardDatabaseEntry = {
    catalogCategory: "power",
    id: "pololu/d24v5f5-2843", manufacturer: "Pololu", model: "D24V5F5 5V Buck Regulator (#2843)", sku: "2843",
    revision: "reg16a · manufacturer bottom-view edge labels", silkscreenModel: "D24V5F5 5V", datasheetUrl: "https://www.pololu.com/product/2843",
    searchTerms: ["buck", "step down", "step-down", "stepdown", "dc dc", "dc-dc", "dcdc", "switching regulator", "5V converter"],
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
        visual: "module-overview",

        // Appearance: https://www.pololu.com/product/2843 (selected product photograph; coarse PCB hue only).
        color: "#15803D",
        name: "D24V5F5 5V Buck Regulator (#2843)", subtitle: "5V step-down · estimated DC model", kind: "module", voltage: "5V",
        powerProfile: {
            version: 1, kind: "converter", label: "D24V5F5 · estimated steady-state buck",
            input: { pinId: "VIN", returnPinId: "GND", minVoltageV: 5.6, maxVoltageV: 36 },
            output: { pinId: "VOUT", returnPinId: "GND", voltageV: 5, maxCurrentMa: 500 },
            efficiency: 0.85, quiescentMa: 0.2, dropoutV: 0.6, outputResistanceOhms: 0.05,
            evidence: { basis: "estimate", source: "https://www.pololu.com/product/2843/specs",
                conditions: "Enabled DC scenario. VIN >=5.6V uses the manufacturer's full-load dropout condition. Fixed 85% conversion-path efficiency and 0.05Ω output resistance are editable assumptions, not digitized curves. A separate 0.2mA no-load quiescent allowance is included. The 500mA family figure is a planning cap, not a guarantee over voltage/temperature.",
                notes: "SHDN pin transfer, LC spikes, ripple and protection dynamics are not modeled; use profile enabled state. Check manufacturer current/efficiency/dropout graphs and actual cooling." },
        },
        pins: {
            bottom: [
                pin("VOUT", "VOUT", {"role":"other","row":"EDGE.LEFT1","voltage":"5V","note":"Fixed 5V output. Estimated DC conversion profile; inspect assumptions and thermal limits."}),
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
        gpioMaxCurrent: "Estimated DC profile: inspect its configured current/loss assumptions; real capacity depends on source, load, thermal and external circuit conditions", strappingPins: [],
        notes: ["Exact Pololu item2843 D24V5F5 fixed 5V/500mA-family buck, not an adjustable regulator. Bottom view with edge holes along the bottom is VOUT,GND,VIN,SHDN left-to-right; EDGE rows are catalog positions, not printed pin numbers.","VIN is up to 36V and must exceed VOUT by the load-dependent dropout. Product lists 5.1V minimum subject to dropout; this is not a guarantee of 5V at maximum load from 5.1V.","SHDN is pulled to VIN through 100kΩ; leave open to enable or use a suitable low-side/open-drain control. Never assume a high-voltage VIN pull-up is safe on an MCU GPIO.","No reverse-voltage protection. The manufacturer warns about destructive input LC spikes and recommends close input capacitance for high-inductance leads; verify the source circuit.","The default estimated DC profile uses explicit conversion-path efficiency, quiescent allowance and conservative headroom. SHDN pin behavior, ripple, transient protection and thermal limits are not executed. The500mA planning cap is not a guaranteed operating rating.","Schematic layout is illustrative; connector/package view and numbered pad identities must be followed. No hardware adapter is supplied."],
        pins: [
            {"keys":["VOUT"],"tags":[{"label":"VOUT","category":"system"}],"gpioOutput":false,"note":"Fixed 5V output. Estimated steady-state profile; physical regulation/protection characteristics are not certified."},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["VIN"],"tags":[{"label":"VIN","category":"power"}],"gpioOutput":false},
            {"keys":["SHDN","nSHDN"],"tags":[{"label":"SHDN","category":"system"}],"gpioOutput":false,"note":"LOW below 0.4V disables; onboard 100kΩ pull-up to VIN can expose the control to input voltage. Use appropriate interfacing."},
        ],
    },
};
