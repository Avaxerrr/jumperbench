import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";

// Primary electrical/pin reference: https://learn.adafruit.com/adafruit-4-channel-adc-breakouts/pinouts
// Selected physical layout and schematic: https://github.com/adafruit/ADS1X15-Breakout-Board-PCBs/blob/5aa7dbfdd92692a7751740b0f622606c2ff9ca55/Adafruit%20ADS1115%20ADC%20STEMMA%20QT.brd
// Analog operating rails and address modes: https://www.ti.com/lit/ds/symlink/ads1115.pdf
const bonds = [["VIN","AVDD"],["GND","AGND"]] as const;
export const board: BoardDatabaseEntry = {
  "id": "adafruit/ads1115-1085-qt",
  "manufacturer": "Adafruit",
  "model": "ADS1115 STEMMA QT",
  "revision": "STEMMA QT 12-PTH layout · 3.3V profile",
  "sku": "1085",
  "datasheetUrl": "https://learn.adafruit.com/adafruit-4-channel-adc-breakouts/pinouts",
  "silkscreenModel": "ADS1115 STEMMA QT",
  "electrical": {
    "defaultI2cAddress": "0x48",
    "altI2cAddress": "0x49",
    "i2cAddrHint": "ADDR to GND/default: 0x48. VIN/closed A0 jumper: 0x49. SDA: 0x4A; SCL: 0x4B. Check host support before using signal-selected addresses."
  },
  "definition": {
    "terminals": {
      "fixed": true
    },
    "controller": false,
    "firmwareExport": false,
    power: { connections: () => bonds },
    trace: () => bonds
  },
  simulation: {
    connections: () => bonds, continuity: () => bonds,
    stamp: ({ resistor }) => { for (const [a, b] of bonds) resistor(a, b, 0.01); },
  },
  "spec": {
    powerProfile: peripheralCurrentProfile({
  "label": "Adafruit ADS1115 STEMMA QT #1085 · selected supply scenario",
  "source": "https://www.ti.com/lit/ds/symlink/ads1115.pdf",
  "conditions": "ADS1115 SBAS444E at3.3V/8SPS: operating150µA typical/300µA maximum over the stated full-temperature range; power-down0.5µA/5µA. The exact board VIN/AVDD paths are retained. Chip contribution only: power LED, ALRT and bus pull-up demand remain unknown.",
  "port": {
    "id": "supply",
    "pinId": "VIN",
    "returnPinId": "GND",
    "nominalVoltageV": 3.3,
    "minVoltageV": 2,
    "maxVoltageV": 5
  },
  "modes": [
    {
      "id": "continuous-conversion",
      "label": "continuous conversion",
      "typicalMa": 0.15,
      "peakMa": 0.3
    },
    {
      "id": "power-down",
      "label": "power down",
      "typicalMa": 0.0005,
      "peakMa": 0.005
    }
  ],
  "auxiliary": [
    {
      "id": "assembly-overhead",
      "pinId": "VIN",
      "returnPinId": "GND",
      "nominalVoltageV": 3.3,
      "minVoltageV": 2,
      "maxVoltageV": 5,
      "reason": "The exact QT assembly includes LED/bus components; LED forward voltage and bus-low duty have not been characterized. Chip current alone is not the complete board draw."
    }
  ],
  "connections": bonds
}),
    // Appearance: https://www.adafruit.com/product/1085 (product photograph; coarse PCB hue, not a calibrated color).
    color: "#202329",
    "name": "Adafruit ADS1115 STEMMA QT #1085",
    "subtitle": "16-bit external ADC · 4 inputs · I2C 0x48",
    "kind": "sensor",
    visual: "module-overview",
    "voltage": "3.3V",
    "pins": {
      "bottom": [
        {
          "id": "VIN",
          "label": "VIN",
          "role": "power_vcc",
          "row": "JP2.1",
          "note": "Selected 3.3V supply; actual QT board VIN 2–5V. I2C pull-ups reference VIN; no regulator/level shifter.",
          "voltage": "3.3V"
        },
        {
          "id": "GND",
          "label": "GND",
          "role": "gnd",
          "row": "JP2.2",
          "note": "Digital/common ground."
        },
        {
          "id": "SCL",
          "label": "SCL",
          "role": "i2c_scl",
          "row": "JP2.3",
          "note": "I2C clock with 10kohm pull-up to VIN.",
          "voltage": "3.3V"
        },
        {
          "id": "SDA",
          "label": "SDA",
          "role": "i2c_sda",
          "row": "JP2.4",
          "note": "I2C data with 10kohm pull-up to VIN.",
          "voltage": "3.3V"
        },
        {
          "id": "ADDR",
          "label": "ADDR",
          "role": "other",
          "row": "JP2.5",
          "note": "I2C address selector. Default GND 0x48; VIN 0x49; SDA 0x4A; SCL 0x4B.",
          "voltage": "3.3V"
        },
        {
          "id": "ALRT",
          "label": "ALRT OUT",
          "role": "other",
          "row": "JP2.6",
          "note": "Open-drain comparator/conversion-ready OUTPUT; stock 10kohm pull-up to VIN.",
          "voltage": "3.3V",
          "aliases": [
            "ALERT",
            "RDY"
          ]
        }
      ],
      "top": [
        {
          "id": "AVDD",
          "label": "A+ OUT",
          "role": "other",
          "row": "JP1.1",
          "note": "Filtered analog supply OUTPUT from VIN through ferrite; not a differential signal input or independent regulator.",
          "voltage": "3.3V",
          "aliases": [
            "A+"
          ]
        },
        {
          "id": "AIN3",
          "label": "A3",
          "role": "analog",
          "row": "JP1.2",
          "note": "ADC INPUT. Keep absolute voltage 0..VDD (3.3V profile), even in differential mode or with ±6.144V gain range. Not 5V tolerant at 3.3V supply.",
          "voltage": "0V-3.3V",
          "aliases": [
            "A3"
          ]
        },
        {
          "id": "AIN2",
          "label": "A2",
          "role": "analog",
          "row": "JP1.3",
          "note": "ADC INPUT. Keep absolute voltage 0..VDD (3.3V profile), even in differential mode or with ±6.144V gain range. Not 5V tolerant at 3.3V supply.",
          "voltage": "0V-3.3V",
          "aliases": [
            "A2"
          ]
        },
        {
          "id": "AIN1",
          "label": "A1",
          "role": "analog",
          "row": "JP1.4",
          "note": "ADC INPUT. Keep absolute voltage 0..VDD (3.3V profile), even in differential mode or with ±6.144V gain range. Not 5V tolerant at 3.3V supply.",
          "voltage": "0V-3.3V",
          "aliases": [
            "A1"
          ]
        },
        {
          "id": "AIN0",
          "label": "A0",
          "role": "analog",
          "row": "JP1.5",
          "note": "ADC INPUT. Keep absolute voltage 0..VDD (3.3V profile), even in differential mode or with ±6.144V gain range. Not 5V tolerant at 3.3V supply.",
          "voltage": "0V-3.3V",
          "aliases": [
            "A0"
          ]
        },
        {
          "id": "AGND",
          "label": "A- RETURN",
          "role": "gnd",
          "row": "JP1.6",
          "note": "Filtered analog ground/return through ferrite; not a negative ADC channel.",
          "aliases": [
            "A-"
          ]
        }
      ]
    }
  },
  "profile": {
    "id": "adafruit/ads1115-1085-qt",
    "name": "Adafruit ADS1115 STEMMA QT 1085",
    "manufacturer": "Adafruit",
    "revision": "STEMMA QT 12-PTH layout · 3.3V profile",
    "mcu": "ADS1115 STEMMA QT peripheral; no user-programmable MCU",
    "logicVoltage": "Selected3.3V logic profile; inspect direct and shifted terminals",
    "inputVoltage": "Selected3.3V supply baseline; actual breakout voltage range is documented in notes",
    "memory": "Peripheral configuration only; no user MCU memory",
    "usb": "I2C 0x48; no USB",
    "gpioMaxCurrent": "No host GPIO load budget or total supply-current estimate asserted",
    "strappingPins": [],
    "notes": [
      "Exact ADS1115 16-bit product 1085 STEMMA QT layout, distinct from ADS1015 and the older ten-PTH PCB. Bottom JP2: VIN, GND, SCL, SDA, ADDR, ALRT. Top JP1: A+, A3, A2, A1, A0, A-.",
      "TI recommends keeping each analog input between GND and VDD. The PGA range of +/-6.144V describes conversion scaling; it does not permit inputs beyond the supply rails or negative voltages.",
      "ADDR selects 0x48/0x49/0x4A/0x4B when connected to GND/VDD/SDA/SCL. The solder jumper selects 0x49. Analog input A0 is separate from the address jumper.",
      "The passive DC model joins VIN to A+ and GND to A- through approximate low-resistance ferrite paths. No independent source, filter response, ADC conversion, comparator event or I2C response is modeled.",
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
          "ADDR"
        ],
        "tags": [
          {
            "label": "ADDR",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "ALRT"
        ],
        "tags": [
          {
            "label": "ALRT OUT",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "AVDD"
        ],
        "tags": [
          {
            "label": "A+ OUT",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "AIN3"
        ],
        "tags": [
          {
            "label": "A3",
            "category": "adc"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "AIN2"
        ],
        "tags": [
          {
            "label": "A2",
            "category": "adc"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "AIN1"
        ],
        "tags": [
          {
            "label": "A1",
            "category": "adc"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "AIN0"
        ],
        "tags": [
          {
            "label": "A0",
            "category": "adc"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "AGND"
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
