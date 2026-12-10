import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://www.adafruit.com/product/3072
 * https://github.com/adafruit/Adafruit-RFM-LoRa-Radio-Breakout-PCB/blob/master/Adafruit%20RFM%2BLoRa%20Breakout.brd
 * https://learn.adafruit.com/adafruit-rfm69hcw-and-rfm96-rfm95-rfm98-lora-packet-padio-breakouts/pinouts
 * https://cdn-shop.adafruit.com/product-files/3179/sx1276_77_78_79.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "adafruit/rfm95w-lora-breakout-3072",
    silkscreenModel: "RFM95W 900MHz",
    manufacturer: "Adafruit",
    model: "RFM95W LoRa Breakout 868/915MHz (#3072)",
    sku: "3072",
    revision: "PID 3072 · shared Eagle header layout",
    datasheetUrl: "https://www.adafruit.com/product/3072",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
    powerProfile: peripheralCurrentProfile({
  "label": "RFM95W carrier · selected RF module contribution",
  "source": "https://www.hoperf.com/uploads/RFM95W-V2.0_1695351437.pdf",
  "conditions": "HopeRF RFM95W Table9 higher-band LoRa/LnaBoostoff module RX10.3mA at125kHz,11.1mA at250kHz and12.6mA at500kHz; PA_BOOST17dBm TX90mA with the specified impedance transformation. Typical-only selected module scenarios, not measured full carrier draw or maximum peaks. Equalpeak copies the selected typical scenario. Linear regulator input carries the module current plus separately unknown carrier overhead; firmware/RF link is not executed.",
  "port": {
    "id": "supply",
    "pinId": "VIN",
    "returnPinId": "GND",
    "nominalVoltageV": 3.3,
    "minVoltageV": 3.2,
    "maxVoltageV": 6
  },
  "modes": [
    {
      "id": "rx-125khz-typical",
      "label": "RX125kHz · indicative module current",
      "typicalMa": 10.3,
      "peakMa": 10.3
    },
    {
      "id": "rx-250khz-typical",
      "label": "RX250kHz · indicative module current",
      "typicalMa": 11.1,
      "peakMa": 11.1
    },
    {
      "id": "rx-500khz-typical",
      "label": "RX500kHz · indicative module current",
      "typicalMa": 12.6,
      "peakMa": 12.6
    },
    {
      "id": "tx-17dbm-typical",
      "label": "TX17dBm · indicative PA_BOOST condition",
      "typicalMa": 90,
      "peakMa": 90
    }
  ],
  "auxiliary": [
    {
      "id": "assembly-overhead",
      "pinId": "VIN",
      "returnPinId": "GND",
      "nominalVoltageV": 3.3,
      "minVoltageV": 3.2,
      "maxVoltageV": 6,
      "reason": "Regulator quiescent/dropout, LED, signal loading and populated carrier tolerances are not independently characterized. Radio pulses/antenna mismatch are not inferred from a typical current table."
    }
  ]
}),
        visual: "module-overview",

    // Appearance: https://www.adafruit.com/product/3072 (product photograph; coarse PCB hue, not a calibrated color).
    color: "#1565A8",
        name: "RFM95W LoRa Breakout 868/915MHz (#3072)",
        subtitle: "Radio transceiver · Reference only",
        kind: "module",
        voltage: "3.3V-6V",
        pins: {
            bottom: [
                pin("VIN", "VIN", {"role":"power_vin","row":"JP3.1","voltage":"3.3V-6V"}),
                pin("GND", "GND", {"role":"gnd","row":"JP3.2"}),
                pin("EN", "EN", {"role":"gpio","row":"JP3.3","voltage":"0V-6V"}),
                pin("G0", "G0", {"role":"other","row":"JP3.4","aliases":["DIO0","IRQ"],"voltage":"0V-3.3V"}),
                pin("SCK", "SCK", {"role":"spi_sck","row":"JP3.5","voltage":"0V-5V"}),
                pin("MISO", "MISO", {"role":"spi_miso","row":"JP3.6","voltage":"0V-3.3V"}),
                pin("MOSI", "MOSI", {"role":"spi_mosi","row":"JP3.7","voltage":"0V-5V"}),
                pin("CS", "CS", {"role":"spi_cs","row":"JP3.8","aliases":["NSS"],"voltage":"0V-5V"}),
                pin("RST", "RST", {"role":"gpio","row":"JP3.9","aliases":["NRESET","nRST"],"voltage":"0V-5V","note":"RFM95W active-low reset; LOW pulse then release, per Semtech section 7.2.2."}),
            ],
            top: [
                pin("G1", "G1", {"role":"other","row":"JP1.1","aliases":["DIO1"],"voltage":"0V-3.3V"}),
                pin("G2", "G2", {"role":"other","row":"JP1.2","aliases":["DIO2"],"voltage":"0V-3.3V"}),
                pin("G3", "G3", {"role":"other","row":"JP1.3","aliases":["DIO3"],"voltage":"0V-3.3V"}),
                pin("G4", "G4", {"role":"other","row":"JP1.4","aliases":["DIO4"],"voltage":"0V-3.3V"}),
                pin("G5", "G5", {"role":"other","row":"JP1.5","aliases":["DIO5"],"voltage":"0V-3.3V"}),
                pin("ANT", "ANT", {"role":"other","row":"JP2.1"}),
            ],
        },
    },
    profile: {
        id: "adafruit/rfm95w-lora-breakout-3072",
        name: "RFM95W LoRa Breakout 868/915MHz (#3072)",
        manufacturer: "Adafruit",
        revision: "PID 3072 · shared Eagle header layout",
        mcu: "RFM95W 900MHz",
        logicVoltage: "3.3V radio; SCK/MOSI/CS/RST level-shifted for 3–5V hosts; MISO and DIO remain 3.3V",
        inputVoltage: "3.3V-6V operating supply; see individual pin domains",
        memory: "Radio FIFO/registers; no simulated packet store",
        usb: "No USB; reference only",
        gpioMaxCurrent: "No board current estimate; consult source and allow for external loads or radio bursts",
        strappingPins: [],
        notes: ["Exact Adafruit PID 3072 carrier for 868/915MHz RFM95W, not 433MHz RFM96W, bare SX1276 or a Feather. Product revisions retain this pinout; regulator substitutions do not imply a usable external output rail.","VIN 3.3–6V feeds the onboard regulator. EN is pulled to VIN and LOW disables regulator power. Input SCK/MOSI/CS/RST are level-shifted; MISO and G0–G5 remain 3.3V. Provide a supply capable of radio bursts.","RFM95W reset is active-low: pulse RST LOW, then release. Semtech section 7.2.2 governs this; the shared guide reset paragraph describes the opposite RFM69 polarity and must not be applied here.","JP3 bottom pins 1–9 are VIN,GND,EN,G0,SCK,MISO,MOSI,CS,RST. JP1 top pins 1–5 are G1–G5. ANT is the JP2 wire-antenna pad; use a matched antenna and appropriate RF band configuration.","Reference only: no regulator transfer, SPI registers, RF packets, LoRaWAN stack, antenna matching or radio range model.","Reference only: pinout and wiring metadata. No hardware adapter or firmware execution is provided by catalog presence.","The schematic overview preserves cited connector numbering; board placement and dimensions are illustrative."],
        pins: [
            {"keys":["VIN"],"tags":[{"label":"VIN","category":"power"}],"gpioOutput":false},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["EN"],"tags":[{"label":"EN","category":"system"}],"gpioOutput":false},
            {"keys":["G0","DIO0","IRQ"],"tags":[{"label":"G0","category":"system"}],"gpioOutput":false},
            {"keys":["SCK"],"tags":[{"label":"SCK","category":"spi"}],"gpioOutput":false},
            {"keys":["MISO"],"tags":[{"label":"MISO","category":"spi"}],"gpioOutput":false},
            {"keys":["MOSI"],"tags":[{"label":"MOSI","category":"spi"}],"gpioOutput":false},
            {"keys":["CS","NSS"],"tags":[{"label":"CS","category":"spi"}],"gpioOutput":false},
            {"keys":["RST","NRESET","nRST"],"tags":[{"label":"RST","category":"system"}],"gpioOutput":false,"note":"RFM95W active-low reset; LOW pulse then release, per Semtech section 7.2.2."},
            {"keys":["G1","DIO1"],"tags":[{"label":"G1","category":"system"}],"gpioOutput":false},
            {"keys":["G2","DIO2"],"tags":[{"label":"G2","category":"system"}],"gpioOutput":false},
            {"keys":["G3","DIO3"],"tags":[{"label":"G3","category":"system"}],"gpioOutput":false},
            {"keys":["G4","DIO4"],"tags":[{"label":"G4","category":"system"}],"gpioOutput":false},
            {"keys":["G5","DIO5"],"tags":[{"label":"G5","category":"system"}],"gpioOutput":false},
            {"keys":["ANT"],"tags":[{"label":"ANT","category":"system"}],"gpioOutput":false},
        ],
    },
};
