import { ap2112Peripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";

// Primary pinout and electrical reference: https://learn.adafruit.com/adafruit-bme680-humidity-temperature-barometic-pressure-voc-gas/pinouts
// Physical PTH pad order / stock nets: https://github.com/adafruit/Adafruit-BME680-PCB/blob/2d1e857d88c157422347d2568fdfcd76155c1997/Adafruit%20BME680.brd
// Stock SDO is connected directly to the 3.3V sensor, not through the input shifters.
export const board: BoardDatabaseEntry = {
  "id": "adafruit/bme680-3660-qt",
  "manufacturer": "Adafruit",
  "model": "BME680 STEMMA QT",
  "revision": "STEMMA QT PCB · stock address jumper open · 3.3V profile",
  "sku": "3660",
  "datasheetUrl": "https://learn.adafruit.com/adafruit-bme680-humidity-temperature-barometic-pressure-voc-gas/pinouts",
  "silkscreenModel": "BME680 STEMMA QT",
  "electrical": {
    "defaultI2cAddress": "0x77",
    "altI2cAddress": "0x76",
    "i2cAddrHint": "Stock SDO/address jumper open: 0x77. Ground SDO / close address jumper: 0x76. CS high for I2C."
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
  "label": "Adafruit BME680 STEMMA QT #3660 · LDO + sensor contribution",
  "source": "https://raw.githubusercontent.com/adafruit/Adafruit-BME680-PCB/2d1e857d88c157422347d2568fdfcd76155c1997/Adafruit%20BME680.sch",
  "chipSource": "https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme680-ds001.pdf",
  "conditions": "AP2112K-3.3 exactboardpath. BME680DS001rev1.9 chipTable1:sleep0.15/1µA,humiditymeasurement340/450µA,pressuremeasurement714/849µA atstatedtemperatureconditions. Selectedsinglephase scenarios; gasheater disabled andno combined gascycle asserted.",
  "outputPinId": "3VO",
  signalDomains:[{supplyPinId:'VIN',returnPinId:'GND',pinIds:['SCK','SDI']}],
  "chipMinVoltageV": 1.71,
  "modes": [
    {
      "id": "humidity-phase-heater-off",
      "label": "humidity phase heater off",
      "typicalMa": 0.34,
      "peakMa": 0.45
    },
    {
      "id": "pressure-phase-heater-off",
      "label": "pressure phase heater off",
      "typicalMa": 0.714,
      "peakMa": 0.849
    },
    {
      "id": "sleep-heater-off",
      "label": "sleep heater off",
      "typicalMa": 0.00015,
      "peakMa": 0.001
    }
  ]
}),
    // Appearance: https://www.adafruit.com/product/3660 (product photograph; coarse PCB hue, not a calibrated color).
    color: "#202329",
    "name": "Adafruit BME680 STEMMA QT #3660",
    "subtitle": "Humidity + pressure + gas · I2C/SPI · QT version",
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
          "note": "Supply INPUT, documented 3–5V board range. See the logic-voltage notes before connecting a host; 3Vo remains a 3.3V output.",
          "voltage": "3V-5V"
        },
        {
          "id": "3VO",
          "label": "3Vo OUT",
          "role": "other",
          "row": "JP1.2",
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
          "row": "JP1.3",
          "note": "Common ground."
        },
        {
          "id": "SCK",
          "label": "SCK / SCL",
          "role": "i2c_scl",
          "row": "JP1.4",
          "note": "Shared I2C clock / SPI clock. Selected 3.3V logic baseline.",
          "voltage": "3.3V",
          "aliases": [
            "SCL",
            "CLK"
          ]
        },
        {
          "id": "SDO",
          "label": "SDO / ADR",
          "role": "spi_miso",
          "row": "JP1.5",
          "note": "Direct 3.3V sensor SPI output / I2C address selector, with 10 kohm pull-up. Do not drive with 5V. Ground selects 0x76; open/default selects 0x77.",
          "voltage": "3.3V",
          "aliases": [
            "MISO",
            "ADR"
          ]
        },
        {
          "id": "SDI",
          "label": "SDI / SDA",
          "role": "i2c_sda",
          "row": "JP1.6",
          "note": "Shared I2C data / SPI MOSI input. Selected 3.3V logic baseline.",
          "voltage": "3.3V",
          "aliases": [
            "SDA",
            "MOSI"
          ]
        },
        {
          "id": "CS",
          "label": "CS",
          "role": "spi_cs",
          "row": "JP1.7",
          "note": "Active-low SPI select; onboard 10 kohm pull-up keeps I2C enabled by default. Leave high/open for I2C.",
          "voltage": "3.3V"
        }
      ]
    }
  },
  "profile": {
    "id": "adafruit/bme680-3660-qt",
    "name": "Adafruit BME680 STEMMA QT 3660",
    "manufacturer": "Adafruit",
    "revision": "STEMMA QT PCB · stock address jumper open · 3.3V profile",
    "mcu": "BME680 STEMMA QT peripheral sensor; no programmable controller",
    "logicVoltage": "Host SCK/SDI HIGH follows wired VIN; SDO remains in the 3.3V sensor domain",
    "inputVoltage": "VIN 3–5V input; 3Vo is the separate regulated 3.3V output",
    "memory": "Sensor configuration only; not user MCU memory",
    "usb": "I2C 0x77 or SPI using shared terminals; no USB",
    "gpioMaxCurrent": "No GPIO load budget or total board-current estimate asserted",
    "strappingPins": [],
    "notes": [
      "The attached power profile adds a documented regulator path and selected chip-current contribution; full assembly/bus demand remains incomplete. It does not synthesize sensor data or execute register commands.",
      "Product 3660 STEMMA QT PCB, not the original board layout. Temperature, humidity, pressure and gas resistance are available from real hardware; gas resistance is not a direct CO2 measurement.",
      "Stock SDO pull-up selects I2C 0x77; grounding SDO or closing the address jumper selects 0x76. CS must stay high for I2C. SDO is a direct 3.3V sensor output/address pin, without 5V input level shifting.",
      "Gas heater setup, environmental conversions and any air-quality algorithm require host software. No sensor readings, heater power, air-quality index or digital protocol is simulated.",
      "JP1 PTH order follows the vendor PCB component-side view, left to right: VIN, 3Vo OUT, GND, SCK / SCL, SDO / ADR, SDI / SDA, CS. Generic artwork arranges these on one edge as a wiring overview; QT sockets and mounting holes are not separate connectable terminals.",
      "VIN accepts 3–5V independently of the conservative 3.3V signal-pin limits. On the actual board, host-side clock/data pull-ups (10 kohm) track VIN. Supplying VIN at 5V can expose a 3.3V-only host to 5V; choose supply and level translation together.",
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
          "SCK"
        ],
        "tags": [
          {
            "label": "SCK / SCL",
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
            "label": "SDO / ADR",
            "category": "spi"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "SDI"
        ],
        "tags": [
          {
            "label": "SDI / SDA",
            "category": "i2c"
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
