import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://ww1.microchip.com/downloads/aemDocuments/documents/APID/ProductDocuments/DataSheets/MCP2515-Family-Data-Sheet-DS20001801K.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "microchip/mcp2515-i-p-pdip18", manufacturer: "Microchip", model: "MCP2515-I/P (PDIP-18)", sku: "MCP2515-I/P",
    revision: "P package · top view, notch up", silkscreenModel: "MCP2515", datasheetUrl: "https://ww1.microchip.com/downloads/aemDocuments/documents/APID/ProductDocuments/DataSheets/MCP2515-Family-Data-Sheet-DS20001801K.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
    powerProfile: peripheralCurrentProfile({
  "label": "MCP2515-I/P (PDIP-18) · selected supply scenario",
  "source": "https://ww1.microchip.com/downloads/en/DeviceDoc/MCP2515-Stand-Alone-CAN-Controller-with-SPI-20001801J.pdf",
  "conditions": "DS20001801J maximum-only cases:10mA at5.5V, FOSC25MHz, FCLK1MHz, SO open; I-grade sleep5µA with static inputs. Conservative ceiling scenarios across the selected supply window; SPI/CAN execution and external transceiver demand are not inferred.",
  "port": {
    "id": "supply",
    "pinId": "VDD",
    "returnPinId": "VSS",
    "nominalVoltageV": 5,
    "minVoltageV": 2.7,
    "maxVoltageV": 5.5
  },
  "modes": [
    {
      "id": "active-upper-bound",
      "label": "Active · 10mA ceiling scenario",
      "typicalMa": 10,
      "peakMa": 10
    },
    {
      "id": "sleep-upper-bound",
      "label": "I-grade sleep · 5µA ceiling scenario",
      "typicalMa": 0.005,
      "peakMa": 0.005
    }
  ]
}),
        // Package terminal overview only; no carrier PCB or component placement is implied.
        visual: "ic-package",
        name: "MCP2515-I/P (PDIP-18)", subtitle: "Interface wiring reference", kind: "module", voltage: "2.7V-5.5V",
        pins: {
            left: [
                pin("TXCAN", "TXCAN", {"role":"other","row":"1","voltage":"0V-5.5V"}),
                pin("RXCAN", "RXCAN", {"role":"other","row":"2","voltage":"0V-5.5V"}),
                pin("CLKOUT", "CLKOUT", {"role":"other","row":"3","voltage":"0V-5.5V","aliases":["SOF"]}),
                pin("TX0RTS", "TX0RTS", {"role":"other","row":"4","voltage":"0V-5.5V","aliases":["nTX0RTS"]}),
                pin("TX1RTS", "TX1RTS", {"role":"other","row":"5","voltage":"0V-5.5V","aliases":["nTX1RTS"]}),
                pin("TX2RTS", "TX2RTS", {"role":"other","row":"6","voltage":"0V-5.5V","aliases":["nTX2RTS"]}),
                pin("OSC2", "OSC2", {"role":"other","row":"7","voltage":"0V-5.5V"}),
                pin("OSC1", "OSC1", {"role":"other","row":"8","voltage":"0V-5.5V"}),
                pin("VSS", "VSS", {"role":"gnd","row":"9"}),
            ],
            right: [
                pin("VDD", "VDD", {"role":"power_vcc","row":"18","voltage":"2.7V-5.5V"}),
                pin("RESET", "RESET", {"role":"other","row":"17","voltage":"0V-5.5V","aliases":["nRESET"]}),
                pin("CS", "CS", {"role":"spi_cs","row":"16","voltage":"0V-5.5V","aliases":["nCS"]}),
                pin("SO", "SO", {"role":"spi_miso","row":"15","voltage":"0V-5.5V","aliases":["MISO"]}),
                pin("SI", "SI", {"role":"spi_mosi","row":"14","voltage":"0V-5.5V","aliases":["MOSI"]}),
                pin("SCK", "SCK", {"role":"spi_sck","row":"13","voltage":"0V-5.5V"}),
                pin("INT", "INT", {"role":"other","row":"12","voltage":"0V-5.5V","aliases":["nINT"]}),
                pin("RX0BF", "RX0BF", {"role":"other","row":"11","voltage":"0V-5.5V"}),
                pin("RX1BF", "RX1BF", {"role":"other","row":"10","voltage":"0V-5.5V"}),
            ],
        },
    },
    profile: {
        id: "microchip/mcp2515-i-p-pdip18", name: "MCP2515-I/P (PDIP-18)", manufacturer: "Microchip", revision: "P package · top view, notch up",
        mcu: "MCP2515", logicVoltage: "VDD-relative host logic; 0.7×VDD SPI VIH, 0.85×VDD RESET VIH", inputVoltage: "2.7V-5.5V profile; see individual supply and bus domains",
        memory: "No simulated protocol memory or registers", usb: "No USB",
        gpioMaxCurrent: "No board current estimate or guaranteed rail budget; consult the exact circuit and datasheet", strappingPins: [],
        notes: ["Exact bare MCP2515-I/P 18-pin PDIP CAN 2.0B controller with SPI host interface; not an MCU and not a complete MCP2515/TJA1050 module.","TXCAN and RXCAN are logic connections to an external CAN transceiver, not CANH/CANL cable pins. Add a matching transceiver, crystal/clock, decoupling, termination and bus protection as required.","CS, RESET, INT, TXnRTS and buffer interrupt functions use active-low controls as specified. SPI inputs require 0.7×VDD HIGH and RESET requires 0.85×VDD HIGH; do not assume 3.3V control is valid at 5V VDD.","Maximum oscillator frequency depends on supply: up to 25MHz over 2.7–5.5V, up to 40MHz at 4.5–5.5V. Exact oscillator/CAN bit timing must be configured in actual firmware.","Reference only: no SPI registers, oscillator, CAN frames, filters, buffering, interrupts, arbitration or firmware execution model.","Schematic overview preserves the declared interface order; dimensions and placement are illustrative. No hardware adapter is supplied."],
        pins: [
            {"keys":["TXCAN"],"tags":[{"label":"TXCAN","category":"system"}],"gpioOutput":false},
            {"keys":["RXCAN"],"tags":[{"label":"RXCAN","category":"system"}],"gpioOutput":false},
            {"keys":["CLKOUT","SOF"],"tags":[{"label":"CLKOUT","category":"system"}],"gpioOutput":false},
            {"keys":["TX0RTS","nTX0RTS"],"tags":[{"label":"TX0RTS","category":"system"}],"gpioOutput":false},
            {"keys":["TX1RTS","nTX1RTS"],"tags":[{"label":"TX1RTS","category":"system"}],"gpioOutput":false},
            {"keys":["TX2RTS","nTX2RTS"],"tags":[{"label":"TX2RTS","category":"system"}],"gpioOutput":false},
            {"keys":["OSC2"],"tags":[{"label":"OSC2","category":"system"}],"gpioOutput":false},
            {"keys":["OSC1"],"tags":[{"label":"OSC1","category":"system"}],"gpioOutput":false},
            {"keys":["VSS"],"tags":[{"label":"VSS","category":"gnd"}],"gpioOutput":false},
            {"keys":["VDD"],"tags":[{"label":"VDD","category":"power"}],"gpioOutput":false},
            {"keys":["RESET","nRESET"],"tags":[{"label":"RESET","category":"system"}],"gpioOutput":false},
            {"keys":["CS","nCS"],"tags":[{"label":"CS","category":"spi"}],"gpioOutput":false},
            {"keys":["SO","MISO"],"tags":[{"label":"SO","category":"spi"}],"gpioOutput":false},
            {"keys":["SI","MOSI"],"tags":[{"label":"SI","category":"spi"}],"gpioOutput":false},
            {"keys":["SCK"],"tags":[{"label":"SCK","category":"spi"}],"gpioOutput":false},
            {"keys":["INT","nINT"],"tags":[{"label":"INT","category":"system"}],"gpioOutput":false},
            {"keys":["RX0BF"],"tags":[{"label":"RX0BF","category":"system"}],"gpioOutput":false},
            {"keys":["RX1BF"],"tags":[{"label":"RX1BF","category":"system"}],"gpioOutput":false},
        ],
    },
};
