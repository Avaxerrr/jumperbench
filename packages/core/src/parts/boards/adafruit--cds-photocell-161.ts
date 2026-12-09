import type { BoardDatabaseEntry } from "../../database/types.js";

// Primary manufacturer/vendor reference: https://www.adafruit.com/product/161
// Additional provenance: https://cdn-shop.adafruit.com/product-files/161/C2255-001_MFG_PN__HaiWang_MJ5516.pdf
// Additional provenance: https://learn.adafruit.com/photocells
export const board: BoardDatabaseEntry = {
  "id": "adafruit/cds-photocell-161",
  "manufacturer": "Adafruit",
  "model": "CdS photocell",
  "revision": "Vendor SKU 161 · two nonpolar leads · reference only",
  "sku": "161",
  "datasheetUrl": "https://www.adafruit.com/product/161",
  "silkscreenModel": "CdS photocell",
  "definition": {
    "terminals": {
      "fixed": true
    },
    "controller": false,
    "firmwareExport": false
  },
  "spec": {
        // Package terminal overview only; no carrier PCB or component placement is implied.
    "name": "Adafruit CdS photocell #161",
    "subtitle": "Light-dependent resistor · two leads · reference",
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
          "note": "Either photocell lead; symmetric and nonpolar. No VCC pin or regulated output. Keep the external divider output within the host ADC range.",
          "voltage": "0V-5V"
        },
        {
          "id": "B",
          "label": "B",
          "role": "other",
          "row": "LEAD.B",
          "note": "Other lead, interchangeable with A. No internal ground or digital output.",
          "voltage": "0V-5V"
        }
      ]
    }
  },
  "profile": {
    "id": "adafruit/cds-photocell-161",
    "name": "Adafruit CdS photocell",
    "manufacturer": "Adafruit",
    "revision": "Vendor SKU 161 · two nonpolar leads · reference only",
    "mcu": "Peripheral sensor; no user-programmable controller",
    "logicVoltage": "Passive nonpolar photoresistance; no digital logic or regulated output",
    "inputVoltage": "Selected 0–5V wiring profile; use an external divider and current limiting",
    "memory": "No user MCU memory",
    "usb": "External analog divider /ADC measurement; no digital bus",
    "gpioMaxCurrent": "Use the exact signal loading and pull-up/pull-down limits; no board power budget is invented",
    "strappingPins": [],
    "notes": [
      "Vendor product161 is a two-lead symmetric CdS photoresistor. A/B identify the leads for wiring; neither lead is intrinsically VCC, GND, anode or cathode.",
      "Adafruit's current product page describes a broad roughly 1k–10k resistance range after its 2019 change. The linked HaiWang MJ5516 datasheet instead specifies 5–10 kohm at 10 lux and at least 0.5 Mohm dark under its test conditions. Those statements do not establish one calibrated resistance/lux curve for every supplied unit.",
      "This record therefore remains reference-only: no fixed resistance, lux conversion, ambient-light control or fabricated readings. Measure the actual component and choose a divider for the useful range.",
      "Use the same divider supply as the ADC reference/domain, or scale the signal appropriately. A photoresistor does not protect a 3.3V ADC from a 5V divider. No controller firmware or hardware adapter is included."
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
