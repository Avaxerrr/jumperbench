import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";

// Primary manufacturer/vendor reference: https://www.allegromicro.com/~/media/Files/Datasheets/A3141-2-3-4-Datasheet.ashx?la=en
export const board: BoardDatabaseEntry = {
  "id": "allegro/a3144eua",
  "manufacturer": "Allegro MicroSystems",
  "model": "A3144EUA",
  "revision": "Legacy E-temperature grade · UA three-lead ultra-mini-SIP · 5V supply/3.3V pull-up",
  "sku": "A3144EUA",
  "datasheetUrl": "https://www.allegromicro.com/~/media/Files/Datasheets/A3141-2-3-4-Datasheet.ashx?la=en",
  "silkscreenModel": "A3144EUA",
  "definition": {
    "terminals": {
      "fixed": true
    },
    "controller": false,
    "firmwareExport": false
  },
  "spec": {
    powerProfile: peripheralCurrentProfile({
  "label": "Allegro MicroSystems A3144EUA · selected supply scenario",
  "source": "https://www.allegromicro.com/~/media/Files/Datasheets/A3141-2-3-4-Datasheet.ashx?la=en",
  "conditions": "The legacy A3141–44 table gives output-OFF supply4.4mA typical/9mA maximum at8V. Constant-current use at the selected5V is indicative. Magnetic switching and external open-collector pull-up current are not modeled. Verify the identity of the discontinued part and its actual operating point.",
  "port": {
    "id": "supply",
    "pinId": "VCC",
    "returnPinId": "GND",
    "nominalVoltageV": 5,
    "minVoltageV": 4.5,
    "maxVoltageV": 24
  },
  "modes": [
    {
      "id": "output-off-indicative",
      "label": "Output OFF · indicative supply",
      "typicalMa": 4.4,
      "peakMa": 9
    }
  ]
}),
        // Package terminal overview only; no carrier PCB or component placement is implied.
    "name": "Allegro MicroSystems A3144EUA",
    "subtitle": "Legacy Hall switch · 5V supply · open collector",
    "kind": "sensor",
    visual: "ic-package",
    "voltage": "5V",
    "pins": {
      "bottom": [
        {
          "id": "VCC",
          "label": "VCC5V",
          "role": "power_vcc",
          "row": "UA.1",
          "note": "Supply input, selected 5V. Actual operating range 4.5-24V; a 3.3V supply is below specification.",
          "voltage": "5V"
        },
        {
          "id": "GND",
          "label": "GND",
          "role": "gnd",
          "row": "UA.2",
          "note": "Common sensor and host ground."
        },
        {
          "id": "OUT",
          "label": "OUT OC",
          "role": "other",
          "row": "UA.3",
          "note": "Open-collector output. Add a pull-up to a host-safe 3.3V rail for this profile. The pin does not generate 3.3V by itself; output voltage is separate from VCC.",
          "voltage": "3.3V",
          "aliases": [
            "OUTPUT"
          ]
        }
      ]
    }
  },
  "profile": {
    "id": "allegro/a3144eua",
    "name": "Allegro MicroSystems A3144EUA",
    "manufacturer": "Allegro MicroSystems",
    "revision": "Legacy E-temperature grade · UA three-lead ultra-mini-SIP · 5V supply/3.3V pull-up",
    "mcu": "Peripheral sensor; no user-programmable controller",
    "logicVoltage": "Output open collector with external 3.3V pull-up; supply is a separate 5V domain",
    "inputVoltage": "Selected 5V supply; original datasheet operating range 4.5–24V",
    "memory": "No user MCU memory",
    "usb": "Unipolar magnetic switch output; no I2C/SPI/UART",
    "gpioMaxCurrent": "Use the exact signal loading and pull-up/pull-down limits; no board power budget is invented",
    "strappingPins": [],
    "notes": [
      "Original Allegro A3144EUA: E grade is -40 to +85°C; UA is a three-lead ultra-mini-SIP, often loosely called TO-92. With the branded face toward you, leads 1/2/3 are VCC/GND/OUT. Do not substitute another Hall sensor pinout.",
      "Allegro discontinued the A3141-4 family on 31 October 2005 and names A1104 as the A3144 replacement. This record supports identified legacy hardware; it makes no claim about unverified marketplace parts.",
      "Selected integration uses 5V VCC and an external 3.3V output pull-up. The open collector sinks current when active; it must not be confused with an analog Hall-voltage output or a push-pull 5V output.",
      "The original datasheet states 4.5–24V operation and 25mA maximum continuous output sink current. Use a suitable pull-up for logic; no supply, magnetic field, switching threshold, output transistor or waveform is simulated."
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
          "OUT"
        ],
        "tags": [
          {
            "label": "OUT OC",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      }
    ]
  }
};
