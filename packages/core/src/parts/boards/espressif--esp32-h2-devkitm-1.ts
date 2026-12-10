import { attachEspressifBoardPower } from "./espressifBoardPower.js";
// PCB appearance only, related carrier photo in current guide: https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32h2/_images/esp32-h2-devkitm-1-45.png
// Guide photos include v1.2; the selected v1.3 electrical assembly is defined by its own schematic references below.
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

const id = "espressif/esp32-h2-devkitm-1-v1-3-n4s";

/**
 * ESP32-H2-DevKitM-1-N4S: PCB-antenna MINI-1, 4 MB flash, v1.3 schematic baseline.
 * Component-side view, antenna above / USB sockets below: J1 left, J3 right,
 * each listed in physical position order 1–15. Factory J5 shunt is assumed.
 * Sources:
 * https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32h2/esp32-h2-devkitm-1/user_guide.html
 * https://dl.espressif.com/dl/schematics/esp32-h2-devkitm-1_v1.3_schematics.pdf
 * https://documentation.espressif.com/esp32-h2-mini-1_mini-1u_datasheet_en.pdf
 * https://documentation.espressif.com/esp32-h2_datasheet_en.pdf
 *
 * v1.3 (PW >= PW-2024-02-0362) fits the 32.768 kHz crystal and leaves R26/R27
 * unpopulated. Header J1.7/J1.8 therefore do not expose module GPIO13/GPIO14.
 * Chip pads 15/16 are GPIO13/14, not GPIO15/16. Native J4 VBUS feeds the board's
 * 5 V rail through D7; J2 UART VBUS feeds it through D1. No whole-board draw,
 * peripheral rail budget, hardware adapter or firmware execution is asserted.
 */
