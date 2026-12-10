import { uncharacterizedPeripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";

// Primary electrical/pin reference: https://cdn.sparkfun.com/assets/f/5/5/b/c/SparkFun_HX711_Load_Cell.pdf
// Selected physical layout and schematic: https://github.com/sparkfun/HX711-Load-Cell-Amplifier/blob/V_1.1/hardware/SparkFun_HX711_Load_Cell.brd
// Common-mode range and clock protocol: https://cdn.sparkfun.com/assets/b/f/5/a/e/hx711F_EN.pdf
const bonds = [["GND","E_MINUS"],["GND","SHIELD"]] as const;
export const board: BoardDatabaseEntry = {
  "id": "sparkfun/hx711-sen-13879-v1-1",
  "manufacturer": "SparkFun Electronics",
  "model": "HX711 Load Cell Amplifier",
  "revision": "v1.1 · stock 10SPS jumper · 5V analog/3.3V digital profile",
  "sku": "SEN-13879",
  "datasheetUrl": "https://cdn.sparkfun.com/assets/f/5/5/b/c/SparkFun_HX711_Load_Cell.pdf",
  "silkscreenModel": "HX711 Load Cell Amplifier",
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
    powerProfile: uncharacterizedPeripheral({
  "label": "SparkFun Electronics HX711 Load Cell Amplifier · explicit incomplete supply scope",
  "source": "https://cdn.sparkfun.com/assets/f/5/5/b/c/SparkFun_HX711_Load_Cell.pdf",
  "conditions": "Digital VDD and analog VCC are separate. External bridge resistance and excitation dominate current; a combined HX711 figure does not establish the allocation between the two populated board rails.",
  "ports": [
    {
      "id": "VDD",
      "pinId": "VDD",
      "returnPinId": "E_MINUS",
      "nominalVoltageV": 3.3,
      "minVoltageV": 3.3,
      "maxVoltageV": 3.3,
      "reason": "Digital VDD and analog VCC are separate. External bridge resistance and excitation dominate current; a combined HX711 figure does not establish the allocation between the two populated board rails."
    },
    {
      "id": "VCC",
      "pinId": "VCC",
      "returnPinId": "E_MINUS",
      "nominalVoltageV": 5,
      "minVoltageV": 5.0,
      "maxVoltageV": 5.0,
      "reason": "Digital VDD and analog VCC are separate. External bridge resistance and excitation dominate current; a combined HX711 figure does not establish the allocation between the two populated board rails."
    }
  ],
  "connections": bonds
}),
        // Appearance: https://www.sparkfun.com/sparkfun-load-cell-amplifier-hx711.html (selected product photograph; coarse PCB hue only).
        color: "#B91C1C",
    "name": "SparkFun Electronics HX711 Load Cell Amplifier",
    "subtitle": "Load-cell ADC · separate5V VCC /3.3V VDD",
    "kind": "sensor",
    visual: "module-overview",
    "voltage": "5V",
    "pins": {
      "left": [
        {
          "id": "E_PLUS",
          "label": "E+ OUT",
          "role": "other",
          "row": "JP4.5",
          "note": "Bridge excitation OUTPUT from analog regulator, nominal~4.3V with VCC 5V; depends on headroom/load. Not a supply input and not simulated as a source.",
          "voltage": "4.3V",
          "aliases": [
            "E+",
            "RED"
          ]
        },
        {
          "id": "E_MINUS",
          "label": "E-",
          "role": "gnd",
          "row": "JP4.4",
          "note": "Bridge excitation return, tied to GND.",
          "aliases": [
            "E-",
            "BLACK"
          ]
        },
        {
          "id": "A_MINUS",
          "label": "A-",
          "role": "analog",
          "row": "JP4.3",
          "note": "Channel A negative differential INPUT via 100ohm filter. Common mode AGND+1.2..AVDD-1.3V; differential range depends on gain. Not a negative-voltage input.",
          "voltage": "1.2V-3V",
          "aliases": [
            "A-",
            "WHITE"
          ]
        },
        {
          "id": "A_PLUS",
          "label": "A+",
          "role": "analog",
          "row": "JP4.2",
          "note": "Channel A positive differential INPUT via 100ohm filter. At~4.3V AVDD, keep common mode~1.2..3.0V. Calibrate actual bridge and excitation.",
          "voltage": "1.2V-3V",
          "aliases": [
            "A+"
          ]
        },
        {
          "id": "SHIELD",
          "label": "SHIELD",
          "role": "gnd",
          "row": "JP4.1",
          "note": "Cable shield/common ground; not another analog signal."
        }
      ],
      "right": [
        {
          "id": "VDD",
          "label": "VDD LOGIC",
          "role": "power_vcc",
          "row": "J1.1",
          "note": "Digital supply INPUT, selected 3.3V. Must match host logic. Do not leave open or assume tied to VCC.",
          "voltage": "3.3V"
        },
        {
          "id": "VCC",
          "label": "VCC ANALOG",
          "role": "power_vcc",
          "row": "J1.2",
          "note": "Analog/regulator supply INPUT, selected 5V. Separate from VDD; stock schematic range 2.7–5.5V.",
          "voltage": "5V"
        },
        {
          "id": "DAT",
          "label": "DAT OUT",
          "role": "other",
          "row": "J1.3",
          "note": "HX711 serial data-ready/data OUTPUT referenced to VDD; connect to host input. Not UART TX or SPI MISO.",
          "voltage": "3.3V",
          "aliases": [
            "DOUT",
            "DT"
          ]
        },
        {
          "id": "SCK",
          "label": "SCK / PD",
          "role": "other",
          "row": "J1.4",
          "note": "Clock/power down INPUT referenced to VDD; high for >60us enters power down. Not a standard SPI clock.",
          "voltage": "3.3V",
          "aliases": [
            "PD_SCK",
            "CLK"
          ]
        },
        {
          "id": "GND",
          "label": "GND",
          "role": "gnd",
          "row": "J1.5",
          "note": "Common analog/digital ground."
        }
      ],
      "bottom": [
        {
          "id": "B_PLUS",
          "label": "B+",
          "role": "analog",
          "row": "JP2.1",
          "note": "Channel B positive differential INPUT; fixed gain 32, same common-mode constraint as channel A. Optional pair grouped by pad number in this overview.",
          "voltage": "1.2V-3V",
          "aliases": [
            "B+"
          ]
        },
        {
          "id": "B_MINUS",
          "label": "B-",
          "role": "analog",
          "row": "JP2.2",
          "note": "Channel B negative differential INPUT; not a negative-supply rail.",
          "voltage": "1.2V-3V",
          "aliases": [
            "B-"
          ]
        }
      ]
    }
  },
  "profile": {
    "id": "sparkfun/hx711-sen-13879-v1-1",
    "name": "SparkFun Electronics HX711 Load Cell Amplifier SEN-13879",
    "manufacturer": "SparkFun Electronics",
    "revision": "v1.1 · stock 10SPS jumper · 5V analog/3.3V digital profile",
    "mcu": "HX711 Load Cell Amplifier peripheral; no user-programmable MCU",
    "logicVoltage": "Separate digital 3.3V and analog/power domains; inspect individual terminals",
    "inputVoltage": "Selected VCC 5V analog supply and separate VDD 3.3V digital supply; both inputs required",
    "memory": "Peripheral configuration only; no user MCU memory",
    "usb": "HX711 clock/data interface; not SPI, I2C or UART",
    "gpioMaxCurrent": "No host GPIO load budget or total supply-current estimate asserted",
    "strappingPins": [],
    "notes": [
      "Exact SEN-13879 v1.1, distinct from generic four-pin HX711 boards and Qwiic Scale. Right J1, top-to-bottom: VDD, VCC, DAT, SCK, GND. Left JP4: E+, E-, A-, A+, SHIELD. Auxiliary channel B is grouped by pad number in this overview.",
      "This profile selects VCC=5V and VDD=3.3V, keeping analog excitation and digital logic separate. Other physical supply configurations require datasheet checks. Do not supply VDD with 5V when using a 3.3V-only host.",
      "The stock regulator targets about 4.3V from 1.25V*(20k+8.2k)/8.2k with adequate 5V input headroom. E+ is an output; E- is ground. No load cell, scale capacity, calibration or excitation-current budget is implied.",
      "Analog common mode must be AGND+1.2V to AVDD-1.3V. The PGA accepts millivolt differential signals. The 3V input ceiling is a conservative planning restriction for this 5V assembly; the app does not validate common mode or gain.",
      "The stock closed RATE jumper selects 10SPS; opening it selects 80SPS. The passive model joins grounds only. Excitation regulation, load-cell response, ADC conversions, clock timing and readings are not simulated.",
      "Generic schematic artwork with fixed connector identities. No firmware execution, physical hardware adapter or fabricated sensor reading is included."
    ],
    "pins": [
      {
        "keys": [
          "E_PLUS"
        ],
        "tags": [
          {
            "label": "E+ OUT",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "4.3V"
      },
      {
        "keys": [
          "E_MINUS"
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
          "A_MINUS"
        ],
        "tags": [
          {
            "label": "A-",
            "category": "adc"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3V"
      },
      {
        "keys": [
          "A_PLUS"
        ],
        "tags": [
          {
            "label": "A+",
            "category": "adc"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3V"
      },
      {
        "keys": [
          "SHIELD"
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
          "VDD"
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
          "DAT"
        ],
        "tags": [
          {
            "label": "DAT OUT",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      },
      {
        "keys": [
          "SCK"
        ],
        "tags": [
          {
            "label": "SCK / PD",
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
          "B_PLUS"
        ],
        "tags": [
          {
            "label": "B+",
            "category": "adc"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3V"
      },
      {
        "keys": [
          "B_MINUS"
        ],
        "tags": [
          {
            "label": "B-",
            "category": "adc"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3V"
      }
    ]
  }
};
