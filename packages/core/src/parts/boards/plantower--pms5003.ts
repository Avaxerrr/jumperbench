import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";

// Primary electrical/pin reference: https://cdn-shop.adafruit.com/product-files/3686/plantower-pms5003-manual_v2-3.pdf
export const board: BoardDatabaseEntry = {
  "id": "plantower/pms5003-v2-3",
  "manufacturer": "Plantower",
  "model": "PMS5003",
  "revision": "8-position module connector · manufacturer manual V2.3 (2016-06-01)",
  "sku": "PMS5003",
  "datasheetUrl": "https://cdn-shop.adafruit.com/product-files/3686/plantower-pms5003-manual_v2-3.pdf",
  "silkscreenModel": "PMS5003",
  "definition": {
    "terminals": {
      "fixed": true
    },
    "controller": false,
    "firmwareExport": false
  },
  "spec": {
    powerProfile: peripheralCurrentProfile({
  "label": "Plantower PMS5003 · selected supply scenario",
  "source": "https://cdn-shop.adafruit.com/product-files/3686/plantower-pms5003-manual_v2-3.pdf",
  "conditions": "ManualV2.3 Technical Index: active≤100mA, standby≤200µA at4.5–5.5V. Both modes use conservative ceiling scenarios because typical currents are unspecified. SET/UART do not automatically switch the model. Fan startup and laser pulses need hardware captures.",
  "port": {
    "id": "supply",
    "pinId": "VCC",
    "returnPinId": "GND",
    "nominalVoltageV": 5,
    "minVoltageV": 4.5,
    "maxVoltageV": 5.5
  },
  "modes": [
    {
      "id": "active-upper-bound",
      "label": "Active · 100mA ceiling scenario",
      "typicalMa": 100,
      "peakMa": 100
    },
    {
      "id": "sleep-upper-bound",
      "label": "Sleep · 200µA ceiling scenario",
      "typicalMa": 0.2,
      "peakMa": 0.2
    }
  ]
}),
        // Neutral assembly/interface terminal overview; not a carrier PCB or physical footprint.
    "name": "Plantower PMS5003",
    "subtitle": "Particulate matter · 5V power /3.3V UART",
    "kind": "sensor",
    visual: "package-reference",
    "voltage": "5V",
    "pins": {
      "bottom": [
        {
          "id": "VCC",
          "label": "VCC 5V",
          "role": "power_5v",
          "row": "CN.1",
          "note": "5V power INPUT (4.5–5.5V). Do not power this fan/laser module from 3.3V logic rail.",
          "voltage": "5V"
        },
        {
          "id": "GND",
          "label": "GND",
          "role": "gnd",
          "row": "CN.2",
          "note": "Supply and logic return."
        },
        {
          "id": "SET",
          "label": "SET",
          "role": "other",
          "row": "CN.3",
          "note": "3.3V control INPUT: high/open normal operation, LOW sleep. Not 5V tolerant.",
          "voltage": "3.3V"
        },
        {
          "id": "RXD",
          "label": "RX",
          "role": "uart_rx",
          "row": "CN.4",
          "note": "Receiver UART INPUT at 3.3V logic; connect to host TX through level translation if needed.",
          "voltage": "3.3V",
          "aliases": [
            "RX"
          ]
        },
        {
          "id": "TXD",
          "label": "TX",
          "role": "uart_tx",
          "row": "CN.5",
          "note": "Receiver UART OUTPUT at 3.3V logic; connect to host RX. Default 9600 baud 8N1.",
          "voltage": "3.3V",
          "aliases": [
            "TX"
          ]
        },
        {
          "id": "RESET",
          "label": "RESET",
          "role": "other",
          "row": "CN.6",
          "note": "Active LOW reset INPUT,3.3V logic. Leave high/open for normal operation.",
          "voltage": "3.3V",
          "aliases": [
            "RST"
          ]
        },
        {
          "id": "NC_7",
          "label": "NC",
          "role": "other",
          "row": "CN.7",
          "note": "Manufacturer NC: leave unconnected.",
          "unused": true
        },
        {
          "id": "NC_8",
          "label": "NC",
          "role": "other",
          "row": "CN.8",
          "note": "Manufacturer NC: leave unconnected.",
          "unused": true
        }
      ]
    }
  },
  "profile": {
    "id": "plantower/pms5003-v2-3",
    "name": "Plantower PMS5003 module",
    "manufacturer": "Plantower",
    "revision": "8-position module connector · manufacturer manual V2.3 (2016-06-01)",
    "mcu": "PMS5003 peripheral; no user-programmable MCU",
    "logicVoltage": "Separate digital 3.3V and analog/power domains; inspect individual terminals",
    "inputVoltage": "5V nominal, manufacturer supply range 4.5–5.5V; UART/control signals 3.3V",
    "memory": "Peripheral configuration only; no user MCU memory",
    "usb": "UART 9600 baud 8N1; default active output mode, no I2C",
    "gpioMaxCurrent": "No host GPIO load budget or total supply-current estimate asserted",
    "strappingPins": [],
    "notes": [
      "Exact PMS5003 module, distinct from PMS5003ST/PMS7003 and carrier boards. The eight-position connector is shown logically as pins 1-8. Verify physical pin 1 and cable orientation in manufacturer Figure 2; the generic artwork is not a mating-connector drawing.",
      "Power is 5V; SET/RX/TX/RESET use 3.3V logic. Do not connect 5V UART signals directly. Manufacturer bounds are 100mA active current and 200uA standby current; no constant-load model is asserted.",
      "RX connects to host TX; TX connects to host RX. Defaults are 9600 baud, 8N1 and automatic active 32-byte frames. Host commands and serial framing are not emulated.",
      "Leave both NC positions unconnected. Fan startup, airflow, warm-up, particulate calibration, concentrations and serial frames are not simulated. No hardware adapter or controller firmware export is included.",
      "Generic schematic artwork with fixed connector identities. No firmware execution, physical hardware adapter or fabricated sensor reading is included."
    ],
    "pins": [
      {
        "keys": [
          "VCC"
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
          "SET"
        ],
        "tags": [
          {
            "label": "SET",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "RXD"
        ],
        "tags": [
          {
            "label": "RX",
            "category": "uart"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "TXD"
        ],
        "tags": [
          {
            "label": "TX",
            "category": "uart"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "RESET"
        ],
        "tags": [
          {
            "label": "RESET",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "NC_7"
        ],
        "tags": [
          {
            "label": "NC",
            "category": "system"
          }
        ],
        "gpioOutput": false
      },
      {
        "keys": [
          "NC_8"
        ],
        "tags": [
          {
            "label": "NC",
            "category": "system"
          }
        ],
        "gpioOutput": false
      }
    ]
  }
};