export const board: BoardDatabaseEntry = {
    id,
    firmware: { family: "esp32" },
    definition: { terminals: { fixed: true }, power: { usb: true } },
    manufacturer: "Espressif Systems",
    model: "ESP32-H2-DevKitM-1-N4S",
    revision: "v1.3 schematic baseline · ESP32-H2-MINI-1 · PCB antenna",
    sku: "ESP32-H2-DevKitM-1-N4S",
    datasheetUrl: "https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32h2/esp32-h2-devkitm-1/user_guide.html",
    silkscreenModel: "ESP32-H2-MINI-1",
    spec: {
        color: "#242629",
        name: "ESP32-H2-DevKitM-1 (N4S v1.3)",
        subtitle: "4 MB flash · BLE / 802.15.4 · Dual USB-C",
        kind: "mcu",
        visual: "esp32-c6-devkitc",
        voltage: "3.3V",
        pins: {
            left: [
                pin("3V3", "3V3", { role: "power_3v3", voltage: "3.3V", row: "J1.1", note: "ESP_3V3 module rail; factory J5 shunt installed. Header power is an alternative to USB/5V powering." }),
                pin("RST", "RST", { role: "other", voltage: "3.3V", row: "J1.2", aliases: ["EN", "CHIP_EN", "CHIP_PU"], note: "Chip-enable/reset input; LOW disables the chip. Not a general-purpose output." }),
                pin("GPIO0", "0", { role: "gpio", voltage: "3.3V", row: "J1.3", aliases: ["0", "IO0", "FSPIQ"] }),
                pin("GPIO1", "1", { role: "analog", voltage: "3.3V", row: "J1.4", aliases: ["1", "IO1", "ADC1_CH0", "FSPICS0"] }),
                pin("GPIO2", "2", { role: "analog", voltage: "3.3V", row: "J1.5", aliases: ["2", "IO2", "ADC1_CH1", "FSPIWP", "MTMS"] }),
                pin("GPIO3", "3", { role: "analog", voltage: "3.3V", row: "J1.6", aliases: ["3", "IO3", "ADC1_CH2", "FSPIHD", "MTDO"] }),
                pin("NC_J1_7", "13/N", { role: "other", row: "J1.7", unused: true, note: "Isolated header position on v1.3: R26 is unpopulated. Module GPIO13 / XTAL_32K_P is used by the fitted 32.768 kHz crystal; this header is not GPIO13." }),
                pin("NC_J1_8", "14/N", { role: "other", row: "J1.8", unused: true, note: "Isolated header position on v1.3: R27 is unpopulated. Module GPIO14 / XTAL_32K_N is used by the fitted 32.768 kHz crystal; this header is not GPIO14." }),
                pin("GPIO4", "4", { role: "analog", voltage: "3.3V", row: "J1.9", aliases: ["4", "IO4", "ADC1_CH3", "FSPICLK", "MTCK"] }),
                pin("GPIO5", "5", { role: "analog", voltage: "3.3V", row: "J1.10", aliases: ["5", "IO5", "ADC1_CH4", "FSPID", "MTDI"] }),
                pin("NC_J1_11", "NC", { role: "other", row: "J1.11", unused: true, note: "No connection; not a GPIO or ground." }),
                pin("VBAT", "VBAT", { role: "power_3v3", voltage: "3.3V", row: "J1.12", note: "Module VBAT supply, tied internally to 3V3 in the stock module. External battery operation requires isolation/modification; only 3.0–3.6V, never a full-charge 4.2V Li-ion cell directly." }),
                pin("GND", "G", { role: "gnd", row: "J1.13" }),
                pin("5V", "5V", { role: "power_5v", voltage: "5V", row: "J1.14", note: "Board 5V rail. Choose header power or USB power; do not combine independent supply modes." }),
                pin("GND_2", "G", { role: "gnd", row: "J1.15" }),
            ],
            right: [
                pin("GND_R", "G", { role: "gnd", row: "J3.1" }),
                pin("GPIO24", "TX", { role: "uart_tx", voltage: "3.3V", row: "J3.2", aliases: ["IO24", "TX", "U0TXD", "FSPICS2"], note: "UART0 TX, also connected to the onboard CP2102N bridge." }),
                pin("GPIO23", "RX", { role: "uart_rx", voltage: "3.3V", row: "J3.3", aliases: ["IO23", "RX", "U0RXD", "FSPICS1"], note: "UART0 RX, connected to bridge TX through R7 (470 ohms on v1.3); avoid competing external transmitters." }),
                pin("GPIO10", "10", { role: "gpio", voltage: "3.3V", row: "J3.4", aliases: ["10", "IO10", "ZCD0"], note: "Analog pad voltage comparator alternate function; not an ADC channel." }),
                pin("GPIO11", "11", { role: "gpio", voltage: "3.3V", row: "J3.5", aliases: ["11", "IO11", "ZCD1"], note: "Analog pad voltage comparator alternate function; not an ADC channel." }),
                pin("GPIO25", "25", { role: "gpio", voltage: "3.3V", row: "J3.6", aliases: ["25", "IO25", "FSPICS3"], note: "JTAG-source strapping input; selection also depends on eFuse configuration." }),
                pin("GPIO12", "12", { role: "gpio", voltage: "3.3V", row: "J3.7", aliases: ["12", "IO12"], note: "Low-power GPIO in the VBAT / VDDA_PMU supply domain; stock module ties VBAT to 3V3." }),
                pin("GPIO8", "8", { role: "gpio", voltage: "3.3V", row: "J3.8", aliases: ["8", "IO8", "RGB_LED", "LOG"], note: "Onboard RGB LED control and boot/ROM-print strap; board pull-up fitted. Must be HIGH with GPIO9 LOW for joint download boot." }),
                pin("GPIO22", "22", { role: "gpio", voltage: "3.3V", row: "J3.9", aliases: ["22", "IO22"] }),
                pin("GND_R2", "G", { role: "gnd", row: "J3.10" }),
                pin("GPIO9", "9", { role: "gpio", voltage: "3.3V", row: "J3.11", aliases: ["9", "IO9", "BOOT"], note: "BOOT button and boot-mode strap. Weak pull-up; LOW at reset with GPIO8 HIGH selects joint UART/USB download boot." }),
                pin("GND_R3", "G", { role: "gnd", row: "J3.12" }),
                pin("GPIO27", "27", { role: "gpio", voltage: "3.3V", row: "J3.13", aliases: ["27", "IO27", "USB_D+", "FSPICS5"], note: "Fixed USB Serial/JTAG D+ connection, shared with native USB-C J4; reconfiguration is needed before GPIO use." }),
                pin("GPIO26", "26", { role: "gpio", voltage: "3.3V", row: "J3.14", aliases: ["26", "IO26", "USB_D-", "FSPICS4"], note: "Fixed USB Serial/JTAG D− connection, shared with native USB-C J4; reconfiguration is needed before GPIO use." }),
                pin("GND_R4", "G", { role: "gnd", row: "J3.15" }),
            ],
            bottom: [
                pin("USB", "UART USB-C", { role: "usb_power", voltage: "5V", aliases: ["USB_UART", "J2"], note: "J2: 5V board power through D1 and UART0 data through the CP2102N bridge; not native USB data." }),
                pin("USB_NATIVE", "H2 USB-C", { role: "usb_power", voltage: "5V", aliases: ["J4"], note: "J4: USB Serial/JTAG on GPIO26 D− / GPIO27 D+; VBUS also supplies the board 5V rail through D7 in the v1.3 schematic. Not USB-OTG." }),
            ],
        },
    },
    profile: {
        id,
        name: "Espressif ESP32-H2-DevKitM-1-N4S (v1.3)",
        manufacturer: "Espressif Systems",
        revision: "v1.3 schematic baseline · PW-2024-02-0362 and later",
        mcu: "ESP32-H2 · RISC-V up to 96 MHz · Bluetooth LE / IEEE 802.15.4",
        logicVoltage: "3.3V GPIO; not 5V tolerant",
        inputVoltage: "USB-C, 5V headers, or regulated 3.3V headers; choose one supply mode",
        memory: "4 MB in-package flash · no PSRAM · 320 KB SRAM + 4 KB LP memory",
        usb: "J2 CP2102N UART bridge; J4 fixed USB Serial/JTAG (GPIO26 D− / GPIO27 D+); both have diode-fed 5V input paths",
        gpioMaxCurrent: "No per-pin load budget asserted; use external load drivers and the datasheet's test conditions",
        strappingPins: [
            { pin: "GPIO8", note: "Boot/ROM-print strap and onboard RGB LED control. Board pull-up fitted; HIGH with GPIO9 LOW selects joint download boot." },
            { pin: "GPIO9", note: "BOOT button, weak pull-up: HIGH selects SPI flash boot; LOW with GPIO8 HIGH selects UART/USB joint download boot." },
            { pin: "GPIO25", note: "JTAG signal-source selection, subject to eFuse configuration." },
        ],
        notes: [
            "Component-side view: antenna at top, USB sockets at bottom, J1 left and J3 right. Each header has 15 positions; the six GND positions remain distinct terminals on one common ground.",
            "N4S is the current 4 MB PCB-antenna MINI-1 board SKU. This record excludes MINI-1U and the NRND N4 ordering variant.",
            "This v1.3 baseline applies to PW-2024-02-0362 and later. The fitted 32.768 kHz crystal occupies module GPIO13/14; unpopulated R26/R27 disconnect header labels 13/N and 14/N. Those two terminals are unavailable, not usable GPIOs. Earlier v1.2 boards differ.",
            "GPIO13/14 are ESP32-H2 chip package pads 15/16; package numbers must not be mistaken for GPIO15/16. The module GPIO13/14 are not aliases for the isolated header terminals.",
            "ADC1 channels 0–4 are GPIO1–5. GPIO0 is digital, and GPIO10/11 voltage comparators are not ADC channels. ADC conversion range depends on attenuation and calibration; 3.3V logic does not imply rail-to-rail ADC measurement.",
            "FSPI/JTAG names are alternate functions, not board-wide I2C/SPI default assignments. GPIO23/24 share UART0 with the bridge; GPIO26/27 share native USB Serial/JTAG. H2 provides Bluetooth LE and 802.15.4, with no Wi-Fi radio.",
            "Assumes factory J5 shunt installed and an unmodified module: VBAT is internally connected to 3V3. VBAT is not a charger or a direct 4.2V Li-ion input; separate battery powering needs module isolation and a 3.0–3.6V supply. Opening J5 or modifying module power links is not modeled.",
            "The guide lists UART USB as its default supply. The v1.3 schematic additionally shows native J4 VBUS through D7 to VCC_5V; J2 uses D1. Do not combine independent header and USB power sources.",
            "Schematic overview artwork reuses the dual USB-C outline; dimensions and component placement are illustrative. Whole-board current draw and available peripheral-rail current have not been verified.",
            "Catalog wiring metadata does not enable a JumperBench hardware adapter, flashing, CPU execution, radio emulation or firmware-driven RGB/ADC behavior.",
        ],
        pins: [
            { keys: ["3V3"], tags: [tag("3.3V RAIL", "power")], maxVoltage: "3.3V", gpioOutput: false },
            { keys: ["VBAT"], tags: [tag("VBAT / STOCK 3V3", "power")], maxVoltage: "3.3V", gpioOutput: false, note: "Internally tied to 3V3 in the stock module; no battery charging or isolation is modeled." },
            { keys: ["5V"], tags: [tag("5V RAIL", "power")], maxVoltage: "5V", gpioOutput: false },
            { keys: ["GND", "GND_2", "GND_R", "GND_R2", "GND_R3", "GND_R4", "G"], tags: [tag("COMMON GND", "gnd")], gpioOutput: false },
            { keys: ["RST", "EN", "CHIP_EN", "CHIP_PU"], tags: [tag("ENABLE / RESET", "system")], maxVoltage: "3.3V", gpioOutput: false },
            { keys: ["NC_J1_7", "13/N"], tags: [tag("ISOLATED / CRYSTAL IN USE", "system")], gpioOutput: false, note: "R26 not fitted; module GPIO13 is occupied by the crystal and is not accessible at this header." },
            { keys: ["NC_J1_8", "14/N"], tags: [tag("ISOLATED / CRYSTAL IN USE", "system")], gpioOutput: false, note: "R27 not fitted; module GPIO14 is occupied by the crystal and is not accessible at this header." },
            { keys: ["NC_J1_11", "NC"], tags: [tag("NOT CONNECTED", "system")], gpioOutput: false },
            { keys: ["USB", "USB_UART", "J2"], tags: [tag("USB-C / UART BRIDGE", "system"), tag("5V IN", "power")], maxVoltage: "5V", gpioOutput: false },
            { keys: ["USB_NATIVE", "J4"], tags: [tag("USB-C SERIAL / JTAG", "system"), tag("5V IN", "power")], maxVoltage: "5V", gpioOutput: false },
            { keys: ["GPIO0", "IO0", "FSPIQ"], tags: [tag("GPIO0", "io")], maxVoltage: "3.3V" },
            ...[1, 2, 3, 4, 5].map(n => ({ keys: [`GPIO${n}`, `IO${n}`, `ADC1_CH${n - 1}`],
                tags: [tag(`GPIO${n}`, "io"), tag(`ADC1 CH${n - 1}`, "adc")], maxVoltage: "3.3V" })),
            { keys: ["GPIO8", "IO8", "RGB_LED", "LOG"], tags: [tag("GPIO8", "io"), tag("RGB LED", "system"), tag("BOOT / ROM PRINT", "system")], strapping: true, maxVoltage: "3.3V" },
            { keys: ["GPIO9", "IO9", "BOOT"], tags: [tag("GPIO9", "io"), tag("BOOT", "system")], strapping: true, maxVoltage: "3.3V" },
            ...[10, 11].map(n => ({ keys: [`GPIO${n}`, `IO${n}`, `ZCD${n - 10}`], tags: [tag(`GPIO${n}`, "io"), tag("PAD COMPARATOR", "system")], maxVoltage: "3.3V" })),
            { keys: ["GPIO12", "IO12"], tags: [tag("GPIO12", "io"), tag("LP GPIO / VBAT DOMAIN", "system")], maxVoltage: "3.3V" },
            { keys: ["GPIO22", "IO22"], tags: [tag("GPIO22", "io")], maxVoltage: "3.3V" },
            { keys: ["GPIO23", "IO23", "RX", "U0RXD", "FSPICS1"], tags: [tag("GPIO23", "io"), tag("UART0 RX", "uart")], maxVoltage: "3.3V", note: "Shared with onboard UART bridge; external TX can contend." },
            { keys: ["GPIO24", "IO24", "TX", "U0TXD", "FSPICS2"], tags: [tag("GPIO24", "io"), tag("UART0 TX", "uart")], maxVoltage: "3.3V" },
            { keys: ["GPIO25", "IO25", "FSPICS3"], tags: [tag("GPIO25", "io"), tag("JTAG SOURCE", "system")], strapping: true, maxVoltage: "3.3V" },
            { keys: ["GPIO26", "IO26", "USB_D-", "FSPICS4"], tags: [tag("GPIO26", "io"), tag("USB D−", "system")], maxVoltage: "3.3V", note: "Shared with native USB Serial/JTAG; reconfigure before GPIO use." },
            { keys: ["GPIO27", "IO27", "USB_D+", "FSPICS5"], tags: [tag("GPIO27", "io"), tag("USB D+", "system")], maxVoltage: "3.3V", note: "Shared with native USB Serial/JTAG; reconfigure before GPIO use." },
        ],
    },
};

attachEspressifBoardPower(board, {"exclusiveHeaderSupply": true,
  "source": "https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32h2/esp32-h2-devkitm-1/user_guide.html",
  "regulatorName": "Documented5V-to3V3 LDO",
  "conditions": "v1.3 schematic baseline, J5 closed; USB D1/D7 paths feed the board5V rail. Radio,32kHz crystal population, RGBLED and USB bridge consumption require exact fitted-board data.",
  "regulator": "linear"
});
