import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";

// Primary manufacturer/vendor reference: https://industrial.panasonic.com/cdbs/www-data/pdf/EWA0000/bltn_eng_ekmc160611_ast-ind-247327.pdf
// Additional provenance: https://na.industrial.panasonic.com/products/sensors/motion-displacement-sensors/series/149463/model/149603
// Additional provenance: https://api.pim.na.industrial.panasonic.com/file_stream/main/fileversion/244673
export const board: BoardDatabaseEntry = {
  "id": "panasonic/ekmc1601111",
  "manufacturer": "Panasonic",
  "model": "EKMC1601111",
  "revision": "PaPIRs VZ standard white lens · reference specification 7.1 · 3.3V profile",
  "sku": "EKMC1601111",
  "datasheetUrl": "https://industrial.panasonic.com/cdbs/www-data/pdf/EWA0000/bltn_eng_ekmc160611_ast-ind-247327.pdf",
  "silkscreenModel": "EKMC1601111",
  "definition": {
    "terminals": {
      "fixed": true
    },
    "controller": false,
    "firmwareExport": false
  },
  "spec": {
    powerProfile: peripheralCurrentProfile({
  "label": "Panasonic EKMC1601111 · selected supply scenario",
  "source": "https://na.industrial.panasonic.com/products/sensors/motion-displacement-sensors/series/149463/model/149603",
  "conditions": "The exact EKMC1601111 product specification gives170µA standby. Equal peak is an indicative scenario, not a manufacturer maximum. The100µA output capability during detection is not supply consumption. Warmup, detection and external output loading need separate characterization.",
  "port": {
    "id": "supply",
    "pinId": "VDD",
    "returnPinId": "GND",
    "nominalVoltageV": 3.3,
    "minVoltageV": 3,
    "maxVoltageV": 6
  },
  "modes": [
    {
      "id": "standby-typical-scenario",
      "label": "Standby · 170µA typical scenario",
      "typicalMa": 0.17,
      "peakMa": 0.17
    }
  ]
}),
        // Package terminal overview only; no carrier PCB or component placement is implied.
    "name": "Panasonic EKMC1601111",
    "subtitle": "PIR motion · sourcing output · legacy catalog",
    "kind": "sensor",
    visual: "package-reference",
    "voltage": "3.3V",
    "pins": {
      "left": [
        {
          "id": "GND",
          "label": "GND",
          "role": "gnd",
          "row": "BODY.GND",
          "note": "Common ground. Manufacturer bottom view: lower-left terminal."
        }
      ],
      "right": [
        {
          "id": "VDD",
          "label": "VDD",
          "role": "power_vcc",
          "row": "BODY.VDD",
          "note": "Supply input. Manufacturer bottom view: upper-right terminal. Selected 3.3V baseline.",
          "voltage": "3.3V"
        },
        {
          "id": "OUT",
          "label": "OUT",
          "role": "other",
          "row": "BODY.OUT",
          "note": "Detection output sources at most 100uA and is open when idle. Use a high-impedance input and suitable pull-down. Manufacturer bottom view: lower-right terminal.",
          "voltage": "3.3V"
        }
      ]
    }
  },
  "profile": {
    "id": "panasonic/ekmc1601111",
    "name": "Panasonic EKMC1601111",
    "manufacturer": "Panasonic",
    "revision": "PaPIRs VZ standard white lens · reference specification 7.1 · 3.3V profile",
    "mcu": "Peripheral sensor; no user-programmable controller",
    "logicVoltage": "Selected 3.3V VDD; detection output sources at most 100uA, not a push-pull GPIO",
    "inputVoltage": "Selected 3.3V supply; manufacturer operating range 3.0–6.0V",
    "memory": "No user MCU memory",
    "usb": "Single digital detection output; no I2C/SPI/UART",
    "gpioMaxCurrent": "Use the exact signal loading and pull-up/pull-down limits; no board power budget is invented",
    "strappingPins": [],
    "notes": [
      "Exact EKMC1601111 standard-detection white-lens PaPIRs VZ sensor. The manufacturer product-page schema currently categorizes it under DISCONTINUED PIR Motion Sensors; this is a legacy hardware reference, not an availability promise.",
      "The three leads form a triangular arrangement. Viewed from the bottom with the case tab at the top, GND is lower-left, VDD upper-right and OUT lower-right. The generic overview preserves those relationships but is not a footprint; the manufacturer does not number these leads.",
      "Current reference specification 7.1: operating VDD 3.0–6.0V, output sourcing limit 100uA, detection high at least VDD-0.5V under the specified load. This profile selects 3.3V; do not attach a relay, LED or low-resistance load directly.",
      "OUT is open when idle. Panasonic's FAQ uses 100 kohm pull-downs for microprocessor interfaces; size the pull-down and check input thresholds without exceeding 100uA output load. Allow up to 30s after power-on for stabilization.",
      "PIR responds to changes in infrared radiation, not guaranteed stationary occupancy. No motion, detection pulses, startup timing or current draw is simulated."
    ],
    "pins": [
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
          "OUT"
        ],
        "tags": [
          {
            "label": "OUT",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "3.3V"
      }
    ]
  }
};
