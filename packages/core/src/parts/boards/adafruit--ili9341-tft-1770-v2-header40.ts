import { uncharacterizedPeripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.adafruit.com/product/1770
 * https://github.com/adafruit/2.8-TFT-Breakout-PCB/blob/master/Adafruit%202.8%20TFT%20Breakout%20v2.brd
 * https://learn.adafruit.com/adafruit-2-8-and-3-2-color-tft-touchscreen-breakout-v2/pinouts
 */
const bonds: ReadonlyArray<readonly [string, string]> = [["GND","GND_PAR"],["VIN","VIN_PAR"],["TFT_CS","TFT_CS_PAR"],["SCK","CD_PAR"],["DC","WR_PAR"],["RST","RST_PAR"],["LITE","LITE_PAR"],["XP","XP_PAR"],["YP","YP_PAR"],["XM","XM_PAR"],["YM","YM_PAR"]];

export const board: BoardDatabaseEntry = {
    catalogCategory: "display",
    id: "adafruit/ili9341-tft-1770-v2-header40", manufacturer: "Adafruit", model: "ILI9341 2.8in TFT #1770 v2 (40-header)",
    revision: "Original v2 Eagle · two 20-pin headers · pre-EYESPI", silkscreenModel: "2.8in ILI9341 V2",
    sku: "1770",
    datasheetUrl: "https://www.adafruit.com/product/1770",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false }, trace: () => bonds, power: { connections: () => bonds } },
    simulation: { connections: () => bonds, continuity: () => bonds, stamp: ({ resistor }) => { for (const [a, b] of bonds) resistor(a, b, 0.01); } },
    spec: {
    powerProfile: uncharacterizedPeripheral({
  "label": "ILI9341 2.8in TFT #1770 v2 (40-header) · explicit incomplete supply scope",
  "source": "https://www.adafruit.com/product/1770",
  "conditions": "VIN and VIN_PAR are duplicate input contacts. Backlight selection/PWM, display contents, regulator and inserted SD card determine assembly demand. Passive connector continuity does not implement display behavior.",
  "ports": [
    {
      "id": "VIN",
      "pinId": "VIN",
      "returnPinId": "GND_PAR",
      "nominalVoltageV": 3.3,
      "minVoltageV": 3.0,
      "maxVoltageV": 5.0,
      "reason": "VIN and VIN_PAR are duplicate input contacts. Backlight selection/PWM, display contents, regulator and inserted SD card determine assembly demand. Passive connector continuity does not implement display behavior."
    }
  ],
  "connections": bonds
}),
        visual: "module-overview",

    // Appearance: https://www.adafruit.com/product/1770 (product photograph; coarse PCB hue, not a calibrated color).
    color: "#1565A8",
        name: "ILI9341 2.8in TFT #1770 v2 (40-header)", subtitle: "Display wiring reference", kind: "module", voltage: "3V-5V",
        pins: {
            top: [
                pin("D7", "D7", {"role":"other","row":"JP1.20","voltage":"0V-5V"}),
                pin("D6", "D6", {"role":"other","row":"JP1.19","voltage":"0V-5V"}),
                pin("D5", "D5", {"role":"other","row":"JP1.18","voltage":"0V-5V"}),
                pin("D4", "D4", {"role":"other","row":"JP1.17","voltage":"0V-5V"}),
                pin("D3", "D3", {"role":"other","row":"JP1.16","voltage":"0V-5V"}),
                pin("D2", "D2", {"role":"other","row":"JP1.15","voltage":"0V-5V"}),
                pin("D1", "D1", {"role":"other","row":"JP1.14","voltage":"0V-5V"}),
                pin("D0", "D0", {"role":"other","row":"JP1.13","voltage":"0V-5V"}),
                pin("YM_PAR", "YM_PAR", {"role":"other","row":"JP1.12","voltage":"0V-3.3V"}),
                pin("XM_PAR", "XM_PAR", {"role":"other","row":"JP1.11","voltage":"0V-3.3V"}),
                pin("YP_PAR", "YP_PAR", {"role":"other","row":"JP1.10","voltage":"0V-3.3V"}),
                pin("XP_PAR", "XP_PAR", {"role":"other","row":"JP1.9","voltage":"0V-3.3V"}),
                pin("LITE_PAR", "LITE_PAR", {"role":"other","row":"JP1.8","voltage":"0V-5V"}),
                pin("RST_PAR", "RST_PAR", {"role":"other","row":"JP1.7","voltage":"0V-5V"}),
                pin("RD", "RD", {"role":"other","row":"JP1.6","voltage":"0V-5V"}),
                pin("WR_PAR", "WR_PAR", {"role":"other","row":"JP1.5","voltage":"0V-5V","aliases":["WR"],"note":"Parallel write strobe is bonded to SPI DC."}),
                pin("CD_PAR", "CD_PAR", {"role":"other","row":"JP1.4","voltage":"0V-5V","aliases":["C/D"],"note":"Parallel command/data select is bonded to SPI SCK, not SPI D/C."}),
                pin("TFT_CS_PAR", "TFT_CS_PAR", {"role":"other","row":"JP1.3","voltage":"0V-5V"}),
                pin("VIN_PAR", "VIN_PAR", {"role":"power_vin","row":"JP1.2","voltage":"3V-5V"}),
                pin("GND_PAR", "GND_PAR", {"role":"gnd","row":"JP1.1"}),
            ],
            bottom: [
                pin("CD", "CD", {"role":"other","row":"JP2.20","aliases":["Card Detect"],"note":"Socket contact floats with card inserted, grounded without card. Add a pull-up; switching not simulated."}),
                pin("SD_CS", "SD_CS", {"role":"spi_cs","row":"JP2.19","voltage":"0V-5V","aliases":["CCS","Card CS"]}),
                pin("IM0", "IM0", {"role":"other","row":"JP2.18","voltage":"0V-3.3V"}),
                pin("IM1", "IM1", {"role":"other","row":"JP2.17","voltage":"0V-3.3V"}),
                pin("IM2", "IM2", {"role":"other","row":"JP2.16","voltage":"0V-3.3V"}),
                pin("IM3", "IM3", {"role":"other","row":"JP2.15","voltage":"0V-3.3V"}),
                pin("XM", "XM", {"role":"other","row":"JP2.14","voltage":"0V-3.3V","aliases":["X-"]}),
                pin("YM", "YM", {"role":"other","row":"JP2.13","voltage":"0V-3.3V","aliases":["Y-"]}),
                pin("XP", "XP", {"role":"other","row":"JP2.12","voltage":"0V-3.3V","aliases":["X+"]}),
                pin("YP", "YP", {"role":"other","row":"JP2.11","voltage":"0V-3.3V","aliases":["Y+"]}),
                pin("LITE", "LITE", {"role":"other","row":"JP2.10","voltage":"0V-5V"}),
                pin("RST", "RST", {"role":"other","row":"JP2.9","voltage":"0V-5V"}),
                pin("DC", "DC", {"role":"other","row":"JP2.8","voltage":"0V-5V","aliases":["D/C"]}),
                pin("TFT_CS", "TFT_CS", {"role":"spi_cs","row":"JP2.7","voltage":"0V-5V","aliases":["CS"]}),
                pin("MOSI", "MOSI", {"role":"spi_mosi","row":"JP2.6","voltage":"0V-5V"}),
                pin("MISO", "MISO", {"role":"spi_miso","row":"JP2.5","voltage":"0V-3.3V"}),
                pin("SCK", "SCK", {"role":"spi_sck","row":"JP2.4","voltage":"0V-5V","aliases":["CLK"]}),
                pin("3V3_OUT", "3V3_OUT", {"role":"other","row":"JP2.3","voltage":"3.3V","aliases":["3.3Vout"],"note":"Regulator output; no active output model or current budget."}),
                pin("VIN", "VIN", {"role":"power_vin","row":"JP2.2","voltage":"3V-5V","aliases":["3-5V"]}),
                pin("GND", "GND", {"role":"gnd","row":"JP2.1"}),
            ],
        },
    },
    profile: {
        id: "adafruit/ili9341-tft-1770-v2-header40", name: "ILI9341 2.8in TFT #1770 v2 (40-header)", manufacturer: "Adafruit", revision: "Original v2 Eagle · two 20-pin headers · pre-EYESPI",
        mcu: "2.8in ILI9341 V2", logicVoltage: "3–5V host inputs via buffers; returned data and interface straps are 3.3V; touch overlay separate", inputVoltage: "3V-5V profile; consult individual domains and actual assembly",
        memory: "No simulated framebuffer, character memory or protocol registers", usb: "No USB; reference only",
        gpioMaxCurrent: "No load-current estimate; external LED/backlight current depends on the exact circuit", strappingPins: [],
        notes: ["Exact original PID1770 v2 pre-EYESPI 40-header layout from Adafruit Eagle; newer EYESPI revisions add a connector and are not silently merged. Eagle PCB top view: JP1 parallel header at higher Y, JP2 SPI header at lower Y, both rotated 180°.","Choose SPI or parallel mode and configure the solder jumpers as documented; simultaneous independent use is impossible. Parallel C/D shares SPI CLK, parallel WR shares SPI D/C, and chip select/reset/backlight/touch/supply pads are bonded between headers.","VIN accepts 3–5V; 3V3_OUT is a regulator output, not an input. Buffers accept 3–5V host inputs; MISO, interface straps and output data are 3.3V. No regulated output/current model is provided.","Resistive touch X±/Y± is electrically separate from the TFT; use a proper touch-reading circuit. CD floats with a card inserted and grounds when absent, requiring a pull-up.","Reference only with passive duplicate-pad continuity. No LCD pixels, touch coordinates, SD blocks, SPI/parallel transfer, regulator, backlight PWM or interface mode execution is simulated.","This is an illustrative wiring overview, not a PCB footprint or a hardware adapter."],
        pins: [
            {"keys":["D7"],"tags":[{"label":"D7","category":"system"}],"gpioOutput":false},
            {"keys":["D6"],"tags":[{"label":"D6","category":"system"}],"gpioOutput":false},
            {"keys":["D5"],"tags":[{"label":"D5","category":"system"}],"gpioOutput":false},
            {"keys":["D4"],"tags":[{"label":"D4","category":"system"}],"gpioOutput":false},
            {"keys":["D3"],"tags":[{"label":"D3","category":"system"}],"gpioOutput":false},
            {"keys":["D2"],"tags":[{"label":"D2","category":"system"}],"gpioOutput":false},
            {"keys":["D1"],"tags":[{"label":"D1","category":"system"}],"gpioOutput":false},
            {"keys":["D0"],"tags":[{"label":"D0","category":"system"}],"gpioOutput":false},
            {"keys":["YM_PAR"],"tags":[{"label":"YM_PAR","category":"system"}],"gpioOutput":false},
            {"keys":["XM_PAR"],"tags":[{"label":"XM_PAR","category":"system"}],"gpioOutput":false},
            {"keys":["YP_PAR"],"tags":[{"label":"YP_PAR","category":"system"}],"gpioOutput":false},
            {"keys":["XP_PAR"],"tags":[{"label":"XP_PAR","category":"system"}],"gpioOutput":false},
            {"keys":["LITE_PAR"],"tags":[{"label":"LITE_PAR","category":"system"}],"gpioOutput":false},
            {"keys":["RST_PAR"],"tags":[{"label":"RST_PAR","category":"system"}],"gpioOutput":false},
            {"keys":["RD"],"tags":[{"label":"RD","category":"system"}],"gpioOutput":false},
            {"keys":["WR_PAR","WR"],"tags":[{"label":"WR_PAR","category":"system"}],"gpioOutput":false,"note":"Parallel write strobe is bonded to SPI DC."},
            {"keys":["CD_PAR","C/D"],"tags":[{"label":"CD_PAR","category":"system"}],"gpioOutput":false,"note":"Parallel command/data select is bonded to SPI SCK, not SPI D/C."},
            {"keys":["TFT_CS_PAR"],"tags":[{"label":"TFT_CS_PAR","category":"system"}],"gpioOutput":false},
            {"keys":["VIN_PAR"],"tags":[{"label":"VIN_PAR","category":"power"}],"gpioOutput":false},
            {"keys":["GND_PAR"],"tags":[{"label":"GND_PAR","category":"gnd"}],"gpioOutput":false},
            {"keys":["CD","Card Detect"],"tags":[{"label":"CD","category":"system"}],"gpioOutput":false,"note":"Socket contact floats with card inserted, grounded without card. Add a pull-up; switching not simulated."},
            {"keys":["SD_CS","CCS","Card CS"],"tags":[{"label":"SD_CS","category":"spi"}],"gpioOutput":false},
            {"keys":["IM0"],"tags":[{"label":"IM0","category":"system"}],"gpioOutput":false},
            {"keys":["IM1"],"tags":[{"label":"IM1","category":"system"}],"gpioOutput":false},
            {"keys":["IM2"],"tags":[{"label":"IM2","category":"system"}],"gpioOutput":false},
            {"keys":["IM3"],"tags":[{"label":"IM3","category":"system"}],"gpioOutput":false},
            {"keys":["XM","X-"],"tags":[{"label":"XM","category":"system"}],"gpioOutput":false},
            {"keys":["YM","Y-"],"tags":[{"label":"YM","category":"system"}],"gpioOutput":false},
            {"keys":["XP","X+"],"tags":[{"label":"XP","category":"system"}],"gpioOutput":false},
            {"keys":["YP","Y+"],"tags":[{"label":"YP","category":"system"}],"gpioOutput":false},
            {"keys":["LITE"],"tags":[{"label":"LITE","category":"system"}],"gpioOutput":false},
            {"keys":["RST"],"tags":[{"label":"RST","category":"system"}],"gpioOutput":false},
            {"keys":["DC","D/C"],"tags":[{"label":"DC","category":"system"}],"gpioOutput":false},
            {"keys":["TFT_CS","CS"],"tags":[{"label":"TFT_CS","category":"spi"}],"gpioOutput":false},
            {"keys":["MOSI"],"tags":[{"label":"MOSI","category":"spi"}],"gpioOutput":false},
            {"keys":["MISO"],"tags":[{"label":"MISO","category":"spi"}],"gpioOutput":false},
            {"keys":["SCK","CLK"],"tags":[{"label":"SCK","category":"spi"}],"gpioOutput":false},
            {"keys":["3V3_OUT","3.3Vout"],"tags":[{"label":"3V3_OUT","category":"system"}],"gpioOutput":false,"note":"Regulator output; no active output model or current budget."},
            {"keys":["VIN","3-5V"],"tags":[{"label":"VIN","category":"power"}],"gpioOutput":false},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
        ],
    },
};
