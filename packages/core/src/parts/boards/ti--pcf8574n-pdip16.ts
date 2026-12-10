import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** TI SCPS068, N package pin functions.
 * https://www.ti.com/lit/ds/symlink/pcf8574.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "ti/pcf8574n-pdip16",
    silkscreenModel: "PCF8574",
    manufacturer: "Texas Instruments",
    model: "PCF8574N (PDIP-16)",
    sku: "PCF8574N",
    revision: "N package · top view, notch up",
    datasheetUrl: "https://www.ti.com/lit/ds/symlink/pcf8574.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    electrical: { defaultI2cAddress: "0x20", i2cAddrHint: "Assumes all address pins LOW; see profile. Address straps are not evaluated by static checks." },
    spec: {
    powerProfile: peripheralCurrentProfile({
  "label": "PCF8574N (PDIP-16) · selected supply scenario",
  "source": "https://www.ti.com/lit/ds/symlink/pcf8574.pdf",
  "conditions": "SCPS068K section5.5: unloaded100kHz40µA typical/100µA maximum; standby2.5µA/10µA. Typical conditions5V/25°C; constant-current use at other voltages is approximate. Inputs are held at rails, IO=0. Port pull-up/sink currents and I2C state execution are outside this baseline.",
  "port": {
    "id": "supply",
    "pinId": "VCC",
    "returnPinId": "GND",
    "nominalVoltageV": 5,
    "minVoltageV": 2.5,
    "maxVoltageV": 6
  },
  "modes": [
    {
      "id": "i2c-100khz-unloaded",
      "label": "i2c 100khz unloaded",
      "typicalMa": 0.04,
      "peakMa": 0.1
    },
    {
      "id": "standby-unloaded",
      "label": "standby unloaded",
      "typicalMa": 0.0025,
      "peakMa": 0.01
    }
  ]
}),
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "ic-package",
        name: "PCF8574N (PDIP-16)",
        subtitle: "Eight quasi-bidirectional I/O · Reference only",
        kind: "module",
        voltage: "2.5V-6V",
        pins: {
            left: [
            pin("A0", "A0", {"role":"gpio","row":"1","voltage":"2.5V-6V"}),
            pin("A1", "A1", {"role":"gpio","row":"2","voltage":"2.5V-6V"}),
            pin("A2", "A2", {"role":"gpio","row":"3","voltage":"2.5V-6V"}),
            pin("P0", "P0", {"role":"other","row":"4","voltage":"2.5V-6V"}),
            pin("P1", "P1", {"role":"other","row":"5","voltage":"2.5V-6V"}),
            pin("P2", "P2", {"role":"other","row":"6","voltage":"2.5V-6V"}),
            pin("P3", "P3", {"role":"other","row":"7","voltage":"2.5V-6V"}),
            pin("GND", "GND", {"role":"gnd","row":"8"}),
            ],
            right: [
            pin("VCC", "VCC", {"role":"power_vcc","row":"16","voltage":"2.5V-6V"}),
            pin("SDA", "SDA", {"role":"i2c_sda","row":"15","voltage":"2.5V-6V"}),
            pin("SCL", "SCL", {"role":"i2c_scl","row":"14","voltage":"2.5V-6V"}),
            pin("INT", "INT", {"role":"other","row":"13","voltage":"2.5V-6V"}),
            pin("P7", "P7", {"role":"other","row":"12","voltage":"2.5V-6V"}),
            pin("P6", "P6", {"role":"other","row":"11","voltage":"2.5V-6V"}),
            pin("P5", "P5", {"role":"other","row":"10","voltage":"2.5V-6V"}),
            pin("P4", "P4", {"role":"other","row":"9","voltage":"2.5V-6V"}),
            ],
        },
    },
    profile: {
        id: "ti/pcf8574n-pdip16",
        name: "PCF8574N (PDIP-16)",
        manufacturer: "Texas Instruments",
        revision: "N package · top view, notch up",
        mcu: "PCF8574",
        logicVoltage: "2.5V-6V supply; consult supply-relative input thresholds and pull-up requirements",
        inputVoltage: "2.5V-6V operating supply; no regulator or level shifter implied",
        memory: "No user-programmable nonvolatile storage model",
        usb: "No USB; bare IC reference",
        gpioMaxCurrent: "No board current estimate; consult per-pin, total-package and thermal limits in the datasheet",
        strappingPins: [],
        notes: ["Bare TI PCF8574N, not PCF8574A or an LCD backpack. PDIP-16 top view: pins 1–8 on the left, 16–9 on the right.","P0–P7 are quasi-bidirectional. Write a 1 before using a pin as an input; weak sourcing is not a general push-pull output. INT is active-low open-drain and needs a pull-up.","A0–A2 must be tied HIGH or LOW. The catalog address 0x20 assumes all three LOW; actual addresses are 0x20–0x27. Static checks do not evaluate these address straps.","Use external I2C pull-ups and supply-relative logic thresholds; this is not a 5V-to-3.3V level converter. Decouple VCC.","Reference only: physical pinout and wiring metadata. No register, protocol, signal-transfer or peripheral execution model; the powered-state indicator does not verify functional operation.","Package pin order is source-based; the schematic overview is illustrative and is not a physical footprint."],
        pins: [
            {"keys":["A0"],"tags":[{"label":"A0","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["A1"],"tags":[{"label":"A1","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["A2"],"tags":[{"label":"A2","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["P0"],"tags":[{"label":"P0","category":"system"}],"gpioOutput":false},
            {"keys":["P1"],"tags":[{"label":"P1","category":"system"}],"gpioOutput":false},
            {"keys":["P2"],"tags":[{"label":"P2","category":"system"}],"gpioOutput":false},
            {"keys":["P3"],"tags":[{"label":"P3","category":"system"}],"gpioOutput":false},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["P4"],"tags":[{"label":"P4","category":"system"}],"gpioOutput":false},
            {"keys":["P5"],"tags":[{"label":"P5","category":"system"}],"gpioOutput":false},
            {"keys":["P6"],"tags":[{"label":"P6","category":"system"}],"gpioOutput":false},
            {"keys":["P7"],"tags":[{"label":"P7","category":"system"}],"gpioOutput":false},
            {"keys":["INT"],"tags":[{"label":"INT","category":"system"}],"gpioOutput":false},
            {"keys":["SCL"],"tags":[{"label":"SCL","category":"i2c"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["SDA"],"tags":[{"label":"SDA","category":"i2c"}],"gpioOutput":false},
            {"keys":["VCC"],"tags":[{"label":"VCC","category":"power"}],"gpioOutput":false},
        ],
    },
};
