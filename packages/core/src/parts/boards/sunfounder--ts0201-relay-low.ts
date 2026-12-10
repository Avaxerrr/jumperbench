import { uncharacterizedPeripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.sunfounder.com/products/1channel-relay-module
 * https://docs.sunfounder.com/projects/sensorkit-v2-pi/en/latest/lesson_4.html
 */
export const board: BoardDatabaseEntry = {
    id: "sunfounder/ts0201-relay-low", manufacturer: "SunFounder", model: "TS0201 1-Channel Relay (LOW)", sku: "TS0201",
    revision: "Manufacturer LOW module · product photo connector view", silkscreenModel: "RELAY MODULE LOW", datasheetUrl: "https://www.sunfounder.com/products/1channel-relay-module",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
    powerProfile: uncharacterizedPeripheral({
  "label": "TS0201 1-Channel Relay (LOW) · explicit incomplete supply scope",
  "source": "https://www.sunfounder.com/products/1channel-relay-module",
  "conditions": "Coil, indicator/opto input and trigger state need characterization on the exact TS0201 low-trigger assembly. A generic Songle coil current cannot be substituted for this board.",
  "ports": [
    {
      "id": "VCC",
      "pinId": "VCC",
      "returnPinId": "GND",
      "nominalVoltageV": 5,
      "minVoltageV": 5.0,
      "maxVoltageV": 5.0,
      "reason": "Coil, indicator/opto input and trigger state need characterization on the exact TS0201 low-trigger assembly. A generic Songle coil current cannot be substituted for this board."
    }
  ]
}),
        visual: "module-overview",

        // Appearance: https://www.sunfounder.com/products/1channel-relay-module (selected product photograph; coarse PCB hue only).
        color: "#1565A8",
        name: "TS0201 1-Channel Relay (LOW)", subtitle: "Power wiring reference", kind: "module", voltage: "5V",
        pins: {
            left: [
                pin("SIG", "SIG", {"role":"other","row":"CONTROL.TOP","voltage":"0V-5V","aliases":["IN"],"note":"LOW energizes relay; HIGH releases. Establish a valid HIGH/off level at startup."}),
                pin("VCC", "VCC", {"role":"power_vcc","row":"CONTROL.MID","voltage":"5V"}),
                pin("GND", "GND", {"role":"gnd","row":"CONTROL.BOTTOM"}),
            ],
            right: [
                pin("NO", "NO", {"role":"other","row":"CONTACT.TOP"}),
                pin("COM", "COM", {"role":"other","row":"CONTACT.MID"}),
                pin("NC", "NC", {"role":"other","row":"CONTACT.BOTTOM"}),
            ],
        },
    },
    profile: {
        id: "sunfounder/ts0201-relay-low", name: "TS0201 1-Channel Relay (LOW)", manufacturer: "SunFounder", revision: "Manufacturer LOW module · product photo connector view",
        mcu: "RELAY MODULE LOW", logicVoltage: "5V carrier; active-low PNP input, 3.3V HIGH/off compatibility not guaranteed", inputVoltage: "5V nominal profile; see each supply, output and sense terminal",
        memory: "No programmable memory or simulated battery state", usb: "Only explicitly listed physical USB contacts; no automatic source or protocol model",
        gpioMaxCurrent: "No board draw or rail estimate; real current depends on the cell, load, thermal and external circuit conditions", strappingPins: [],
        notes: ["Exact SunFounder TS0201 product marked Relay Module(LOW), not the vendor's separate HIGH module or an unspecified Songle clone. Component-side photo with title upright: left SIG,VCC,GND; right NO,COM,NC. The manufacturer lesson wiring image and R=normally-open/G=normally-closed table establish contact order; the TS0201 product page governs LOW-input polarity because lesson control prose is inconsistent.","Manufacturer states SIG LOW activates a PNP driver and energizes the coil; SIG HIGH releases it. A 3.3V HIGH may not guarantee OFF on a 5V PNP-input board; use an appropriate interface and defined startup state.","VCC/GND supply the control/coil circuit; COM/NC/NO belong to the separate switched load circuit. No optocoupler isolation or general contact/load rating is inferred from the relay case alone.","Reference only: neither active-low coil switching nor even the unenergized COM–NC contact state is simulated; no contact, flyback, current, arc or timing model.","Schematic layout is illustrative; connector/package view and numbered pad identities must be followed. No hardware adapter is supplied."],
        pins: [
            {"keys":["SIG","IN"],"tags":[{"label":"SIG","category":"system"}],"gpioOutput":false,"note":"LOW energizes relay; HIGH releases. Establish a valid HIGH/off level at startup."},
            {"keys":["VCC"],"tags":[{"label":"VCC","category":"power"}],"gpioOutput":false},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["NC"],"tags":[{"label":"NC","category":"system"}],"gpioOutput":false},
            {"keys":["COM"],"tags":[{"label":"COM","category":"system"}],"gpioOutput":false},
            {"keys":["NO"],"tags":[{"label":"NO","category":"system"}],"gpioOutput":false},
        ],
    },
};
