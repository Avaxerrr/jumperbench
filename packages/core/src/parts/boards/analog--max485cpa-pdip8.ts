import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.analog.com/media/en/technical-documentation/data-sheets/MAX1487-MAX491.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "analog/max485cpa-pdip8", manufacturer: "Analog Devices / Maxim Integrated", model: "MAX485CPA+ (PDIP-8)", sku: "MAX485CPA+",
    revision: "8-pin plastic DIP · top view, notch up", silkscreenModel: "MAX485", datasheetUrl: "https://www.analog.com/media/en/technical-documentation/data-sheets/MAX1487-MAX491.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
    powerProfile: peripheralCurrentProfile({
  "label": "MAX485CPA+ (PDIP-8) · selected supply scenario",
  "source": "https://www.analog.com/media/en/technical-documentation/data-sheets/max1487-max491.pdf",
  "conditions": "Rev10 unloaded table at5V±5%: MAX485 DE=0 draws300µA typical/500µA maximum; DE=VCC draws500µA/900µA. MAX485 has no shutdown mode, unlike MAX481/483/487. Termination/output current and DE/RE logic are not simulated; select the scenario manually.",
  "port": {
    "id": "supply",
    "pinId": "VCC",
    "returnPinId": "GND",
    "nominalVoltageV": 5,
    "minVoltageV": 4.75,
    "maxVoltageV": 5.25
  },
  "modes": [
    {
      "id": "driver-disabled-unloaded",
      "label": "driver disabled unloaded",
      "typicalMa": 0.3,
      "peakMa": 0.5
    },
    {
      "id": "driver-enabled-unloaded",
      "label": "driver enabled unloaded",
      "typicalMa": 0.5,
      "peakMa": 0.9
    }
  ]
}),
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "ic-package",
        name: "MAX485CPA+ (PDIP-8)", subtitle: "Interface wiring reference", kind: "module", voltage: "5V",
        pins: {
            left: [
                pin("RO", "RO", {"role":"uart_tx","row":"1","voltage":"0V-5V"}),
                pin("RE", "RE", {"role":"other","row":"2","voltage":"0V-5V","aliases":["nRE"]}),
                pin("DE", "DE", {"role":"other","row":"3","voltage":"0V-5V"}),
                pin("DI", "DI", {"role":"uart_rx","row":"4","voltage":"0V-5V"}),
            ],
            right: [
                pin("VCC", "VCC", {"role":"power_vcc","row":"8","voltage":"5V"}),
                pin("B", "B", {"role":"other","row":"7"}),
                pin("A", "A", {"role":"other","row":"6"}),
                pin("GND", "GND", {"role":"gnd","row":"5"}),
            ],
        },
    },
    profile: {
        id: "analog/max485cpa-pdip8", name: "MAX485CPA+ (PDIP-8)", manufacturer: "Analog Devices / Maxim Integrated", revision: "8-pin plastic DIP · top view, notch up",
        mcu: "MAX485", logicVoltage: "5V transceiver; TTL-compatible driver input, 5V-referenced receiver output", inputVoltage: "5V profile; see individual supply and bus domains",
        memory: "No simulated protocol memory or registers", usb: "No USB",
        gpioMaxCurrent: "No board current estimate or guaranteed rail budget; consult the exact circuit and datasheet", strappingPins: [],
        notes: ["Exact bare MAX485CPA eight-pin DIP half-duplex RS-485 transceiver, not an isolated module, RS-232 interface or automatic-direction carrier.","RE is active-low receiver enable; DE is active-high driver enable. DI is the driver input from the host TX, RO returns received data to host RX. Receiver output is referenced to 5V; protect 3.3V-only host inputs.","A/B identify the differential bus per this manufacturer's truth table; other equipment can use different label conventions. Use proper termination at cable ends, defined idle bias as needed, and an appropriate ground/reference connection.","The bare IC has no termination resistor, bias network, surge isolation or bus connector. Do not treat A/B as ordinary 3.3V/5V UART pins.","Reference only: no differential drive, receiver truth table, direction timing, bus arbitration, UART transfer or thermal/fault simulation.","Schematic overview preserves the declared interface order; dimensions and placement are illustrative. No hardware adapter is supplied."],
        pins: [
            {"keys":["RO"],"tags":[{"label":"RO","category":"uart"}],"gpioOutput":false},
            {"keys":["RE","nRE"],"tags":[{"label":"RE","category":"system"}],"gpioOutput":false},
            {"keys":["DE"],"tags":[{"label":"DE","category":"system"}],"gpioOutput":false},
            {"keys":["DI"],"tags":[{"label":"DI","category":"uart"}],"gpioOutput":false},
            {"keys":["VCC"],"tags":[{"label":"VCC","category":"power"}],"gpioOutput":false},
            {"keys":["B"],"tags":[{"label":"B","category":"system"}],"gpioOutput":false},
            {"keys":["A"],"tags":[{"label":"A","category":"system"}],"gpioOutput":false},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
        ],
    },
};
