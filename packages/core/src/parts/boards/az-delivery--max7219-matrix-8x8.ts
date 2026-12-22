import { uncharacterizedPeripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.az-delivery.de/en/products/64er-led-matrix-display
 * https://cdn.shopify.com/s/files/1/1509/1638/files/64er_LED_Matrix_Pinout.pdf?v=1608572354
 * https://cdn.shopify.com/s/files/1/1509/1638/files/64er_LED_Matrix_Datenblatt_AZ-Delivery_GmbH.pdf?v=1608572339
 * https://www.analog.com/media/en/technical-documentation/data-sheets/MAX7219-MAX7221.pdf
 */
const bonds: ReadonlyArray<readonly [string, string]> = [["VCC","VCC_OUT"],["GND","GND_OUT"],["CS","CS_OUT"],["CLK","CLK_OUT"]];
export const board: BoardDatabaseEntry = {
    catalogCategory: "display",
    id: "az-delivery/max7219-matrix-8x8", manufacturer: "AZ-Delivery", model: "MAX7219 8×8 Red Matrix Module (10-contact)", sku: "64er-led-matrix-display (product handle)",
    revision: "Manufacturer 2020 pinout · 50×32mm pictured module", silkscreenModel: "MAX7219", datasheetUrl: "https://www.az-delivery.de/en/products/64er-led-matrix-display",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false }, trace: () => bonds, power: { connections: () => bonds } },
    spec: {
    powerProfile: uncharacterizedPeripheral({
  "label": "MAX7219 8Ã—8 Red Matrix Module (10-contact) · explicit incomplete supply scope",
  "source": "https://www.az-delivery.de/en/products/64er-led-matrix-display",
  "conditions": "Matrix current depends on LED pattern, brightness, ISET and scan limit. The5V distribution path is retained; a fixed chip-idle number is not the assembled display draw.",
  "ports": [
    {
      "id": "VCC",
      "pinId": "VCC",
      "returnPinId": "GND",
      "nominalVoltageV": 5,
      "minVoltageV": 5.0,
      "maxVoltageV": 5.0,
      "reason": "Matrix current depends on LED pattern, brightness, ISET and scan limit. The5V distribution path is retained; a fixed chip-idle number is not the assembled display draw."
    }
  ],
  "connections": bonds
}),
        name: "MAX7219 8×8 Red Matrix Module (10-contact)", subtitle: "Carrier wiring reference", kind: "module", voltage: "5V",
        pins: {
            left: [
                pin("VCC", "VCC", {"role":"power_vcc","row":"INPUT.TOP","voltage":"5V"}),
                pin("GND", "GND", {"role":"gnd","row":"INPUT.2"}),
                pin("DIN", "DIN", {"role":"spi_mosi","row":"INPUT.3","aliases":["MOSI"],"voltage":"0V-5V"}),
                pin("CS", "CS", {"role":"spi_cs","row":"INPUT.4","aliases":["LOAD"],"voltage":"0V-5V"}),
                pin("CLK", "CLK", {"role":"spi_sck","row":"INPUT.BOTTOM","aliases":["SCK"],"voltage":"0V-5V"}),
            ],
            right: [
                pin("VCC_OUT", "VCC", {"role":"power_vcc","row":"OUTPUT.TOP","voltage":"5V"}),
                pin("GND_OUT", "GND", {"role":"gnd","row":"OUTPUT.2"}),
                pin("DOUT", "DOUT", {"role":"other","row":"OUTPUT.3","voltage":"0V-5V","note":"Cascade serial data output to next DIN; not a normal SPI MISO response."}),
                pin("CS_OUT", "CS", {"role":"other","row":"OUTPUT.4","voltage":"0V-5V"}),
                pin("CLK_OUT", "CLK", {"role":"other","row":"OUTPUT.BOTTOM","voltage":"0V-5V"}),
            ],
        },
    },
    profile: {
        id: "az-delivery/max7219-matrix-8x8", name: "MAX7219 8×8 Red Matrix Module (10-contact)", manufacturer: "AZ-Delivery", revision: "Manufacturer 2020 pinout · 50×32mm pictured module",
        mcu: "MAX7219", logicVoltage: "5V planning profile; MAX7219 VIH ≥3.5V requires suitable level shifting from 3.3V", inputVoltage: "5V profile; see individual supply domains and source discrepancies",
        memory: "No simulated registers or programmable execution", usb: "No USB; reference only",
        gpioMaxCurrent: "No carrier draw or rail-current estimate; consult documented load, thermal and supply conditions", strappingPins: [],
        notes: ["Exact assembled module shown in AZ-Delivery's 2020 ten-contact pinout, input header left VCC,GND,DIN,CS,CLK and output header right VCC,GND,DOUT,CS,CLK. Product handle is recorded for source identity and is not claimed to be a manufacturer IC order number. This is not the DFRobot DFR0202 seven-color RGB module, an HT16K33 I2C display or a four-matrix panel.","The vendor module document advertises 3.3–5V operation and depicts 3.3V Pi wiring, but a genuine MAX7219 datasheet specifies 4–5.5V supply and 3.5V minimum logic HIGH. This catalog deliberately uses a 5V supply profile with appropriate logic translation for 3.3V hosts; vendor examples do not guarantee chip thresholds across hardware revisions.","DOUT cascades to next module DIN. It is not shorted to DIN and is not an addressed SPI reply. CLK/CS, VCC and GND are shared through the documented cascade contacts. MAX7219 LOAD latches on rising edge; do not substitute MAX7221's exact clock-gating behavior.","Reference only: no display RAM, scanning, brightness, pixel output or serial protocol model. Only four verified shared connector nets are modeled; DOUT/DIN remain separate. Revisions may change physical pin designations: compare your board to the cited pinout.","Reference only: catalog metadata supplies no hardware adapter or firmware execution. Schematic placement is illustrative; use cited connector/pad identities."],
        pins: [
            {"keys":["VCC"],"tags":[{"label":"VCC","category":"power"}],"gpioOutput":false},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["DIN","MOSI"],"tags":[{"label":"DIN","category":"spi"}],"gpioOutput":false},
            {"keys":["CS","LOAD"],"tags":[{"label":"CS","category":"spi"}],"gpioOutput":false},
            {"keys":["CLK","SCK"],"tags":[{"label":"CLK","category":"spi"}],"gpioOutput":false},
            {"keys":["VCC_OUT"],"tags":[{"label":"VCC","category":"power"}],"gpioOutput":false},
            {"keys":["GND_OUT"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["DOUT"],"tags":[{"label":"DOUT","category":"system"}],"gpioOutput":false,"note":"Cascade serial data output to next DIN; not a normal SPI MISO response."},
            {"keys":["CS_OUT"],"tags":[{"label":"CS","category":"system"}],"gpioOutput":false},
            {"keys":["CLK_OUT"],"tags":[{"label":"CLK","category":"system"}],"gpioOutput":false},
        ],
    },
    simulation: { connections: () => bonds, continuity: () => bonds, stamp: ({ resistor }) => { for (const [a, b] of bonds) resistor(a, b, 0.01); } },
};
