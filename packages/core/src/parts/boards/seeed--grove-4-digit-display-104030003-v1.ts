import { uncharacterizedPeripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://wiki.seeedstudio.com/Grove-4-Digit_Display/
 * https://files.seeedstudio.com/wiki/Grove_4_Digit_Display/resource/Grove%20-%204-Digit%20Display%20V1.0%20eagle%20files.zip
 */
export const board: BoardDatabaseEntry = {
    catalogCategory: "display",
    id: "seeed/grove-4-digit-display-104030003-v1", manufacturer: "Seeed Studio", model: "Grove 4-Digit Display 104030003 v1.0",
    revision: "v1.0 Eagle / Grove J1", silkscreenModel: "GROVE TM1637",
    sku: "104030003",
    datasheetUrl: "https://wiki.seeedstudio.com/Grove-4-Digit_Display/",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
    powerProfile: uncharacterizedPeripheral({
  "label": "Grove 4-Digit Display 104030003 v1.0 · explicit incomplete supply scope",
  "source": "https://wiki.seeedstudio.com/Grove-4-Digit_Display/",
  "conditions": "TM1637 display demand depends on segment pattern, brightness and multiplexing. The exact assembled display needs revision-qualified current data or measurements at the selected settings.",
  "ports": [
    {
      "id": "VCC",
      "pinId": "VCC",
      "returnPinId": "GND",
      "nominalVoltageV": 3.3,
      "minVoltageV": 3.3,
      "maxVoltageV": 5.5,
      "reason": "TM1637 display demand depends on segment pattern, brightness and multiplexing. The exact assembled display needs revision-qualified current data or measurements at the selected settings."
    }
  ]
}),
        visual: "module-overview",

        // Appearance: https://files.seeedstudio.com/wiki/Grove_4_Digit_Display/image/500px-Grove_-_4_digit_display_s.jpg (v1.0 product photograph; coarse PCB hue only).
        color: "#1565A8",
        name: "Grove 4-Digit Display 104030003 v1.0", subtitle: "Display wiring reference", kind: "module", voltage: "3.3V-5.5V",
        pins: {
            left: [
                pin("CLK", "CLK", {"role":"other","row":"J1.1","voltage":"0V-5.5V"}),
                pin("DIO", "DIO", {"role":"other","row":"J1.2","voltage":"0V-5.5V"}),
                pin("VCC", "VCC", {"role":"power_vcc","row":"J1.3","voltage":"3.3V-5.5V"}),
                pin("GND", "GND", {"role":"gnd","row":"J1.4"}),
            ],
        },
    },
    profile: {
        id: "seeed/grove-4-digit-display-104030003-v1", name: "Grove 4-Digit Display 104030003 v1.0", manufacturer: "Seeed Studio", revision: "v1.0 Eagle / Grove J1",
        mcu: "GROVE TM1637", logicVoltage: "Grove 3.3V/5V interface; CLK/DIO are pulled to VCC on this v1.0 board", inputVoltage: "3.3V-5.5V profile; consult individual domains and actual assembly",
        memory: "No simulated framebuffer, character memory or protocol registers", usb: "No USB; reference only",
        gpioMaxCurrent: "No load-current estimate; external LED/backlight current depends on the exact circuit", strappingPins: [],
        notes: ["Exact Grove 104030003 v1.0 module. The exposed Grove connector has four contacts CLK,DIO,VCC,GND, not the twelve leads of its internal LED display.","TM1637 uses a clock/data serial protocol with acknowledgements; it is not an addressed I2C device despite having two signals. No I2C address is assigned.","V1.0 schematic has 10kΩ pull-ups on CLK/DIO to VCC. Use 3.3V module power with 3.3V-only hosts or verify suitable level translation; do not assume a 5V pull-up is safe.","Reference only: no segments, digits, brightness, key scan, serial transfer or measured load model.","This is an illustrative wiring overview, not a PCB footprint or a hardware adapter."],
        pins: [
            {"keys":["CLK"],"tags":[{"label":"CLK","category":"system"}],"gpioOutput":false},
            {"keys":["DIO"],"tags":[{"label":"DIO","category":"system"}],"gpioOutput":false},
            {"keys":["VCC"],"tags":[{"label":"VCC","category":"power"}],"gpioOutput":false},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
        ],
    },
};
