import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";

// Primary pinout and electrical reference: https://www.analog.com/media/en/technical-documentation/data-sheets/ds18b20.pdf
export const board: BoardDatabaseEntry = {
  "id": "analog/ds18b20-plus-to92",
  "manufacturer": "Analog Devices",
  "model": "DS18B20+",
  "revision": "TO-92 straight-lead · datasheet Rev 6 · 3.3V externally powered profile",
  "sku": "DS18B20+",
  "datasheetUrl": "https://www.analog.com/media/en/technical-documentation/data-sheets/ds18b20.pdf",
  "silkscreenModel": "DS18B20+",
  "definition": {
    "terminals": {
      "fixed": true
    },
    "controller": false,
    "firmwareExport": false
  },
  "spec": {
    powerProfile: peripheralCurrentProfile({
  "label": "Analog Devices DS18B20+ (TO-92) · selected supply scenario",
  "source": "https://www.analog.com/media/en/technical-documentation/data-sheets/ds18b20.pdf",
  "conditions": "Rev6 DC table: active1mA typical/1.5mA maximum at5V; standby750nA typical/1000nA maximum under the stated temperature conditions. At3.3V the active constant-current figure is indicative. Externally powered TO-92 only; parasite supply, DQ pull-up demand and automatic conversion timing are not modeled.",
  "port": {
    "id": "supply",
    "pinId": "VDD",
    "returnPinId": "GND",
    "nominalVoltageV": 3.3,
    "minVoltageV": 3,
    "maxVoltageV": 5.5
  },
  "modes": [
    {
      "id": "conversion",
      "label": "conversion",
      "typicalMa": 1,
      "peakMa": 1.5
    },
    {
      "id": "standby",
      "label": "standby",
      "typicalMa": 0.00075,
      "peakMa": 0.001
    }
  ]
}),
        // Package terminal overview only; no carrier PCB or component placement is implied.
    "name": "Analog Devices DS18B20+ (TO-92)",
    "subtitle": "1-Wire temperature · TO-92 · external power",
    "kind": "sensor",
    visual: "ic-package",
    "voltage": "3.3V",
    "pins": {
      "bottom": [
        {
          "id": "GND",
          "label": "GND",
          "role": "gnd",
          "row": "TO92.1",
          "note": "Ground, lead 1."
        },
        {
          "id": "DQ",
          "label": "DQ",
          "role": "other",
          "row": "TO92.2",
          "note": "Open-drain 1-Wire data IO. Add an external pull-up (4.7 kohm reference circuit) to this profile's 3.3V supply; not I2C SDA or an analog output.",
          "voltage": "3.3V"
        },
        {
          "id": "VDD",
          "label": "VDD",
          "role": "power_vcc",
          "row": "TO92.3",
          "note": "Externally powered 3.3V baseline. Do not leave open in this profile.",
          "voltage": "3.3V"
        }
      ]
    }
  },
  "profile": {
    "id": "analog/ds18b20-plus-to92",
    "name": "Analog Devices DS18B20+ DS18B20+",
    "manufacturer": "Analog Devices",
    "revision": "TO-92 straight-lead · datasheet Rev 6 · 3.3V externally powered profile",
    "mcu": "DS18B20+ peripheral sensor; no programmable controller",
    "logicVoltage": "Selected 3.3V wiring baseline; no dynamic voltage configuration",
    "inputVoltage": "3.3V profile; actual VDD operating range 3.0–5.5V",
    "memory": "Sensor configuration only; not user MCU memory",
    "usb": "1-Wire open-drain peripheral; no I2C address",
    "gpioMaxCurrent": "No GPIO load budget or total board-current estimate asserted",
    "strappingPins": [],
    "notes": [
      "Manufacturer TO-92 lead numbers: 1 GND, 2 DQ, 3 VDD. This is the bare straight-lead DS18B20+ package, not a waterproof probe or a module with an onboard pull-up.",
      "Use external VDD power and a DQ pull-up for this profile. Real parasite-power wiring requires VDD grounded and conversion-time strong pull-up control; that mode is not modeled.",
      "Each physical device has a unique 64-bit ROM identity. 1-Wire timing, addressing, conversions and temperature readings are not simulated.",
      "This conservative profile uses 3.3V. The manufacturer's wider operating range does not automatically reconfigure this record. Verify the datasheet package view before physical installation.",
      "Wiring/reference profile only: fixed terminals, no controller firmware export, hardware adapter or fabricated sensor readings."
    ],
    "pins": [
      {
        "keys": [
          "GND"
        ],
        "tags": [
          {
            "label": "GROUND",
            "category": "gnd"
          }
        ],
        "gpioOutput": false
      },
      {
        "keys": [
          "DQ"
        ],
        "tags": [
          {
            "label": "DQ",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "VDD"
        ],
        "tags": [
          {
            "label": "SUPPLY INPUT",
            "category": "power"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      }
    ]
  }
};
