import { attachEspressifBoardPower } from "./espressifBoardPower.js";
// PCB appearance (coarse reference color, not a footprint): https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s2/_images/esp32-s2-saola-1-v1.2-isometric.png
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

// Legacy Saola-1M PCB-antenna assembly; not the guide's WROVER example.
// Header sequence: J2/J3, antenna up and Micro-USB down. The guide misnumbers
// J3 IO34/IO33/IO26 as 16/17/17; the schematic fixes their positions at 15/16/17.
// https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s2/esp32-s2-saola-1/user_guide_v1.2.html
// Despite the V1.1 URL, both schematic title blocks say V1.2, 2020-03-06.
// https://dl.espressif.com/dl/schematics/ESP32-S2-SAOLA-1_V1.1_schematics.pdf
// Module v1.5 Tables 1/2, Figure 5: 4MB flash; WROOM has no fitted PSRAM.
// https://documentation.espressif.com/esp32-s2-wroom_esp32-s2-wroom-i_datasheet_en.pdf
// PCN20230702, p2 maps ESP32-S2-Saola-1M to ESP32-S2-WROOM-N4.
// https://documentation.espressif.com/PCN20230702%20Upgrade%20Chip%20Revision%20of%20ESP32-S2%20Series%20Products%20Based%20on%20ESP32-S2%20V2.pdf
// Chip v1.9 Tables 3-1/3-3/3-4, section 4.2.1.1: straps and input-only GPIO46.
// https://documentation.espressif.com/esp32-s2_datasheet_en.pdf
// https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s2/eol/eol-boards.html
const id = "espressif/esp32-s2-saola-1m-v1-2";
const gpio = (n: number, note?: string) => pin(`GPIO${n}`, `IO${n}`, {
    role: "gpio", voltage: "3.3V", aliases: [`IO${n}`], ...(note ? { note } : {}),
});

