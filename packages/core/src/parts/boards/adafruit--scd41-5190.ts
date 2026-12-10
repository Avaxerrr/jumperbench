import { ap2112Peripheral } from "./peripheralPowerProfiles.js";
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
    powerProfile: ap2112Peripheral({
  "label": "SCD41 QT · direct sensor VIN and separate bus LDO",
  "source": "https://raw.githubusercontent.com/adafruit/Adafruit-SCD-4x-PCB/c83995482b4c830a835caef158e6196a507025b3/Adafruit%20SCD-41.sch",
  "chipSource": "https://sensirion.com/media/documents/E0F04247/631EF271/CD_DS_SCD40_SCD41_Datasheet_D1.pdf",
  "outputPinId": "3VO",
  "chipMinVoltageV": 2.4,
  "chipMaxVoltageV": 5.5,
  "chipOnInput": true,
  "conditions": "Stock board jumpers feed SCD41 directly from VIN; AP2112K-3.3 supplies3VO/bus circuitry and does not regulate the sensor main supply. SCD4x Table4 at3.3V: periodic15mA average, low-power periodic3.2mA and single shot every5minutes0.45mA average; maximum pulse205mA. At5V the same three averages are11mA,2.8mA,0.36mA with137mA maximum pulse. Sensor operating limits are2.4–5.5V; current scenarios use an explicitly assumed ±0.1V applicability window around each published voltage, not a manufacturer current guarantee across that window. Select the matching3.3V or5V mode manually; changing VIN does not execute firmware or interpolate current. Assembly overhead stays unknown; pulse timing and automatic mode transitions require hardware or a characterized waveform.",
  "modes": [
    {
      "id": "periodic-5s-average",
      "label": "3.3V periodic5s · sensor average / pulse",
      "nominalVoltageV": 3.3, "minVoltageV": 3.2, "maxVoltageV": 3.4,
      "typicalMa": 15,
      "peakMa": 205
    },
    {
      "id": "lowpower-periodic-30s-average",
      "label": "3.3V low-power30s · sensor average / pulse",
      "nominalVoltageV": 3.3, "minVoltageV": 3.2, "maxVoltageV": 3.4,
      "typicalMa": 3.2,
      "peakMa": 205
    },
    {
      "id": "single-shot-5min-average",
      "label": "3.3V single-shot5min · sensor average / pulse",
      "nominalVoltageV": 3.3, "minVoltageV": 3.2, "maxVoltageV": 3.4,
      "typicalMa": 0.45,
      "peakMa": 205
    },
    {
      "id": "periodic-5s-average-5v",
      "label": "5V periodic5s · sensor average / pulse",
      "nominalVoltageV": 5, "minVoltageV": 4.9, "maxVoltageV": 5.1,
      "typicalMa": 11, "peakMa": 137
    },
    {
      "id": "lowpower-periodic-30s-average-5v",
      "label": "5V low-power30s · sensor average / pulse",
      "nominalVoltageV": 5, "minVoltageV": 4.9, "maxVoltageV": 5.1,
      "typicalMa": 2.8, "peakMa": 137
    },
    {
      "id": "single-shot-5min-average-5v",
      "label": "5V single-shot5min · sensor average / pulse",
      "nominalVoltageV": 5, "minVoltageV": 4.9, "maxVoltageV": 5.1,
      "typicalMa": 0.36, "peakMa": 137
    }
  ]
}),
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
          "note": "Supply INPUT, documented 3–5V board range. See the logic-voltage notes before connecting a host; 3Vo remains a 3.3V output.",
          "voltage": "3V-5V"
        },
        {
          "id": "3VO",
          "label": "3Vo OUT",
          "role": "other",
          "row": "JP2.2",
          "note": "Onboard 3.3V regulator OUTPUT, not a second supply input. Do not backfeed or parallel with an external rail. The declared LDO path is a configured DC approximation; verify actual regulation and external loading.",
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
    "inputVoltage": "VIN 3–5V input; 3Vo is the separate regulated 3.3V output",
    "memory": "Sensor configuration only; not user MCU memory",
    "usb": "I2C 0x62; no USB",
    "gpioMaxCurrent": "No GPIO load budget or total board-current estimate asserted",
    "strappingPins": [],
    "notes": [
      "The attached power profile adds a documented regulator path and selected chip-current contribution; full assembly/bus demand remains incomplete. It does not synthesize sensor data or execute register commands.",
      "Exact SCD41 product 5190; fixed I2C 0x62. Stock jumpers feed the sensor from VIN and set the exposed I2C pull-ups to 3.3V. VIN may be 3–5V even with a 3.3V host while these stock jumpers are retained; changing the I2C jumper to VIN changes the host logic domain and is not modeled automatically.",
      "Use a quiet supply with capacity for approximately 200mA peaks, per the breakout guide; no constant draw or measured board current is asserted.",
      "Rev A jumper labels are reversed on the silkscreen. Check the schematic before reworking logic or sensor-power jumpers. Calibration, warm-up, CO2 readings and I2C exchanges are not simulated.",
      "JP2 PTH order follows the vendor PCB component-side view, left to right: VIN, 3Vo OUT, GND, SCL, SDA. Generic artwork arranges these on one edge as a wiring overview; QT sockets and mounting holes are not separate connectable terminals.",
      "3Vo is a regulator output, not VIN. It is labeled output-only and uses the declared LDO approximation rather than an ideal guaranteed3.3V source. No current budget is invented; verify the complete breakout and operating mode before power design.",
      "Reference only for sensor/protocol behavior: fixed terminals, no controller firmware export, hardware adapter or fabricated sensor readings."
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
