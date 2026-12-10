import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Microchip DS20001952D (2022), Table 2-1 SPDIP column.
 * https://ww1.microchip.com/downloads/aemDocuments/documents/APID/ProductDocuments/DataSheets/MCP23017-Data-Sheet-DS20001952.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "microchip/mcp23017-i-sp-spdip28",
    silkscreenModel: "MCP23017",
    manufacturer: "Microchip",
    model: "MCP23017-I/SP (SPDIP-28)",
    sku: "MCP23017-I/SP",
    revision: "SP package · top view, notch up",
    datasheetUrl: "https://ww1.microchip.com/downloads/aemDocuments/documents/APID/ProductDocuments/DataSheets/MCP23017-Data-Sheet-DS20001952.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    electrical: { defaultI2cAddress: "0x20", i2cAddrHint: "Assumes all address pins LOW; see profile. Address straps are not evaluated by static checks." },
    spec: {
    powerProfile: peripheralCurrentProfile({
  "label": "MCP23017-I/SP (SPDIP-28) · selected supply scenario",
  "source": "https://ww1.microchip.com/downloads/en/DeviceDoc/20001952C.pdf",
  "conditions": "DS20001952C D004/D005 maximum-only data:1mA at1MHz; standby1µA through85°C. These are conservative configured ceilings, not typical consumption. Pull-ups, output loading and register activity are outside this unloaded baseline.",
  "port": {
    "id": "supply",
    "pinId": "VDD",
    "returnPinId": "VSS",
    "nominalVoltageV": 3.3,
    "minVoltageV": 2.7,
    "maxVoltageV": 5.5
  },
  "modes": [
    {
      "id": "clocked-upper-bound",
      "label": "1MHz · 1mA ceiling scenario",
      "typicalMa": 1,
      "peakMa": 1
    },
    {
      "id": "standby-upper-bound",
      "label": "Standby · 1µA ceiling scenario",
      "typicalMa": 0.001,
      "peakMa": 0.001
    }
  ]
}),
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "ic-package",
        name: "MCP23017-I/SP (SPDIP-28)",
        subtitle: "I2C port expander · 14 inputs / 16 outputs · Reference only",
        kind: "module",
        voltage: "1.8V-5.5V",
        pins: {
            left: [
            pin("GPB0", "GPB0", {"role":"other","row":"1","voltage":"1.8V-5.5V"}),
            pin("GPB1", "GPB1", {"role":"other","row":"2","voltage":"1.8V-5.5V"}),
            pin("GPB2", "GPB2", {"role":"other","row":"3","voltage":"1.8V-5.5V"}),
            pin("GPB3", "GPB3", {"role":"other","row":"4","voltage":"1.8V-5.5V"}),
            pin("GPB4", "GPB4", {"role":"other","row":"5","voltage":"1.8V-5.5V"}),
            pin("GPB5", "GPB5", {"role":"other","row":"6","voltage":"1.8V-5.5V"}),
            pin("GPB6", "GPB6", {"role":"other","row":"7","voltage":"1.8V-5.5V"}),
            pin("GPB7", "GPB7", {"role":"other","row":"8","voltage":"1.8V-5.5V","note":"Output-only on MCP23017, per DS20001952D; not a general input."}),
            pin("VDD", "VDD", {"role":"power_vcc","row":"9","voltage":"1.8V-5.5V"}),
            pin("VSS", "VSS", {"role":"gnd","row":"10"}),
            pin("NC11", "N.C.", {"role":"other","row":"11","unused":true,"note":"No internal connection; leave unconnected."}),
            pin("SCL", "SCL", {"role":"i2c_scl","row":"12","voltage":"1.8V-5.5V"}),
            pin("SDA", "SDA", {"role":"i2c_sda","row":"13","voltage":"1.8V-5.5V"}),
            pin("NC14", "N.C.", {"role":"other","row":"14","unused":true,"note":"No internal connection; leave unconnected."}),
            ],
            right: [
            pin("GPA7", "GPA7", {"role":"other","row":"28","voltage":"1.8V-5.5V","note":"Output-only on MCP23017, per DS20001952D; not a general input."}),
            pin("GPA6", "GPA6", {"role":"other","row":"27","voltage":"1.8V-5.5V"}),
            pin("GPA5", "GPA5", {"role":"other","row":"26","voltage":"1.8V-5.5V"}),
            pin("GPA4", "GPA4", {"role":"other","row":"25","voltage":"1.8V-5.5V"}),
            pin("GPA3", "GPA3", {"role":"other","row":"24","voltage":"1.8V-5.5V"}),
            pin("GPA2", "GPA2", {"role":"other","row":"23","voltage":"1.8V-5.5V"}),
            pin("GPA1", "GPA1", {"role":"other","row":"22","voltage":"1.8V-5.5V"}),
            pin("GPA0", "GPA0", {"role":"other","row":"21","voltage":"1.8V-5.5V"}),
            pin("INTA", "INTA", {"role":"other","row":"20","voltage":"1.8V-5.5V"}),
            pin("INTB", "INTB", {"role":"other","row":"19","voltage":"1.8V-5.5V"}),
            pin("RESET", "RESET", {"role":"gpio","row":"18","voltage":"1.8V-5.5V","aliases":["nRESET"]}),
            pin("A2", "A2", {"role":"gpio","row":"17","voltage":"1.8V-5.5V"}),
            pin("A1", "A1", {"role":"gpio","row":"16","voltage":"1.8V-5.5V"}),
            pin("A0", "A0", {"role":"gpio","row":"15","voltage":"1.8V-5.5V"}),
            ],
        },
    },
    profile: {
        id: "microchip/mcp23017-i-sp-spdip28",
        name: "MCP23017-I/SP (SPDIP-28)",
        manufacturer: "Microchip",
        revision: "SP package · top view, notch up",
        mcu: "MCP23017",
        logicVoltage: "1.8V-5.5V supply; consult supply-relative input thresholds and pull-up requirements",
        inputVoltage: "1.8V-5.5V operating supply; no regulator or level shifter implied",
        memory: "No user-programmable nonvolatile storage model",
        usb: "No USB; bare IC reference",
        gpioMaxCurrent: "No board current estimate; consult per-pin, total-package and thermal limits in the datasheet",
        strappingPins: [],
        notes: ["Exact MCP23017-I/SP SPDIP-28 I2C device; MCP23S17 SPI pins are not interchangeable. NC pins 11 and 14 have no connection.","DS20001952D explicitly restricts GPA7 and GPB7 to output-only on MCP23017. The other fourteen port pins are bidirectional; this restriction differs from MCP23S17.","RESET and A0–A2 must be externally biased. Catalog 0x20 assumes A0–A2 LOW; actual addresses are 0x20–0x27. Static checks do not evaluate these straps.","I2C speed depends on supply: 100kHz at 1.8V, 400kHz at 2.7V, 1.7MHz at 4.5V conditions. Logic thresholds track VDD; 3.3V input into 5V VDD is not guaranteed. Interrupt polarity/open-drain mode is configurable.","Reference only: physical pinout and wiring metadata. No register, protocol, signal-transfer or peripheral execution model; the powered-state indicator does not verify functional operation.","Package pin order is source-based; the schematic overview is illustrative and is not a physical footprint."],
        pins: [
            {"keys":["GPB0"],"tags":[{"label":"GPB0","category":"system"}],"gpioOutput":false},
            {"keys":["GPB1"],"tags":[{"label":"GPB1","category":"system"}],"gpioOutput":false},
            {"keys":["GPB2"],"tags":[{"label":"GPB2","category":"system"}],"gpioOutput":false},
            {"keys":["GPB3"],"tags":[{"label":"GPB3","category":"system"}],"gpioOutput":false},
            {"keys":["GPB4"],"tags":[{"label":"GPB4","category":"system"}],"gpioOutput":false},
            {"keys":["GPB5"],"tags":[{"label":"GPB5","category":"system"}],"gpioOutput":false},
            {"keys":["GPB6"],"tags":[{"label":"GPB6","category":"system"}],"gpioOutput":false},
            {"keys":["GPB7"],"tags":[{"label":"GPB7","category":"system"}],"gpioOutput":false,"note":"Output-only on MCP23017, per DS20001952D; not a general input."},
            {"keys":["VDD"],"tags":[{"label":"VDD","category":"power"}],"gpioOutput":false},
            {"keys":["VSS"],"tags":[{"label":"VSS","category":"gnd"}],"gpioOutput":false},
            {"keys":["NC11"],"tags":[{"label":"N.C.","category":"system"}],"gpioOutput":false,"note":"No internal connection; leave unconnected."},
            {"keys":["SCL"],"tags":[{"label":"SCL","category":"i2c"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["SDA"],"tags":[{"label":"SDA","category":"i2c"}],"gpioOutput":false},
            {"keys":["NC14"],"tags":[{"label":"N.C.","category":"system"}],"gpioOutput":false,"note":"No internal connection; leave unconnected."},
            {"keys":["A0"],"tags":[{"label":"A0","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["A1"],"tags":[{"label":"A1","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["A2"],"tags":[{"label":"A2","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["RESET","nRESET"],"tags":[{"label":"RESET","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["INTB"],"tags":[{"label":"INTB","category":"system"}],"gpioOutput":false},
            {"keys":["INTA"],"tags":[{"label":"INTA","category":"system"}],"gpioOutput":false},
            {"keys":["GPA0"],"tags":[{"label":"GPA0","category":"system"}],"gpioOutput":false},
            {"keys":["GPA1"],"tags":[{"label":"GPA1","category":"system"}],"gpioOutput":false},
            {"keys":["GPA2"],"tags":[{"label":"GPA2","category":"system"}],"gpioOutput":false},
            {"keys":["GPA3"],"tags":[{"label":"GPA3","category":"system"}],"gpioOutput":false},
            {"keys":["GPA4"],"tags":[{"label":"GPA4","category":"system"}],"gpioOutput":false},
            {"keys":["GPA5"],"tags":[{"label":"GPA5","category":"system"}],"gpioOutput":false},
            {"keys":["GPA6"],"tags":[{"label":"GPA6","category":"system"}],"gpioOutput":false},
            {"keys":["GPA7"],"tags":[{"label":"GPA7","category":"system"}],"gpioOutput":false,"note":"Output-only on MCP23017, per DS20001952D; not a general input."},
        ],
    },
};
