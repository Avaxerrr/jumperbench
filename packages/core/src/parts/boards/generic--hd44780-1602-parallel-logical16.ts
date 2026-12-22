import { uncharacterizedPeripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://newhavendisplay.com/content/specs/NHD-0216K1Z-FL-YBW.pdf
 */
export const board: BoardDatabaseEntry = {
    catalogCategory: "display",
    id: "generic/hd44780-1602-parallel-logical16", manufacturer: "Generic logical interface", model: "1602 Parallel LCD (logical 16-pin)",
    revision: "5V logical16 interface · verify actual module", silkscreenModel: "1602 PARALLEL",
    datasheetUrl: "https://newhavendisplay.com/content/specs/NHD-0216K1Z-FL-YBW.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
    powerProfile: uncharacterizedPeripheral({
  "label": "1602 Parallel LCD (logical 16-pin) · explicit incomplete supply scope",
  "source": "https://newhavendisplay.com/content/specs/NHD-0216K1Z-FL-YBW.pdf",
  "conditions": "The logical1602 interface does not identify an exact LCD assembly or backlight resistor. Logic and backlight demand need separate characterization; controller-chip current is not the whole display load.",
  "ports": [
    {
      "id": "VDD",
      "pinId": "VDD",
      "returnPinId": "VSS",
      "nominalVoltageV": 5,
      "minVoltageV": 5.0,
      "maxVoltageV": 5.0,
      "reason": "The logical1602 interface does not identify an exact LCD assembly or backlight resistor. Logic and backlight demand need separate characterization; controller-chip current is not the whole display load."
    }
  ]
}),
        // Neutral assembly/interface terminal overview; not a carrier PCB or physical footprint.
        visual: "package-reference",
        name: "1602 Parallel LCD (logical 16-pin)", subtitle: "Display wiring reference", kind: "module", voltage: "5V",
        pins: {
            left: [
                pin("VSS", "VSS", {"role":"gnd","row":"1"}),
                pin("VDD", "VDD", {"role":"power_vcc","row":"2","voltage":"5V"}),
                pin("V0", "V0", {"role":"analog","row":"3","voltage":"0V-5V"}),
                pin("RS", "RS", {"role":"other","row":"4","voltage":"0V-5V"}),
                pin("RW", "RW", {"role":"other","row":"5","voltage":"0V-5V","aliases":["R/W"]}),
                pin("E", "E", {"role":"other","row":"6","voltage":"0V-5V"}),
                pin("DB0", "DB0", {"role":"other","row":"7","voltage":"0V-5V"}),
                pin("DB1", "DB1", {"role":"other","row":"8","voltage":"0V-5V"}),
                pin("DB2", "DB2", {"role":"other","row":"9","voltage":"0V-5V"}),
                pin("DB3", "DB3", {"role":"other","row":"10","voltage":"0V-5V"}),
                pin("DB4", "DB4", {"role":"other","row":"11","voltage":"0V-5V"}),
                pin("DB5", "DB5", {"role":"other","row":"12","voltage":"0V-5V"}),
                pin("DB6", "DB6", {"role":"other","row":"13","voltage":"0V-5V"}),
                pin("DB7", "DB7", {"role":"other","row":"14","voltage":"0V-5V"}),
                pin("LED_A", "LED_A", {"role":"other","row":"15","voltage":"0V-5V","aliases":["A","LED+"]}),
                pin("LED_K", "LED_K", {"role":"other","row":"16","voltage":"0V-5V","aliases":["K","LED-"]}),
            ],
        },
    },
    profile: {
        id: "generic/hd44780-1602-parallel-logical16", name: "1602 Parallel LCD (logical 16-pin)", manufacturer: "Generic logical interface", revision: "5V logical16 interface · verify actual module",
        mcu: "1602 PARALLEL", logicVoltage: "5V example profile; Newhaven reference VIH is 0.7×VDD; 3.3V HIGH at 5V is not guaranteed", inputVoltage: "5V profile; consult individual domains and actual assembly",
        memory: "No simulated framebuffer, character memory or protocol registers", usb: "No USB; reference only",
        gpioMaxCurrent: "No load-current estimate; external LED/backlight current depends on the exact circuit", strappingPins: [],
        notes: ["Generic HD44780-compatible 16×2 logical interface, not an exact physical carrier. The cited Newhaven ST7066U Rev1A sheet is a concrete pin-function reference; its duplicated physical headers and LED pads are not represented by this logical16 layout.","Pins 1–16 follow VSS,VDD,V0,RS,R/W,E,DB0–DB7,LED+,LED−. Verify orientation and supply/backlight requirements on the actual LCD; compatible controllers do not guarantee identical electrical ratings.","Use DB4–DB7 for four-bit operation; DB0–DB3 are then unused. Tie R/W LOW for write-only use or provide safe bidirectional level translation for reads.","Adjust V0 using a potentiometer; it is a contrast input, not the main supply. Drive the backlight through suitable current limiting unless the exact module includes it. Logic and backlight current are unknown here.","Reference only: no characters, busy flag, commands, timing or backlight/display model.","This is an illustrative wiring overview, not a PCB footprint or a hardware adapter."],
        pins: [
            {"keys":["VSS"],"tags":[{"label":"VSS","category":"gnd"}],"gpioOutput":false},
            {"keys":["VDD"],"tags":[{"label":"VDD","category":"power"}],"gpioOutput":false},
            {"keys":["V0"],"tags":[{"label":"V0","category":"system"}],"gpioOutput":false},
            {"keys":["RS"],"tags":[{"label":"RS","category":"system"}],"gpioOutput":false},
            {"keys":["RW","R/W"],"tags":[{"label":"RW","category":"system"}],"gpioOutput":false},
            {"keys":["E"],"tags":[{"label":"E","category":"system"}],"gpioOutput":false},
            {"keys":["DB0"],"tags":[{"label":"DB0","category":"system"}],"gpioOutput":false},
            {"keys":["DB1"],"tags":[{"label":"DB1","category":"system"}],"gpioOutput":false},
            {"keys":["DB2"],"tags":[{"label":"DB2","category":"system"}],"gpioOutput":false},
            {"keys":["DB3"],"tags":[{"label":"DB3","category":"system"}],"gpioOutput":false},
            {"keys":["DB4"],"tags":[{"label":"DB4","category":"system"}],"gpioOutput":false},
            {"keys":["DB5"],"tags":[{"label":"DB5","category":"system"}],"gpioOutput":false},
            {"keys":["DB6"],"tags":[{"label":"DB6","category":"system"}],"gpioOutput":false},
            {"keys":["DB7"],"tags":[{"label":"DB7","category":"system"}],"gpioOutput":false},
            {"keys":["LED_A","A","LED+"],"tags":[{"label":"LED_A","category":"system"}],"gpioOutput":false},
            {"keys":["LED_K","K","LED-"],"tags":[{"label":"LED_K","category":"system"}],"gpioOutput":false},
        ],
    },
};
