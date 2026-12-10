import type { BoardDatabaseEntry } from "../../database/types.js";
import { simulation as resistanceModel } from "../resistor/simulation.js";

// Primary manufacturer/vendor reference: https://www.adafruit.com/product/161
// Additional provenance: https://cdn-shop.adafruit.com/product-files/161/C2255-001_MFG_PN__HaiWang_MJ5516.pdf
// Additional provenance: https://learn.adafruit.com/photocells
export const board: BoardDatabaseEntry = {
  powerSupport: {scope: "dc", detail: "Configured two-lead DC resistance, initially10000Ω as an editable scenario assumption. Set measured resistance for the selected unit/illumination. No calibrated lux curve, ambient-light generation, response-time or heating model is asserted.", sources: ["https://www.adafruit.com/product/161"]},
  simulation: resistanceModel,
  "id": "adafruit/cds-photocell-161",
  "manufacturer": "Adafruit",
  "model": "CdS photocell",
  "revision": "Vendor SKU 161 · two nonpolar leads · configured resistance scenario",
  "sku": "161",
  "datasheetUrl": "https://www.adafruit.com/product/161",
  "silkscreenModel": "CdS photocell",
  "definition": {
    "terminals": {
      "fixed": true
    },
    "controller": false,
    "firmwareExport": false,
    guide: {
      kind: "sensor", title: "Photocell resistance scenario", designator: "R", category: "passive",
      summary: "A nonpolar two-lead photoresistor represented by a user-configured DC resistance.",
      howItWorks: "Use measured resistance for a known illumination. The preset10000Ω is an example, not a selected brightness, measured unit value or a calibrated lux relationship.",
      pinGuide: [{pin:"A / B",cue:"Interchangeable nonpolar leads; neither is a supply/output pin."}],
      tips: ["Measure the actual component. Adafruit's product range and linked MJ5516 test conditions do not establish a single resistance/lux curve.","Use a divider appropriate for the ADC voltage domain; no ADC conversion or protective behavior is implied."],
      properties: [{key:"resistanceOhms",label:"Configured resistance",unit:"Ω",type:"number",min:1,max:100000000,step:100,defaultValue:10000,hint:"Measured resistance at the selected light level;10000Ω is only a preset. No lux conversion."}],
    },
  },
  "spec": {
        // Package terminal overview only; no carrier PCB or component placement is implied.
    "name": "Adafruit CdS photocell #161",
    "subtitle": "Two nonpolar leads · editable DC resistance · no lux curve",
    "kind": "sensor",
    visual: "package-reference",
    "voltage": "0V-5V",
    props: {resistanceOhms:10000},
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
    "revision": "Vendor SKU 161 · two nonpolar leads · configured resistance scenario",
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
      "The DC model uses editable resistanceOhms, initially10000Ω as a configured example. That number is not a measured unit value, selected brightness or calibrated lux conversion. Ambient-light generation, optical response and heating are not modeled. Measure the actual component and choose a divider for the useful range.",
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
