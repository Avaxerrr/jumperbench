import { uncharacterizedPeripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.waveshare.net/w/upload/0/07/NRF24L01-RF-Board-UserManual.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "waveshare/nrf24l01-rf-board-a",
    silkscreenModel: "NRF24L01 (A)",
    manufacturer: "Waveshare",
    model: "NRF24L01 RF Board (A)",
    sku: "NRF24L01 RF Board (A)",
    revision: "Manufacturer manual v1.1 (2015-05-27) · A header",
    datasheetUrl: "https://www.waveshare.net/w/upload/0/07/NRF24L01-RF-Board-UserManual.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
    powerProfile: uncharacterizedPeripheral({
  "label": "NRF24L01 RF Board (A) · explicit incomplete supply scope",
  "source": "https://www.waveshare.net/w/upload/0/07/NRF24L01-RF-Board-UserManual.pdf",
  "conditions": "The RF Board A documentation does not establish every populated silicon revision or complete module RX/TX/rate/retry current. Do not substitute nRF24L01+ or PA/LNA figures for this exact assembly.",
  "ports": [
    {
      "id": "VCC",
      "pinId": "VCC",
      "returnPinId": "GND",
      "nominalVoltageV": 3.3,
      "minVoltageV": 1.9,
      "maxVoltageV": 3.6,
      "reason": "The RF Board A documentation does not establish every populated silicon revision or complete module RX/TX/rate/retry current. Do not substitute nRF24L01+ or PA/LNA figures for this exact assembly."
    }
  ]
}),
        name: "NRF24L01 RF Board (A)",
        subtitle: "Radio transceiver · Reference only",
        kind: "module",
        voltage: "1.9V-3.6V",
        pins: {
            left: [
                pin("IRQ", "IRQ", {"role":"other","row":"8","aliases":["nIRQ"],"voltage":"0V-3.3V"}),
                pin("MOSI", "MOSI", {"role":"spi_mosi","row":"6","voltage":"0V-3.3V"}),
                pin("CSN", "CSN", {"role":"spi_cs","row":"4","aliases":["nCSN","CS"],"voltage":"0V-3.3V"}),
                pin("VCC", "VCC", {"role":"power_vcc","row":"2","voltage":"1.9V-3.6V"}),
            ],
            right: [
                pin("MISO", "MISO", {"role":"spi_miso","row":"7","voltage":"0V-3.3V"}),
                pin("SCK", "SCK", {"role":"spi_sck","row":"5","voltage":"0V-3.3V"}),
                pin("CE", "CE", {"role":"gpio","row":"3","voltage":"0V-3.3V"}),
                pin("GND", "GND", {"role":"gnd","row":"1"}),
            ],
        },
    },
    profile: {
        id: "waveshare/nrf24l01-rf-board-a",
        name: "NRF24L01 RF Board (A)",
        manufacturer: "Waveshare",
        revision: "Manufacturer manual v1.1 (2015-05-27) · A header",
        mcu: "NRF24L01 (A)",
        logicVoltage: "3.3V interface planning policy; outputs follow the actual radio supply",
        inputVoltage: "1.9V-3.6V operating supply; see individual pin domains",
        memory: "Radio registers and packet buffers; no simulated storage",
        usb: "No USB; reference only",
        gpioMaxCurrent: "No board current estimate; consult source and allow for external loads or radio bursts",
        strappingPins: [],
        notes: ["Exact Waveshare RF Board (A) vertical-header manual, not B, C PA/LNA, a generic black eight-pin module or a bare Nordic IC. Manual names A NRF24L01; a plus-suffix chip is not guaranteed for every A revision.","Pins 1–8 are GND, VCC, CE, CSN, SCK, MOSI, MISO, IRQ. Manual view with antenna left shows header columns 8/6/4/2 and 7/5/3/1 top-to-bottom; the overview separates those columns illustratively.","Supply is 1.9–3.6V. Use a clean decoupled 3.3V supply; never 5V VCC. Catalog signals use a conservative 3.3V planning ceiling rather than extending chip-level 5V tolerance to unknown board revisions.","CSN and IRQ are active-low; CE controls the radio state separately from SPI selection. No RF link, packet exchange, addressing, retries, range or Nordic firmware execution is simulated.","Reference only: pinout and wiring metadata. No hardware adapter or firmware execution is provided by catalog presence.","The schematic overview preserves cited connector numbering; board placement and dimensions are illustrative."],
        pins: [
            {"keys":["IRQ","nIRQ"],"tags":[{"label":"IRQ","category":"system"}],"gpioOutput":false},
            {"keys":["MOSI"],"tags":[{"label":"MOSI","category":"spi"}],"gpioOutput":false},
            {"keys":["CSN","nCSN","CS"],"tags":[{"label":"CSN","category":"spi"}],"gpioOutput":false},
            {"keys":["VCC"],"tags":[{"label":"VCC","category":"power"}],"gpioOutput":false},
            {"keys":["MISO"],"tags":[{"label":"MISO","category":"spi"}],"gpioOutput":false},
            {"keys":["SCK"],"tags":[{"label":"SCK","category":"spi"}],"gpioOutput":false},
            {"keys":["CE"],"tags":[{"label":"CE","category":"system"}],"gpioOutput":false},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
        ],
    },
};
