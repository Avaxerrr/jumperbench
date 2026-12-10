import { BQ29700_MODEL } from "../../chargerModels.js";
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
    powerProfile:{version:1,kind:"system",label:"BQ29700 · voltage/current fault controller",selectedMode:"protection-active",
      evidence:{basis:"estimate",source:"https://www.ti.com/lit/ds/symlink/bq2970.pdf",conditions:"SLUSBU9I exact BQ29700 thresholds/timers:4.275V/1.25s overcharge,2.8V/144ms undervoltage,−100mV/8ms charge-current,+100mV/20ms discharge-current,+500mV/250µs short. Runtime gate state follows continuously qualified detection and holdoff/recovery.4µA normal/0.1µA power-down draw are typical scenarios, not all-temperature maxima.",
        notes:"External back-to-back FETs and their actual sense resistance remain real circuit elements; COUT/DOUT do not carry pack current. Configured100Ω gate driver and300kΩ power-down pull-up are DC approximations, not an asserted safe gate/load rating. Initial state assumes normal commissioned cell attachment; no cell chemistry or pack safety is certified."},
      modes:[{id:"protection-active",label:"Timed protection controller",loads:[]}],converters:[],connections:[],
      protection:{batteryPinId:"BAT",returnPinId:"VSS",sensePinId:"V_MINUS",chargeGatePinId:"COUT",dischargeGatePinId:"DOUT",model:BQ29700_MODEL}},
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "ic-package",
        name: "BQ29700DSER (WSON-6 battery protector)", subtitle: "Timed protection and external-FET gate control", kind: "module", voltage: "3.7V",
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
        memory: "No programmable memory; fault and recovery state is modeled at runtime", usb: "No USB interface",
        gpioMaxCurrent: "Gate drive only; pack-current limits depend on the external FET/sense path. Typical controller quiescent current is modeled", strappingPins: [],
        notes: ["Exact BQ29700DSER six-pad DSE WSON protector, not a complete BMS module or a battery charger. The DSE0006A outline has six contacts and no invented center thermal pad.","Single-cell application needs external back-to-back charge/discharge MOSFETs and the specified filter/sense components. BAT and VSS sense the cell; V_MINUS senses PACK− on the other side of the external FETs.","BQ29700 factory thresholds include 4.275V overvoltage and 2.800V undervoltage detection. These are fault thresholds, not normal charging setpoints. Select a separate cell-appropriate charger.","COUT/DOUT only drive FET gates; they do not carry battery/load current. Current-trip amperes depend on the exact external FET/sense path, so no fixed current or protected-load rating is invented.","The configured runtime model executes fault detection, delays, gate drive and recovery. VSS and PACK− remain separate. A connected external FET model must conduct/cut off the actual load; this IC never invents an internal pack-power path. Battery SOC/chemistry belongs to a separately configured cell.","Schematic layout is illustrative; connector/package view and numbered pad identities must be followed. No hardware adapter is supplied."],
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
