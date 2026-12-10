import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";

// Primary pinout and electrical reference: https://www.analog.com/media/en/technical-documentation/data-sheets/TMP35_36_37.pdf
export const board: BoardDatabaseEntry = {
  "id": "analog/tmp36gt9z-to92",
  "manufacturer": "Analog Devices",
  "model": "TMP36GT9Z",
  "revision": "TO-92 T-3-1 · datasheet Rev H · 3.3V profile",
  "sku": "TMP36GT9Z",
  "datasheetUrl": "https://www.analog.com/media/en/technical-documentation/data-sheets/TMP35_36_37.pdf",
  "silkscreenModel": "TMP36GT9Z",
  "definition": {
    "terminals": {
      "fixed": true
    },
    "controller": false,
    "firmwareExport": false
  },
  "spec": {
    powerProfile: peripheralCurrentProfile({
  "label": "Analog Devices TMP36GT9Z (TO-92) · selected supply scenario",
  "source": "https://www.analog.com/media/en/technical-documentation/data-sheets/TMP35_36_37.pdf",
  "conditions": "RevH supply table gives an unloaded50µA ceiling. This conservative50µA scenario is not a measured typical value. The TO-92 has no shutdown contact, so no inaccessible shutdown mode is offered. VOUT loading and temperature-to-voltage behavior are not simulated.",
  "port": {
    "id": "supply",
    "pinId": "VS",
    "returnPinId": "GND",
    "nominalVoltageV": 3.3,
    "minVoltageV": 2.7,
    "maxVoltageV": 5.5
  },
  "modes": [
    {
      "id": "unloaded-upper-bound",
      "label": "Unloaded supply · 50µA bound scenario",
      "typicalMa": 0.05,
      "peakMa": 0.05
    }
  ]
}),
        // Package terminal overview only; no carrier PCB or component placement is implied.
    "name": "Analog Devices TMP36GT9Z (TO-92)",
    "subtitle": "Analog temperature output · TO-92 · 10mV/°C",
    "kind": "sensor",
    visual: "ic-package",
    "voltage": "3.3V",
    "pins": {
      "bottom": [
        {
          "id": "VS",
          "label": "+VS",
          "role": "power_vcc",
          "row": "TO92.1",
          "note": "Supply input; selected 3.3V wiring baseline.",
          "voltage": "3.3V"
        },
        {
          "id": "VOUT",
          "label": "VOUT",
          "role": "analog",
          "row": "TO92.2",
          "note": "Analog OUTPUT to a high-impedance host ADC; not an ADC input. Nominal 0.5V + 10mV/°C (0.75V at 25°C). No output voltage is synthesized.",
          "voltage": "3.3V"
        },
        {
          "id": "GND",
          "label": "GND",
          "role": "gnd",
          "row": "TO92.3",
          "note": "Common signal and supply ground."
        }
      ]
    }
  },
  "profile": {
    "id": "analog/tmp36gt9z-to92",
    "name": "Analog Devices TMP36GT9Z TMP36GT9Z",
    "manufacturer": "Analog Devices",
    "revision": "TO-92 T-3-1 · datasheet Rev H · 3.3V profile",
    "mcu": "TMP36GT9Z peripheral sensor; no programmable controller",
    "logicVoltage": "Selected 3.3V wiring baseline; no dynamic voltage configuration",
    "inputVoltage": "3.3V profile; actual supply operating range 2.7–5.5V",
    "memory": "Sensor configuration only; not user MCU memory",
    "usb": "Analog voltage output; no digital protocol or I2C address",
    "gpioMaxCurrent": "No GPIO load budget or total board-current estimate asserted",
    "strappingPins": [],
    "notes": [
      "Exact TMP36GT9Z TO-92 package: datasheet Figure 4 is a bottom view, lead 1 +VS, lead 2 VOUT, lead 3 GND. Do not substitute the DS18B20 lead order.",
      "Specified temperature interval is -40 to +125°C; the nominal transfer is 0.5V + temperature × 10mV/°C. Host ADC reference, calibration and signal filtering remain project choices.",
      "The TO-92 package has no shutdown terminal. Generic artwork is a wiring overview, not a physical package drawing; no temperature-to-voltage simulation.",
      "This conservative profile uses 3.3V. The manufacturer's wider operating range does not automatically reconfigure this record. Verify the datasheet package view before physical installation.",
      "Wiring/reference profile only: fixed terminals, no controller firmware export, hardware adapter or fabricated sensor readings."
    ],
    "pins": [
      {
        "keys": [
          "VS"
        ],
        "tags": [
          {
            "label": "SUPPLY INPUT",
            "category": "power"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "VOUT"
        ],
        "tags": [
          {
            "label": "VOUT",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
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
      }
    ]
  }
};
