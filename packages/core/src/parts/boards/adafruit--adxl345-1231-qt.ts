import { ap2112Peripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";

// Primary electrical/pin reference: https://learn.adafruit.com/adxl345-digital-accelerometer/pinouts
// Selected physical layout and schematic: https://github.com/adafruit/Adafruit_ADXL345_PCB/blob/0d863e1e75eeb2bbb8324bbc15c622388ea3f0de/ADXL345%20STEMMA%20QT.brd
const bonds = [["GND","GND_JP2_1"]] as const;
export const board: BoardDatabaseEntry = {
  "id": "adafruit/adxl345-1231-qt",
  "manufacturer": "Adafruit",
  "model": "ADXL345 STEMMA QT",
  "revision": "STEMMA QT 6+4-PTH layout · 3.3V profile",
  "sku": "1231",
  "datasheetUrl": "https://learn.adafruit.com/adxl345-digital-accelerometer/pinouts",
  "silkscreenModel": "ADXL345 STEMMA QT",
  "electrical": {
    "defaultI2cAddress": "0x53",
    "altI2cAddress": "0x1D",
    "i2cAddrHint": "SDO low/default: 0x53. Set SDO high at 3.3V for 0x1D; keep CS high for I2C."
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
    powerProfile: ap2112Peripheral({
  "label": "ADXL345 QT · LDO and indicative sensor modes",
  "source": "https://raw.githubusercontent.com/adafruit/Adafruit_ADXL345_PCB/0d863e1e75eeb2bbb8324bbc15c622388ea3f0de/ADXL345%20STEMMA%20QT.sch",
  "chipSource": "https://www.analog.com/media/en/technical-documentation/data-sheets/ADXL345.pdf",
  "outputPinId": "3VO",
  signalDomains:[{supplyPinId:'VIN',returnPinId:'GND',pinIds:['SCL','SDA']}],
  "chipMinVoltageV": 2,
  "conditions": "Exact QT regulator path is represented separately from assembly overhead. ADXL345 RevG Tables7/8 at VS2.5V/VDDIO1.8V/25°C: normal100Hz140µA, low-power100Hz50µA and standby0.1µA typical. Use at the board3.3V rail is explicitly an indicative current approximation; equal peak is not a maximum rating.",
  "modes": [
    {
      "id": "normal-100hz-typical",
      "label": "Normal100Hz · indicative chip current",
      "typicalMa": 0.14,
      "peakMa": 0.14
    },
    {
      "id": "lowpower-100hz-typical",
      "label": "Low-power100Hz · indicative chip current",
      "typicalMa": 0.05,
      "peakMa": 0.05
    },
    {
      "id": "standby-typical",
      "label": "Standby · indicative chip current",
      "typicalMa": 0.0001,
      "peakMa": 0.0001
    }
  ],
  "connections": bonds
}),
    // Appearance: https://www.adafruit.com/product/1231 (product photograph; coarse PCB hue, not a calibrated color).
    color: "#202329",
    "name": "Adafruit ADXL345 STEMMA QT #1231",
    "subtitle": "3-axis acceleration · I2C 0x53 / SPI · QT",
    "kind": "sensor",
    visual: "module-overview",
    "voltage": "3.3V",
    "pins": {
      "bottom": [
        {
          "id": "VIN",
          "label": "VIN",
          "role": "power_vcc",
          "row": "JP1.1",
          "note": "Supply INPUT, documented 3–5V board range. SCL/SDA pull-ups reference VIN; use a compatible host or external level translation.",
          "voltage": "3V-5V"
        },
        {
          "id": "3VO",
          "label": "3Vo OUT",
          "role": "other",
          "row": "JP1.2",
          "note": "3.3V regulator OUTPUT; do not backfeed. The AP2112 path uses a configured DC/dropout model.",
          "voltage": "3.3V",
          "aliases": [
            "3Vo",
            "3V3_OUT"
          ]
        },
        {
          "id": "GND",
          "label": "GND",
          "role": "gnd",
          "row": "JP1.3",
          "note": "Common ground, bonded to JP2.1."
        },
        {
          "id": "SCL",
          "label": "SCL / SCK",
          "role": "i2c_scl",
          "row": "JP1.4",
          "note": "Shared level-shifted I2C clock / SPI clock.",
          "voltage": "3.3V",
          "aliases": [
            "SCK"
          ]
        },
        {
          "id": "SDA",
          "label": "SDA / SDI",
          "role": "i2c_sda",
          "row": "JP1.5",
          "note": "Shared level-shifted I2C data / SPI input.",
          "voltage": "3.3V",
          "aliases": [
            "SDI",
            "MOSI"
          ]
        },
        {
          "id": "INT1",
          "label": "INT1 OUT",
          "role": "other",
          "row": "JP1.6",
          "note": "Configurable sensor interrupt OUTPUT, direct 3.3V sensor domain.",
          "voltage": "3.3V"
        }
      ],
      "top": [
        {
          "id": "GND_JP2_1",
          "label": "GND",
          "role": "gnd",
          "row": "JP2.1",
          "note": "Extra ground position on the QT variant; bonded to JP1.3."
        },
        {
          "id": "INT2",
          "label": "INT2 OUT",
          "role": "other",
          "row": "JP2.2",
          "note": "Second configurable interrupt OUTPUT; direct 3.3V sensor domain.",
          "voltage": "3.3V"
        },
        {
          "id": "SDO",
          "label": "SDO / ADR",
          "role": "spi_miso",
          "row": "JP2.3",
          "note": "Direct 3.3V sensor output/address selector; default pull-down selects 0x53. High 3.3V selects 0x1D.",
          "voltage": "3.3V",
          "aliases": [
            "MISO",
            "ADR"
          ]
        },
        {
          "id": "CS",
          "label": "CS",
          "role": "spi_cs",
          "row": "JP2.4",
          "note": "Direct 3.3V chip-select input with stock pull-up. High selects I2C; low selects SPI. Not every SPI signal is 5V level shifted.",
          "voltage": "3.3V"
        }
      ]
    }
  },
  "profile": {
    "id": "adafruit/adxl345-1231-qt",
    "name": "Adafruit ADXL345 STEMMA QT 1231",
    "manufacturer": "Adafruit",
    "revision": "STEMMA QT 6+4-PTH layout · 3.3V profile",
    "mcu": "ADXL345 STEMMA QT peripheral; no user-programmable MCU",
    "logicVoltage": "SCL/SDA HIGH follows wired VIN; direct sensor terminals retain 3.3V limits",
    "inputVoltage": "VIN 3–5V input; 3Vo is the separate regulated 3.3V output",
    "memory": "Peripheral configuration only; no user MCU memory",
    "usb": "I2C 0x53 /SPI sharedterminals; no USB",
    "gpioMaxCurrent": "No host GPIO load budget or total supply-current estimate asserted",
    "strappingPins": [],
    "notes": [
      "The attached power profile adds a documented regulator path and selected chip-current contribution; full assembly/bus demand remains incomplete. It does not synthesize sensor data or execute register commands.",
      "Exact product 1231 STEMMA QT revision: bottom JP1 has six pads; top JP2 has four pads including an extra GND. Both rows are shown left-to-right from the component side.",
      "VIN supports 3–5V and sets the host-side SCL/SDA pull-ups. The declared signal domain resolves wired VIN and checks connected host voltage limits; at 5V VIN, use a compatible host or external level translation. SDO, CS and interrupt terminals retain their separate 3.3V sensor-domain limits.",
      "Three-axis accelerometer only; no gyroscope or magnetometer. Range selection, event setup, calibration and drivers remain host responsibilities.",
      "The passive model joins only the two physical ground pads. No acceleration, motion, SPI/I2C transactions or interrupt events are generated.",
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
        "maxVoltage": "5V"
      },
      {
        "keys": [
          "3VO"
        ],
        "tags": [
          {
            "label": "3Vo OUT",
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
      },
      {
        "keys": [
          "SCL"
        ],
        "tags": [
          {
            "label": "SCL / SCK",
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
            "label": "SDA / SDI",
            "category": "i2c"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "INT1"
        ],
        "tags": [
          {
            "label": "INT1 OUT",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "GND_JP2_1"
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
          "INT2"
        ],
        "tags": [
          {
            "label": "INT2 OUT",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "SDO"
        ],
        "tags": [
          {
            "label": "SDO / ADR",
            "category": "spi"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "CS"
        ],
        "tags": [
          {
            "label": "CS",
            "category": "spi"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      }
    ]
  }
};
