import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Maxim DS3231 Rev. 10, Pin Description and SO top-view configuration.
 * https://www.analog.com/media/en/technical-documentation/data-sheets/ds3231.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "analog/ds3231sn-soic16",
    silkscreenModel: "DS3231",
    manufacturer: "Analog Devices / Maxim Integrated",
    model: "DS3231SN# (SOIC-16)",
    sku: "DS3231SN#",
    revision: "16 SO / W16#H2 · top view",
    datasheetUrl: "https://www.analog.com/media/en/technical-documentation/data-sheets/ds3231.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    electrical: { defaultI2cAddress: "0x68", },
    spec: {
    powerProfile: peripheralCurrentProfile({
  "label": "DS3231SN · main-supply ceiling scenarios",
  "source": "https://www.analog.com/media/en/technical-documentation/data-sheets/ds3231.pdf",
  "conditions": "Rev 10 main supply active at or above the 2.70V maximum power-fail threshold. VCC=3.63V table gives active200µA, standby110µA and temperature-conversion575µA limits. These are conservative configured draw scenarios, not fabricated typical measurements. Backup source selection, oscillator gating and automatic periodic conversion are not executed.",
  "port": {
    "id": "supply",
    "pinId": "VCC",
    "returnPinId": "GND",
    "nominalVoltageV": 3.3,
    "minVoltageV": 2.7,
    "maxVoltageV": 3.63
  },
  "modes": [
    {
      "id": "main-active-upper-bound",
      "label": "Main active · 200µA ceiling",
      "typicalMa": 0.2,
      "peakMa": 0.2
    },
    {
      "id": "main-standby-upper-bound",
      "label": "Main standby · 110µA ceiling",
      "typicalMa": 0.11,
      "peakMa": 0.11
    },
    {
      "id": "temperature-conversion-upper-bound",
      "label": "Temperature conversion · 575µA ceiling",
      "typicalMa": 0.575,
      "peakMa": 0.575
    }
  ],
  "auxiliary": [
    {
      "id": "backup",
      "pinId": "VBAT",
      "returnPinId": "GND",
      "nominalVoltageV": 3,
      "minVoltageV": 2.3,
      "maxVoltageV": 5.5,
      "reason": "VBAT leakage versus active backup demand depends on the VCC/VBAT power-control table. Automatic source selection is not represented; backup current remains unknown instead of pretending that leakage equals timekeeping demand."
    }
  ]
}),
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "ic-package",
        name: "DS3231SN# (SOIC-16)",
        subtitle: "Battery-backed I2C real-time clock · Reference only",
        kind: "module",
        voltage: "2.3V-5.5V",
        pins: {
            left: [
            pin("KHZ32", "32kHz", {"role":"other","row":"1","voltage":"2.3V-5.5V","aliases":["32KHZ"]}),
            pin("VCC", "VCC", {"role":"power_vcc","row":"2","voltage":"2.3V-5.5V"}),
            pin("INT_SQW", "INT/SQW", {"role":"other","row":"3","voltage":"2.3V-5.5V","aliases":["INT/SQW"]}),
            pin("RST", "RST", {"role":"other","row":"4","voltage":"2.3V-5.5V","aliases":["nRST"],"note":"Active-low open-drain input/output with internal 50kΩ nominal pull-up; do not add external pull-up."}),
            pin("NC5", "N.C.", {"role":"other","row":"5","note":"Manufacturer requires this N.C. terminal to connect externally to ground. No internal ground bond is assumed."}),
            pin("NC6", "N.C.", {"role":"other","row":"6","note":"Manufacturer requires this N.C. terminal to connect externally to ground. No internal ground bond is assumed."}),
            pin("NC7", "N.C.", {"role":"other","row":"7","note":"Manufacturer requires this N.C. terminal to connect externally to ground. No internal ground bond is assumed."}),
            pin("NC8", "N.C.", {"role":"other","row":"8","note":"Manufacturer requires this N.C. terminal to connect externally to ground. No internal ground bond is assumed."}),
            ],
            right: [
            pin("SCL", "SCL", {"role":"i2c_scl","row":"16","voltage":"2.3V-5.5V"}),
            pin("SDA", "SDA", {"role":"i2c_sda","row":"15","voltage":"2.3V-5.5V"}),
            pin("VBAT", "VBAT", {"role":"power_vcc","row":"14","voltage":"2.3V-5.5V"}),
            pin("GND", "GND", {"role":"gnd","row":"13"}),
            pin("NC12", "N.C.", {"role":"other","row":"12","note":"Manufacturer requires this N.C. terminal to connect externally to ground. No internal ground bond is assumed."}),
            pin("NC11", "N.C.", {"role":"other","row":"11","note":"Manufacturer requires this N.C. terminal to connect externally to ground. No internal ground bond is assumed."}),
            pin("NC10", "N.C.", {"role":"other","row":"10","note":"Manufacturer requires this N.C. terminal to connect externally to ground. No internal ground bond is assumed."}),
            pin("NC9", "N.C.", {"role":"other","row":"9","note":"Manufacturer requires this N.C. terminal to connect externally to ground. No internal ground bond is assumed."}),
            ],
        },
    },
    profile: {
        id: "analog/ds3231sn-soic16",
        name: "DS3231SN# (SOIC-16)",
        manufacturer: "Analog Devices / Maxim Integrated",
        revision: "16 SO / W16#H2 · top view",
        mcu: "DS3231",
        logicVoltage: "2.3V-5.5V supply; consult supply-relative input thresholds and pull-up requirements",
        inputVoltage: "2.3V-5.5V operating supply; no regulator or level shifter implied",
        memory: "No user-programmable nonvolatile storage model",
        usb: "No USB; bare IC reference",
        gpioMaxCurrent: "No board current estimate; consult per-pin, total-package and thermal limits in the datasheet",
        strappingPins: [],
        notes: ["Exact industrial DS3231SN# 16-pin SO package with integrated crystal; not a carrier, DS3231M, coin cell holder or charger. VCC and VBAT each have a 2.3–5.5V operating range.","Pins 5–12 are marked N.C. but the manufacturer requires all eight to connect externally to ground. They are kept as individual required-ground terminals, not hidden unused pins.","32kHz and INT/SQW are open-drain outputs needing external pull-ups. RST is an active-low open-drain input/output with an internal pull-up; the datasheet prohibits an external pull-up on RST.","I2C address is fixed at 0x68. Use appropriate bus pull-ups, decouple VCC, and ground VBAT if unused. Battery switching, calendar progression, alarms, oscillator, temperature and retention are not simulated.","Reference only: physical pinout and wiring metadata. No register, protocol, signal-transfer or peripheral execution model; the powered-state indicator does not verify functional operation.","Package pin order is source-based; the schematic overview is illustrative and is not a physical footprint."],
        pins: [
            {"keys":["KHZ32","32KHZ"],"tags":[{"label":"32kHz","category":"system"}],"gpioOutput":false},
            {"keys":["VCC"],"tags":[{"label":"VCC","category":"power"}],"gpioOutput":false},
            {"keys":["INT_SQW"],"tags":[{"label":"INT/SQW","category":"system"}],"gpioOutput":false},
            {"keys":["RST","nRST"],"tags":[{"label":"RST","category":"system"}],"gpioOutput":false,"note":"Active-low open-drain input/output with internal 50kΩ nominal pull-up; do not add external pull-up."},
            {"keys":["NC5"],"tags":[{"label":"N.C.","category":"system"}],"gpioOutput":false,"note":"Manufacturer requires this N.C. terminal to connect externally to ground. No internal ground bond is assumed."},
            {"keys":["NC6"],"tags":[{"label":"N.C.","category":"system"}],"gpioOutput":false,"note":"Manufacturer requires this N.C. terminal to connect externally to ground. No internal ground bond is assumed."},
            {"keys":["NC7"],"tags":[{"label":"N.C.","category":"system"}],"gpioOutput":false,"note":"Manufacturer requires this N.C. terminal to connect externally to ground. No internal ground bond is assumed."},
            {"keys":["NC8"],"tags":[{"label":"N.C.","category":"system"}],"gpioOutput":false,"note":"Manufacturer requires this N.C. terminal to connect externally to ground. No internal ground bond is assumed."},
            {"keys":["NC9"],"tags":[{"label":"N.C.","category":"system"}],"gpioOutput":false,"note":"Manufacturer requires this N.C. terminal to connect externally to ground. No internal ground bond is assumed."},
            {"keys":["NC10"],"tags":[{"label":"N.C.","category":"system"}],"gpioOutput":false,"note":"Manufacturer requires this N.C. terminal to connect externally to ground. No internal ground bond is assumed."},
            {"keys":["NC11"],"tags":[{"label":"N.C.","category":"system"}],"gpioOutput":false,"note":"Manufacturer requires this N.C. terminal to connect externally to ground. No internal ground bond is assumed."},
            {"keys":["NC12"],"tags":[{"label":"N.C.","category":"system"}],"gpioOutput":false,"note":"Manufacturer requires this N.C. terminal to connect externally to ground. No internal ground bond is assumed."},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["VBAT"],"tags":[{"label":"VBAT","category":"power"}],"gpioOutput":false},
            {"keys":["SDA"],"tags":[{"label":"SDA","category":"i2c"}],"gpioOutput":false},
            {"keys":["SCL"],"tags":[{"label":"SCL","category":"i2c"}],"gpioOutput":false,"inputOnly":true},
        ],
    },
};
