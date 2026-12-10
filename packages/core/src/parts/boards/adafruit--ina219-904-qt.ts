import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";

// Primary electrical/pin reference: https://learn.adafruit.com/adafruit-ina219-current-sensor-breakout/pinouts
// Selected physical layout and schematic: https://github.com/adafruit/Adafruit-INA219-Current-Sensor-PCB/blob/f7ef6a540648572549d64ff2b9b1932f17173e40/Adafruit%20INA219%20STEMMA%20QT.brd
// Chip bus common-mode0..26V: https://www.ti.com/lit/ds/symlink/ina219.pdf
const bonds = [["VIN_PLUS","VIN_PLUS_J1_2"],["VIN_MINUS","VIN_MINUS_J1_1"]] as const;
export const board: BoardDatabaseEntry = {
  "id": "adafruit/ina219-904-qt",
  "manufacturer": "Adafruit",
  "model": "INA219 STEMMA QT",
  "revision": "STEMMA QT PCB · 0.1-ohm stock shunt · 3.3V logic profile",
  "sku": "904",
  "datasheetUrl": "https://learn.adafruit.com/adafruit-ina219-current-sensor-breakout/pinouts",
  "silkscreenModel": "INA219 STEMMA QT",
  "electrical": {
    "defaultI2cAddress": "0x40",
    "altI2cAddress": "0x41",
    "i2cAddrHint": "Default: 0x40. A0 closed: 0x41. A1 closed: 0x44. Both closed: 0x45."
  },
  "definition": {
    "terminals": {
      "fixed": true
    },
    "controller": false,
    "firmwareExport": false,
    power: { connections: () => [...bonds, ["VIN_PLUS", "VIN_MINUS"]] },
    trace: () => bonds
  },
  simulation: {
    connections: () => [...bonds, ["VIN_PLUS", "VIN_MINUS"]],
    continuity: () => [...bonds, ["VIN_PLUS", "VIN_MINUS"]],
    stamp: ({ resistor }) => {
      for (const [a, b] of bonds) resistor(a, b, 0.01);
      resistor("VIN_PLUS", "VIN_MINUS", 0.1);
    },
  },
  "spec": {
    powerProfile: peripheralCurrentProfile({
  "label": "Adafruit INA219 STEMMA QT #904 · selected supply scenario",
  "source": "https://www.ti.com/lit/ds/symlink/ina219.pdf",
  "conditions": "INA219 SBOS448G contribution at typical3.3V/25°C: operating0.7mA/1mA maximum, power-down6µA/15µA maximum. The exact0.1Ω shunt and duplicate contacts are retained. Measured bus current remains external current; chip supply is separate. Power LED, bus loading and input-bias contribution remain uncharacterized.",
  "port": {
    "id": "supply",
    "pinId": "VIN",
    "returnPinId": "GND",
    "nominalVoltageV": 3.3,
    "minVoltageV": 3,
    "maxVoltageV": 5.5
  },
  "modes": [
    {
      "id": "continuous-conversion",
      "label": "continuous conversion",
      "typicalMa": 0.7,
      "peakMa": 1
    },
    {
      "id": "power-down",
      "label": "power down",
      "typicalMa": 0.006,
      "peakMa": 0.015
    }
  ],
  "auxiliary": [
    {
      "id": "assembly-overhead",
      "pinId": "VIN",
      "returnPinId": "GND",
      "nominalVoltageV": 3.3,
      "minVoltageV": 3,
      "maxVoltageV": 5.5,
      "reason": "Exact QT schematic has a green power LED and 10kohm branch; actual LED voltage/bus duty are not characterized. Current-monitor input bias varies with bus voltage."
    }
  ],
  "connections": bonds,
  "resistiveConnections": [{fromPinId:"VIN_PLUS",toPinId:"VIN_MINUS",resistanceOhms:0.1}]
}),
    // Appearance: https://www.adafruit.com/product/904 (product photograph; coarse PCB hue, not a calibrated color).
    color: "#202329",
    "name": "Adafruit INA219 STEMMA QT #904",
    "subtitle": "Current + bus-voltage monitor · 0.1Ω shunt · I2C",
    "kind": "sensor",
    visual: "module-overview",
    "voltage": "3.3V",
    "pins": {
      "bottom": [
        {
          "id": "VIN",
          "label": "VIN LOGIC",
          "role": "power_vcc",
          "row": "JP1.1",
          "note": "Separate logic-supply input, selected 3.3V. Actual VS 2.7–5.5V; do not apply the measured 26V bus here.",
          "voltage": "3.3V"
        },
        {
          "id": "GND",
          "label": "GND",
          "role": "gnd",
          "row": "JP1.2",
          "note": "Common logic and measured-bus reference; not an isolated sensor."
        },
        {
          "id": "SCL",
          "label": "SCL",
          "role": "i2c_scl",
          "row": "JP1.3",
          "note": "I2C clock with 10kohm pull-up to logic VIN.",
          "voltage": "3.3V"
        },
        {
          "id": "SDA",
          "label": "SDA",
          "role": "i2c_sda",
          "row": "JP1.4",
          "note": "I2C data with 10kohm pull-up to logic VIN.",
          "voltage": "3.3V"
        },
        {
          "id": "VIN_MINUS",
          "label": "Vin-",
          "role": "analog",
          "row": "JP1.5",
          "note": "Measured-bus downstream/load terminal,0..26V common mode. 0.1-ohm shunt to Vin+. Not GND and not a logic-supply input.",
          "voltage": "0V-26V",
          "aliases": [
            "VIN-",
            "IN-"
          ]
        },
        {
          "id": "VIN_PLUS",
          "label": "Vin+",
          "role": "analog",
          "row": "JP1.6",
          "note": "Measured-bus upstream/supply terminal,0..26V common mode. 0.1-ohm shunt to Vin-. Keep differential within configured PGA range (maximum ±320mV).",
          "voltage": "0V-26V",
          "aliases": [
            "VIN+",
            "IN+"
          ]
        }
      ],
      "top": [
        {
          "id": "VIN_MINUS_J1_1",
          "label": "Vin- screw",
          "role": "analog",
          "row": "J1.1",
          "note": "Same physical net as JP1.5, stock terminal block. Distinct from GND.",
          "voltage": "0V-26V"
        },
        {
          "id": "VIN_PLUS_J1_2",
          "label": "Vin+ screw",
          "role": "analog",
          "row": "J1.2",
          "note": "Same physical net as JP1.6, stock terminal block.",
          "voltage": "0V-26V"
        }
      ]
    }
  },
  "profile": {
    "id": "adafruit/ina219-904-qt",
    "name": "Adafruit INA219 STEMMA QT 904",
    "manufacturer": "Adafruit",
    "revision": "STEMMA QT PCB · 0.1-ohm stock shunt · 3.3V logic profile",
    "mcu": "INA219 STEMMA QT peripheral; no user-programmable MCU",
    "logicVoltage": "Selected3.3V logic profile; inspect direct and shifted terminals",
    "inputVoltage": "Selected3.3V supply baseline; actual breakout voltage range is documented in notes",
    "memory": "Peripheral configuration only; no user MCU memory",
    "usb": "I2C 0x40; no USB",
    "gpioMaxCurrent": "No host GPIO load budget or total supply-current estimate asserted",
    "strappingPins": [],
    "notes": [
      "Exact product 904 STEMMA QT breakout with INA219B and stock 0.1-ohm, 1% shunt R5. Six PTH pads plus two screw terminals. Rotated J1 places Vin- left and Vin+ right in the component-side view.",
      "Logic VIN is separate from measured Vin+/Vin-. The 0-26V measured-bus range does not make logic terminals tolerant of 26V. Connect a common ground reference; this sensor has no galvanic isolation.",
      "The stock shunt reaches +/-3.2A at the +/-320mV measurement range, subject to shunt heating, trace and connector limits, and firmware calibration. This is not a supply-output rating.",
      "The passive DC model stamps a 0.1-ohm path between Vin+ and Vin- and bonds duplicated screw/PTH pads. Net tracing and firmware mapping do not treat the shunt as a wire. No measured I2C/current/power readout is generated.",
      "Generic schematic artwork with fixed connector identities. No firmware execution, physical hardware adapter or fabricated sensor reading is included."
    ],
    "pins": [
      {
        "keys": [
          "VIN"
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
          "SCL"
        ],
        "tags": [
          {
            "label": "SCL",
            "category": "i2c"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "SDA"
        ],
        "tags": [
          {
            "label": "SDA",
            "category": "i2c"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "VIN_MINUS"
        ],
        "tags": [
          {
            "label": "Vin-",
            "category": "adc"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "26V"
      },
      {
        "keys": [
          "VIN_PLUS"
        ],
        "tags": [
          {
            "label": "Vin+",
            "category": "adc"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "26V"
      },
      {
        "keys": [
          "VIN_MINUS_J1_1"
        ],
        "tags": [
          {
            "label": "Vin- screw",
            "category": "adc"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "26V"
      },
      {
        "keys": [
          "VIN_PLUS_J1_2"
        ],
        "tags": [
          {
            "label": "Vin+ screw",
            "category": "adc"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "26V"
      }
    ]
  }
};
