import { uncharacterizedPeripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.analog.com/media/en/technical-documentation/data-sheets/max7219-max7221.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "analog/max7219cng-pdip24", manufacturer: "Analog Devices / Maxim Integrated", model: "MAX7219CNG (PDIP-24)",
    revision: "Narrow PDIP24 · top view, notch up", silkscreenModel: "MAX7219",
    sku: "MAX7219CNG",
    datasheetUrl: "https://www.analog.com/media/en/technical-documentation/data-sheets/max7219-max7221.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
    powerProfile: uncharacterizedPeripheral({
  "label": "MAX7219CNG (PDIP-24) · explicit incomplete supply scope",
  "source": "https://www.analog.com/media/en/technical-documentation/data-sheets/max7219-max7221.pdf",
  "conditions": "Supply current depends on ISET, scan limit, intensity, digit pattern and LED forward voltage. The bare IC does not identify its external display; loaded output current cannot be guessed as a fixed demand.",
  "ports": [
    {
      "id": "VPLUS",
      "pinId": "VPLUS",
      "returnPinId": "GND4",
      "nominalVoltageV": 5,
      "minVoltageV": 4.0,
      "maxVoltageV": 5.5,
      "reason": "Supply current depends on ISET, scan limit, intensity, digit pattern and LED forward voltage. The bare IC does not identify its external display; loaded output current cannot be guessed as a fixed demand."
    }
  ]
}),
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "ic-package",
        name: "MAX7219CNG (PDIP-24)", subtitle: "Display wiring reference", kind: "module", voltage: "4V-5.5V",
        pins: {
            left: [
                pin("DIN", "DIN", {"role":"spi_mosi","row":"1","voltage":"0V-5V"}),
                pin("DIG0", "DIG0", {"role":"other","row":"2","voltage":"0V-5V"}),
                pin("DIG4", "DIG4", {"role":"other","row":"3","voltage":"0V-5V"}),
                pin("GND4", "GND4", {"role":"gnd","row":"4"}),
                pin("DIG6", "DIG6", {"role":"other","row":"5","voltage":"0V-5V"}),
                pin("DIG2", "DIG2", {"role":"other","row":"6","voltage":"0V-5V"}),
                pin("DIG3", "DIG3", {"role":"other","row":"7","voltage":"0V-5V"}),
                pin("DIG7", "DIG7", {"role":"other","row":"8","voltage":"0V-5V"}),
                pin("GND9", "GND9", {"role":"gnd","row":"9"}),
                pin("DIG5", "DIG5", {"role":"other","row":"10","voltage":"0V-5V"}),
                pin("DIG1", "DIG1", {"role":"other","row":"11","voltage":"0V-5V"}),
                pin("LOAD", "LOAD", {"role":"other","row":"12","voltage":"0V-5V"}),
            ],
            right: [
                pin("DOUT", "DOUT", {"role":"other","row":"24","voltage":"0V-5V"}),
                pin("SEG_D", "SEG_D", {"role":"other","row":"23","voltage":"0V-5V"}),
                pin("SEG_DP", "SEG_DP", {"role":"other","row":"22","voltage":"0V-5V"}),
                pin("SEG_E", "SEG_E", {"role":"other","row":"21","voltage":"0V-5V"}),
                pin("SEG_C", "SEG_C", {"role":"other","row":"20","voltage":"0V-5V"}),
                pin("VPLUS", "VPLUS", {"role":"power_vcc","row":"19","voltage":"4V-5.5V","aliases":["V+"]}),
                pin("ISET", "ISET", {"role":"other","row":"18","voltage":"0V-5V"}),
                pin("SEG_G", "SEG_G", {"role":"other","row":"17","voltage":"0V-5V"}),
                pin("SEG_B", "SEG_B", {"role":"other","row":"16","voltage":"0V-5V"}),
                pin("SEG_F", "SEG_F", {"role":"other","row":"15","voltage":"0V-5V"}),
                pin("SEG_A", "SEG_A", {"role":"other","row":"14","voltage":"0V-5V"}),
                pin("CLK", "CLK", {"role":"spi_sck","row":"13","voltage":"0V-5V"}),
            ],
        },
    },
    profile: {
        id: "analog/max7219cng-pdip24", name: "MAX7219CNG (PDIP-24)", manufacturer: "Analog Devices / Maxim Integrated", revision: "Narrow PDIP24 · top view, notch up",
        mcu: "MAX7219", logicVoltage: "5V logic baseline; VIH minimum 3.5V, so 3.3V HIGH is not guaranteed", inputVoltage: "4V-5.5V profile; consult individual domains and actual assembly",
        memory: "No simulated framebuffer, character memory or protocol registers", usb: "No USB; reference only",
        gpioMaxCurrent: "No load-current estimate; external LED/backlight current depends on the exact circuit", strappingPins: [],
        notes: ["Exact bare MAX7219CNG narrow PDIP-24, not MAX7221 or an undocumented 8×8 module. Add a common-cathode matrix or digit display externally; DIG outputs sink and SEG outputs source.","Both GND pins 4 and 9 must be connected externally. ISET needs a resistor to V+ chosen for LED peak current, scan count and package dissipation; it is not a power pin.","DIN shifts on rising CLK regardless of LOAD; rising LOAD latches the word. DOUT is for cascading. MAX7221 SPI chip-select gating must not be attributed to MAX7219.","At the documented conditions VIH minimum is 3.5V. Use appropriate level translation from 3.3V hosts. Decouple the supply and check LED current and heat across scan configurations.","Reference only: no serial registers, decode, multiplex, segment pixels, LED current regulation or thermal model.","This is an illustrative wiring overview, not a PCB footprint or a hardware adapter."],
        pins: [
            {"keys":["DIN"],"tags":[{"label":"DIN","category":"spi"}],"gpioOutput":false},
            {"keys":["DIG0"],"tags":[{"label":"DIG0","category":"system"}],"gpioOutput":false},
            {"keys":["DIG4"],"tags":[{"label":"DIG4","category":"system"}],"gpioOutput":false},
            {"keys":["GND4"],"tags":[{"label":"GND4","category":"gnd"}],"gpioOutput":false},
            {"keys":["DIG6"],"tags":[{"label":"DIG6","category":"system"}],"gpioOutput":false},
            {"keys":["DIG2"],"tags":[{"label":"DIG2","category":"system"}],"gpioOutput":false},
            {"keys":["DIG3"],"tags":[{"label":"DIG3","category":"system"}],"gpioOutput":false},
            {"keys":["DIG7"],"tags":[{"label":"DIG7","category":"system"}],"gpioOutput":false},
            {"keys":["GND9"],"tags":[{"label":"GND9","category":"gnd"}],"gpioOutput":false},
            {"keys":["DIG5"],"tags":[{"label":"DIG5","category":"system"}],"gpioOutput":false},
            {"keys":["DIG1"],"tags":[{"label":"DIG1","category":"system"}],"gpioOutput":false},
            {"keys":["LOAD"],"tags":[{"label":"LOAD","category":"system"}],"gpioOutput":false},
            {"keys":["DOUT"],"tags":[{"label":"DOUT","category":"system"}],"gpioOutput":false},
            {"keys":["SEG_D"],"tags":[{"label":"SEG_D","category":"system"}],"gpioOutput":false},
            {"keys":["SEG_DP"],"tags":[{"label":"SEG_DP","category":"system"}],"gpioOutput":false},
            {"keys":["SEG_E"],"tags":[{"label":"SEG_E","category":"system"}],"gpioOutput":false},
            {"keys":["SEG_C"],"tags":[{"label":"SEG_C","category":"system"}],"gpioOutput":false},
            {"keys":["VPLUS","V+"],"tags":[{"label":"VPLUS","category":"power"}],"gpioOutput":false},
            {"keys":["ISET"],"tags":[{"label":"ISET","category":"system"}],"gpioOutput":false},
            {"keys":["SEG_G"],"tags":[{"label":"SEG_G","category":"system"}],"gpioOutput":false},
            {"keys":["SEG_B"],"tags":[{"label":"SEG_B","category":"system"}],"gpioOutput":false},
            {"keys":["SEG_F"],"tags":[{"label":"SEG_F","category":"system"}],"gpioOutput":false},
            {"keys":["SEG_A"],"tags":[{"label":"SEG_A","category":"system"}],"gpioOutput":false},
            {"keys":["CLK"],"tags":[{"label":"CLK","category":"spi"}],"gpioOutput":false},
        ],
    },
};
