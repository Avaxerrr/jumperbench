import { uncharacterizedPeripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.adafruit.com/product/757
 * https://github.com/adafruit/4-Channel-Level-Shifter-PCB/blob/master/Adafruit%20FET%204-Channel%20Shifter.brd
 */
const bonds: ReadonlyArray<readonly [string, string]> = [["GND_L","GND_H"]];

export const board: BoardDatabaseEntry = {
    id: "adafruit/bss138-level-shifter-757", manufacturer: "Adafruit", model: "BSS138 4-Channel Level Converter #757", sku: "757",
    revision: "PID757 Eagle · JP3 low side / JP4 high side", silkscreenModel: "4-CH BSS138", datasheetUrl: "https://www.adafruit.com/product/757",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false }, trace: () => bonds, power: { connections: () => bonds } },
    simulation: { connections: () => bonds, continuity: () => bonds, stamp: ({ resistor }) => { for (const [a, b] of bonds) resistor(a, b, 0.01); } },
    spec: {
    powerProfile: uncharacterizedPeripheral({
  "label": "BSS138 4-Channel Level Converter #757 · explicit incomplete supply scope",
  "source": "https://www.adafruit.com/product/757",
  "conditions": "The eight pull-up branches draw current according to both bus voltages and LOW-state duty. The common-ground connection is preserved; FET transfer and pull-up currents are not synthesized.",
  "ports": [
    {
      "id": "LV",
      "pinId": "LV",
      "returnPinId": "GND_L",
      "nominalVoltageV": 3.3,
      "minVoltageV": 1.8,
      "maxVoltageV": 5.0,
      "reason": "The eight pull-up branches draw current according to both bus voltages and LOW-state duty. The common-ground connection is preserved; FET transfer and pull-up currents are not synthesized."
    },
    {
      "id": "HV",
      "pinId": "HV",
      "returnPinId": "GND_L",
      "nominalVoltageV": 3.3,
      "minVoltageV": 1.8,
      "maxVoltageV": 10.0,
      "reason": "The eight pull-up branches draw current according to both bus voltages and LOW-state duty. The common-ground connection is preserved; FET transfer and pull-up currents are not synthesized."
    }
  ],
  "connections": bonds
}),
        visual: "module-overview",

    // Appearance: https://www.adafruit.com/product/757 (product photograph; coarse PCB hue, not a calibrated color).
    color: "#1565A8",
        name: "BSS138 4-Channel Level Converter #757", subtitle: "Interface wiring reference", kind: "module", voltage: "3.3V-5V",
        pins: {
            left: [
                pin("LV", "LV", {"role":"power_vcc","row":"JP3.6","voltage":"1.8V-5V"}),
                pin("A1", "A1", {"role":"other","row":"JP3.5","voltage":"0V-5V"}),
                pin("A2", "A2", {"role":"other","row":"JP3.4","voltage":"0V-5V"}),
                pin("A3", "A3", {"role":"other","row":"JP3.3","voltage":"0V-5V"}),
                pin("A4", "A4", {"role":"other","row":"JP3.2","voltage":"0V-5V"}),
                pin("GND_L", "GND_L", {"role":"gnd","row":"JP3.1","aliases":["GND"]}),
            ],
            right: [
                pin("HV", "HV", {"role":"power_vcc","row":"JP4.6","voltage":"1.8V-10V"}),
                pin("B1", "B1", {"role":"other","row":"JP4.5","voltage":"0V-10V"}),
                pin("B2", "B2", {"role":"other","row":"JP4.4","voltage":"0V-10V"}),
                pin("B3", "B3", {"role":"other","row":"JP4.3","voltage":"0V-10V"}),
                pin("B4", "B4", {"role":"other","row":"JP4.2","voltage":"0V-10V"}),
                pin("GND_H", "GND_H", {"role":"gnd","row":"JP4.1"}),
            ],
        },
    },
    profile: {
        id: "adafruit/bss138-level-shifter-757", name: "BSS138 4-Channel Level Converter #757", manufacturer: "Adafruit", revision: "PID757 Eagle · JP3 low side / JP4 high side",
        mcu: "4-CH BSS138", logicVoltage: "Open-drain translation; LV≤HV, 1.8V low-side minimum / 10V high-side maximum per carrier description", inputVoltage: "3.3V-5V profile; see individual supply and bus domains",
        memory: "No simulated protocol memory or registers", usb: "No USB",
        gpioMaxCurrent: "No board current estimate or guaranteed rail budget; consult the exact circuit and datasheet", strappingPins: [],
        notes: ["Exact Adafruit PID757 carrier with four BSS138 FETs. JP3 low-side and JP4 high-side each have six contacts. Top-to-bottom in Eagle view: rail, channel1–4, ground.","Supply LV and HV from the two logic rails with LV≤HV; this record uses a 3.3V/5V planning baseline. Carrier description permits low side down to 1.8V and high side up to 10V; verify the attached devices and actual gate/rail arrangement.","Each A/B channel has 10kΩ pull-ups to its own rail. Designed for open-drain I2C-style translation; pull-ups limit edge speed. It is not a regulated supply, load driver or universal fast push-pull translator.","Reference only with passive common-ground continuity. FET transfer, eight pull-up currents, rise times and A/B channel conduction are not modeled; A/B pairs are deliberately not shorted.","Schematic overview preserves the declared interface order; dimensions and placement are illustrative. No hardware adapter is supplied."],
        pins: [
            {"keys":["LV"],"tags":[{"label":"LV","category":"power"}],"gpioOutput":false},
            {"keys":["A1"],"tags":[{"label":"A1","category":"system"}],"gpioOutput":false},
            {"keys":["A2"],"tags":[{"label":"A2","category":"system"}],"gpioOutput":false},
            {"keys":["A3"],"tags":[{"label":"A3","category":"system"}],"gpioOutput":false},
            {"keys":["A4"],"tags":[{"label":"A4","category":"system"}],"gpioOutput":false},
            {"keys":["GND_L","GND"],"tags":[{"label":"GND_L","category":"gnd"}],"gpioOutput":false},
            {"keys":["HV"],"tags":[{"label":"HV","category":"power"}],"gpioOutput":false},
            {"keys":["B1"],"tags":[{"label":"B1","category":"system"}],"gpioOutput":false},
            {"keys":["B2"],"tags":[{"label":"B2","category":"system"}],"gpioOutput":false},
            {"keys":["B3"],"tags":[{"label":"B3","category":"system"}],"gpioOutput":false},
            {"keys":["B4"],"tags":[{"label":"B4","category":"system"}],"gpioOutput":false},
            {"keys":["GND_H"],"tags":[{"label":"GND_H","category":"gnd"}],"gpioOutput":false},
        ],
    },
};
