import { ap2112Peripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";

// Primary pinout and electrical reference: https://learn.adafruit.com/adafruit-veml7700/pinouts
// Physical PTH pad order / stock nets: https://github.com/adafruit/Adafruit-VEML7700-PCB/blob/ab489f03c957f681ed0161fc6d2b786956556e23/Adafruit%20VEML7700%20STEMMA%20QT.brd
export const board: BoardDatabaseEntry = {
  "id": "adafruit/veml7700-4162-qt",
  "manufacturer": "Adafruit",
  "model": "VEML7700 STEMMA QT",
  "revision": "Standard flat STEMMA QT PCB · 3.3V profile",
  "sku": "4162",
  "datasheetUrl": "https://learn.adafruit.com/adafruit-veml7700/pinouts",
  "silkscreenModel": "VEML7700 STEMMA QT",
  "electrical": {
    "defaultI2cAddress": "0x10",
    "i2cAddrHint": "Fixed 7-bit address 0x10; use a bus multiplexer for identical-address peripherals."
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
  "label": "Adafruit VEML7700 STEMMA QT #4162 · LDO + sensor contribution",
  "source": "https://raw.githubusercontent.com/adafruit/Adafruit-VEML7700-PCB/ab489f03c957f681ed0161fc6d2b786956556e23/Adafruit%20VEML7700%20STEMMA%20QT.sch",
  "chipSource": "https://www.vishay.com/docs/84286/veml7700.pdf",
  "conditions": "Exactschematic AP2112K-3.3 feedsVEML7700. Vishay84286Rev1.8 at3.3V25°C:45µA standard100ms,8µA PSM00/600ms,2µA PSM11/4100ms,shutdown0.5µA. Typical-only scenarios; equalpeak is not measured/guaranteedpeak.",
  "outputPinId": "3VO",
  signalDomains:[{supplyPinId:'VIN',returnPinId:'GND',pinIds:['SCL','SDA']}],
  "chipMinVoltageV": 2.5,
  "modes": [
    {
      "id": "standard-100ms-typical",
      "label": "standard 100ms typical",
      "typicalMa": 0.045,
      "peakMa": 0.045
    },
    {
      "id": "psm-600ms-typical",
      "label": "psm 600ms typical",
      "typicalMa": 0.008,
      "peakMa": 0.008
    },
    {
      "id": "psm-4100ms-typical",
      "label": "psm 4100ms typical",
      "typicalMa": 0.002,
      "peakMa": 0.002
    },
    {
      "id": "shutdown-typical",
      "label": "shutdown typical",
      "typicalMa": 0.0005,
      "peakMa": 0.0005
    }
  ]
}),
    // Appearance: https://www.adafruit.com/product/4162 (product photograph; coarse PCB hue, not a calibrated color).
    color: "#202329",
    "name": "Adafruit VEML7700 STEMMA QT #4162",
    "subtitle": "Ambient light · I2C 0x10 · standard flat QT",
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
          "note": "4.7 kohm onboard pull-up to VIN on the host side of the level shifter.",
          "voltage": "3.3V"
        },
        {
          "id": "SDA",
          "label": "SDA",
          "role": "i2c_sda",
          "row": "JP2.5",
          "note": "4.7 kohm onboard pull-up to VIN on the host side of the level shifter.",
          "voltage": "3.3V"
        }
      ]
    }
  },
  "profile": {
    "id": "adafruit/veml7700-4162-qt",
    "name": "Adafruit VEML7700 STEMMA QT 4162",
    "manufacturer": "Adafruit",
    "revision": "Standard flat STEMMA QT PCB · 3.3V profile",
    "mcu": "VEML7700 STEMMA QT peripheral sensor; no programmable controller",
    "logicVoltage": "SCL/SDA HIGH follows the actual wired VIN supply",
    "inputVoltage": "VIN 3–5V input; 3Vo is the separate regulated 3.3V output",
    "memory": "Sensor configuration only; not user MCU memory",
    "usb": "I2C 0x10; no USB",
    "gpioMaxCurrent": "No GPIO load budget or total board-current estimate asserted",
    "strappingPins": [],
    "notes": [
      "The attached power profile adds a documented regulator path and selected chip-current contribution; full assembly/bus demand remains incomplete. It does not synthesize sensor data or execute register commands.",
      "Exact standard flat product 4162 STEMMA QT PCB, not the right-angle VEML7700 breakout or the older non-QT layout. Fixed 7-bit I2C address 0x10.",
      "The five PTH positions expose one supply and bus; the two QT sockets are reference-only parallel connectors. Gain/integration settings and ambient-light conversion are host responsibilities; no lux readings or I2C transactions are simulated.",
      "JP2 PTH order follows the vendor PCB component-side view, left to right: VIN, 3Vo OUT, GND, SCL, SDA. Generic artwork arranges these on one edge as a wiring overview; QT sockets and mounting holes are not separate connectable terminals.",
      "VIN accepts 3–5V independently of the conservative 3.3V signal-pin limits. On the actual board, host-side clock/data pull-ups (4.7 kohm) track VIN. Supplying VIN at 5V can expose a 3.3V-only host to 5V; choose supply and level translation together.",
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
