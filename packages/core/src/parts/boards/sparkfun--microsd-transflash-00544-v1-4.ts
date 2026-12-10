import { uncharacterizedPeripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin } from "../../database/types.js";

/** Primary references:
 * https://sparkfun.com/datasheets/BreakoutBoards/microSD-Breakout-v14.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "sparkfun/microsd-transflash-00544-v1-4",
    silkscreenModel: "microSD",
    manufacturer: "SparkFun",
    model: "microSD Transflash Breakout (BOB-00544 v1.4)",
    sku: "BOB-00544",
    revision: "v1.4 · JP1 logical pin order",
    datasheetUrl: "https://sparkfun.com/datasheets/BreakoutBoards/microSD-Breakout-v14.pdf",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false } },
    spec: {
    powerProfile: uncharacterizedPeripheral({
  "label": "microSD Transflash Breakout (BOB-00544 v1.4) · explicit incomplete supply scope",
  "source": "https://sparkfun.com/datasheets/BreakoutBoards/microSD-Breakout-v14.pdf",
  "conditions": "The inserted card receives power directly. Card identity, capacity, operation and current bursts are unspecified; a passive connector does not predict card consumption.",
  "ports": [
    {
      "id": "VCC",
      "pinId": "VCC",
      "returnPinId": "GND",
      "nominalVoltageV": 3.3,
      "minVoltageV": 3.3,
      "maxVoltageV": 3.3,
      "reason": "The inserted card receives power directly. Card identity, capacity, operation and current bursts are unspecified; a passive connector does not predict card consumption."
    }
  ]
}),
        visual: "module-overview",

        // Appearance: https://www.sparkfun.com/sparkfun-microsd-transflash-breakout.html (selected product photograph; coarse PCB hue only).
        color: "#B91C1C",
        name: "microSD Transflash Breakout (BOB-00544 v1.4)",
        subtitle: "Removable storage · Reference only",
        kind: "module",
        voltage: "3.3V",
        pins: {
            left: [
                pin("CS", "CS", {"role":"spi_cs","row":"JP1.1","aliases":["DAT3"],"voltage":"3.3V"}),
                pin("DI", "DI", {"role":"spi_mosi","row":"JP1.2","aliases":["MOSI","CMD"],"voltage":"3.3V"}),
                pin("VCC", "VCC", {"role":"power_vcc","row":"JP1.3","voltage":"3.3V"}),
                pin("SCK", "SCK", {"role":"spi_sck","row":"JP1.4","aliases":["CLK"],"voltage":"3.3V"}),
                pin("GND", "GND", {"role":"gnd","row":"JP1.5"}),
                pin("DO", "DO", {"role":"spi_miso","row":"JP1.6","aliases":["MISO","DAT0"],"voltage":"3.3V"}),
                pin("CD", "CD", {"role":"other","row":"JP1.7","aliases":["CARD_DETECT"],"voltage":"3.3V","note":"Socket card-detect contact; add a pull-up. Detection switching is not simulated."}),
            ],
        },
    },
    profile: {
        id: "sparkfun/microsd-transflash-00544-v1-4",
        name: "microSD Transflash Breakout (BOB-00544 v1.4)",
        manufacturer: "SparkFun",
        revision: "v1.4 · JP1 logical pin order",
        mcu: "microSD",
        logicVoltage: "3.3V interface; no level shifter",
        inputVoltage: "3.3V operating supply; see individual pin domains",
        memory: "External removable microSD card; no card or simulated filesystem included",
        usb: "No USB; reference only",
        gpioMaxCurrent: "No board current estimate; consult source and allow for external loads or radio bursts",
        strappingPins: [],
        notes: ["Exact SparkFun BOB-00544 v1.4, a passive microSD socket breakout. JP1 pins 1–7 follow the cited schematic; a card and host firmware are required.","VCC connects directly to the card supply: use a regulated 3.3V supply and suitable decoupling. No onboard regulator or level shifter; do not connect 5V supply or 5V SPI logic.","DI is card data input (host MOSI), DO is card data output (host MISO), CS is active-low and SCK is clock. CD exposes the socket card-detect contact, whose other side is grounded; add an appropriate pull-up.","Card-detect switching, SPI/SD protocol, card power-up current, blocks and filesystem are not simulated.","Reference only: pinout and wiring metadata. No hardware adapter or firmware execution is provided by catalog presence.","The schematic overview preserves cited connector numbering; board placement and dimensions are illustrative."],
        pins: [
            {"keys":["CS","DAT3"],"tags":[{"label":"CS","category":"spi"}],"gpioOutput":false},
            {"keys":["DI","MOSI","CMD"],"tags":[{"label":"DI","category":"spi"}],"gpioOutput":false},
            {"keys":["VCC"],"tags":[{"label":"VCC","category":"power"}],"gpioOutput":false},
            {"keys":["SCK","CLK"],"tags":[{"label":"SCK","category":"spi"}],"gpioOutput":false},
            {"keys":["GND"],"tags":[{"label":"GND","category":"gnd"}],"gpioOutput":false},
            {"keys":["DO","MISO","DAT0"],"tags":[{"label":"DO","category":"spi"}],"gpioOutput":false},
            {"keys":["CD","CARD_DETECT"],"tags":[{"label":"CD","category":"system"}],"gpioOutput":false,"note":"Socket card-detect contact; add a pull-up. Detection switching is not simulated."},
        ],
    },
};
