import { attachEspressifBoardPower } from "./espressifBoardPower.js";
// PCB appearance (coarse reference color, not a footprint): https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c2/_images/esp8684-devkitm-1-v1.1-isometric.png
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

// Component-side view: PCB antenna up, Micro-USB down; J1 left / J3 right.
// Current ordering table: ESP8684-DevKitM-1-H4X, PCB-antenna MINI-1, 4 MB flash.
// https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c2/esp8684-devkitm-1/user_guide.html
// Carrier V1.1, 2022-04-01: discrete RGB on GPIO0/1/8, not v1.0's addressable LED.
// https://dl.espressif.com/dl/schematics/esp8684-devkitm-1-schematics_V1.1.pdf
// Module v1.1: H4X silicon v2.0, 26 MHz crystal, 272 KB SRAM.
// https://documentation.espressif.com/esp8684-mini-1_mini-1u_datasheet_en.pdf
// Chip v2.3 Table 6 overrides the carrier table's erroneous GPIO5 ADC2_CH0:
// ESP8684 has one ADC, only GPIO0–4. GPIO5 remains a digital GPIO / FSPI / JTAG pin.
// https://documentation.espressif.com/esp8684_datasheet_en.pdf
const id = "espressif/esp8684-devkitm-1-v1-1-h4x";
const gpio = (n: number, header: string, position: number, note?: string) => pin(`GPIO${n}`, `${n}`, {
    role: n <= 4 ? "analog" : "gpio", voltage: "3.3V", row: `${header}.${position}`,
    aliases: [`IO${n}`, `${n}`, ...(n <= 4 ? [`ADC1_CH${n}`] : [])], ...(note ? { note } : {}),
});
const ground = (header: string, position: number) => pin(`GND_${header}_${position}`, "G", { role: "gnd", row: `${header}.${position}` });

