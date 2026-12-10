import { ap2112Peripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";

// Primary electrical/pin reference: https://learn.adafruit.com/lsm6dsox-and-ism330dhc-6-dof-imu/pinouts
// Selected physical layout and schematic: https://github.com/adafruit/Adafruit-LSM6DSOX-PCB/blob/2f8372998857cde1470a07d5a6ed3c48e8dea019/Adafruit_LSM6DSOX.brd
const bonds = [["GND","GND_JP2_1"]] as const;
export const board: BoardDatabaseEntry = {
  "id": "adafruit/lsm6dsox-4438",
  "manufacturer": "Adafruit",
  "model": "LSM6DSOX STEMMA QT",
  "revision": "LSM6DSOX PCB · stock address 0x6A · 3.3V profile",
  "sku": "4438",
  "datasheetUrl": "https://learn.adafruit.com/lsm6dsox-and-ism330dhc-6-dof-imu/pinouts",
  "silkscreenModel": "LSM6DSOX STEMMA QT",
  "electrical": {
    "defaultI2cAddress": "0x6A",
    "altI2cAddress": "0x6B",
    "i2cAddrHint": "SDO/D0 low/default: 0x6A. Pull to 3.3V or bridge the address jumper for 0x6B; keep CS high for I2C."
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
  "label": "Adafruit LSM6DSOX STEMMA QT #4438 · LDO + sensor contribution",
  "source": "https://raw.githubusercontent.com/adafruit/Adafruit-LSM6DSOX-PCB/2f8372998857cde1470a07d5a6ed3c48e8dea019/Adafruit_LSM6DSOX.sch",
  "chipSource": "https://www.st.com/resource/en/datasheet/lsm6dsox.pdf",
  "conditions": "ExactAP2112K-3.3 boardpath feeds both chiprails. STLSM6DSOX datasheet high-performancecombo0.55mA typical. Indicative constantcurrent scenario; peak andexactboardoverhead uncharacterized. No auxiliarysensor excitation orFIFO/registerexecution.",
  "outputPinId": "3VO",
  signalDomains:[{supplyPinId:'VIN',returnPinId:'GND',pinIds:['SCL','SDA']}],
  "chipMinVoltageV": 1.71,
  "modes": [
    {
      "id": "combo-high-performance-typical",
      "label": "combo high performance typical",
      "typicalMa": 0.55,
      "peakMa": 0.55
    }
  ],
  "connections": bonds
}),
    // Appearance: https://www.adafruit.com/product/4438 (product photograph; coarse PCB hue, not a calibrated color).
    color: "#202329",
    "name": "Adafruit LSM6DSOX STEMMA QT #4438",
    "subtitle": "6-axis IMU · I2C/SPI · unshifted auxiliary port",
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
          "note": "Supply INPUT, documented 3–5V board range. Host-side SCL/SDA pull-ups follow VIN; use a compatible host or external level translation.",
          "voltage": "3V-5V"
        },
        {
          "id": "3VO",
          "label": "3Vo OUT",
          "role": "other",
          "row": "JP1.2",
          "note": "Onboard 3.3V regulator OUTPUT, not a second power input.",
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
          "note": "Common ground."
        },
        {
          "id": "SCL",
          "label": "SCL / SCK",
          "role": "i2c_scl",
          "row": "JP1.4",
          "note": "Shared I2C/ SPI clock; input level shifting present.",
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
          "note": "Shared I2C data / SPI input; level shifting present.",
          "voltage": "3.3V",
          "aliases": [
            "SDI",
            "MOSI"
          ]
        },
        {
          "id": "SDO",
          "label": "DO / D0",
          "role": "spi_miso",
          "row": "JP1.6",
          "note": "Direct 3.3V SPI output / I2C address bit; default low selects 0x6A.",
          "voltage": "3.3V",
          "aliases": [
            "DO",
            "D0",
            "MISO"
          ]
        },
        {
          "id": "CS",
          "label": "CS",
          "role": "spi_cs",
          "row": "JP1.7",
          "note": "Active-low SPI select with input level shifting; leave high/open for I2C.",
          "voltage": "3.3V"
        },
        {
          "id": "INT1",
          "label": "INT1 OUT",
          "role": "other",
          "row": "JP1.8",
          "note": "Direct 3.3V configurable interrupt output.",
          "voltage": "3.3V"
        },
        {
          "id": "INT2",
          "label": "INT2 OUT",
          "role": "other",
          "row": "JP1.9",
          "note": "Direct 3.3V configurable interrupt output.",
          "voltage": "3.3V"
        }
      ],
      "top": [
        {
          "id": "SCX",
          "label": "SCX",
          "role": "other",
          "row": "JP2.5",
          "note": "Direct 3.3V secondary-interface clock for advanced host/sensor-hub/OIS configurations, not a second ordinary host I2C port.",
          "voltage": "3.3V"
        },
        {
          "id": "SDX",
          "label": "SDX",
          "role": "other",
          "row": "JP2.4",
          "note": "Direct 3.3V secondary-interface data; function depends on IMU configuration.",
          "voltage": "3.3V"
        },
        {
          "id": "OCS_AUX",
          "label": "CS AUX",
          "role": "other",
          "row": "JP2.3",
          "note": "Direct 3.3V auxiliary SPI select; advanced OIS configuration, not main CS.",
          "voltage": "3.3V",
          "aliases": [
            "CS_AUX"
          ]
        },
        {
          "id": "SDO_AUX",
          "label": "DO AUX",
          "role": "other",
          "row": "JP2.2",
          "note": "Direct 3.3V auxiliary SPI data output, distinct from main SDO.",
          "voltage": "3.3V",
          "aliases": [
            "DO_AUX"
          ]
        },
        {
          "id": "GND_JP2_1",
          "label": "GND",
          "role": "gnd",
          "row": "JP2.1",
          "note": "Extra ground pad, common with JP1.3."
        }
      ]
    }
  },
  "profile": {
    "id": "adafruit/lsm6dsox-4438",
    "name": "Adafruit LSM6DSOX STEMMA QT 4438",
    "manufacturer": "Adafruit",
    "revision": "LSM6DSOX PCB · stock address 0x6A · 3.3V profile",
    "mcu": "LSM6DSOX STEMMA QT peripheral; no user-programmable MCU",
    "logicVoltage": "Main SCL/SDA HIGH follows wired VIN; direct outputs/auxiliary terminals retain 3.3V limits",
    "inputVoltage": "VIN 3–5V input; 3Vo is the separate regulated 3.3V output",
    "memory": "Peripheral configuration only; no user MCU memory",
    "usb": "I2C 0x6A /SPI sharedterminals; no USB",
    "gpioMaxCurrent": "No host GPIO load budget or total supply-current estimate asserted",
    "strappingPins": [],
    "notes": [
      "The attached power profile adds a documented regulator path and selected chip-current contribution; full assembly/bus demand remains incomplete. It does not synthesize sensor data or execute register commands.",
      "Exact LSM6DSOX product 4438, distinct from LSM6DSOW Rev B, which leaves two auxiliary positions unconnected. The selected LSM6DSOX PCB connects all five JP2 pads.",
      "Bottom JP1 is 1-9 left-to-right. Rotated top JP2 is 5-1 left-to-right: SCX, SDX, auxiliary CS, auxiliary DO, GND. Header placement follows the vendor PCB coordinates.",
      "VIN supports 3–5V. Host-side SCL/SDA pull-ups follow VIN; main SCL/SDA/CS inputs are shifted. The declared main clock/data signal domain resolves wired VIN and checks connected host voltage limits: at 5V VIN, use a compatible host or external level translation. Main SDO, interrupts and auxiliary terminals retain their separate 3.3V sensor-domain limits.",
      "Accelerometer plus gyroscope, without a magnetometer. Auxiliary/OIS modes, machine-learning core, fusion and readings need host software. The passive model joins only duplicate grounds.",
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
          "SDO"
        ],
        "tags": [
          {
            "label": "DO / D0",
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
          "SCX"
        ],
        "tags": [
          {
            "label": "SCX",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "SDX"
        ],
        "tags": [
          {
            "label": "SDX",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "OCS_AUX"
        ],
        "tags": [
          {
            "label": "CS AUX",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "SDO_AUX"
        ],
        "tags": [
          {
            "label": "DO AUX",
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
      }
    ]
  }
};
