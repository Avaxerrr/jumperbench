import { uncharacterizedPeripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.adafruit.com/product/259
 * https://github.com/adafruit/Adafruit-USB-LiIon-LiPoly-Charger-PCB/blob/master/Adafruit%20USB%20LiIon-LiPoly%20Charger.brd
 */
const bonds: ReadonlyArray<readonly [string, string]> = [["GND_DC","GND_LOAD_PAD"],["GND_DC","GND_BATT_PAD"],["GND_DC","USB_GND"],["GND_DC","GND_BATT_JST"],["GND_DC","GND_LOAD_JST"],["BAT_PAD","BAT_LOAD_PAD"],["BAT_PAD","BAT_JST"],["BAT_PAD","BAT_LOAD_JST"],["VIN_5V","USB_VBUS"]];

export const board: BoardDatabaseEntry = {
    id: "adafruit/usb-lipo-charger-259-v1-2", manufacturer: "Adafruit", model: "USB LiIon/LiPoly Charger #259 v1.2", sku: "259",
    revision: "v1.2 MCP73833T-AMI/MF Eagle · 4.2V single-cell", silkscreenModel: "MCP73833 CHARGER", datasheetUrl: "https://www.adafruit.com/product/259",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false }, trace: () => bonds, power: { connections: () => bonds } },
    simulation: { connections: () => bonds, continuity: () => bonds, stamp: ({ resistor }) => { for (const [a, b] of bonds) resistor(a, b, 0.01); } },
    spec: {
    powerProfile: uncharacterizedPeripheral({
  "label": "USB LiIon/LiPoly Charger #259 v1.2 · explicit incomplete supply scope",
  "source": "https://www.adafruit.com/product/259",
  "conditions": "USB/DC selection, programmed charge current, cell voltage, thermal regulation and status LEDs determine input current. Retained BAT/load copper does not implement CC/CV charging or protection.",
  "ports": [
    {
      "id": "VIN_5V",
      "pinId": "VIN_5V",
      "returnPinId": "GND_DC",
      "nominalVoltageV": 5,
      "minVoltageV": 5.0,
      "maxVoltageV": 5.0,
      "reason": "USB/DC selection, programmed charge current, cell voltage, thermal regulation and status LEDs determine input current. Retained BAT/load copper does not implement CC/CV charging or protection."
    },
    {
      "id": "BAT_PAD",
      "pinId": "BAT_PAD",
      "returnPinId": "GND_DC",
      "nominalVoltageV": 3.3,
      "minVoltageV": 0.0,
      "maxVoltageV": 4.2,
      "reason": "USB/DC selection, programmed charge current, cell voltage, thermal regulation and status LEDs determine input current. Retained BAT/load copper does not implement CC/CV charging or protection."
    },
    {
      "id": "USB_VBUS",
      "pinId": "USB_VBUS",
      "returnPinId": "GND_DC",
      "nominalVoltageV": 5,
      "minVoltageV": 5.0,
      "maxVoltageV": 5.0,
      "reason": "USB/DC selection, programmed charge current, cell voltage, thermal regulation and status LEDs determine input current. Retained BAT/load copper does not implement CC/CV charging or protection."
    }
  ],
  "connections": bonds
}),
        visual: "module-overview",

    // Appearance: https://www.adafruit.com/product/259 (product photograph; coarse PCB hue, not a calibrated color).
    color: "#1565A8",
        name: "USB LiIon/LiPoly Charger #259 v1.2", subtitle: "Power wiring reference", kind: "module", voltage: "5V",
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
        memory: "No programmable memory or simulated battery state", usb: "Only explicitly listed physical USB contacts; no automatic source or protocol model",
        gpioMaxCurrent: "No board draw or rail estimate; real current depends on the cell, load, thermal and external circuit conditions", strappingPins: [],
        notes: ["Exact Adafruit PID259 v1.2 MCP73833T-AMI/MF 4.2V single-cell charger, not MCP73831, a boost converter or the 5–12V USB/DC charger. Input is 5V via mini-B USB or DC pads.","Battery JST, battery pads, load JST and load pads share the same BATT node. LOAD is not a regulated 5V output or an independent power-path output; load current can affect charge termination.","Use only an appropriate single 3.7V-nominal / 4.2V-charge Li-ion/polymer cell with verified connector polarity and suitable protection. This charger is not a protection/BMS circuit.","Default fast charge is 500mA, changed using the program resistor only after verifying cell/input/thermal limits. The factory thermistor input is populated with a plain10kΩ resistor, so it does not measure battery temperature.","STAT1/STAT2 are charger status outputs; no host protocol/USB serial interface is present. Mini-B data and ID contacts are unused. Only power/status connector pads are represented, not current-set/thermistor component solder pads.","Reference only with passive shared BAT/ground/input bonds. No charging current, full-charge detection, temperature protection, state of charge, regulated supply or USB source model.","Schematic layout is illustrative; connector/package view and numbered pad identities must be followed. No hardware adapter is supplied."],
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
