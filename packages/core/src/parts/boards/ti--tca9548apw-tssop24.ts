import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** TI SCPS207H, Fig. 4-1 and Table 4-1 PW column.
 * https://www.ti.com/lit/ds/symlink/tca9548a.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "ti/tca9548apw-tssop24",
    silkscreenModel: "TCA9548A",
    manufacturer: "Texas Instruments",
    model: "TCA9548APW (TSSOP-24)",
    sku: "TCA9548APW",
    revision: "PW package · top view",
    datasheetUrl: "https://www.ti.com/lit/ds/symlink/tca9548a.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    electrical: { defaultI2cAddress: "0x70", i2cAddrHint: "Assumes all address pins LOW; see profile. Address straps are not evaluated by static checks." },
    spec: {
    powerProfile: peripheralCurrentProfile({
  "label": "TCA9548APW (TSSOP-24) · selected supply scenario",
  "source": "https://www.ti.com/lit/ds/symlink/tca9548a.pdf",
  "conditions": "SCPS207H section5.5,3.6V row:400kHz20µA/35µA;100kHz6µA/15µA; standby0.1µA/2µA through85°C. Typical conditions nominal3.3V/25°C. Unloaded baseline only; channel selection, pass-gate transfer and pull-up currents are not executed.",
  "port": {
    "id": "supply",
    "pinId": "VCC",
    "returnPinId": "GND",
    "nominalVoltageV": 3.3,
    "minVoltageV": 3,
    "maxVoltageV": 3.6
  },
  "modes": [
    {
      "id": "i2c-400khz-unloaded",
      "label": "i2c 400khz unloaded",
      "typicalMa": 0.02,
      "peakMa": 0.035
    },
    {
      "id": "i2c-100khz-unloaded",
      "label": "i2c 100khz unloaded",
      "typicalMa": 0.006,
      "peakMa": 0.015
    },
    {
      "id": "standby-unloaded",
      "label": "standby unloaded",
      "typicalMa": 0.0001,
      "peakMa": 0.002
    }
  ]
}),
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "ic-package",
        name: "TCA9548APW (TSSOP-24)",
        subtitle: "Eight-channel I2C switch · Reference only",
        kind: "module",
        voltage: "1.65V-5.5V",
        pins: {
            left: [
            pin("A0", "A0", {"role":"gpio","row":"1","voltage":"1.65V-5.5V"}),
            pin("A1", "A1", {"role":"gpio","row":"2","voltage":"1.65V-5.5V"}),
            pin("RESET", "RESET", {"role":"gpio","row":"3","voltage":"1.65V-5.5V","aliases":["nRESET"]}),
            pin("SD0", "SD0", {"role":"other","row":"4","voltage":"1.65V-5.5V"}),
            pin("SC0", "SC0", {"role":"other","row":"5","voltage":"1.65V-5.5V"}),
            pin("SD1", "SD1", {"role":"other","row":"6","voltage":"1.65V-5.5V"}),
            pin("SC1", "SC1", {"role":"other","row":"7","voltage":"1.65V-5.5V"}),
            pin("SD2", "SD2", {"role":"other","row":"8","voltage":"1.65V-5.5V"}),
            pin("SC2", "SC2", {"role":"other","row":"9","voltage":"1.65V-5.5V"}),
            pin("SD3", "SD3", {"role":"other","row":"10","voltage":"1.65V-5.5V"}),
            pin("SC3", "SC3", {"role":"other","row":"11","voltage":"1.65V-5.5V"}),
            pin("GND", "GND", {"role":"gnd","row":"12"}),
            ],
            right: [
            pin("VCC", "VCC", {"role":"power_vcc","row":"24","voltage":"1.65V-5.5V"}),
            pin("SDA", "SDA", {"role":"i2c_sda","row":"23","voltage":"1.65V-5.5V"}),
            pin("SCL", "SCL", {"role":"i2c_scl","row":"22","voltage":"1.65V-5.5V"}),
            pin("A2", "A2", {"role":"gpio","row":"21","voltage":"1.65V-5.5V"}),
            pin("SC7", "SC7", {"role":"other","row":"20","voltage":"1.65V-5.5V"}),
            pin("SD7", "SD7", {"role":"other","row":"19","voltage":"1.65V-5.5V"}),
            pin("SC6", "SC6", {"role":"other","row":"18","voltage":"1.65V-5.5V"}),
            pin("SD6", "SD6", {"role":"other","row":"17","voltage":"1.65V-5.5V"}),
            pin("SC5", "SC5", {"role":"other","row":"16","voltage":"1.65V-5.5V"}),
            pin("SD5", "SD5", {"role":"other","row":"15","voltage":"1.65V-5.5V"}),
            pin("SC4", "SC4", {"role":"other","row":"14","voltage":"1.65V-5.5V"}),
            pin("SD4", "SD4", {"role":"other","row":"13","voltage":"1.65V-5.5V"}),
            ],
        },
    },
    profile: {
        id: "ti/tca9548apw-tssop24",
        name: "TCA9548APW (TSSOP-24)",
        manufacturer: "Texas Instruments",
        revision: "PW package · top view",
        mcu: "TCA9548A",
        logicVoltage: "1.65V-5.5V supply; consult supply-relative input thresholds and pull-up requirements",
        inputVoltage: "1.65V-5.5V operating supply; no regulator or level shifter implied",
        memory: "No user-programmable nonvolatile storage model",
        usb: "No USB; bare IC reference",
        gpioMaxCurrent: "No board current estimate; consult per-pin, total-package and thermal limits in the datasheet",
        strappingPins: [],
        notes: ["Exact TCA9548APW TSSOP-24 bare chip. Eight bidirectional channel pairs support independently pulled-up buses, subject to the datasheet pass-voltage constraints.","RESET is active-low and needs a pull-up when unused. Power-on reset deselects all channels. Selected channels are controlled through I2C registers, not fixed pass-through wires.","Tie A0–A2 HIGH or LOW. Catalog address 0x70 assumes all LOW; possible addresses are 0x70–0x77. Static checks do not evaluate address straps.","Provide separate appropriately rated pull-ups on upstream and each used downstream bus. Channel switching, voltage translation and isolation are not simulated; collision checks cannot validate the selected channel topology.","Reference only: physical pinout and wiring metadata. No register, protocol, signal-transfer or peripheral execution model; the powered-state indicator does not verify functional operation.","Package pin order is source-based; the schematic overview is illustrative and is not a physical footprint."],
        pins: [
            {"keys":["A0"],"tags":[{"label":"A0","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["A1"],"tags":[{"label":"A1","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["RESET","nRESET"],"tags":[{"label":"RESET","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["SD0"],"tags":[{"label":"SD0","category":"system"}],"gpioOutput":false},
            {"keys":["SC0"],"tags":[{"label":"SC0","category":"system"}],"gpioOutput":false},
            {"keys":["SD1"],"tags":[{"label":"SD1","category":"system"}],"gpioOutput":false},
            {"keys":["SC1"],"tags":[{"label":"SC1","category":"system"}],"gpioOutput":false},
            {"keys":["SD2"],"tags":[{"label":"SD2","category":"system"}],"gpioOutput":false},
            {"keys":["SC2"],"tags":[{"label":"SC2","category":"system"}],"gpioOutput":false},
            {"keys":["SD3"],"tags":[{"label":"SD3","category":"system"}],"gpioOutput":false},
            {"keys":["SC3"],"tags":[{"label":"SC3","category":"system"}],"gpioOutput":false},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["SD4"],"tags":[{"label":"SD4","category":"system"}],"gpioOutput":false},
            {"keys":["SC4"],"tags":[{"label":"SC4","category":"system"}],"gpioOutput":false},
            {"keys":["SD5"],"tags":[{"label":"SD5","category":"system"}],"gpioOutput":false},
            {"keys":["SC5"],"tags":[{"label":"SC5","category":"system"}],"gpioOutput":false},
            {"keys":["SD6"],"tags":[{"label":"SD6","category":"system"}],"gpioOutput":false},
            {"keys":["SC6"],"tags":[{"label":"SC6","category":"system"}],"gpioOutput":false},
            {"keys":["SD7"],"tags":[{"label":"SD7","category":"system"}],"gpioOutput":false},
            {"keys":["SC7"],"tags":[{"label":"SC7","category":"system"}],"gpioOutput":false},
            {"keys":["A2"],"tags":[{"label":"A2","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["SCL"],"tags":[{"label":"SCL","category":"i2c"}],"gpioOutput":false},
            {"keys":["SDA"],"tags":[{"label":"SDA","category":"i2c"}],"gpioOutput":false},
            {"keys":["VCC"],"tags":[{"label":"VCC","category":"power"}],"gpioOutput":false},
        ],
    },
};
