import { uncharacterizedPeripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.adafruit.com/product/3013
 * https://learn.adafruit.com/adafruit-ds3231-precision-rtc-breakout/pinouts
 * https://github.com/adafruit/Adafruit-DS3231-Precision-RTC-Breakout-PCB/blob/master/Adafruit%20DS3231%20RTC%20Breakout.brd
 */
const bonds: ReadonlyArray<readonly [string, string]> = [["BAT","CELL_POS"],["GND","CELL_NEG"]];
export const board: BoardDatabaseEntry = {
    id: "adafruit/ds3231-rtc-breakout-3013", manufacturer: "Adafruit", model: "DS3231 Precision RTC Breakout (#3013)", sku: "3013",
    revision: "Original 8-pin Eagle layout; not STEMMA QT", silkscreenModel: "DS3231", datasheetUrl: "https://www.adafruit.com/product/3013",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false }, trace: () => bonds, power: { connections: () => bonds } },
    electrical: { defaultI2cAddress: "0x68" },
    spec: {
    powerProfile: uncharacterizedPeripheral({
  "label": "DS3231 Precision RTC Breakout (#3013) · explicit incomplete supply scope",
  "source": "https://www.adafruit.com/product/3013",
  "conditions": "Main VIN and backup BAT selection depends on RTC power control, oscillator and temperature-conversion state. The exact board pull-ups, cell and transition behavior need characterization; main and backup currents are not blindly summed.",
  "ports": [
    {
      "id": "VIN",
      "pinId": "VIN",
      "returnPinId": "GND",
      "nominalVoltageV": 3.3,
      "minVoltageV": 2.3,
      "maxVoltageV": 5.5,
      "reason": "Main VIN and backup BAT selection depends on RTC power control, oscillator and temperature-conversion state. The exact board pull-ups, cell and transition behavior need characterization; main and backup currents are not blindly summed."
    },
    {
      "id": "BAT",
      "pinId": "BAT",
      "returnPinId": "GND",
      "nominalVoltageV": 3.3,
      "minVoltageV": 2.3,
      "maxVoltageV": 5.5,
      "reason": "Main VIN and backup BAT selection depends on RTC power control, oscillator and temperature-conversion state. The exact board pull-ups, cell and transition behavior need characterization; main and backup currents are not blindly summed."
    }
  ],
  "connections": bonds
}),
        visual: "module-overview",

    // Appearance: https://www.adafruit.com/product/3013 (product photograph; coarse PCB hue, not a calibrated color).
    color: "#1565A8",
        name: "DS3231 Precision RTC Breakout (#3013)", subtitle: "Carrier wiring reference", kind: "module", voltage: "2.3V-5.5V",
        pins: {
            bottom: [
                pin("VIN", "Vin", {"role":"power_vin","row":"JP1.1","voltage":"2.3V-5.5V"}),
                pin("GND", "GND", {"role":"gnd","row":"JP1.2"}),
                pin("SCL", "SCL", {"role":"i2c_scl","row":"JP1.3","voltage":"0V-5.5V"}),
                pin("SDA", "SDA", {"role":"i2c_sda","row":"JP1.4","voltage":"0V-5.5V"}),
                pin("BAT", "BAT", {"role":"power_vin","row":"JP1.5","voltage":"2.3V-5.5V","note":"Backup battery positive, common with CR1220 holder; no charging circuit."}),
                pin("CLK32K", "32K", {"role":"other","row":"JP1.6","aliases":["32K","32KHZ"],"note":"Open-drain 32.768kHz output; external pull-up required."}),
                pin("SQW", "SQW", {"role":"other","row":"JP1.7","note":"Open-drain square-wave/interrupt; external pull-up required."}),
                pin("RST", "RST", {"role":"other","row":"JP1.8","note":"Bidirectional active-low reset/power-fail output with internal pull-up; not a normal MCU GPIO."}),
            ],
            top: [
                pin("CELL_POS", "BAT+", {"role":"power_vin","row":"B1.+","voltage":"2.3V-5.5V"}),
                pin("CELL_NEG", "BAT−", {"role":"gnd","row":"B1.-"}),
            ],
        },
    },
    profile: {
        id: "adafruit/ds3231-rtc-breakout-3013", name: "DS3231 Precision RTC Breakout (#3013)", manufacturer: "Adafruit", revision: "Original 8-pin Eagle layout; not STEMMA QT",
        mcu: "DS3231", logicVoltage: "VIN-referenced I2C pull-ups; 2.3–5.5V supply", inputVoltage: "2.3V-5.5V operating profile; see individual supply domains",
        memory: "No simulated registers or programmable execution", usb: "No USB execution or automatic power-source model",
        gpioMaxCurrent: "No carrier draw or rail-current estimate; consult documented load, thermal and supply conditions", strappingPins: [],
        notes: ["Exact original PID 3013 breakout, not the separately sold STEMMA QT model. JP1 pins 1–8 left-to-right in the component view are Vin,GND,SCL,SDA,BAT,32K,SQW,RST. Coin-holder contacts are shown logically; the two solder tabs of its single positive contact are not separate terminals.","SCL/SDA have 10kΩ pull-ups to VIN: power VIN at the host logic level. BAT is the separate backup domain, directly common with the CR1220 holder, and is not charged from VIN. Do not parallel an external battery with an installed coin cell.","Fixed 7-bit I2C address 0x68. SQW and 32K need external pull-ups; RST has its own internal pull-up. No running clock, alarm, backup switchover, I2C transactions or battery discharge is simulated.","Reference only: catalog wiring metadata supplies no hardware adapter or firmware execution. The schematic overview preserves cited connector/pad identities; placement and dimensions are illustrative."],
        pins: [
            {"keys":["VIN"],"tags":[{"label":"Vin","category":"power"}],"gpioOutput":false},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["SCL"],"tags":[{"label":"SCL","category":"i2c"}],"gpioOutput":false},
            {"keys":["SDA"],"tags":[{"label":"SDA","category":"i2c"}],"gpioOutput":false},
            {"keys":["BAT"],"tags":[{"label":"BAT","category":"power"}],"gpioOutput":false,"note":"Backup battery positive, common with CR1220 holder; no charging circuit."},
            {"keys":["CLK32K","32K","32KHZ"],"tags":[{"label":"32K","category":"system"}],"gpioOutput":false,"note":"Open-drain 32.768kHz output; external pull-up required."},
            {"keys":["SQW"],"tags":[{"label":"SQW","category":"system"}],"gpioOutput":false,"note":"Open-drain square-wave/interrupt; external pull-up required."},
            {"keys":["RST"],"tags":[{"label":"RST","category":"system"}],"gpioOutput":false,"note":"Bidirectional active-low reset/power-fail output with internal pull-up; not a normal MCU GPIO."},
            {"keys":["CELL_POS"],"tags":[{"label":"BAT+","category":"power"}],"gpioOutput":false},
            {"keys":["CELL_NEG"],"tags":[{"label":"BAT−","category":"gnd"}],"gpioOutput":false},
        ],
    },
    simulation: { connections: () => bonds, continuity: () => bonds, stamp: ({ resistor }) => { for (const [a, b] of bonds) resistor(a, b, 0.01); } },
};