export const board: BoardDatabaseEntry = {
    id,
    manufacturer: "Espressif Systems",
    model: "ESP32-S2-Saola-1M (WROOM)",
    revision: "v1.2 · WROOM-N4 · 42-pin · EOL",
    sku: "ESP32-S2-Saola-1M",
    datasheetUrl: "https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s2/esp32-s2-saola-1/user_guide_v1.2.html",
    silkscreenModel: "ESP32-S2-WROOM",
    firmware: { family: "esp32" },
    // No measured carrier current draw or safe rail-output budget is asserted.
    definition: { terminals: { fixed: true }, power: { usb: true } },
    spec: {
        color: "#242629",
        name: "ESP32-S2-Saola-1M (WROOM, v1.2)",
        subtitle: "Legacy / EOL · WROOM-N4 · 42-pin wiring profile",
        kind: "mcu", visual: "esp32-devkitc", voltage: "3.3V",
        pins: {
            left: [
                pin("3V3", "3V3", { role: "power_3v3", voltage: "3.3V", row: "J2.1", note: "Regulated 3.3V rail or alternative external regulated 3.3V input. Use one supply method only." }),
                gpio(0, "BOOT button and boot strap. HIGH selects SPI flash boot; LOW with GPIO46 LOW selects joint download boot."),
                gpio(1, "ADC1_CH0; TOUCH1."),
                gpio(2, "ADC1_CH1; TOUCH2."),
                gpio(3, "ADC1_CH2; TOUCH3."),
                gpio(4, "ADC1_CH3; TOUCH4."),
                gpio(5, "ADC1_CH4; TOUCH5."),
                gpio(6, "ADC1_CH5; TOUCH6."),
                gpio(7, "ADC1_CH6; TOUCH7."),
                gpio(8, "ADC1_CH7; TOUCH8."),
                gpio(9, "ADC1_CH8; TOUCH9."),
                gpio(10, "ADC1_CH9; TOUCH10."),
                gpio(11, "ADC2_CH0; TOUCH11; alternate FSPI data."),
                gpio(12, "ADC2_CH1; TOUCH12; alternate FSPI clock."),
                gpio(13, "ADC2_CH2; TOUCH13; alternate FSPI data."),
                gpio(14, "ADC2_CH3; TOUCH14; alternate FSPI write-protect."),
                gpio(15, "ADC2_CH4; XTAL_32K_P alternate function."),
                gpio(16, "ADC2_CH5; XTAL_32K_N alternate function."),
                gpio(17, "ADC2_CH6; DAC1; alternate UART1 TX."),
                pin("5V", "5V0", { role: "power_5v", voltage: "5V", aliases: ["5V0"], row: "J2.20", note: "Alternative external 5V input; choose USB, 5V header, or regulated 3V3 header exclusively." }),
                pin("GND_J2_21", "GND", { role: "gnd", row: "J2.21" }),
            ],
            right: [
                pin("GND_J3_1", "GND", { role: "gnd", row: "J3.1" }),
                pin("RST", "RST", { role: "other", voltage: "3.3V", aliases: ["EN", "CHIP_PU", "RESET"], row: "J3.2", note: "Active-low chip enable/reset, shared with reset button and automatic programming circuit." }),
                gpio(46, "Input-only GPIO with fixed pull-down; boot/ROM-message strap. Keep LOW with GPIO0 LOW for joint download mode."),
                gpio(45, "VDD_SPI voltage strap: default LOW selects 3.3V. HIGH selects 1.8V unless eFuse overrides it; avoid changing the flash supply at reset."),
                pin("GPIO44", "IO44", { role: "uart_rx", voltage: "3.3V", aliases: ["IO44", "RX", "U0RXD"], note: "UART0 RX; shared with onboard CP2102N USB-UART bridge." }),
                pin("GPIO43", "IO43", { role: "uart_tx", voltage: "3.3V", aliases: ["IO43", "TX", "U0TXD"], note: "UART0 TX; shared with onboard CP2102N USB-UART bridge." }),
                gpio(42, "JTAG MTMS alternate function."),
                gpio(41, "JTAG MTDI alternate function."),
                gpio(40, "JTAG MTDO alternate function."),
                gpio(39, "JTAG MTCK alternate function."),
                gpio(38, "FSPIWP alternate function."),
                gpio(37, "FSPIQ alternate function."),
                gpio(36, "FSPICLK alternate function."),
                gpio(35, "FSPID alternate function."),
                gpio(34, "FSPICS0 alternate function; physical J3.15."),
                gpio(33, "FSPIHD alternate function; physical J3.16."),
                gpio(26, "Available on this WROOM assembly without PSRAM; do not infer availability on WROVER assemblies."),
                gpio(21),
                gpio(20, "Native USB OTG D+ and ADC2_CH9; native USB needs separate header wiring, not the fitted USB-UART path."),
                gpio(19, "Native USB OTG D- and ADC2_CH8; native USB needs separate header wiring, not the fitted USB-UART path."),
                gpio(18, "Onboard WS2812 addressable RGB LED data; ADC2_CH7; DAC2; alternate UART1 RX."),
            ],
            bottom: [pin("USB", "Micro-USB", { role: "usb_power", voltage: "5V", note: "5V power and CP2102N USB-UART bridge. Native USB OTG signals are GPIO19/20, not a second fitted connector." })],
        },
    },
    profile: {
        id, name: "Espressif ESP32-S2-Saola-1M (WROOM-N4, v1.2, EOL)",
        manufacturer: "Espressif Systems", revision: "v1.2 · ESP32-S2-WROOM-N4 · EOL",
        mcu: "ESP32-S2 single-core Xtensa LX7, up to 240MHz · 2.4GHz Wi-Fi · no Bluetooth",
        logicVoltage: "3.3V logic; not 5V tolerant",
        inputVoltage: "Choose one: Micro-USB 5V, 5V0/GND header, or regulated 3.3V/GND header",
        memory: "4MB SPI flash · 320KB SRAM · no fitted PSRAM on this WROOM assembly",
        usb: "Single Micro-USB through CP2102N USB-UART; native USB OTG available separately on GPIO19/20",
        gpioMaxCurrent: "Consult the exact chip/module DC characteristics; use external drivers for loads. Drive-test currents are not a universal safe-current rating.",
        strappingPins: [
            { pin: "GPIO0", note: "HIGH selects SPI flash boot; LOW with GPIO46 LOW selects joint download boot." },
            { pin: "GPIO45", note: "Default LOW selects 3.3V VDD_SPI; HIGH selects 1.8V unless eFuse overrides it. Preserve the module flash supply configuration." },
            { pin: "GPIO46", note: "Input-only with fixed pull-down; LOW with GPIO0 LOW for joint download. Either state is accepted when GPIO0 HIGH selects SPI boot; also controls ROM messages with eFuse configuration." },
        ],
        notes: [
            "Legacy / EOL: Espressif lists both this carrier and the WROOM module as discontinued. This record documents existing Saola-1M hardware.",
            "Exact PCB-antenna ESP32-S2-Saola-1M assembly with WROOM-N4; not Saola-1R/WROVER with PSRAM or external-antenna 1MI.",
            "Top view: antenna up and Micro-USB down. Left J2 and right J3 each have 21 positions ordered top to bottom; grounds have distinct terminal identities and a common reference.",
            "The guide misnumbers J3 IO34, IO33 and IO26. Schematic order places them at J3.15, J3.16 and J3.17 respectively.",
            "GPIO46 is input-only on ESP32-S2. GPIO26 is available on this WROOM assembly; GPIO27–32 serve the module flash and are not exposed at the headers.",
            "GPIO43/44 share the CP2102N bridge. GPIO19/20 expose native USB OTG separately. GPIO18 drives an addressable RGB LED, not a simple on/off indicator.",
            "3.3V is the conservative wiring ceiling used by this profile, not an absolute-maximum stress rating. No carrier current draw or output-current budget is asserted.",
            "Schematic overview artwork; header order is source-verified, dimensions and component placement are illustrative.",
            "Wiring and pin-reference profile with simplified DC controls; no physical hardware adapter or CPU/radio simulation.",
        ],
        pins: [
            { keys: ["3V3"], tags: [tag("3.3V RAIL", "power")], maxVoltage: "3.3V" },
            { keys: ["5V", "USB"], tags: [tag("5V SUPPLY", "power")], maxVoltage: "5V" },
            { keys: ["GND_J2_21", "GND_J3_1"], tags: [tag("GND", "gnd")] },
            { keys: ["RST"], tags: [tag("CHIP ENABLE", "system")], gpioOutput: false, maxVoltage: "3.3V" },
            { keys: ["GPIO0"], tags: [tag("BOOT", "system"), tag("STRAPPING", "system")], strapping: true, maxVoltage: "3.3V", note: "HIGH: SPI boot; LOW with GPIO46 LOW: joint download." },
            { keys: ["GPIO1", "GPIO2", "GPIO3", "GPIO4", "GPIO5", "GPIO6", "GPIO7", "GPIO8", "GPIO9", "GPIO10"], tags: [tag("ADC1", "adc"), tag("TOUCH", "touch")], maxVoltage: "3.3V" },
            { keys: ["GPIO11", "GPIO12", "GPIO13", "GPIO14"], tags: [tag("ADC2", "adc"), tag("TOUCH", "touch"), tag("FSPI ALT", "spi")], maxVoltage: "3.3V" },
            { keys: ["GPIO15", "GPIO16"], tags: [tag("ADC2", "adc"), tag("32KHZ XTAL ALT", "system")], maxVoltage: "3.3V" },
            { keys: ["GPIO17"], tags: [tag("ADC2_CH6", "adc"), tag("DAC1", "adc")], maxVoltage: "3.3V" },
            { keys: ["GPIO18"], tags: [tag("ADC2_CH7", "adc"), tag("DAC2", "adc"), tag("RGB LED", "system")], maxVoltage: "3.3V" },
            { keys: ["GPIO19", "GPIO20"], tags: [tag("NATIVE USB OTG", "system"), tag("ADC2", "adc")], maxVoltage: "3.3V" },
            { keys: ["GPIO21", "GPIO26"], tags: [tag("GPIO", "io")], maxVoltage: "3.3V" },
            { keys: ["GPIO33", "GPIO34", "GPIO35", "GPIO36", "GPIO37", "GPIO38"], tags: [tag("GPIO", "io"), tag("FSPI ALT", "spi")], maxVoltage: "3.3V" },
            { keys: ["GPIO39", "GPIO40", "GPIO41", "GPIO42"], tags: [tag("GPIO", "io"), tag("JTAG ALT", "system")], maxVoltage: "3.3V" },
            { keys: ["GPIO43", "GPIO44"], tags: [tag("UART0 / BRIDGE", "uart")], maxVoltage: "3.3V" },
            { keys: ["GPIO45"], tags: [tag("VDD_SPI STRAP", "system")], strapping: true, maxVoltage: "3.3V", note: "Default LOW: 3.3V flash supply. HIGH: 1.8V unless overridden by eFuse." },
            { keys: ["GPIO46"], tags: [tag("INPUT ONLY", "system"), tag("BOOT / ROM STRAP", "system")], inputOnly: true, strapping: true, maxVoltage: "3.3V", note: "S2 GPIO46 has a fixed pull-down and no output driver; LOW with GPIO0 LOW for joint download." },
        ],
    },
};

attachEspressifBoardPower(board, {"exclusiveHeaderSupply": true,
  "source": "https://dl.espressif.com/dl/schematics/ESP32-S2-SAOLA-1_V1.1_schematics.pdf",
  "regulatorName": "U5 SGM2212-3.3",
  "regulatorMaxMa": 800,
  "regulatorSource": "https://www.sg-micro.com/product/SGM2212",
  "conditions": "Linked carrier schematic uses U5 SGM2212; the v1.2 user guide provides the catalog header baseline. Single USB supply; external5V/3V3 are alternative power methods.",
  "regulator": "linear"
});
