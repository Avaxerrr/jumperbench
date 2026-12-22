import { uncharacterizedPeripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.sunfounder.com/products/i2c-lcd1602-module
 * https://docs.sunfounder.com/projects/sf-components/en/latest/component_i2c_lcd.html
 */
export const board: BoardDatabaseEntry = {
    catalogCategory: "display",
    id: "sunfounder/cn0295d-lcd1602-pcf8574t", manufacturer: "SunFounder", model: "I2C LCD1602 CN0295D (PCF8574T option)",
    revision: "Documented PCF8574T / 0x27 option · four-wire header", silkscreenModel: "1602 I2C / 0x27",
    sku: "CN0295D",
    datasheetUrl: "https://www.sunfounder.com/products/i2c-lcd1602-module",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    electrical: { defaultI2cAddress: "0x27", i2cAddrHint: "PCF8574T option with A0/A1/A2 open/HIGH; inspect actual chip and straps." },
    spec: {
    powerProfile: uncharacterizedPeripheral({
  "label": "I2C LCD1602 CN0295D (PCF8574T option) · explicit incomplete supply scope",
  "source": "https://www.sunfounder.com/products/i2c-lcd1602-module",
  "conditions": "LCD controller/glass, contrast and jumper-controlled backlight demand depend on the populated assembly. A PCF8574T standby figure does not establish the complete CN0295D module draw.",
  "ports": [
    {
      "id": "VCC",
      "pinId": "VCC",
      "returnPinId": "GND",
      "nominalVoltageV": 5,
      "minVoltageV": 5.0,
      "maxVoltageV": 5.0,
      "reason": "LCD controller/glass, contrast and jumper-controlled backlight demand depend on the populated assembly. A PCF8574T standby figure does not establish the complete CN0295D module draw."
    }
  ]
}),
        visual: "module-overview",

        // Appearance: https://www.sunfounder.com/products/i2c-lcd1602-module (selected product photograph; coarse PCB hue only).
        color: "#15803D",
        name: "I2C LCD1602 CN0295D (PCF8574T option)", subtitle: "Display wiring reference", kind: "module", voltage: "5V",
        pins: {
            left: [
                pin("GND", "GND", {"role":"gnd","row":"1"}),
                pin("VCC", "VCC", {"role":"power_vcc","row":"2","voltage":"5V"}),
                pin("SDA", "SDA", {"role":"i2c_sda","row":"3","voltage":"0V-5V"}),
                pin("SCL", "SCL", {"role":"i2c_scl","row":"4","voltage":"0V-5V"}),
            ],
        },
    },
    profile: {
        id: "sunfounder/cn0295d-lcd1602-pcf8574t", name: "I2C LCD1602 CN0295D (PCF8574T option)", manufacturer: "SunFounder", revision: "Documented PCF8574T / 0x27 option · four-wire header",
        mcu: "1602 I2C / 0x27", logicVoltage: "5V PCF8574T/backpack; use appropriate I2C level translation to 3.3V-only hosts", inputVoltage: "5V profile; consult individual domains and actual assembly",
        memory: "No simulated framebuffer, character memory or protocol registers", usb: "No USB; reference only",
        gpioMaxCurrent: "No load-current estimate; external LED/backlight current depends on the exact circuit", strappingPins: [],
        notes: ["SunFounder CN0295D combined 1602/backpack, specifically the manufacturer-documented PCF8574T 0x27 option. Four external connections are GND,VCC,SDA,SCL; placement is a logical header overview, not a verified PCB revision drawing.","Manufacturer documents production variants, including 0x3F-address boards and backlight jumper differences. Inspect the actual expander marking and scan the bus; 0x3F is not a jumper-selectable alternate of this PCF8574T option.","Baseline A0/A1/A2 pads are open/HIGH, address 0x27; shorting pads LOW changes the corresponding address bit. Static checks do not evaluate these pads.","Power is 5V. Check I2C pull-up rails and use open-drain level shifting for 3.3V-only hosts; the carrier is not claimed 5V-safe for an attached MCU. Contrast is adjusted using the rear potentiometer.","Reference only: no I2C-to-LCD transfer, characters, backlight switch, contrast or simulated readings.","This is an illustrative wiring overview, not a PCB footprint or a hardware adapter."],
        pins: [
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["VCC"],"tags":[{"label":"VCC","category":"power"}],"gpioOutput":false},
            {"keys":["SDA"],"tags":[{"label":"SDA","category":"i2c"}],"gpioOutput":false},
            {"keys":["SCL"],"tags":[{"label":"SCL","category":"i2c"}],"gpioOutput":false},
        ],
    },
};
