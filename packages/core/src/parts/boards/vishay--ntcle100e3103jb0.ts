import type { BoardDatabaseEntry } from "../../database/types.js";

// Primary manufacturer/vendor reference: https://www.vishay.com/docs/29049/ntcle100.pdf
export const board: BoardDatabaseEntry = {
  powerSupport: {scope: "dc", detail: "Implemented nominal 10000Ω two-lead resistance at25°C. This is a fixed DC reference condition, not ambient-temperature sensing, a calibrated thermistor curve, tolerance or self-heating simulation.", sources: ["https://www.vishay.com/docs/29049/ntcle100.pdf"]},
  "id": "vishay/ntcle100e3103jb0",
  "manufacturer": "Vishay BCcomponents",
  "model": "NTCLE100E3103JB0",
  "revision": "Radial NTC · 10 kohm ±5% at 25°C · fixed reference-condition DC model",
  "sku": "NTCLE100E3103JB0",
  "datasheetUrl": "https://www.vishay.com/docs/29049/ntcle100.pdf",
  "silkscreenModel": "NTCLE100E3103JB0",
  "definition": {
    "terminals": {
      "fixed": true
    },
    "controller": false,
    "firmwareExport": false
  },
  // Reference temperature fixed at25°C; no environment or thermal model.
  simulation: {
    connections: () => [["A", "B"]],
    continuity: () => [],
    stamp: ({ resistor }) => { resistor("A", "B", 10000); },
  },
  "spec": {
        // Package terminal overview only; no carrier PCB or component placement is implied.
    "name": "Vishay BCcomponents NTCLE100E3103JB0",
    "subtitle": "NTC 10k at 25°C · passive reference resistance",
    "kind": "sensor",
    visual: "package-reference",
    "voltage": "0V-5V",
    "pins": {
      "bottom": [
        {
          "id": "A",
          "label": "A",
          "role": "other",
          "row": "LEAD.A",
          "note": "Either radial lead; nonpolar. Use an external divider or resistance measurement. Selected 0-5V wiring profile.",
          "voltage": "0V-5V"
        },
        {
          "id": "B",
          "label": "B",
          "role": "other",
          "row": "LEAD.B",
          "note": "Other radial lead, interchangeable with A. No internal ground or voltage source.",
          "voltage": "0V-5V"
        }
      ]
    },
    "value": "10 kohm at 25°C (fixed)"
  },
  "profile": {
    "id": "vishay/ntcle100e3103jb0",
    "name": "Vishay BCcomponents NTCLE100E3103JB0",
    "manufacturer": "Vishay BCcomponents",
    "revision": "Radial NTC · 10 kohm ±5% at 25°C · fixed reference-condition DC model",
    "mcu": "Peripheral sensor; no user-programmable controller",
    "logicVoltage": "Passive nonpolar two-lead resistance; no logic supply or bus",
    "inputVoltage": "Selected low-voltage wiring profile,0–5V terminals; no VCC/GND polarity",
    "memory": "No user MCU memory",
    "usb": "Resistance measured by external divider/ADC; no digital interface",
    "gpioMaxCurrent": "Use the exact signal loading and pull-up/pull-down limits; no board power budget is invented",
    "strappingPins": [],
    "notes": [
      "Exact NTCLE100E3103JB0: nominal 10 kohm at 25°C, J resistance tolerance +/-5%, B25/85 = 3977K with +/-0.75% tolerance. Two nonpolar radial leads; A/B are logical identities, not manufacturer polarity marks.",
      "The DC model is fixed at the nominal 25°C reference resistance of 10000 ohm. It does not infer ambient temperature, calculate a live thermistor curve, model self-heating or simulate thermal response.",
      "Selected 0–5V integration limits nominal dissipation to 2.5mW across 10 kohm. The manufacturer defines zero-power measurement as at most 1% of rated maximum power; real measurement accuracy still depends on excitation and thermal conditions.",
      "Manufacturer coating has no specified insulation properties. Use the actual thermal/mounting guidance and calibration; generic artwork is not a physical package drawing. No ADC or host firmware is executed."
    ],
    "pins": [
      {
        "keys": [
          "A"
        ],
        "tags": [
          {
            "label": "A",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "5V"
      },
      {
        "keys": [
          "B"
        ],
        "tags": [
          {
            "label": "B",
            "category": "system"
          }
        ],
        "gpioOutput": false,
        "maxVoltage": "5V"
      }
    ]
  }
};
