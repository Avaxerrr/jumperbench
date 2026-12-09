import type { BoardDatabaseEntry } from "../../database/types.js";

// Primary pinout and electrical reference: https://learn.adafruit.com/adafruit-scd-40-and-scd-41/pinouts
// Physical PTH pad order / stock nets: https://github.com/adafruit/Adafruit-SCD-4x-PCB/blob/c83995482b4c830a835caef158e6196a507025b3/Adafruit%20SCD-41.brd
export const board: BoardDatabaseEntry = {
  "id": "adafruit/scd41-5190",
  "manufacturer": "Adafruit",
  "model": "SCD41 STEMMA QT",
  "revision": "SCD-41 PCB · stock power/logic jumpers · 3.3V profile",
  "sku": "5190",
  "datasheetUrl": "https://learn.adafruit.com/adafruit-scd-40-and-scd-41/pinouts",
  "silkscreenModel": "SCD41 STEMMA QT",
  "electrical": {
    "defaultI2cAddress": "0x62",
    "i2cAddrHint": "Fixed 7-bit address 0x62; use a bus multiplexer for identical-address peripherals."
  },
  "definition": {
    "terminals": {
      "fixed": true
    },
    "controller": false,
    "firmwareExport": false
  },
  "spec": {
    // Appearance: https://www.adafruit.com/product/5190 (product photograph; coarse PCB hue, not a calibrated color).
    color: "#202329",
    "name": "Adafruit SCD41 STEMMA QT #5190",
    "subtitle": "True CO2 + temperature + humidity · I2C 0x62",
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
          "note": "10 kohm onboard pull-up to 3.3V with stock logic jumper.",
          "voltage": "3.3V"
        },
        {
          "id": "SDA",
          "label": "SDA",
          "role": "i2c_sda",
          "row": "JP2.5",
          "note": "10 kohm onboard pull-up to 3.3V with stock logic jumper.",
          "voltage": "3.3V"
        }
      ]
    }
  },
  "profile": {
    "id": "adafruit/scd41-5190",
    "name": "Adafruit SCD41 STEMMA QT 5190",
    "manufacturer": "Adafruit",
    "revision": "SCD-41 PCB · stock power/logic jumpers · 3.3V profile",
    "mcu": "SCD41 STEMMA QT peripheral sensor; no programmable controller",
    "logicVoltage": "Selected 3.3V wiring baseline; no dynamic voltage configuration",
    "inputVoltage": "Selected 3.3V VIN baseline; real breakout VIN supports 3–5V",
    "memory": "Sensor configuration only; not user MCU memory",
    "usb": "I2C 0x62; no USB",
    "gpioMaxCurrent": "No GPIO load budget or total board-current estimate asserted",
    "strappingPins": [],
    "notes": [
      "Exact SCD41 product 5190; fixed I2C 0x62. Stock jumpers feed the sensor from VIN and set the exposed I2C pull-ups to 3.3V. Actual VIN may be 3–5V even with a 3.3V host; this record selects 3.3V for power planning.",
      "Use a quiet supply with capacity for approximately 200mA peaks, per the breakout guide; no constant draw or measured board current is asserted.",
      "Rev A jumper labels are reversed on the silkscreen. Check the schematic before reworking logic or sensor-power jumpers. Calibration, warm-up, CO2 readings and I2C exchanges are not simulated.",
      "JP2 PTH order follows the vendor PCB component-side view, left to right: VIN, 3Vo OUT, GND, SCL, SDA. Generic artwork arranges these on one edge as a wiring overview; QT sockets and mounting holes are not separate connectable terminals.",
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
