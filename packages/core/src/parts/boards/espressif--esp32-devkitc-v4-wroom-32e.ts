import { attachEspressifBoardPower } from "./espressifBoardPower.js";
// PCB appearance (coarse reference color, not a footprint): https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/_images/esp32-devkitc-v4-functional-overview.png
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

// Source order: carrier J2/J3 tables, top view with antenna up and USB down.
// https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitc/user_guide.html
// https://dl.espressif.com/dl/schematics/esp32_devkitc_v4_sch.pdf (V4, 2020-02-25)
// Module v2.1: Table 3 + note 2 override the carrier's legacy GPIO6–11 labels.
// https://documentation.espressif.com/esp32-wroom-32e_esp32-wroom-32ue_datasheet_en.pdf
// Input-only/no-pull restrictions: ESP32 Series Datasheet v5.3, Appendix A.1.
// https://documentation.espressif.com/esp32_datasheet_en.pdf
// Classic ESP32 ADC2 is shared with Wi-Fi; prefer ADC1 for Wi-Fi sensor projects.
// https://docs.espressif.com/projects/esp-idf/en/release-v4.4/esp32/api-reference/peripherals/adc.html
const id = "espressif/esp32-devkitc-v4-wroom-32e";
const inputOnly = "Input only; no internal pull-up or pull-down.";
const ncNote = "Not connected on WROOM-32E: module pins 17–22 are NC. GPIO6–11 serve internal flash and are not exposed.";
const gpio = (n: number, label = `IO${n}`, note?: string) => pin(`GPIO${n}`, label, {
    role: "gpio", voltage: "3.3V", aliases: [`IO${n}`], ...(note ? { note } : {}),
});
const nc = (header: string, position: number, label: string) => pin(`NC_${header}_${position}`, `${label} (NC)`, {
    role: "other", unused: true, note: ncNote, row: `${header}.${position}`,
});

