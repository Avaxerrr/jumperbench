import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** TI SCLS041J, Section 5 N package pin functions.
 * https://www.ti.com/lit/ds/symlink/sn74hc595.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "ti/sn74hc595n-pdip16",
    silkscreenModel: "74HC595",
    manufacturer: "Texas Instruments",
    model: "SN74HC595N (PDIP-16)",
    sku: "SN74HC595N",
    revision: "N package · top view, notch up",
    datasheetUrl: "https://www.ti.com/lit/ds/symlink/sn74hc595.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
    powerProfile: peripheralCurrentProfile({
  "label": "SN74HC595N (PDIP-16) · selected supply scenario",
  "source": "https://www.ti.com/lit/ds/symlink/sn74hc595.pdf",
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
        name: "SN74HC595N (PDIP-16)",
        subtitle: "Serial-in parallel-out register · Reference only",
        kind: "module",
        voltage: "2V-6V",
        pins: {
            left: [
            pin("QB", "QB", {"role":"other","row":"1","voltage":"2V-6V"}),
            pin("QC", "QC", {"role":"other","row":"2","voltage":"2V-6V"}),
            pin("QD", "QD", {"role":"other","row":"3","voltage":"2V-6V"}),
            pin("QE", "QE", {"role":"other","row":"4","voltage":"2V-6V"}),
            pin("QF", "QF", {"role":"other","row":"5","voltage":"2V-6V"}),
            pin("QG", "QG", {"role":"other","row":"6","voltage":"2V-6V"}),
            pin("QH", "QH", {"role":"other","row":"7","voltage":"2V-6V"}),
            pin("GND", "GND", {"role":"gnd","row":"8"}),
            ],
            right: [
            pin("VCC", "VCC", {"role":"power_vcc","row":"16","voltage":"2V-6V"}),
            pin("QA", "QA", {"role":"other","row":"15","voltage":"2V-6V"}),
            pin("SER", "SER", {"role":"gpio","row":"14","voltage":"2V-6V"}),
            pin("OE", "OE", {"role":"gpio","row":"13","voltage":"2V-6V","aliases":["nOE"]}),
            pin("RCLK", "RCLK", {"role":"gpio","row":"12","voltage":"2V-6V"}),
            pin("SRCLK", "SRCLK", {"role":"gpio","row":"11","voltage":"2V-6V"}),
            pin("SRCLR", "SRCLR", {"role":"gpio","row":"10","voltage":"2V-6V","aliases":["nSRCLR"]}),
            pin("QH_PRIME", "QH′", {"role":"other","row":"9","voltage":"2V-6V","aliases":["QH'"]}),
            ],
        },
    },
    profile: {
        id: "ti/sn74hc595n-pdip16",
        name: "SN74HC595N (PDIP-16)",
        manufacturer: "Texas Instruments",
        revision: "N package · top view, notch up",
        mcu: "74HC595",
        logicVoltage: "2V-6V supply; consult supply-relative input thresholds and pull-up requirements",
        inputVoltage: "2V-6V operating supply; no regulator or level shifter implied",
        memory: "No user-programmable nonvolatile storage model",
        usb: "No USB; bare IC reference",
        gpioMaxCurrent: "No board current estimate; consult per-pin, total-package and thermal limits in the datasheet",
        strappingPins: [],
        notes: ["SN74HC595N is an HC CMOS shift/storage register, not the HCT variant. 3.3V HIGH into 5V HC VCC is not guaranteed; match supply-relative VIH or use a level shifter.","SRCLK shifts serial data; RCLK latches the output register separately. OE is active-low; SRCLR is active-low and clears the shift register, not directly the storage outputs.","QA–QH are parallel outputs; QH-prime is the cascade serial output. Use current-limiting resistors and external drivers for significant loads. Decouple VCC and define every unused input.","This clock/data/latch interface is not a firmware SPI device implementation. Shift, latch, tri-state and cascaded register behavior are not simulated.","Reference only: physical pinout and wiring metadata. No register, protocol, signal-transfer or peripheral execution model; the powered-state indicator does not verify functional operation.","Package pin order is source-based; the schematic overview is illustrative and is not a physical footprint."],
        pins: [
            {"keys":["QB"],"tags":[{"label":"QB","category":"system"}],"gpioOutput":false},
            {"keys":["QC"],"tags":[{"label":"QC","category":"system"}],"gpioOutput":false},
            {"keys":["QD"],"tags":[{"label":"QD","category":"system"}],"gpioOutput":false},
            {"keys":["QE"],"tags":[{"label":"QE","category":"system"}],"gpioOutput":false},
            {"keys":["QF"],"tags":[{"label":"QF","category":"system"}],"gpioOutput":false},
            {"keys":["QG"],"tags":[{"label":"QG","category":"system"}],"gpioOutput":false},
            {"keys":["QH"],"tags":[{"label":"QH","category":"system"}],"gpioOutput":false},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["QH_PRIME","QH'"],"tags":[{"label":"QH′","category":"system"}],"gpioOutput":false},
            {"keys":["SRCLR","nSRCLR"],"tags":[{"label":"SRCLR","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["SRCLK"],"tags":[{"label":"SRCLK","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["RCLK"],"tags":[{"label":"RCLK","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["OE","nOE"],"tags":[{"label":"OE","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["SER"],"tags":[{"label":"SER","category":"system"}],"gpioOutput":false,"inputOnly":true},
            {"keys":["QA"],"tags":[{"label":"QA","category":"system"}],"gpioOutput":false},
            {"keys":["VCC"],"tags":[{"label":"VCC","category":"power"}],"gpioOutput":false},
        ],
    },
};
