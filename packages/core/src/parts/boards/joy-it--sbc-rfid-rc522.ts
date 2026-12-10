import { uncharacterizedPeripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://joy-it.net/en/products/SBC-RFID-RC522
 * https://joy-it.net/files/files/Produkte/SBC-RFID-RC522/SBC-RFID-RC522_Manual_2024-04-23.pdf
 * https://joy-it.net/files/files/Produkte/SBC-RFID-RC522/SBC-RFID-RC522%20(4).png
 */
export const board: BoardDatabaseEntry = {
    id: "joy-it/sbc-rfid-rc522", manufacturer: "Joy-IT", model: "SBC-RFID-RC522 SPI Reader Module", sku: "SBC-RFID-RC522",
    revision: "Manufacturer black PCB marked 2012/10/12 · manual 2024-04-23", silkscreenModel: "NXP MFRC522", datasheetUrl: "https://joy-it.net/en/products/SBC-RFID-RC522",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
    powerProfile: uncharacterizedPeripheral({
  "label": "SBC-RFID-RC522 SPI Reader Module · explicit incomplete supply scope",
  "source": "https://joy-it.net/en/products/SBC-RFID-RC522",
  "conditions": "Antenna matching, oscillator, RF duty and populated carrier circuitry determine the complete reader draw. Bare MFRC522 per-domain figures do not characterize this exact assembled reader.",
  "ports": [
    {
      "id": "VCC",
      "pinId": "VCC",
      "returnPinId": "GND",
      "nominalVoltageV": 3.3,
      "minVoltageV": 3.3,
      "maxVoltageV": 3.3,
      "reason": "Antenna matching, oscillator, RF duty and populated carrier circuitry determine the complete reader draw. Bare MFRC522 per-domain figures do not characterize this exact assembled reader."
    }
  ]
}),
        visual: "module-overview",

        // Appearance: https://joy-it.net/en/products/SBC-RFID-RC522 (selected product photograph; coarse PCB hue only).
        color: "#202329",
        name: "SBC-RFID-RC522 SPI Reader Module", subtitle: "Carrier wiring reference", kind: "module", voltage: "3.3V",
        pins: {
            top: [
                pin("VCC", "VCC", {"role":"power_vcc","row":"HEADER.1","voltage":"3.3V"}),
                pin("RST", "RST", {"role":"other","row":"HEADER.2","voltage":"0V-3.3V","note":"Active-low reset/power-down input."}),
                pin("GND", "GND", {"role":"gnd","row":"HEADER.3"}),
                pin("MISO", "MISO", {"role":"spi_miso","row":"HEADER.4","voltage":"0V-3.3V"}),
                pin("MOSI", "MOSI", {"role":"spi_mosi","row":"HEADER.5","voltage":"0V-3.3V"}),
                pin("SCK", "SCK", {"role":"spi_sck","row":"HEADER.6","voltage":"0V-3.3V"}),
                pin("NSS", "NSS", {"role":"spi_cs","row":"HEADER.7","aliases":["CS","SS"],"voltage":"0V-3.3V","note":"SPI slave select, active-low. This exact board prints NSS, not SDA."}),
                pin("IRQ", "IRQ", {"role":"other","row":"HEADER.8","voltage":"0V-3.3V","note":"Interrupt output; not an input GPIO."}),
            ],
        },
    },
    profile: {
        id: "joy-it/sbc-rfid-rc522", name: "SBC-RFID-RC522 SPI Reader Module", manufacturer: "Joy-IT", revision: "Manufacturer black PCB marked 2012/10/12 · manual 2024-04-23",
        mcu: "NXP MFRC522", logicVoltage: "3.3V only; level-shift 5V-host output lines", inputVoltage: "3.3V profile; see individual supply domains and source discrepancies",
        memory: "No simulated registers or programmable execution", usb: "No USB; reference only",
        gpioMaxCurrent: "No carrier draw or rail-current estimate; consult documented load, thermal and supply conditions", strappingPins: [],
        notes: ["Exact Joy-IT SBC-RFID-RC522 black carrier, not an assumed Waveshare SKU or generic blue clone. Manufacturer front photo and manual independently agree on header left-to-right VCC,RST,GND,MISO,MOSI,SCK,NSS,IRQ with the antenna below the header. The printed PCB date identifies the photographed layout, not the date every unit was manufactured.","The unusual IRQ-at-end order differs from many common RC522 carriers; never transfer their pin order here. Operates at 3.3V and SPI per manufacturer. Level-shift 5V host outputs, including clock, data, select and reset. A board listed Arduino-compatible does not imply 5V-tolerant pins.","NSS is chip select; it is not an I2C SDA connection in this assembled carrier. Do not inherit the bare MFRC522's multiple interface choices or claim every RFID-RC522 clone uses this pin table.","Reference only: no SPI registers, RF field, UID/card reading, authentication, tag memory or antenna/range model. Catalog presence supplies no RFID hardware adapter.","Reference only: catalog metadata supplies no hardware adapter or firmware execution. Schematic placement is illustrative; use cited connector/pad identities."],
        pins: [
            {"keys":["VCC"],"tags":[{"label":"VCC","category":"power"}],"gpioOutput":false},
            {"keys":["RST"],"tags":[{"label":"RST","category":"system"}],"gpioOutput":false,"note":"Active-low reset/power-down input."},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["MISO"],"tags":[{"label":"MISO","category":"spi"}],"gpioOutput":false},
            {"keys":["MOSI"],"tags":[{"label":"MOSI","category":"spi"}],"gpioOutput":false},
            {"keys":["SCK"],"tags":[{"label":"SCK","category":"spi"}],"gpioOutput":false},
            {"keys":["NSS","CS","SS"],"tags":[{"label":"NSS","category":"spi"}],"gpioOutput":false,"note":"SPI slave select, active-low. This exact board prints NSS, not SDA."},
            {"keys":["IRQ"],"tags":[{"label":"IRQ","category":"system"}],"gpioOutput":false,"note":"Interrupt output; not an input GPIO."},
        ],
    },
};