export const board: BoardDatabaseEntry = {
    id,
    manufacturer: "Espressif Systems",
    model: "ESP32-DevKitC V4 (WROOM-32E)",
    revision: "V4 · WROOM-32E-N4 · 38-pin",
    sku: "ESP32-DevKitC-32E",
    datasheetUrl: "https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitc/user_guide.html",
    silkscreenModel: "ESP32-WROOM-32E",
    firmware: { family: "esp32" },
    // Board-level operating draw and safe regulator output budgets are not specified.
    // Do not substitute module RF measurements or the LDO's headline rating.
    definition: { terminals: { fixed: true }, power: { usb: true } },
    spec: {
        color: "#242629",
        name: "ESP32-DevKitC V4 (WROOM-32E)",
        subtitle: "ESP32-DevKitC-32E · 38-pin · Wiring profile",
        kind: "mcu", visual: "esp32-devkitc", voltage: "3.3V",
        pins: {
            left: [
                pin("3V3", "3V3", { role: "power_3v3", voltage: "3.3V", note: "Regulated 3.3V rail or external regulated 3.3V input; use one supply method only." }),
                pin("EN", "EN", { role: "other", voltage: "3.3V", aliases: ["CHIP_PU", "RESET"], note: "Active-low chip enable/reset; shared with reset and automatic programming circuit." }),
                pin("GPIO36", "VP", { role: "analog", voltage: "3.3V", aliases: ["VP", "IO36", "SENSOR_VP", "ADC1_CH0"], note: inputOnly }),
                pin("GPIO39", "VN", { role: "analog", voltage: "3.3V", aliases: ["VN", "IO39", "SENSOR_VN", "ADC1_CH3"], note: inputOnly }),
                pin("GPIO34", "IO34", { role: "analog", voltage: "3.3V", aliases: ["IO34", "ADC1_CH6"], note: inputOnly }),
                pin("GPIO35", "IO35", { role: "analog", voltage: "3.3V", aliases: ["IO35", "ADC1_CH7"], note: inputOnly }),
                gpio(32, "IO32", "ADC1_CH4; TOUCH9."),
                gpio(33, "IO33", "ADC1_CH5; TOUCH8."),
                gpio(25, "IO25", "ADC2_CH8; DAC1."),
                gpio(26, "IO26", "ADC2_CH9; DAC2."),
                gpio(27, "IO27", "ADC2_CH7; TOUCH7."),
                gpio(14, "IO14", "ADC2_CH6; TOUCH6; JTAG MTMS."),
                gpio(12, "IO12", "Strapping MTDI: default LOW selects 3.3V flash supply; do not pull HIGH at reset."),
                pin("GND_J2_14", "GND", { role: "gnd", row: "J2.14" }),
                gpio(13, "IO13", "ADC2_CH4; TOUCH4; JTAG MTCK."),
                nc("J2", 16, "D2"),
                nc("J2", 17, "D3"),
                nc("J2", 18, "CMD"),
                pin("5V", "5V", { role: "power_5v", voltage: "5V", note: "External 5V supply rail; use USB, 5V header, or regulated 3V3 input exclusively." }),
            ],
            right: [
                pin("GND_J3_1", "GND", { role: "gnd", row: "J3.1" }),
                gpio(23),
                gpio(22),
                pin("GPIO1", "TX", { role: "uart_tx", voltage: "3.3V", aliases: ["TX", "IO1", "U0TXD"], note: "UART0 TX; shared with onboard USB-UART bridge." }),
                pin("GPIO3", "RX", { role: "uart_rx", voltage: "3.3V", aliases: ["RX", "IO3", "U0RXD"], note: "UART0 RX; shared with onboard USB-UART bridge." }),
                gpio(21),
                pin("GND_J3_7", "GND", { role: "gnd", row: "J3.7" }),
                gpio(19),
                gpio(18),
                gpio(5, "IO5", "Strapping pin; sampled for SDIO slave timing at reset."),
                gpio(17, "IO17", "Available on this non-PSRAM WROOM-32E-N4 variant; alternate UART2 TX."),
                gpio(16, "IO16", "Available on this non-PSRAM WROOM-32E-N4 variant; alternate UART2 RX."),
                gpio(4, "IO4", "ADC2_CH0; TOUCH0."),
                gpio(0, "IO0", "BOOT strapping pin; default HIGH boots flash. LOW with GPIO2 LOW enters download mode."),
                gpio(2, "IO2", "Boot strapping pin; LOW for joint download mode; unrestricted for normal SPI boot."),
                gpio(15, "IO15", "Strapping MTDO; ROM UART printing and SDIO timing; JTAG MTDO."),
                nc("J3", 17, "D1"),
                nc("J3", 18, "D0"),
                nc("J3", 19, "CLK"),
            ],
            bottom: [pin("USB", "Micro-USB", { role: "usb_power", voltage: "5V", note: "5V USB power and CP2102N USB-UART bridge; not native ESP32 USB." })],
        },
    },
    profile: {
        id, name: "Espressif ESP32-DevKitC V4 (ESP32-DevKitC-32E)",
        manufacturer: "Espressif Systems", revision: "V4 · WROOM-32E-N4",
        mcu: "ESP32 dual-core Xtensa LX6, up to 240MHz · 2.4GHz Wi-Fi · Bluetooth Classic/LE",
        logicVoltage: "3.3V logic; not 5V tolerant",
        inputVoltage: "Choose one: Micro-USB 5V, 5V/GND header, or regulated 3.3V/GND header",
        memory: "4MB Quad-SPI flash · 520KB SRAM · no PSRAM",
        usb: "Micro-USB through CP2102N USB-UART bridge",
        gpioMaxCurrent: "No general-purpose current budget specified; use external load drivers and consult module DC characteristics",
        strappingPins: [
            { pin: "GPIO0", note: "HIGH: SPI boot; LOW with GPIO2 LOW: joint download boot." },
            { pin: "GPIO2", note: "LOW for joint download mode; either state for normal SPI boot." },
            { pin: "GPIO5", note: "SDIO slave timing strap; default pull-up." },
            { pin: "GPIO12", note: "MTDI: default LOW selects 3.3V VDD_SDIO; HIGH selects 1.8V unless overridden by eFuse." },
            { pin: "GPIO15", note: "MTDO: ROM UART messages and SDIO timing strap; default pull-up." },
        ],
        notes: [
            "Top view: antenna up, Micro-USB down; left J2 and right J3 run from pin 1 at the top to pin 19 at the bottom.",
            "Exact ESP32-DevKitC-32E with WROOM-32E-N4; not WROVER or PSRAM-equipped WROOM variants.",
            "D2, D3, CMD, D1, D0 and CLK header positions are NC on WROOM-32E. Module Table 3 note 2 takes precedence over the generic carrier guide's legacy flash GPIO labels.",
            "GPIO34/35/36/39 are input-only without internal pulls. GPIO1/3 share the USB-UART bridge.",
            "ADC2 is shared with the Wi-Fi driver; analog reads can be blocked while Wi-Fi is active. Prefer ADC1 for Wi-Fi sensor projects.",
            "3.3V is the conservative wiring ceiling used by this profile, not an absolute-maximum stress rating. No board current draw or output-current budget is asserted.",
            "Schematic overview artwork; header sequence is source-verified, dimensions and component placement are illustrative.",
            "Wiring and pin-reference profile with simplified DC controls; no physical hardware adapter or CPU/radio simulation.",
        ],
        pins: [
            { keys: ["3V3"], tags: [tag("3.3V RAIL", "power")], maxVoltage: "3.3V" },
            { keys: ["5V", "USB"], tags: [tag("5V SUPPLY", "power")], maxVoltage: "5V" },
            { keys: ["GND_J2_14", "GND_J3_1", "GND_J3_7"], tags: [tag("GND", "gnd")] },
            { keys: ["EN"], tags: [tag("CHIP ENABLE", "system")], gpioOutput: false, maxVoltage: "3.3V" },
            { keys: ["GPIO36", "GPIO39", "GPIO34", "GPIO35"], tags: [tag("ADC1", "adc"), tag("INPUT ONLY", "system")], inputOnly: true, maxVoltage: "3.3V", note: inputOnly },
            { keys: ["GPIO32", "GPIO33"], tags: [tag("ADC1", "adc"), tag("TOUCH", "touch")], maxVoltage: "3.3V" },
            { keys: ["GPIO25", "GPIO26"], tags: [tag("ADC2", "adc"), tag("DAC", "adc")], maxVoltage: "3.3V" },
            { keys: ["GPIO27", "GPIO14", "GPIO13", "GPIO4"], tags: [tag("ADC2", "adc"), tag("TOUCH", "touch")], maxVoltage: "3.3V" },
            { keys: ["GPIO23", "GPIO22", "GPIO21", "GPIO19", "GPIO18", "GPIO17", "GPIO16"], tags: [tag("GPIO", "io")], maxVoltage: "3.3V" },
            { keys: ["GPIO1", "GPIO3"], tags: [tag("UART0 / BRIDGE", "uart")], maxVoltage: "3.3V" },
            { keys: ["GPIO0", "GPIO2", "GPIO5", "GPIO12", "GPIO15"], tags: [tag("STRAPPING", "system")], strapping: true, maxVoltage: "3.3V" },
            { keys: ["NC_J2_16", "NC_J2_17", "NC_J2_18", "NC_J3_17", "NC_J3_18", "NC_J3_19"], tags: [tag("NC / DO NOT USE", "system")], gpioOutput: false, note: ncNote },
        ],
    },
};

attachEspressifBoardPower(board, {"exclusiveHeaderSupply": true,
  "source": "https://dl.espressif.com/dl/schematics/esp32_devkitc_v4_sch.pdf",
  "regulatorName": "U2 AMS1117-3.3",
  "dropoutV": 1.2,
  "conditions": "Official V4 schematic2020-02-25: USB D3 BAT760 diode into EXT_5V and U2 AMS1117. Output capacity omitted because exact fitted regulator manufacturer/thermal conditions and own draw are not established. Supply choices mutually exclusive.",
  "regulator": "linear"
});
