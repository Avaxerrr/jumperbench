import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.ti.com/lit/ds/symlink/sn65hvd230.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "ti/sn65hvd230d-soic8", manufacturer: "Texas Instruments", model: "SN65HVD230D (SOIC-8)", sku: "SN65HVD230D",
    revision: "D package · top view", silkscreenModel: "SN65HVD230", datasheetUrl: "https://www.ti.com/lit/ds/symlink/sn65hvd230.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
    powerProfile: peripheralCurrentProfile({
  "label": "SN65HVD230D (SOIC-8) · selected supply scenario",
  "source": "https://www.ti.com/lit/ds/symlink/sn65hvd230.pdf",
  "conditions": "SLOS346O section8.5: unloaded dominant/recessive10mA typical/17mA maximum; HVD230 receiver-active standby370µA/600µA. Typical3.3V/25°C. This is not HVD231 sleep. CAN drive, termination current, RS execution and thermal shutdown are outside the model.",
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
      "id": "unloaded-high-speed",
      "label": "unloaded high speed",
      "typicalMa": 10,
      "peakMa": 17
    },
    {
      "id": "receiver-active-standby",
      "label": "receiver active standby",
      "typicalMa": 0.37,
      "peakMa": 0.6
    }
  ]
}),
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "ic-package",
        name: "SN65HVD230D (SOIC-8)", subtitle: "Interface wiring reference", kind: "module", voltage: "3V-3.6V",
        pins: {
            left: [
                pin("D", "D", {"role":"other","row":"1","voltage":"0V-3.3V","aliases":["TXD"]}),
                pin("GND", "GND", {"role":"gnd","row":"2"}),
                pin("VCC", "VCC", {"role":"power_vcc","row":"3","voltage":"3V-3.6V"}),
                pin("R", "R", {"role":"other","row":"4","voltage":"0V-3.3V","aliases":["RXD"]}),
            ],
            right: [
                pin("RS", "RS", {"role":"other","row":"8","voltage":"0V-3.3V"}),
                pin("CANH", "CANH", {"role":"other","row":"7"}),
                pin("CANL", "CANL", {"role":"other","row":"6"}),
                pin("VREF", "VREF", {"role":"other","row":"5","note":"VCC/2 reference output, not a supply input or power rail; no output source model."}),
            ],
        },
    },
    profile: {
        id: "ti/sn65hvd230d-soic8", name: "SN65HVD230D (SOIC-8)", manufacturer: "Texas Instruments", revision: "D package · top view",
        mcu: "SN65HVD230", logicVoltage: "3.3V logic interface; CANH/CANL are differential bus pins", inputVoltage: "3V-3.6V profile; see individual supply and bus domains",
        memory: "No simulated protocol memory or registers", usb: "No USB",
        gpioMaxCurrent: "No board current estimate or guaranteed rail budget; consult the exact circuit and datasheet", strappingPins: [],
        notes: ["Exact bare SN65HVD230D eight-pin SOIC, not HVD231/HVD232 or a carrier. It is a CAN physical-layer transceiver, not a CAN controller.","D/TXD is logic input from a CAN controller; R/RXD is received logic output. CANH/CANL connect to the differential cable, not directly to UART or GPIO. VREF is a VCC/2 reference output, not an input supply.","RS LOW selects high-speed mode; a 10k–100kΩ resistor to ground sets slope control; HIGH requests standby with receiver active on HVD230. These functions are not modeled.","Provide decoupling, correct end termination and an appropriate common bus reference. CAN protection/connector/termination is external; this bare IC is not isolated.","Reference only: no dominant/recessive drive, standby behavior, bit timing, CAN frames, arbitration or protection response model.","Schematic overview preserves the declared interface order; dimensions and placement are illustrative. No hardware adapter is supplied."],
        pins: [
            {"keys":["D","TXD"],"tags":[{"label":"D","category":"system"}],"gpioOutput":false},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["VCC"],"tags":[{"label":"VCC","category":"power"}],"gpioOutput":false},
            {"keys":["R","RXD"],"tags":[{"label":"R","category":"system"}],"gpioOutput":false},
            {"keys":["RS"],"tags":[{"label":"RS","category":"system"}],"gpioOutput":false},
            {"keys":["CANH"],"tags":[{"label":"CANH","category":"system"}],"gpioOutput":false},
            {"keys":["CANL"],"tags":[{"label":"CANL","category":"system"}],"gpioOutput":false},
            {"keys":["VREF"],"tags":[{"label":"VREF","category":"system"}],"gpioOutput":false,"note":"VCC/2 reference output, not a supply input or power rail; no output source model."},
        ],
    },
};
