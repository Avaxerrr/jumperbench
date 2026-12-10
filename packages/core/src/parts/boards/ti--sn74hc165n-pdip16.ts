import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** TI SCLS117H, Section 5 N package pin functions.
 * https://www.ti.com/lit/ds/symlink/sn74hc165.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "ti/sn74hc165n-pdip16",
    silkscreenModel: "74HC165",
    manufacturer: "Texas Instruments",
    model: "SN74HC165N (PDIP-16)",
    sku: "SN74HC165N",
    revision: "N package · top view, notch up",
    datasheetUrl: "https://www.ti.com/lit/ds/symlink/sn74hc165.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
    powerProfile: peripheralCurrentProfile({
  "label": "SN74HC165N (PDIP-16) · selected supply scenario",
  "source": "https://www.ti.com/lit/ds/symlink/sn74hc165.pdf",
  "conditions": "The electrical table gives static ICC≤80µA at6V through85°C, with inputs at rails and IO=0. This conservative bound is not typical draw. Clock-frequency/CPD effects and external output loading need a separate switching model; register/logic state is not executed.",
  "port": {
    "id": "supply",
    "pinId": "VCC",
    "returnPinId": "GND",
    "nominalVoltageV": 5,
    "minVoltageV": 2,
    "maxVoltageV": 6
  },
  "modes": [
    {
      "id": "static-unloaded-upper-bound",
      "label": "Static unloaded · 80µA ceiling scenario",
      "typicalMa": 0.08,
      "peakMa": 0.08
    }
  ]
}),
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "ic-package",
        name: "SN74HC165N (PDIP-16)",
        subtitle: "Parallel-in serial-out register · Reference only",
        kind: "module",
        voltage: "2V-6V",
        pins: {
            left: [
            pin("SH_LD", "SH/LD", {"role":"gpio","row":"1","voltage":"2V-6V","aliases":["nSH_LD", "SH/LD"]}),
            pin("CLK", "CLK", {"role":"gpio","row":"2","voltage":"2V-6V"}),
            pin("E", "E", {"role":"gpio","row":"3","voltage":"2V-6V"}),
            pin("F", "F", {"role":"gpio","row":"4","voltage":"2V-6V"}),
            pin("G", "G", {"role":"gpio","row":"5","voltage":"2V-6V"}),
            pin("H", "H", {"role":"gpio","row":"6","voltage":"2V-6V"}),
            pin("QH_NOT", "QH̅", {"role":"other","row":"7","voltage":"2V-6V","aliases":["nQH"]}),
            pin("GND", "GND", {"role":"gnd","row":"8"}),
            ],
            right: [
            pin("VCC", "VCC", {"role":"power_vcc","row":"16","voltage":"2V-6V"}),
            pin("CLK_INH", "CLK INH", {"role":"gpio","row":"15","voltage":"2V-6V","aliases":["CLK INH"]}),
            pin("D", "D", {"role":"gpio","row":"14","voltage":"2V-6V"}),
            pin("C", "C", {"role":"gpio","row":"13","voltage":"2V-6V"}),
            pin("B", "B", {"role":"gpio","row":"12","voltage":"2V-6V"}),
            pin("A", "A", {"role":"gpio","row":"11","voltage":"2V-6V"}),
            pin("SER", "SER", {"role":"gpio","row":"10","voltage":"2V-6V"}),
            pin("QH", "QH", {"role":"other","row":"9","voltage":"2V-6V"}),
            ],
        },
    },
    profile: {
        id: "ti/sn74hc165n-pdip16",
        name: "SN74HC165N (PDIP-16)",
        manufacturer: "Texas Instruments",
        revision: "N package · top view, notch up",
        mcu: "74HC165",
        logicVoltage: "2V-6V supply; consult supply-relative input thresholds and pull-up requirements",
        inputVoltage: "2V-6V operating supply; no regulator or level shifter implied",
        memory: "No user-programmable nonvolatile storage model",
        usb: "No USB; bare IC reference",
        gpioMaxCurrent: "No board current estimate; consult per-pin, total-package and thermal limits in the datasheet",
        strappingPins: [],
        notes: ["SN74HC165N HC CMOS PDIP-16, not an HCT input-threshold variant. Match supply-relative VIH; a 3.3V HIGH is not guaranteed at 5V VCC.","SH/LD LOW loads A–H asynchronously. SH/LD HIGH and CLK INH LOW permit positive-edge serial shifts. CLK INH HIGH inhibits the clock.","QH and inverted QH are outputs; SER is the cascade input. Define unused inputs and decouple VCC. Parallel switches need explicit pull-up or pull-down resistors.","Parallel capture, shifting and cascade timing are not simulated; the physical clock/data pins do not imply a firmware protocol model.","Reference only: physical pinout and wiring metadata. No register, protocol, signal-transfer or peripheral execution model; the powered-state indicator does not verify functional operation.","Package pin order is source-based; the schematic overview is illustrative and is not a physical footprint."],
        pins: [
            {"keys":["SH_LD","nSH_LD"],"tags":[{"label":"SH/LD","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["CLK"],"tags":[{"label":"CLK","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["E"],"tags":[{"label":"E","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["F"],"tags":[{"label":"F","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["G"],"tags":[{"label":"G","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["H"],"tags":[{"label":"H","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["QH_NOT","nQH"],"tags":[{"label":"QH̅","category":"system"}],"gpioOutput":false},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["QH"],"tags":[{"label":"QH","category":"system"}],"gpioOutput":false},
            {"keys":["SER"],"tags":[{"label":"SER","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["A"],"tags":[{"label":"A","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["B"],"tags":[{"label":"B","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["C"],"tags":[{"label":"C","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["D"],"tags":[{"label":"D","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["CLK_INH"],"tags":[{"label":"CLK INH","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["VCC"],"tags":[{"label":"VCC","category":"power"}],"gpioOutput":false},
        ],
    },
};