export const board: BoardDatabaseEntry = {
    id,
    manufacturer: "Espressif Systems",
    model: "ESP8684-DevKitM-1-H4X",
    revision: "v1.1 carrier · MINI-1-H4X · 30-pin",
    sku: "ESP8684-DevKitM-1-H4X",
    datasheetUrl: "https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c2/esp8684-devkitm-1/user_guide.html",
    silkscreenModel: "ESP8684-MINI-1",
    firmware: { family: "esp32" },
    definition: { terminals: { fixed: true }, power: { usb: true } },
    // Chip/module RF figures and regulator headline ratings are not carrier budgets.
    spec: {
        color: "#242629",
        name: "ESP8684-DevKitM-1 (H4X v1.1)",
        subtitle: "ESP32-C2 · 4 MB flash · 30-pin · Micro-USB",
        kind: "mcu", visual: "esp32-devkitc", voltage: "3.3V",
        pins: {
            left: [
                ground("J1", 1),
                pin("3V3", "3V3", { role: "power_3v3", voltage: "3.3V", row: "J1.2", note: "Regulated 3.3V rail; external regulated 3.3V input is an alternative to USB or 5V header power." }),
                pin("3V3_J1_3", "3V3", { role: "power_3v3", voltage: "3.3V", row: "J1.3", note: "Same electrical rail as J1.2." }),
                gpio(2, "J1", 4, "ADC1_CH2; FSPIQ alternate function. GPIO2 is not a strapping pin on ESP8684."),
                gpio(3, "J1", 5, "ADC1_CH3."),
                ground("J1", 6),
                pin("RST", "RST", { role: "other", voltage: "3.3V", row: "J1.7", aliases: ["EN", "CHIP_EN", "CHIP_PU", "RESET"], note: "Active-low chip enable/reset; shared with reset button and automatic programming circuit, not a general-purpose output." }),
                ground("J1", 8),
                gpio(0, "J1", 9, "ADC1_CH0; shared with the discrete RGB LED red channel on v1.1."),
                gpio(1, "J1", 10, "ADC1_CH1; shared with the discrete RGB LED green channel on v1.1."),
                gpio(10, "J1", 11, "FSPICS0 alternate function."),
                ground("J1", 12),
                pin("5V", "5V", { role: "power_5v", voltage: "5V", row: "J1.13", note: "5V supply rail; choose USB, 5V header, or regulated 3V3 header as the only supply method." }),
                pin("5V_J1_14", "5V", { role: "power_5v", voltage: "5V", row: "J1.14", note: "Same electrical rail as J1.13." }),
                ground("J1", 15),
            ],
            right: [
                ground("J3", 1),
                pin("GPIO20", "TX", { role: "uart_tx", voltage: "3.3V", row: "J3.2", aliases: ["TX", "IO20", "U0TXD"], note: "UART0 TX; shared with onboard USB-UART bridge. ESP8684 TX is GPIO20, unlike ESP32-C3 GPIO21." }),
                pin("GPIO19", "RX", { role: "uart_rx", voltage: "3.3V", row: "J3.3", aliases: ["RX", "IO19", "U0RXD"], note: "UART0 RX; shared with onboard USB-UART bridge, so avoid competing transmitters." }),
                ground("J3", 4),
                gpio(9, "J3", 5, "BOOT button and strapping pin; HIGH selects SPI boot. LOW with GPIO8 HIGH selects UART download boot."),
                gpio(8, "J3", 6, "Boot/ROM-print strapping pin; shared with discrete RGB LED blue channel on v1.1. HIGH required when GPIO9 is LOW for download boot."),
                ground("J3", 7),
                gpio(7, "J3", 8, "FSPID / JTAG MTDO alternate functions."),
                gpio(6, "J3", 9, "FSPICLK / JTAG MTCK alternate functions."),
                gpio(5, "J3", 10, "Digital GPIO; FSPIWP / JTAG MTDI alternate functions. No ADC channel on ESP8684 despite the carrier guide's ADC2 annotation."),
                gpio(4, "J3", 11, "ADC1_CH4; FSPIHD / JTAG MTMS alternate functions."),
                ground("J3", 12),
                gpio(18, "J3", 13, "General-purpose digital GPIO; ESP8684 has no native USB controller."),
                ground("J3", 14),
                ground("J3", 15),
            ],
            bottom: [pin("USB", "Micro-USB", { role: "usb_power", voltage: "5V", aliases: ["USB_UART", "J2"], note: "5V USB power and CP2102N USB-UART bridge; not native USB or USB-OTG." })],
        },
    },
    profile: {
        id,
        name: "Espressif ESP8684-DevKitM-1-H4X (v1.1)",
        manufacturer: "Espressif Systems",
        revision: "v1.1 carrier · ESP8684-MINI-1-H4X · silicon v2.0",
        mcu: "ESP8684 / ESP32-C2 · RISC-V up to 120 MHz · 2.4 GHz Wi-Fi / Bluetooth LE",
        logicVoltage: "3.3V GPIO; not 5V tolerant",
        inputVoltage: "Choose one: Micro-USB 5V, 5V/GND headers, or regulated 3.3V/GND headers",
        memory: "4 MB in-package SPI flash · 272 KB SRAM (16 KB cache) · no PSRAM",
        usb: "Micro-USB through CP2102N USB-UART bridge; no native USB controller",
        gpioMaxCurrent: "No per-pin load budget asserted; use external load drivers and consult chip/module DC characteristics",
        strappingPins: [
            { pin: "GPIO8", note: "Boot/ROM-print strap and discrete blue LED channel; HIGH required for download boot when GPIO9 is LOW. Either state for SPI boot with GPIO9 HIGH." },
            { pin: "GPIO9", note: "BOOT button; internal weak pull-up. HIGH selects SPI boot; LOW with GPIO8 HIGH selects UART download boot." },
        ],
        notes: [
            "Component-side view with antenna above and Micro-USB below: J1 left and J3 right, each position 1–15 from top to bottom. All eleven G pins share ground; paired 3V3 and paired 5V terminals share their respective rails.",
            "Exact PCB-antenna H4X assembly with 4 MB flash and silicon v2.0. Older H4 is NRND; MINI-1U external-antenna and other flash sizes are separate variants.",
            "v1.1 uses separate RGB channels on GPIO0 (red), GPIO1 (green), GPIO8 (blue). v1.0 instead used an addressable LED on GPIO8; both carrier versions remain in circulation.",
            "The chip datasheet defines only ADC1 channels 0–4 on GPIO0–4. GPIO5 has no ADC channel; the carrier table's ADC2_CH0 annotation does not apply to this chip. ADC measurement range depends on attenuation and calibration, not simply the 3.3V GPIO ceiling.",
            "GPIO8/9 are the only boot strapping pins; GPIO2 is ordinary ADC/GPIO here. UART0 uses TX GPIO20 / RX GPIO19. GPIO18 is ordinary digital GPIO, not USB D−.",
            "The module uses a 26 MHz crystal; select the correct ESP32-C2/ESP8684 firmware target and clock configuration. Bus alternate functions require firmware configuration; no universal SDA/SCL assignment is implied.",
            "No board current draw or peripheral-rail current budget is asserted. Schematic overview artwork preserves header order and socket position; dimensions and component placement are illustrative.",
            "Wiring and pin-reference profile with simplified DC controls; catalog presence does not enable a JumperBench hardware adapter, flashing, CPU execution, radio or RGB firmware simulation.",
        ],
        pins: [
            { keys: ["3V3", "3V3_J1_3"], tags: [tag("3.3V RAIL", "power")], maxVoltage: "3.3V", gpioOutput: false },
            { keys: ["5V", "5V_J1_14"], tags: [tag("5V RAIL", "power")], maxVoltage: "5V", gpioOutput: false },
            { keys: ["GND_J1_1", "GND_J1_6", "GND_J1_8", "GND_J1_12", "GND_J1_15", "GND_J3_1", "GND_J3_4", "GND_J3_7", "GND_J3_12", "GND_J3_14", "GND_J3_15"], tags: [tag("COMMON GND", "gnd")], gpioOutput: false },
            { keys: ["RST", "EN", "CHIP_EN", "CHIP_PU", "RESET"], tags: [tag("ENABLE / RESET", "system")], gpioOutput: false, maxVoltage: "3.3V" },
            { keys: ["USB", "USB_UART", "J2"], tags: [tag("USB / UART BRIDGE", "system"), tag("5V IN", "power")], gpioOutput: false, maxVoltage: "5V" },
            ...[0, 1, 2, 3, 4].map(n => ({
                keys: [`GPIO${n}`, `IO${n}`, `ADC1_CH${n}`],
                tags: [tag(`GPIO${n}`, "io"), tag(`ADC1 CH${n}`, "adc"), ...(n <= 1 ? [tag(n === 0 ? "LED RED" : "LED GREEN", "system")] : [])],
                maxVoltage: "3.3V",
            })),
            { keys: ["GPIO5", "IO5"], tags: [tag("GPIO5", "io"), tag("FSPI / JTAG MTDI", "system")], maxVoltage: "3.3V", note: "Digital GPIO only; ESP8684 has no ADC2. Chip datasheet takes precedence over the carrier's ADC2 annotation." },
            { keys: ["GPIO6", "IO6", "GPIO7", "IO7", "GPIO10", "IO10"], tags: [tag("GPIO", "io"), tag("FSPI ALT", "spi")], maxVoltage: "3.3V" },
            { keys: ["GPIO8", "IO8"], tags: [tag("GPIO8", "io"), tag("LED BLUE", "system"), tag("BOOT / ROM PRINT", "system")], strapping: true, maxVoltage: "3.3V", note: "HIGH for UART download boot with GPIO9 LOW; either state for SPI boot when GPIO9 HIGH." },
            { keys: ["GPIO9", "IO9"], tags: [tag("GPIO9", "io"), tag("BOOT", "system")], strapping: true, maxVoltage: "3.3V", note: "BOOT button; HIGH selects SPI boot, LOW with GPIO8 HIGH selects UART download boot." },
            { keys: ["GPIO18", "IO18"], tags: [tag("GPIO18", "io")], maxVoltage: "3.3V", note: "No native USB function on this chip." },
            { keys: ["GPIO19", "IO19", "RX", "U0RXD"], tags: [tag("GPIO19", "io"), tag("UART0 RX / BRIDGE", "uart")], maxVoltage: "3.3V" },
            { keys: ["GPIO20", "IO20", "TX", "U0TXD"], tags: [tag("GPIO20", "io"), tag("UART0 TX / BRIDGE", "uart")], maxVoltage: "3.3V" },
        ],
    },
};

attachEspressifBoardPower(board, {"exclusiveHeaderSupply": true,
  "source": "https://dl.espressif.com/dl/schematics/esp8684-devkitm-1-schematics_V1.1.pdf",
  "regulatorName": "U2 SGM2212-3.3",
  "regulatorMaxMa": 800,
  "regulatorSource": "https://www.sg-micro.com/product/SGM2212",
  "conditions": "Stock v1.1 links and discrete RGB LED assembly. USB D1 diode supplies the5V rail; header and USB powering are alternative methods.",
  "regulator": "linear"
});
