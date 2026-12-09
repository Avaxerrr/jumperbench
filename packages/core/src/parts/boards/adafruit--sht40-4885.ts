import type { BoardDatabaseEntry } from "../../database/types.js";

// Primary pinout and electrical reference: https://learn.adafruit.com/adafruit-sht40-temperature-humidity-sensor/pinouts
// Physical PTH pad order / stock nets: https://github.com/adafruit/Adafruit-SHT40-PCB/blob/40fe2b3aca1aaa3b2185d3d138e77d5b043a56e1/Adafruit%20SHT40.brd
export const board: BoardDatabaseEntry = {
  "id": "adafruit/sht40-4885",
  "manufacturer": "Adafruit",
  "model": "SHT40 STEMMA QT",
  "revision": "SHT40 STEMMA QT · stock PCB · 3.3V profile",
  "sku": "4885",
  "datasheetUrl": "https://learn.adafruit.com/adafruit-sht40-temperature-humidity-sensor/pinouts",
  "silkscreenModel": "SHT40 STEMMA QT",
  "electrical": {
    "defaultI2cAddress": "0x44",
    "i2cAddrHint": "Fixed 7-bit address 0x44; use a bus multiplexer for identical-address peripherals."
  },
  "definition": {
    "terminals": {
      "fixed": true
    },
    "controller": false,
    "firmwareExport": false
  },
  "spec": {
    // Appearance: https://www.adafruit.com/product/4885 (product photograph; coarse PCB hue, not a calibrated color).
    color: "#202329",
    "name": "Adafruit SHT40 STEMMA QT #4885",
    "subtitle": "Temperature + humidity · I2C 0x44 · STEMMA QT",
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
          "note": "Supply INPUT, selected 3.3V baseline. Actual breakout supports 3–5V; read the bus-voltage notes before changing power.",
          "voltage": "3.3V"
        },
        {
          "id": "3VO",
          "label": "3Vo OUT",
          "role": "other",
          "row": "JP2.2",
          "note": "Onboard 3.3V regulator OUTPUT, not a second supply input. Do not backfeed or parallel with an external rail. No regulator source/current model.",
          "voltage": "3.3V",
          "aliases": [
            "3Vo",
            "3V",
            "3V3_OUT"
          ]
        },
        {
          "id": "GND",
          "label": "GND",
          "role": "gnd",
          "row": "JP2.3",
          "note": "Common ground."
        },
        {
          "id": "SCL",
          "label": "SCL",
          "role": "i2c_scl",
          "row": "JP2.4",
          "note": "10 kohm onboard pull-up to VIN on the host side of the level shifter.",
          "voltage": "3.3V"
        },
        {
          "id": "SDA",
          "label": "SDA",
          "role": "i2c_sda",
          "row": "JP2.5",
          "note": "10 kohm onboard pull-up to VIN on the host side of the level shifter.",
          "voltage": "3.3V"
        }
      ]
    }
  },
  "profile": {
    "id": "adafruit/sht40-4885",
    "name": "Adafruit SHT40 STEMMA QT 4885",
    "manufacturer": "Adafruit",
    "revision": "SHT40 STEMMA QT · stock PCB · 3.3V profile",
    "mcu": "SHT40 STEMMA QT peripheral sensor; no programmable controller",
    "logicVoltage": "Selected 3.3V wiring baseline; no dynamic voltage configuration",
    "inputVoltage": "Selected 3.3V VIN baseline; real breakout VIN supports 3–5V",
    "memory": "Sensor configuration only; not user MCU memory",
    "usb": "I2C 0x44; no USB",
    "gpioMaxCurrent": "No GPIO load budget or total board-current estimate asserted",
    "strappingPins": [],
    "notes": [
      "Exact SHT40 product 4885, not SHT41/SHT45 variants with different accuracy specifications. Fixed 7-bit I2C address 0x44.",
      "Two STEMMA QT sockets parallel the same bus and supply; this record exposes the five PTH positions once. No humidity/temperature readings or I2C transactions are simulated.",
      "JP2 PTH order follows the vendor PCB component-side view, left to right: VIN, 3Vo OUT, GND, SCL, SDA. Generic artwork arranges these on one edge as a wiring overview; QT sockets and mounting holes are not separate connectable terminals.",
      "This conservative profile supplies VIN at 3.3V. On the actual board, host-side clock/data pull-ups (10 kohm) track VIN. Supplying VIN at 5V can expose a 3.3V-only host to 5V; choose supply and level translation together.",
      "3Vo is a regulator output, not VIN. It is labeled output-only and does not create a simulated 3.3V source. No current budget is invented; verify the complete breakout and operating mode before power design.",
      "Wiring/reference profile only: fixed terminals, no controller firmware export, hardware adapter or fabricated sensor readings."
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
          "3VO"
        ],
        "tags": [
          {
            "label": "REGULATOR OUTPUT",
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
      }
    ]
  }
};
