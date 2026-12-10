import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.ti.com/lit/ds/symlink/bq2970.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "ti/bq29700dser-wson6", manufacturer: "Texas Instruments", model: "BQ29700DSER (WSON-6 battery protector)", sku: "BQ29700DSER",
    revision: "DSE0006A WSON6 · top view · SLUSBU9I", silkscreenModel: "BQ29700 PROTECTOR", datasheetUrl: "https://www.ti.com/lit/ds/symlink/bq2970.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
    powerProfile: peripheralCurrentProfile({
  "label": "BQ29700DSER (WSON-6 battery protector) · selected supply scenario",
  "source": "https://www.ti.com/lit/ds/symlink/bq2970.pdf",
  "conditions": "SLUSBU9I normal BAT supply current is4µA typical/5.5µA maximum at BAT3.8V,V–0V, with stated3–4.2V limits. External protection FETs, fault thresholds/timers,charger current and cell safety are not simulated.",
  "port": {
    "id": "supply",
    "pinId": "BAT",
    "returnPinId": "VSS",
    "nominalVoltageV": 3.9,
    "minVoltageV": 3,
    "maxVoltageV": 4.2
  },
  "modes": [
    {
      "id": "normal-typical-scenario",
      "label": "Normal · 4µA typical scenario",
      "typicalMa": 0.004,
      "peakMa": 0.0055
    }
  ]
}),
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "ic-package",
        name: "BQ29700DSER (WSON-6 battery protector)", subtitle: "Power wiring reference", kind: "module", voltage: "3.7V",
        pins: {
            left: [
                pin("NC", "NC", {"role":"other","row":"1","note":"Electrically open; leave unconnected.","unused":true}),
                pin("COUT", "COUT", {"role":"other","row":"2","note":"Charge-FET gate drive output; not a charge-current output."}),
                pin("DOUT", "DOUT", {"role":"other","row":"3","note":"Discharge-FET gate drive output; not a load-power output."}),
            ],
            right: [
                pin("V_MINUS", "V_MINUS", {"role":"other","row":"6","aliases":["V-"],"note":"Sense node for PACK− through external resistor; must not be silently shorted to cell-negative VSS."}),
                pin("BAT", "BAT", {"role":"power_vcc","row":"5","voltage":"1.5V-8V","note":"Positive cell sense/supply; 1.5–8V chip operating range is not an allowed charge range for a Li-ion cell."}),
                pin("VSS", "VSS", {"role":"gnd","row":"4","aliases":["CELL_NEG"]}),
            ],
        },
    },
    profile: {
        id: "ti/bq29700dser-wson6", name: "BQ29700DSER (WSON-6 battery protector)", manufacturer: "Texas Instruments", revision: "DSE0006A WSON6 · top view · SLUSBU9I",
        mcu: "BQ29700 PROTECTOR", logicVoltage: "Cell-referenced FET gate control; no MCU logic interface or charger", inputVoltage: "3.7V nominal profile; see each supply, output and sense terminal",
        memory: "No programmable memory or simulated battery state", usb: "Only explicitly listed physical USB contacts; no automatic source or protocol model",
        gpioMaxCurrent: "No board draw or rail estimate; real current depends on the cell, load, thermal and external circuit conditions", strappingPins: [],
        notes: ["Exact BQ29700DSER six-pad DSE WSON protector, not a complete BMS module or a battery charger. The DSE0006A outline has six contacts and no invented center thermal pad.","Single-cell application needs external back-to-back charge/discharge MOSFETs and the specified filter/sense components. BAT and VSS sense the cell; V_MINUS senses PACK− on the other side of the external FETs.","BQ29700 factory thresholds include 4.275V overvoltage and 2.800V undervoltage detection. These are fault thresholds, not normal charging setpoints. Select a separate cell-appropriate charger.","COUT/DOUT only drive FET gates; they do not carry battery/load current. Current-trip amperes depend on the exact external FET/sense path, so no fixed current or protected-load rating is invented.","Reference only: no protection cutoff, gate drive, delay/recovery, charger, cell chemistry, state of charge or FET conduction model. VSS and PACK− are intentionally not bonded.","Schematic layout is illustrative; connector/package view and numbered pad identities must be followed. No hardware adapter is supplied."],
        pins: [
            {"keys":["NC"],"tags":[{"label":"NC","category":"system"}],"gpioOutput":false,"note":"Electrically open; leave unconnected."},
            {"keys":["COUT"],"tags":[{"label":"COUT","category":"system"}],"gpioOutput":false,"note":"Charge-FET gate drive output; not a charge-current output."},
            {"keys":["DOUT"],"tags":[{"label":"DOUT","category":"system"}],"gpioOutput":false,"note":"Discharge-FET gate drive output; not a load-power output."},
            {"keys":["V_MINUS","V-"],"tags":[{"label":"V_MINUS","category":"system"}],"gpioOutput":false,"note":"Sense node for PACK− through external resistor; must not be silently shorted to cell-negative VSS."},
            {"keys":["BAT"],"tags":[{"label":"BAT","category":"power"}],"gpioOutput":false,"note":"Positive cell sense/supply; 1.5–8V chip operating range is not an allowed charge range for a Li-ion cell."},
            {"keys":["VSS","CELL_NEG"],"tags":[{"label":"VSS","category":"gnd"}],"gpioOutput":false},
        ],
    },
};
