import { MCP73833_AMI_MODEL } from "../../chargerModels.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.adafruit.com/product/259
 * https://github.com/adafruit/Adafruit-USB-LiIon-LiPoly-Charger-PCB/blob/master/Adafruit%20USB%20LiIon-LiPoly%20Charger.brd
 */
const bonds: ReadonlyArray<readonly [string, string]> = [["GND_DC","GND_LOAD_PAD"],["GND_DC","GND_BATT_PAD"],["GND_DC","USB_GND"],["GND_DC","GND_BATT_JST"],["GND_DC","GND_LOAD_JST"],["BAT_PAD","BAT_LOAD_PAD"],["BAT_PAD","BAT_JST"],["BAT_PAD","BAT_LOAD_JST"],["VIN_5V","USB_VBUS"]];

export const board: BoardDatabaseEntry = {
    catalogCategory: "power",
    id: "adafruit/usb-lipo-charger-259-v1-2", manufacturer: "Adafruit", model: "USB LiIon/LiPoly Charger #259 v1.2", sku: "259",
    revision: "v1.2 MCP73833T-AMI/MF Eagle · 4.2V single-cell", silkscreenModel: "MCP73833 CHARGER", datasheetUrl: "https://www.adafruit.com/product/259",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false }, trace: () => bonds, power: { connections: () => bonds } },
    simulation: { connections: () => bonds, continuity: () => bonds, stamp: ({ resistor }) => { for (const [a, b] of bonds) resistor(a, b, 0.01); } },
    spec: {
    powerProfile: {version:1,kind:"system",label:"MCP73833-AMI · configured CC/CV charge controller",selectedMode:"stock-500ma",
      evidence:{basis:"estimate",source:"https://ww1.microchip.com/downloads/aemDocuments/documents/APID/ProductDocuments/DataSheets/MCP73833-4-Stand-Alone-Linear-Li-Ion-Li-Polymer-Charge-Management-Controller-DS20002005.pdf",
        conditions:"PID259v1.2 MCP73833-AMI:4.2V,500mA stock RPROG scenario,10% precharge below71.5% VREG,7.5% termination,96.5% recharge. AMI has NO safety timer. Factory10k fixed THERM resistor does not measure cell temperature. Pass resistance300mΩ and UVLO are typical configured approximations;1ms numerical termination qualification is not a characterized hardware timing limit.",
        notes:"Runtime commands can disable/reset and supply explicit cell/die temperatures. Exact LED/thermal/pass curves need assembly measurements. LOAD and BAT are the same copper node: an external load affects taper and termination. No BMS or safe cell/current capacity is invented."},
      modes:[{id:"stock-500ma",label:"Stock500mA charge setpoint",loads:[{id:"assembly-led-overhead",pinId:"VIN_5V",returnPinId:"GND_DC",nominalVoltageV:5,minVoltageV:3.75,maxVoltageV:6,model:{type:"unknown",reason:"Onboard LED/PG/status current depends on state and fitted LED curves. Controller quiescent draw is modeled separately; characterize this remaining assembly contribution."}}]}],
      converters:[],connections:bonds.map(([fromPinId,toPinId])=>({fromPinId,toPinId,resistanceOhms:.01})),
      charger:{inputPinId:"VIN_5V",returnPinId:"GND_DC",batteryPinId:"BAT_PAD",stat1PinId:"STAT1",stat2PinId:"STAT2",model:MCP73833_AMI_MODEL}},
        visual: "module-overview",

    // Appearance: https://www.adafruit.com/product/259 (product photograph; coarse PCB hue, not a calibrated color).
    color: "#1565A8",
        name: "USB LiIon/LiPoly Charger #259 v1.2", subtitle: "Configured CC/CV charging and status", kind: "module", voltage: "5V",
        pins: {
            top: [
                pin("VIN_5V", "VIN_5V", {"role":"power_vin","row":"JP1.2","voltage":"5V"}),
                pin("GND_DC", "GND_DC", {"role":"gnd","row":"JP1.1"}),
            ],
            right: [
                pin("BAT_LOAD_PAD", "BAT_LOAD_PAD", {"role":"other","row":"JP3.2","voltage":"0V-4.2V"}),
                pin("GND_LOAD_PAD", "GND_LOAD_PAD", {"role":"gnd","row":"JP3.1"}),
                pin("STAT1", "STAT1", {"role":"other","row":"JP6.1","voltage":"0V-5V"}),
                pin("STAT2", "STAT2", {"role":"other","row":"JP6.2","voltage":"0V-5V"}),
                pin("BAT_PAD", "BAT_PAD", {"role":"power_vcc","row":"JP5.2","voltage":"0V-4.2V"}),
                pin("GND_BATT_PAD", "GND_BATT_PAD", {"role":"gnd","row":"JP5.1"}),
            ],
            bottom: [
                pin("BAT_LOAD_JST", "BAT_LOAD_JST", {"role":"other","row":"CN3.2","voltage":"0V-4.2V"}),
                pin("GND_LOAD_JST", "GND_LOAD_JST", {"role":"gnd","row":"CN3.1"}),
                pin("BAT_JST", "BAT_JST", {"role":"power_vcc","row":"CN2.2","voltage":"0V-4.2V"}),
                pin("GND_BATT_JST", "GND_BATT_JST", {"role":"gnd","row":"CN2.1"}),
            ],
            left: [
                pin("USB_VBUS", "USB_VBUS", {"role":"power_vin","row":"CN1.VBUS","voltage":"5V"}),
                pin("USB_DM_NC", "USB_DM_NC", {"role":"other","row":"CN1.D-","note":"USB input is power-only; data contact unconnected.","unused":true}),
                pin("USB_DP_NC", "USB_DP_NC", {"role":"other","row":"CN1.D+","note":"USB input is power-only; data contact unconnected.","unused":true}),
                pin("USB_ID_NC", "USB_ID_NC", {"role":"other","row":"CN1.ID","note":"Mini-B ID contact unconnected.","unused":true}),
                pin("USB_GND", "USB_GND", {"role":"gnd","row":"CN1.GND"}),
            ],
        },
    },
    profile: {
        id: "adafruit/usb-lipo-charger-259-v1-2", name: "USB LiIon/LiPoly Charger #259 v1.2", manufacturer: "Adafruit", revision: "v1.2 MCP73833T-AMI/MF Eagle · 4.2V single-cell",
        mcu: "MCP73833 CHARGER", logicVoltage: "Status outputs are charger open-drain indications; USB input5V, battery/load is one separate cell node", inputVoltage: "5V nominal profile; see each supply, output and sense terminal",
        memory: "No programmable memory; charge-cycle state is modeled at runtime", usb: "Power-only mini-B input; supply must be explicitly connected",
        gpioMaxCurrent: "Configured stock charge setpoint 500mA; cell, input, thermal and connector limits must be verified separately", strappingPins: [],
        notes: ["Exact Adafruit PID259 v1.2 MCP73833T-AMI/MF 4.2V single-cell charger, not MCP73831, a boost converter or the 5–12V USB/DC charger. Input is 5V via mini-B USB or DC pads.","Battery JST, battery pads, load JST and load pads share the same BATT node. LOAD is not a regulated 5V output or an independent power-path output; load current can affect charge termination.","Use only an appropriate single 3.7V-nominal / 4.2V-charge Li-ion/polymer cell with verified connector polarity and suitable protection. This charger is not a protection/BMS circuit.","Default fast charge is 500mA, changed using the program resistor only after verifying cell/input/thermal limits. The factory thermistor input is populated with a plain10kΩ resistor, so it does not measure battery temperature.","STAT1/STAT2 are modeled open-drain charger status outputs; no host protocol/USB serial interface is present. Mini-B data and ID contacts are unused. Only power/status connector pads are represented, not current-set/thermistor component solder pads.","Configured model supports precharge, CC/CV taper, termination/recharge and runtime controls with conserved supply current. AMI factory safety timer is disabled. Battery SOC follows an explicitly connected configured cell model. Measured thermal/LED/pass characteristics are still required for assembly accuracy.","Schematic layout is illustrative; connector/package view and numbered pad identities must be followed. No hardware adapter is supplied."],
        pins: [
            {"keys":["VIN_5V"],"tags":[{"label":"VIN_5V","category":"power"}],"gpioOutput":false},
            {"keys":["GND_DC"],"tags":[{"label":"GND_DC","category":"gnd"}],"gpioOutput":false},
            {"keys":["BAT_LOAD_PAD"],"tags":[{"label":"BAT_LOAD_PAD","category":"system"}],"gpioOutput":false},
            {"keys":["GND_LOAD_PAD"],"tags":[{"label":"GND_LOAD_PAD","category":"gnd"}],"gpioOutput":false},
            {"keys":["STAT1"],"tags":[{"label":"STAT1","category":"system"}],"gpioOutput":false},
            {"keys":["STAT2"],"tags":[{"label":"STAT2","category":"system"}],"gpioOutput":false},
            {"keys":["BAT_PAD"],"tags":[{"label":"BAT_PAD","category":"power"}],"gpioOutput":false},
            {"keys":["GND_BATT_PAD"],"tags":[{"label":"GND_BATT_PAD","category":"gnd"}],"gpioOutput":false},
            {"keys":["BAT_LOAD_JST"],"tags":[{"label":"BAT_LOAD_JST","category":"system"}],"gpioOutput":false},
            {"keys":["GND_LOAD_JST"],"tags":[{"label":"GND_LOAD_JST","category":"gnd"}],"gpioOutput":false},
            {"keys":["BAT_JST"],"tags":[{"label":"BAT_JST","category":"power"}],"gpioOutput":false},
            {"keys":["GND_BATT_JST"],"tags":[{"label":"GND_BATT_JST","category":"gnd"}],"gpioOutput":false},
            {"keys":["USB_VBUS"],"tags":[{"label":"USB_VBUS","category":"power"}],"gpioOutput":false},
            {"keys":["USB_DM_NC"],"tags":[{"label":"USB_DM_NC","category":"system"}],"gpioOutput":false,"note":"USB input is power-only; data contact unconnected."},
            {"keys":["USB_DP_NC"],"tags":[{"label":"USB_DP_NC","category":"system"}],"gpioOutput":false,"note":"USB input is power-only; data contact unconnected."},
            {"keys":["USB_ID_NC"],"tags":[{"label":"USB_ID_NC","category":"system"}],"gpioOutput":false,"note":"Mini-B ID contact unconnected."},
            {"keys":["USB_GND"],"tags":[{"label":"USB_GND","category":"gnd"}],"gpioOutput":false},
        ],
    },
};
