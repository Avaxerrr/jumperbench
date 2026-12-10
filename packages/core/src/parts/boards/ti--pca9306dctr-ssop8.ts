import { uncharacterizedPeripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.ti.com/lit/ds/symlink/pca9306.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "ti/pca9306dctr-ssop8", manufacturer: "Texas Instruments", model: "PCA9306DCTR (SSOP-8)", sku: "PCA9306DCTR",
    revision: "DCT SSOP8 · top view (not DCU VSSOP)", silkscreenModel: "PCA9306", datasheetUrl: "https://www.ti.com/lit/ds/symlink/pca9306.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
    powerProfile: uncharacterizedPeripheral({
  "label": "PCA9306DCTR (SSOP-8) · explicit incomplete supply scope",
  "source": "https://www.ti.com/lit/ds/symlink/pca9306.pdf",
  "conditions": "The VREF2/EN bias network and both bus pull-ups determine static current. This pass-gate translator is not two ordinary independent digital loads; EN and live bidirectional transfer need a characterized model.",
  "ports": [
    {
      "id": "VREF1",
      "pinId": "VREF1",
      "returnPinId": "GND",
      "nominalVoltageV": 3.3,
      "minVoltageV": 1.2,
      "maxVoltageV": 3.3,
      "reason": "The VREF2/EN bias network and both bus pull-ups determine static current. This pass-gate translator is not two ordinary independent digital loads; EN and live bidirectional transfer need a characterized model."
    },
    {
      "id": "VREF2",
      "pinId": "VREF2",
      "returnPinId": "GND",
      "nominalVoltageV": 3.3,
      "minVoltageV": 1.8,
      "maxVoltageV": 5.5,
      "reason": "The VREF2/EN bias network and both bus pull-ups determine static current. This pass-gate translator is not two ordinary independent digital loads; EN and live bidirectional transfer need a characterized model."
    }
  ]
}),
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "ic-package",
        name: "PCA9306DCTR (SSOP-8)", subtitle: "Interface wiring reference", kind: "module", voltage: "3.3V-5V",
        pins: {
            left: [
                pin("GND", "GND", {"role":"gnd","row":"1"}),
                pin("VREF1", "VREF1", {"role":"power_vcc","row":"2","voltage":"1.2V-3.3V","note":"Low-side reference, not a regulated output. This profile covers 1.2–3.3V VREF1; VREF2 must exceed VREF1 by at least 0.6V for translation."}),
                pin("SCL1", "SCL1", {"role":"other","row":"3","voltage":"0V-5.5V"}),
                pin("SDA1", "SDA1", {"role":"other","row":"4","voltage":"0V-5.5V"}),
            ],
            right: [
                pin("EN", "EN", {"role":"other","row":"8","voltage":"0V-5.5V"}),
                pin("VREF2", "VREF2", {"role":"power_vcc","row":"7","voltage":"1.8V-5.5V","note":"High-side bias/reference. Follow TI VREF2/EN bias network with 200kΩ resistor; not a regulator output."}),
                pin("SCL2", "SCL2", {"role":"other","row":"6","voltage":"0V-5.5V"}),
                pin("SDA2", "SDA2", {"role":"other","row":"5","voltage":"0V-5.5V"}),
            ],
        },
    },
    profile: {
        id: "ti/pca9306dctr-ssop8", name: "PCA9306DCTR (SSOP-8)", manufacturer: "Texas Instruments", revision: "DCT SSOP8 · top view (not DCU VSSOP)",
        mcu: "PCA9306", logicVoltage: "Two open-drain channels; separate VREF1/VREF2 with required bias difference", inputVoltage: "3.3V-5V profile; see individual supply and bus domains",
        memory: "No simulated protocol memory or registers", usb: "No USB",
        gpioMaxCurrent: "No board current estimate or guaranteed rail budget; consult the exact circuit and datasheet", strappingPins: [],
        notes: ["Exact TI PCA9306DCTR DCT SSOP-8, not DCU VSSOP or a regulator. Pin order GND,VREF1,SCL1,SDA1,SDA2,SCL2,VREF2,EN follows Fig5-1/Table5-1.","For translation, VREF1 must be at least 1.2V and VREF2 at least VREF1+0.6V, up to 5.5V. This profile covers the common 1.2–3.3V low reference range. Do not independently pick arbitrary rail values.","Follow TI's bias circuit: VREF2 and EN are tied together and pulled toward the upper supply through the specified 200kΩ resistor. The high-side bus pull-ups go to the actual upper supply, not to the lower reference.","EN LOW isolates the two channels. Provide separate correctly sized pull-ups on both sides and verify rise time/loading. No I2C address, direction pin or protocol controller is implied.","Reference only: no enable-dependent pass switch, level translation, bias current, voltage regulation or rise-time model. Channel pairs and references are not wire shorts.","Schematic overview preserves the declared interface order; dimensions and placement are illustrative. No hardware adapter is supplied."],
        pins: [
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["VREF1"],"tags":[{"label":"VREF1","category":"power"}],"gpioOutput":false,"note":"Low-side reference, not a regulated output. This profile covers 1.2–3.3V VREF1; VREF2 must exceed VREF1 by at least 0.6V for translation."},
            {"keys":["SCL1"],"tags":[{"label":"SCL1","category":"system"}],"gpioOutput":false},
            {"keys":["SDA1"],"tags":[{"label":"SDA1","category":"system"}],"gpioOutput":false},
            {"keys":["EN"],"tags":[{"label":"EN","category":"system"}],"gpioOutput":false},
            {"keys":["VREF2"],"tags":[{"label":"VREF2","category":"power"}],"gpioOutput":false,"note":"High-side bias/reference. Follow TI VREF2/EN bias network with 200kΩ resistor; not a regulator output."},
            {"keys":["SCL2"],"tags":[{"label":"SCL2","category":"system"}],"gpioOutput":false},
            {"keys":["SDA2"],"tags":[{"label":"SDA2","category":"system"}],"gpioOutput":false},
        ],
    },
};
