import { attachEspressifBoardPower } from "./espressifBoardPower.js";
// PCB appearance (coarse reference color, not a footprint): https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c3/_images/esp32-c3-devkitm-1-v1-isometric.png
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

// J1/J3 table and ordering table select the current PCB-antenna N4X assembly.
// https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c3/esp32-c3-devkitm-1/user_guide.html
// Carrier schematic: V1.0, 2021-05-20 (title block), two pages.
// https://dl.espressif.com/dl/schematics/SCH_ESP32-C3-DEVKITM-1_V1_20200915A.pdf
// Module v2.2: Tables 1-1, 3-1, 4-1/4-3 and 6-3.
// https://documentation.espressif.com/esp32-c3-mini-1_datasheet_en.pdf
// ADC-183 includes N4X silicon v1.1; prefer ADC1 over ADC2 DMA acquisition.
// https://docs.espressif.com/projects/esp-chip-errata/en/latest/esp32c3/03-errata-description/shared/sar-adc-adc2-not-work.html
const id = "espressif/esp32-c3-devkitm-1-n4x";
const gpio = (n: number, note?: string) => pin(`GPIO${n}`, `IO${n}`, {
    role: "gpio", voltage: "3.3V", aliases: [`IO${n}`], ...(note ? { note } : {}),
});
const ground = (header: string, position: number) => pin(`GND_${header}_${position}`, "GND", { role: "gnd", row: `${header}.${position}` });

