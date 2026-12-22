import { uncharacterizedPeripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.world-semi.com/web/userfiles/productfile/WS2812B_V5WDatasheet_V6.1_EN.pdf
 */
export const board: BoardDatabaseEntry = {
    catalogCategory: "active",
    id: "worldsemi/ws2812b-v5w-5050", manufacturer: "Worldsemi", model: "WS2812B-V5/W (5050)",
    revision: "5050 · manufacturer datasheet V6.1 · top view", silkscreenModel: "WS2812B V5/W",
    sku: "WS2812B-V5/W",
    datasheetUrl: "https://www.world-semi.com/web/userfiles/productfile/WS2812B_V5WDatasheet_V6.1_EN.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
    powerProfile: uncharacterizedPeripheral({
  "label": "WS2812B-V5/W (5050) · explicit incomplete supply scope",
  "source": "https://www.world-semi.com/web/userfiles/productfile/WS2812B_V5WDatasheet_V6.1_EN.pdf",
  "conditions": "Current must use this exact V5/W revision and selected RGB/PWM state. Legacy60mA-per-pixel rules do not establish reset/idle/channel demand for this silicon; obtain qualified data or measure it.",
  "ports": [
    {
      "id": "VDD",
      "pinId": "VDD",
      "returnPinId": "VSS",
      "nominalVoltageV": 5,
      "minVoltageV": 5.0,
      "maxVoltageV": 5.0,
      "reason": "Current must use this exact V5/W revision and selected RGB/PWM state. Legacy60mA-per-pixel rules do not establish reset/idle/channel demand for this silicon; obtain qualified data or measure it."
    }
  ]
}),
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "package-reference",
        name: "WS2812B-V5/W (5050)", subtitle: "Display wiring reference", kind: "module", voltage: "5V",
        pins: {
            left: [
                pin("VDD", "VDD", {"role":"power_vcc","row":"1","voltage":"5V"}),
                pin("DOUT", "DOUT", {"role":"other","row":"2","voltage":"0V-5V"}),
            ],
            right: [
                pin("DIN", "DIN", {"role":"other","row":"4","voltage":"0V-5V"}),
                pin("VSS", "VSS", {"role":"gnd","row":"3","aliases":["GND"]}),
            ],
        },
    },
    profile: {
        id: "worldsemi/ws2812b-v5w-5050", name: "WS2812B-V5/W (5050)", manufacturer: "Worldsemi", revision: "5050 · manufacturer datasheet V6.1 · top view",
        mcu: "WS2812B V5/W", logicVoltage: "5V supply baseline; DIN VIH is 0.63×VDD in this V5/W sheet", inputVoltage: "5V profile; consult individual domains and actual assembly",
        memory: "No simulated framebuffer, character memory or protocol registers", usb: "No USB; reference only",
        gpioMaxCurrent: "No load-current estimate; external LED/backlight current depends on the exact circuit", strappingPins: [],
        notes: ["Exact Worldsemi WS2812B-V5/W 5050 four-pad pixel. Top view is upper-left VDD1, lower-left DOUT2, upper-right DIN4, lower-right VSS3; the 2020 package uses a different order.","Use a regulated 5V planning baseline. The sheet labels 3.7–5.3V under absolute ratings; it is not used here as a blanket guaranteed operating range.","This sheet specifies VIH≥0.63×VDD. A 3.3V host must be assessed against actual supply and margin; use a suitable fast level shifter when needed. Provide power distribution sized for the full pixel chain.","Worldsemi V6/V7 are different revisions, including changed data-direction and input-threshold behavior. Those newer features are not assigned to this V5/W record.","Reference only: no color, 800kbps pulse decoding, data reshaping, LED channel drive or cascade pass-through. DIN and DOUT are not a wire short.","This is an illustrative wiring overview, not a PCB footprint or a hardware adapter."],
        pins: [
            {"keys":["VDD"],"tags":[{"label":"VDD","category":"power"}],"gpioOutput":false},
            {"keys":["DOUT"],"tags":[{"label":"DOUT","category":"system"}],"gpioOutput":false},
            {"keys":["DIN"],"tags":[{"label":"DIN","category":"system"}],"gpioOutput":false},
            {"keys":["VSS","GND"],"tags":[{"label":"VSS","category":"gnd"}],"gpioOutput":false},
        ],
    },
};
