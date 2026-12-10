import { attachEspressifBoardPower } from "./espressifBoardPower.js";
// PCB appearance (coarse reference color, not a footprint): https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c6/_images/esp32-c6-devkitc-1-isometric_v1.2.png
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

const id = "espressif/esp32-c6-devkitc-1-v1-2-n8";

/**
 * Espressif ESP32-C6-DevKitC-1-N8, v1.2 schematic baseline, PCB-antenna WROOM-1.
 * Header order: component-side view, antenna above and USB connectors below;
 * J1 is left and J3 is right, each listed from physical position 1 through 16.
 * Sources:
 * https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c6/esp32-c6-devkitc-1/user_guide.html
 * https://dl.espressif.com/dl/schematics/esp32-c6-devkitc-1-schematics_v1.2.pdf
 * https://documentation.espressif.com/esp32-c6-wroom-1_wroom-1u_datasheet_en.pdf
 * https://documentation.espressif.com/esp32-c6_datasheet_en.pdf
 *
 * No whole-board current draw or regulator output budget is asserted: module
 * RF-current measurements and regulator chip ratings are not board guarantees.
 * This entry does not register a physical device adapter or firmware installer.
 */
export const board: BoardDatabaseEntry = {
    id,
    firmware: { family: "esp32" },
    definition: { terminals: { fixed: true }, power: { usb: true } },
    manufacturer: "Espressif Systems",
    model: "ESP32-C6-DevKitC-1-N8",
    revision: "v1.2 schematic baseline · ESP32-C6-WROOM-1-N8",
    sku: "ESP32-C6-DevKitC-1-N8",
    datasheetUrl: "https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c6/esp32-c6-devkitc-1/user_guide.html",
    silkscreenModel: "ESP32-C6-WROOM-1",
    spec: {
        color: "#242629",
        name: "ESP32-C6-DevKitC-1 (N8 v1.2)",
        subtitle: "8 MB flash · PCB antenna · Dual USB-C",
        kind: "mcu",
        visual: "esp32-c6-devkitc",
        voltage: "3.3V",
        pins: {
            left: [
                pin("3V3", "3V3", { role: "power_3v3", voltage: "3.3V", row: "J1.1", note: "Regulated 3.3V rail; external 3.3V powering is an alternative to USB/5V, not an additional supply." }),
                pin("RST", "RST", { role: "other", voltage: "3.3V", row: "J1.2", aliases: ["EN", "CHIP_PU"], note: "Chip enable/reset input; LOW disables the chip, not a general-purpose output." }),
                pin("GPIO4", "4", { role: "analog", voltage: "3.3V", row: "J1.3", aliases: ["IO4", "MTMS", "ADC1_CH4", "LP_UART_RXD"], note: "SDIO clock-edge strapping input; also JTAG MTMS and ADC1 channel 4." }),
                pin("GPIO5", "5", { role: "analog", voltage: "3.3V", row: "J1.4", aliases: ["IO5", "MTDI", "ADC1_CH5", "LP_UART_TXD"], note: "SDIO clock-edge strapping input; also JTAG MTDI and ADC1 channel 5." }),
                pin("GPIO6", "6", { role: "analog", voltage: "3.3V", row: "J1.5", aliases: ["IO6", "MTCK", "ADC1_CH6", "LP_I2C_SDA", "FSPICLK"] }),
                pin("GPIO7", "7", { role: "gpio", voltage: "3.3V", row: "J1.6", aliases: ["IO7", "MTDO", "LP_I2C_SCL", "FSPID"], note: "LP I2C / FSPI alternate functions; no board-wide default bus assignment is implied." }),
                pin("GPIO0", "0", { role: "analog", voltage: "3.3V", row: "J1.7", aliases: ["IO0", "ADC1_CH0", "XTAL_32K_P"] }),
                pin("GPIO1", "1", { role: "analog", voltage: "3.3V", row: "J1.8", aliases: ["IO1", "ADC1_CH1", "XTAL_32K_N"] }),
                pin("GPIO8", "8", { role: "gpio", voltage: "3.3V", row: "J1.9", aliases: ["IO8", "RGB_LED"], note: "Onboard addressable RGB LED data and boot/ROM-print strapping. Download boot requires GPIO8 HIGH with GPIO9 LOW." }),
                pin("GPIO10", "10", { role: "gpio", voltage: "3.3V", row: "J1.10", aliases: ["IO10"] }),
                pin("GPIO11", "11", { role: "gpio", voltage: "3.3V", row: "J1.11", aliases: ["IO11"] }),
                pin("GPIO2", "2", { role: "analog", voltage: "3.3V", row: "J1.12", aliases: ["IO2", "ADC1_CH2", "FSPIQ"] }),
                pin("GPIO3", "3", { role: "analog", voltage: "3.3V", row: "J1.13", aliases: ["IO3", "ADC1_CH3"] }),
                pin("5V", "5V", { role: "power_5v", voltage: "5V", row: "J1.14", note: "5V rail/external-power option; do not combine header power with USB or external 3.3V power." }),
                pin("GND", "G", { role: "gnd", row: "J1.15" }),
                pin("NC_J1", "NC", { role: "other", row: "J1.16", unused: true, note: "Physical header position with no board connection; not a GPIO or ground." }),
            ],
            right: [
                pin("GND_R", "G", { role: "gnd", row: "J3.1" }),
                pin("GPIO16", "TX", { role: "uart_tx", voltage: "3.3V", row: "J3.2", aliases: ["IO16", "TX", "U0TXD", "FSPICS0"], note: "UART0 TX is also connected to the onboard USB-to-UART bridge." }),
                pin("GPIO17", "RX", { role: "uart_rx", voltage: "3.3V", row: "J3.3", aliases: ["IO17", "RX", "U0RXD", "FSPICS1"], note: "UART0 RX is also driven by the onboard USB-to-UART bridge; avoid competing external transmitters." }),
                pin("GPIO15", "15", { role: "gpio", voltage: "3.3V", row: "J3.4", aliases: ["IO15"], note: "JTAG-source strapping input; behavior also depends on eFuse settings." }),
                pin("GPIO23", "23", { role: "gpio", voltage: "3.3V", row: "J3.5", aliases: ["IO23", "SDIO_DATA3"] }),
                pin("GPIO22", "22", { role: "gpio", voltage: "3.3V", row: "J3.6", aliases: ["IO22", "SDIO_DATA2"] }),
                pin("GPIO21", "21", { role: "gpio", voltage: "3.3V", row: "J3.7", aliases: ["IO21", "SDIO_DATA1", "FSPICS5"] }),
                pin("GPIO20", "20", { role: "gpio", voltage: "3.3V", row: "J3.8", aliases: ["IO20", "SDIO_DATA0", "FSPICS4"] }),
                pin("GPIO19", "19", { role: "gpio", voltage: "3.3V", row: "J3.9", aliases: ["IO19", "SDIO_CLK", "FSPICS3"] }),
                pin("GPIO18", "18", { role: "gpio", voltage: "3.3V", row: "J3.10", aliases: ["IO18", "SDIO_CMD", "FSPICS2"] }),
                pin("GPIO9", "9", { role: "gpio", voltage: "3.3V", row: "J3.11", aliases: ["IO9", "BOOT"], note: "BOOT button and download-mode strap; normally pulled HIGH. LOW at reset needs GPIO8 HIGH for download boot." }),
                pin("GND_R2", "G", { role: "gnd", row: "J3.12" }),
                pin("GPIO13", "13", { role: "gpio", voltage: "3.3V", row: "J3.13", aliases: ["IO13", "USB_D+"], note: "Fixed USB Serial/JTAG D+ connection; shared with the ESP32-C6 USB-C port." }),
                pin("GPIO12", "12", { role: "gpio", voltage: "3.3V", row: "J3.14", aliases: ["IO12", "USB_D-"], note: "Fixed USB Serial/JTAG D− connection; shared with the ESP32-C6 USB-C port." }),
                pin("GND_R3", "G", { role: "gnd", row: "J3.15" }),
                pin("NC_J3", "NC", { role: "other", row: "J3.16", unused: true, note: "Physical header position with no board connection; not a GPIO or ground." }),
            ],
            bottom: [
                pin("USB", "UART USB-C", { role: "usb_power", voltage: "5V", aliases: ["USB_UART", "J2"], note: "USB-C J2 supplies board power and reaches UART0 via the CP2102N bridge; its data is not the native USB pair." }),
                pin("USB_NATIVE", "C6 USB-C", { role: "usb_power", voltage: "5V", aliases: ["J4"], note: "USB-C J4 supplies board power and connects to GPIO12/13 USB Serial/JTAG; not USB-OTG." }),
            ],
        },
    },
    profile: {
        id,
        name: "Espressif ESP32-C6-DevKitC-1-N8 (v1.2)",
        manufacturer: "Espressif Systems",
        revision: "v1.2 schematic baseline · PCB-antenna WROOM-1-N8",
        mcu: "ESP32-C6 · RISC-V up to 160 MHz · Wi-Fi 6 / BLE / IEEE 802.15.4",
        logicVoltage: "3.3V GPIO; not 5V tolerant",
        inputVoltage: "USB-C (either or both), 5V headers, or regulated 3.3V headers; header supply modes are mutually exclusive with USB",
        memory: "8 MB SPI flash · no PSRAM · 512 KB HP SRAM + 16 KB LP SRAM",
        usb: "J2 USB-to-UART (CP2102N) and J4 fixed USB Serial/JTAG (GPIO12 D− / GPIO13 D+)",
        gpioMaxCurrent: "No per-pin load budget asserted; use external load drivers and the datasheet's test conditions",
        strappingPins: [
            { pin: "GPIO4", note: "MTMS: SDIO sampling/driving clock-edge configuration at reset." },
            { pin: "GPIO5", note: "MTDI: SDIO sampling/driving clock-edge configuration at reset." },
            { pin: "GPIO8", note: "Boot/ROM-print strap and onboard RGB LED data; HIGH is required when GPIO9 is LOW for joint download boot." },
            { pin: "GPIO9", note: "BOOT button; weak pull-up. HIGH selects SPI flash boot; LOW with GPIO8 HIGH selects joint download boot." },
            { pin: "GPIO15", note: "JTAG signal-source selection, dependent on eFuse configuration." },
        ],
        notes: [
            "View the component side with the antenna at the top and USB sockets at the bottom: J1 is left, J3 right; row labels identify the source table positions.",
            "N8 selects the 8 MB PCB-antenna ESP32-C6-WROOM-1 variant, not WROOM-1U or a different DevKit revision.",
            "ADC1 channels 0–6 are GPIO0–6. Valid ADC conversion range depends on attenuation and calibration; a 3.3V GPIO limit does not promise rail-to-rail ADC measurement.",
            "LP_I2C and FSPI names are alternate functions, not advertised board-wide default SDA/SCL/SPI assignments. GPIO16/17 are shared with the UART bridge; GPIO12/13 are shared with native USB Serial/JTAG.",
            "USB power may use either socket or both, per Espressif. Choose USB, 5V header power, or regulated 3.3V header power; do not combine those supply modes.",
            "J5 is the module-current measurement jumper; its factory-installed shunt is assumed. Board load and available peripheral-rail current are not verified by this catalog entry.",
            "Later production lots listed under the v1.2 guide changed J5 mechanics, ADC calibration, RGB-driver resistors and UART_RXD resistance; this record cites the v1.2 schematic baseline and does not erase those distinctions.",
            "Schematic overview artwork; header order is source-verified, dimensions and component placement are illustrative.",
            "Catalog wiring metadata does not enable a JumperBench hardware adapter, flashing, CPU execution, radio emulation or RGB/ADC firmware behavior.",
        ],
        pins: [
            { keys: ["3V3"], tags: [tag("3.3V RAIL", "power")], maxVoltage: "3.3V", gpioOutput: false },
            { keys: ["5V"], tags: [tag("5V RAIL", "power")], maxVoltage: "5V", gpioOutput: false },
            { keys: ["GND", "GND_R", "GND_R2", "GND_R3", "G"], tags: [tag("COMMON GND", "gnd")], gpioOutput: false },
            { keys: ["RST", "EN", "CHIP_PU"], tags: [tag("ENABLE / RESET", "system")], maxVoltage: "3.3V", gpioOutput: false },
            { keys: ["NC_J1", "NC_J3", "NC"], tags: [tag("NOT CONNECTED", "system")], gpioOutput: false, note: "No electrical connection inside the board." },
            { keys: ["USB", "USB_UART", "J2"], tags: [tag("USB-C / UART BRIDGE", "system"), tag("5V IN", "power")], maxVoltage: "5V", gpioOutput: false },
            { keys: ["USB_NATIVE", "J4"], tags: [tag("USB-C SERIAL / JTAG", "system"), tag("5V IN", "power")], maxVoltage: "5V", gpioOutput: false },
            ...[0, 1, 2, 3, 4, 5, 6].map(n => ({
                keys: [`GPIO${n}`, `IO${n}`, `ADC1_CH${n}`],
                tags: [tag(`GPIO${n}`, "io"), tag(`ADC1 CH${n}`, "adc"), tag("LP GPIO", "system")],
                maxVoltage: "3.3V",
                ...(n === 4 || n === 5 ? { strapping: true, note: "MTMS/MTDI SDIO clock-edge strapping input." } : {}),
            })),
            { keys: ["GPIO7", "IO7", "MTDO", "LP_I2C_SCL", "FSPID"], tags: [tag("GPIO7", "io"), tag("LP GPIO", "system"), tag("JTAG MTDO", "system")], maxVoltage: "3.3V" },
            { keys: ["GPIO8", "IO8", "RGB_LED"], tags: [tag("GPIO8", "io"), tag("RGB LED", "system"), tag("BOOT / ROM PRINT", "system")], strapping: true, maxVoltage: "3.3V" },
            { keys: ["GPIO9", "IO9", "BOOT"], tags: [tag("GPIO9", "io"), tag("BOOT", "system")], strapping: true, maxVoltage: "3.3V" },
            ...[10, 11, 18, 19, 20, 21, 22, 23].map(n => ({ keys: [`GPIO${n}`, `IO${n}`], tags: [tag(`GPIO${n}`, "io")], maxVoltage: "3.3V" })),
            { keys: ["GPIO12", "IO12", "USB_D-"], tags: [tag("GPIO12", "io"), tag("USB D−", "system")], maxVoltage: "3.3V", note: "Shared with J4 USB Serial/JTAG; avoid loading while USB is in use." },
            { keys: ["GPIO13", "IO13", "USB_D+"], tags: [tag("GPIO13", "io"), tag("USB D+", "system")], maxVoltage: "3.3V", note: "Shared with J4 USB Serial/JTAG; avoid loading while USB is in use." },
            { keys: ["GPIO15", "IO15"], tags: [tag("GPIO15", "io"), tag("JTAG SOURCE", "system")], strapping: true, maxVoltage: "3.3V" },
            { keys: ["GPIO16", "IO16", "TX", "U0TXD", "FSPICS0"], tags: [tag("GPIO16", "io"), tag("UART0 TX", "uart")], maxVoltage: "3.3V", note: "Connected to the onboard UART bridge." },
            { keys: ["GPIO17", "IO17", "RX", "U0RXD", "FSPICS1"], tags: [tag("GPIO17", "io"), tag("UART0 RX", "uart")], maxVoltage: "3.3V", note: "Connected to the onboard UART bridge; external TX can contend." },
        ],
    },
};

attachEspressifBoardPower(board, {"exclusiveHeaderSupply": true,
  "source": "https://dl.espressif.com/dl/schematics/esp32-c6-devkitc-1-schematics_v1.2.pdf",
  "regulatorName": "U2 SGM2212-3.3",
  "regulatorMaxMa": 800,
  "regulatorSource": "https://www.sg-micro.com/product/SGM2212",
  "conditions": "v1.2 schematic baseline, J5 shunt fitted. D1/D7 USB diode OR feeds5V; stock3V3 measurement link closed. Header power is an alternative to USB.",
  "regulator": "linear"
});