export const board: BoardDatabaseEntry = {
    id,
    manufacturer: "Espressif Systems",
    model: "ESP32-C3-DevKitM-1 (N4X)",
    revision: "V1 carrier · MINI-1-N4X · 30-pin",
    sku: "ESP32-C3-DevKitM-1-N4X",
    datasheetUrl: "https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c3/esp32-c3-devkitm-1/user_guide.html",
    silkscreenModel: "ESP32-C3-MINI-1",
    firmware: { family: "esp32" },
    // Published module RF currents do not establish total carrier draw or rail budgets.
    definition: { terminals: { fixed: true }, power: { usb: true } },
    spec: {
        color: "#242629",
        name: "ESP32-C3-DevKitM-1 (N4X)",
        subtitle: "MINI-1-N4X · 30-pin · Wiring profile",
        kind: "mcu", visual: "esp32-devkitc", voltage: "3.3V",
        pins: {
            left: [
                ground("J1", 1),
                pin("3V3", "3V3", { role: "power_3v3", voltage: "3.3V", row: "J1.2", note: "Common regulated 3.3V rail; external 3.3V input is an alternative supply method, not an additional supply." }),
                pin("3V3_J1_3", "3V3", { role: "power_3v3", voltage: "3.3V", row: "J1.3", note: "Same electrical rail as J1.2." }),
                gpio(2, "ADC1_CH2; Espressif recommends a pull-up to avoid glitches. GPIO2 does not itself select SPI or joint download boot."),
                gpio(3, "ADC1_CH3."),
                ground("J1", 6),
                pin("RST", "RST", { role: "other", voltage: "3.3V", aliases: ["EN", "CHIP_PU", "RESET"], note: "Active-low reset/enable; connected to reset button and automatic programming circuit." }),
                ground("J1", 8),
                gpio(0, "ADC1_CH0; XTAL_32K_P alternate function."),
                gpio(1, "ADC1_CH1; XTAL_32K_N alternate function."),
                gpio(10, "FSPICS0 alternate function."),
                ground("J1", 12),
                pin("5V", "5V", { role: "power_5v", voltage: "5V", row: "J1.13", note: "5V rail; choose USB, 5V header, or regulated 3V3 header as the only supply method." }),
                pin("5V_J1_14", "5V", { role: "power_5v", voltage: "5V", row: "J1.14", note: "Same electrical rail as J1.13." }),
                ground("J1", 15),
            ],
            right: [
                ground("J3", 1),
                pin("GPIO21", "TX", { role: "uart_tx", voltage: "3.3V", aliases: ["TX", "IO21", "U0TXD"], note: "UART0 TX; shared with onboard USB-UART bridge." }),
                pin("GPIO20", "RX", { role: "uart_rx", voltage: "3.3V", aliases: ["RX", "IO20", "U0RXD"], note: "UART0 RX; shared with onboard USB-UART bridge." }),
                ground("J3", 4),
                gpio(9, "BOOT button and strapping pin; HIGH for SPI boot, LOW with GPIO8 HIGH for joint download mode."),
                gpio(8, "Onboard addressable RGB LED data and strapping pin; GPIO8 must be HIGH for joint download mode."),
                ground("J3", 7),
                gpio(7, "FSPID / JTAG MTDO alternate functions."),
                gpio(6, "FSPICLK / JTAG MTCK alternate functions."),
                gpio(5, "ADC2_CH0; ADC-183 can stop the ADC2 digital/DMA controller, including silicon v1.1. Prefer ADC1. FSPIWP / JTAG MTDI alternate functions."),
                gpio(4, "ADC1_CH4; FSPIHD / JTAG MTMS alternate functions."),
                ground("J3", 12),
                gpio(18, "Native USB Serial/JTAG D-; exposed at header, not connected to the board's Micro-USB data pair."),
                gpio(19, "Native USB Serial/JTAG D+; exposed at header, not connected to the board's Micro-USB data pair."),
                ground("J3", 15),
            ],
            bottom: [pin("USB", "Micro-USB", { role: "usb_power", voltage: "5V", note: "5V USB power and USB-UART bridge. This connector is not the native USB D-/D+ pair on GPIO18/19." })],
        },
    },
    profile: {
        id, name: "Espressif ESP32-C3-DevKitM-1-N4X",
        manufacturer: "Espressif Systems", revision: "V1 carrier · ESP32-C3-MINI-1-N4X",
        mcu: "ESP32-C3 single-core RISC-V, up to 160MHz · 2.4GHz Wi-Fi · Bluetooth LE",
        logicVoltage: "3.3V logic; not 5V tolerant",
        inputVoltage: "Choose one: Micro-USB 5V, 5V/GND headers, or regulated 3.3V/GND headers",
        memory: "4MB in-package Quad-SPI flash · 400KB SRAM (16KB cache) · no PSRAM",
        usb: "Micro-USB through USB-UART bridge; native USB Serial/JTAG is exposed separately on GPIO18/19",
        gpioMaxCurrent: "No general-purpose current budget specified; use external load drivers and consult module DC characteristics",
        strappingPins: [
            { pin: "GPIO2", note: "Espressif recommends pulling up to avoid glitches; not itself the SPI/download-mode selector." },
            { pin: "GPIO8", note: "Must be HIGH for joint download boot; also drives onboard addressable RGB LED." },
            { pin: "GPIO9", note: "BOOT button; HIGH selects SPI boot. LOW with GPIO8 HIGH selects joint download boot." },
        ],
        notes: [
            "Top view: PCB antenna up, Micro-USB down; left J1 and right J3 run from pin 1 at the top to pin 15 at the bottom.",
            "Exact current ESP32-C3-DevKitM-1-N4X PCB-antenna SKU; older unsuffixed board SKU is EOL. MINI-1U external-antenna assemblies are separate variants.",
            "Both 3V3 headers share one rail; both 5V headers share one rail; all ten GND headers share common ground. Duplicate terminals have distinct identities.",
            "GPIO12–17 are not exposed on this board; they must not be inferred from the chip's GPIO count. FSPI alternate functions on GPIO4–7/10 do not mean those headers are occupied by the internal flash.",
            "GPIO20/21 share the USB-UART bridge. The Micro-USB data lines do not connect to native USB GPIO18/19.",
            "GPIO8 controls an addressable RGB LED, not a simple active-high indicator. Peripheral functions and bus pin assignments require firmware configuration.",
            "GPIO5 is ADC2_CH0, but ADC-183 affects the ADC2 digital/DMA controller on silicon v1.1: false sampling signals can stop it. Espressif recommends ADC1 instead.",
            "3.3V is the conservative wiring ceiling used by this profile, not an absolute-maximum stress rating. No board current draw or output-current budget is asserted.",
            "Schematic overview artwork; header sequence is source-verified, dimensions and component placement are illustrative.",
            "Wiring and pin-reference profile with simplified DC controls; no physical hardware adapter or CPU/radio simulation.",
        ],
        pins: [
            { keys: ["3V3", "3V3_J1_3"], tags: [tag("3.3V RAIL", "power")], maxVoltage: "3.3V" },
            { keys: ["5V", "5V_J1_14", "USB"], tags: [tag("5V SUPPLY", "power")], maxVoltage: "5V" },
            { keys: ["GND_J1_1", "GND_J1_6", "GND_J1_8", "GND_J1_12", "GND_J1_15", "GND_J3_1", "GND_J3_4", "GND_J3_7", "GND_J3_12", "GND_J3_15"], tags: [tag("GND", "gnd")] },
            { keys: ["RST"], tags: [tag("CHIP ENABLE", "system")], gpioOutput: false, maxVoltage: "3.3V" },
            { keys: ["GPIO0", "GPIO1", "GPIO3", "GPIO4"], tags: [tag("ADC1", "adc"), tag("GPIO", "io")], maxVoltage: "3.3V" },
            { keys: ["GPIO2"], tags: [tag("ADC1_CH2", "adc"), tag("STRAPPING", "system")], strapping: true, maxVoltage: "3.3V" },
            { keys: ["GPIO5"], tags: [tag("ADC2_CH0", "adc"), tag("JTAG MTDI", "system")], maxVoltage: "3.3V", note: "ADC-183: ADC2 digital/DMA controller may stop; prefer ADC1." },
            { keys: ["GPIO6", "GPIO7", "GPIO10"], tags: [tag("GPIO", "io"), tag("FSPI ALT", "spi")], maxVoltage: "3.3V" },
            { keys: ["GPIO8"], tags: [tag("RGB LED", "system"), tag("STRAPPING", "system")], strapping: true, maxVoltage: "3.3V" },
            { keys: ["GPIO9"], tags: [tag("BOOT", "system"), tag("STRAPPING", "system")], strapping: true, maxVoltage: "3.3V" },
            { keys: ["GPIO18", "GPIO19"], tags: [tag("NATIVE USB", "system")], maxVoltage: "3.3V" },
            { keys: ["GPIO20", "GPIO21"], tags: [tag("UART0 / BRIDGE", "uart")], maxVoltage: "3.3V" },
        ],
    },
};

attachEspressifBoardPower(board, {"exclusiveHeaderSupply": true,
  "source": "https://dl.espressif.com/dl/schematics/SCH_ESP32-C3-DEVKITM-1_V1_20200915A.pdf",
  "regulatorName": "U2 SGM2212-3.3",
  "regulatorMaxMa": 800,
  "regulatorSource": "https://www.sg-micro.com/product/SGM2212",
  "conditions": "Stock links; USB D1 diode supplies the 5V rail. USB, external5V and external3V3 are alternative supply methods.",
  "regulator": "linear"
});
