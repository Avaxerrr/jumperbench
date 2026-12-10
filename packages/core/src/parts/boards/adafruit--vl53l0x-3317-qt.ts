import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";

// Primary electrical/pin reference: https://learn.adafruit.com/adafruit-vl53l0x-micro-lidar-distance-sensor-breakout/pinouts
// Selected physical layout and schematic: https://github.com/adafruit/Adafruit-VL53L0X-ToF-Distance-Sensor-PCB/blob/1ef873512150740edc9798f90028facfa35fd81f/Adafruit%20VL530X%20STEMMA%20QT.brd
export const board: BoardDatabaseEntry = {
  "id": "adafruit/vl53l0x-3317-qt",
  "manufacturer": "Adafruit",
  "model": "VL53L0X STEMMA QT",
  "revision": "STEMMA QT six-PTH layout · 3.3V VIN profile",
  "sku": "3317",
  "datasheetUrl": "https://learn.adafruit.com/adafruit-vl53l0x-micro-lidar-distance-sensor-breakout/pinouts",
  "silkscreenModel": "VL53L0X STEMMA QT",
  "electrical": {
    "defaultI2cAddress": "0x29",
    "i2cAddrHint": "Software-selectable address; after reset starts at 0x29. Use separate SHDN controls to initialize several sensors one at a time."
  },
  "definition": {
    "terminals": {
      "fixed": true
    },
    "controller": false,
    "firmwareExport": false
  },
  "spec": {
    powerProfile: peripheralCurrentProfile({
  "label": "VL53L0X QT · sensor contribution and unknown overhead",
  "source": "https://www.st.com/resource/en/datasheet/vl53l0x.pdf",
  "conditions": "ST DS11555 Rev6 Table10 characterizes the sensor at2.8V/23°C: active average19mA with33ms timing budget and pulses reaching40mA; hardware standby5µA typical/7µA max. The exact carrier schematic uses LP5907-2.8, not a3.3V LDO. Under linear regulation sensor current is an indicative VIN contribution; regulator/indicator/bus overhead remains unknown. No ranging or register execution.",
  "port": {
    "id": "supply",
    "pinId": "VIN",
    "returnPinId": "GND",
    "nominalVoltageV": 3.3,
    "minVoltageV": 3,
    "maxVoltageV": 5
  },
  "modes": [
    {
      "id": "ranging-average",
      "label": "Ranging · sensor average19mA / pulse40mA",
      "typicalMa": 19,
      "peakMa": 40
    },
    {
      "id": "hardware-standby",
      "label": "Hardware standby · sensor contribution",
      "typicalMa": 0.005,
      "peakMa": 0.007
    }
  ],
  "auxiliary": [
    {
      "id": "assembly-overhead",
      "pinId": "VIN",
      "returnPinId": "GND",
      "nominalVoltageV": 3.3,
      "minVoltageV": 3,
      "maxVoltageV": 5,
      "reason": "LP5907 quiescent current, indicator LED, level-shifter and bus pull-up loading are not characterized for this exact populated assembly. The internal2.8V node is not an exposed contact and no fictitious header pin is added."
    }
  ]
}),
    // Appearance: https://www.adafruit.com/product/3317 (product photograph; coarse PCB hue, not a calibrated color).
    color: "#202329",
    "name": "Adafruit VL53L0X STEMMA QT #3317",
    "subtitle": "Time-of-flight distance · I2C 0x29 · 2.8V IRQ",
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
          "note": "Supply input. Selected 3.3V baseline; real VIN supports 3–5V and the bus level follows VIN.",
          "voltage": "3.3V"
        },
        {
          "id": "GND",
          "label": "GND",
          "role": "gnd",
          "row": "JP2.2",
          "note": "Common ground."
        },
        {
          "id": "SCL",
          "label": "SCL",
          "role": "i2c_scl",
          "row": "JP2.3",
          "note": "Host-side I2C clock, level shifted with 10kohm pull-up to VIN.",
          "voltage": "3.3V"
        },
        {
          "id": "SDA",
          "label": "SDA",
          "role": "i2c_sda",
          "row": "JP2.4",
          "note": "Host-side I2C data, level shifted with 10kohm pull-up to VIN.",
          "voltage": "3.3V"
        },
        {
          "id": "GPIO",
          "label": "GPIO1 OUT",
          "role": "other",
          "row": "JP2.5",
          "note": "Sensor interrupt/data-ready OUTPUT, unshifted 2.8V with 10kohm pull-up to 2.8V. Verify host input threshold; do not drive it from 3.3V/5V.",
          "voltage": "2.8V",
          "aliases": [
            "GPIO1",
            "INT"
          ]
        },
        {
          "id": "SHDN",
          "label": "SHDN",
          "role": "other",
          "row": "JP2.6",
          "note": "Active-low shutdown input with default pull-up. Diode isolation permits 3–5V host logic; selected 3.3V profile.",
          "voltage": "3.3V",
          "aliases": [
            "XSHUT"
          ]
        }
      ]
    }
  },
  "profile": {
    "id": "adafruit/vl53l0x-3317-qt",
    "name": "Adafruit VL53L0X STEMMA QT 3317",
    "manufacturer": "Adafruit",
    "revision": "STEMMA QT six-PTH layout · 3.3V VIN profile",
    "mcu": "VL53L0X STEMMA QT peripheral; no user-programmable MCU",
    "logicVoltage": "Selected3.3V logic profile; inspect direct and shifted terminals",
    "inputVoltage": "Selected3.3V supply baseline; actual breakout voltage range is documented in notes",
    "memory": "Peripheral configuration only; no user MCU memory",
    "usb": "I2C 0x29; no USB",
    "gpioMaxCurrent": "No host GPIO load budget or total supply-current estimate asserted",
    "strappingPins": [],
    "notes": [
      "Exact product 3317 STEMMA QT PCB has six PTH positions. The older non-QT board has an extra 2v8 regulator-output header; that terminal is absent from this variant.",
      "GPIO1 is an unshifted 2.8V sensor output. SCL/SDA use VIN-referenced level shifting; choose VIN and host logic together. This profile selects 3.3V VIN and does not dynamically reconfigure voltage domains.",
      "The address returns to 0x29 after reset. Address changes require host software and an independent shutdown signal for each sensor.",
      "QT sockets parallel the exposed supply and bus. Generic artwork is a wiring overview; no distance, optical response, interrupt waveform or I2C transaction is simulated.",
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
          "GPIO"
        ],
        "tags": [
          {
            "label": "GPIO1 OUT",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "2.8V"
      },
      {
        "keys": [
          "SHDN"
        ],
        "tags": [
          {
            "label": "SHDN",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      }
    ]
  }
};
