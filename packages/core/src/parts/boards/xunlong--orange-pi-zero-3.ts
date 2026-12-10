import { withControllerPowerModel, switchingRail } from "./controllerPowerModels.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

// Manufacturer-maintained physical header/pad tables (both models):
// https://github.com/orangepi-xunlong/wiringOP/blob/0bb861127a77864775a306bd7cfc2e36836a66d1/wiringPi/wiringPi.c
// https://github.com/orangepi-xunlong/wiringOP/blob/0bb861127a77864775a306bd7cfc2e36836a66d1/gpio/readall.c
// Manufacturer v1.2 schematic, 2023-07-13, sheets1/4/5; primary-authored
// drawing mirrored here because the manufacturer host was unavailable:
// https://deepbluembedded.com/wp-content/uploads/2026/11/orange-pi-zero-3-schematic-1-headers-usb-debug-leds.webp
// https://deepbluembedded.com/wp-content/uploads/2026/11/orange-pi-zero-3-schematic-3-h618-soc-gpio.webp
const id = "xunlong/orange-pi-zero-3";
const revision = "Allwinner H618 / v1.2 schematic, 4GB assembly";
const baseBoard: BoardDatabaseEntry = {
    id, manufacturer: "Shenzhen Xunlong Software", model: "Orange Pi Zero 3", revision, silkscreenModel: "Orange Pi Zero 3",
    datasheetUrl: "https://www.orangepi.org/orangepiwiki/index.php/Orange_Pi_Zero_3",
    definition: { controller: true, firmwareExport: false, terminals: { fixed: true }, controls: { gpio: false, usbPower: false }, power: { usb: false, sources: () => [] } },
    spec: {
        name: "Orange Pi Zero 3", subtitle: "26-position header reference · no Linux / GPIO simulation",
        // Approximate blue solder mask: manufacturer-authored manual v1.3, section1.5 photos.
        // Manufacturer host unavailable; preserved manual mirror:
        // https://uelectronics.com/wp-content/uploads/2026/01/OrangePi_Zero3_H618_user-manual_v1.3.pdf
        kind: "sbc", visual: "sbc-header", color: "#1E40AF", voltage: "3.3V",
        pins: {
            // One two-row header, drawn as logical odd/even breakout columns.
            left: [
                pin("P1_1", "3V3", { role: "power_3v3", row: "P1.1", voltage: "3.3V", aliases: ["PIN1"] }),
                pin("P1_3", "PH5", { role: "i2c_sda", row: "P1.3", voltage: "3.3V", aliases: ["PIN3", "PH5", "SDA", "I2C3_SDA"], note: "I2C3 SDA has fitted R31 2k pull-up to 3.3V; alternately shares SPI1 CS0." }),
                pin("P1_5", "PH4", { role: "i2c_scl", row: "P1.5", voltage: "3.3V", aliases: ["PIN5", "PH4", "SCL", "I2C3_SCL"], note: "I2C3 SCL has fitted R30 2k pull-up to 3.3V." }),
                pin("P1_7", "PC9", { role: "gpio", row: "P1.7", voltage: "3.3V", aliases: ["PIN7", "PC9"], note: "PC9 also connects to PMU_IRQ through R42 0-ohm in the v1.2 schematic. Treat as input until the exact assembly is checked; do not drive against PMU interrupt." }),
                pin("P1_9", "GND", { role: "gnd", row: "P1.9", aliases: ["PIN9"] }),
                pin("P1_11", "PC6", { role: "gpio", row: "P1.11", voltage: "3.3V", aliases: ["PIN11", "PC6"], note: "PC6 / BOOT_SEL4 has R20 10k pull-up. Do not override during power-on/reset." }),
                pin("P1_13", "PC5", { role: "gpio", row: "P1.13", voltage: "3.3V", aliases: ["PIN13", "PC5"], note: "PC5 / BOOT_SEL3 has R19 10k pull-down. Do not override during power-on/reset." }),
                pin("P1_15", "PC8", { role: "gpio", row: "P1.15", voltage: "3.3V", aliases: ["PIN15", "PC8"] }),
                pin("P1_17", "3V3", { role: "power_3v3", row: "P1.17", voltage: "3.3V", aliases: ["PIN17"] }),
                pin("P1_19", "PH7", { role: "spi_mosi", row: "P1.19", voltage: "3.3V", aliases: ["PIN19", "PH7", "MOSI", "SPI1_MOSI"] }),
                pin("P1_21", "PH8", { role: "spi_miso", row: "P1.21", voltage: "3.3V", aliases: ["PIN21", "PH8", "MISO", "SPI1_MISO"] }),
                pin("P1_23", "PH6", { role: "spi_sck", row: "P1.23", voltage: "3.3V", aliases: ["PIN23", "PH6", "SCLK", "SPI1_CLK"] }),
                pin("P1_25", "GND", { role: "gnd", row: "P1.25", aliases: ["PIN25"] }),
            ],
            right: [
                pin("P1_2", "5V", { role: "power_5v", row: "P1.2", voltage: "5V", aliases: ["PIN2"] }),
                pin("P1_4", "5V", { role: "power_5v", row: "P1.4", voltage: "5V", aliases: ["PIN4"] }),
                pin("P1_6", "GND", { role: "gnd", row: "P1.6", aliases: ["PIN6"] }),
                pin("P1_8", "PH2", { role: "uart_tx", row: "P1.8", voltage: "3.3V", aliases: ["PIN8", "PH2", "TX", "UART5_TX"] }),
                pin("P1_10", "PH3", { role: "uart_rx", row: "P1.10", voltage: "3.3V", aliases: ["PIN10", "PH3", "RX", "UART5_RX"] }),
                pin("P1_12", "PC11", { role: "gpio", row: "P1.12", voltage: "3.3V", aliases: ["PIN12", "PC11"] }),
                pin("P1_14", "GND", { role: "gnd", row: "P1.14", aliases: ["PIN14"] }),
                pin("P1_16", "PC15", { role: "gpio", row: "P1.16", voltage: "3.3V", aliases: ["PIN16", "PC15"], note: "PC15 / GPIO-SDA has fitted R28 2k pull-up to 3.3V." }),
                pin("P1_18", "PC14", { role: "gpio", row: "P1.18", voltage: "3.3V", aliases: ["PIN18", "PC14"], note: "PC14 / GPIO-SCK has fitted R29 2k pull-up to 3.3V." }),
                pin("P1_20", "GND", { role: "gnd", row: "P1.20", aliases: ["PIN20"] }),
                pin("P1_22", "PC7", { role: "gpio", row: "P1.22", voltage: "3.3V", aliases: ["PIN22", "PC7"] }),
                pin("P1_24", "PH9", { role: "spi_cs", row: "P1.24", voltage: "3.3V", aliases: ["PIN24", "PH9", "CS", "SPI1_CS1"] }),
                pin("P1_26", "PC10", { role: "gpio", row: "P1.26", voltage: "3.3V", aliases: ["PIN26", "PC10"] }),
            ],
        },
    },
    profile: {
        id, name: "Orange Pi Zero 3 main-header reference", manufacturer: "Shenzhen Xunlong Software", revision,
        mcu: "Allwinner H618 quad-core Cortex-A53", memory: "4GB LPDDR4 assembly reference; microSD and onboard SPI flash",
        logicVoltage: "3.3V header signals; not5V tolerant. No main-header analog input.",
        inputVoltage: "5V board supply. Header5V positions share the supply rail; do not parallel independent supplies.",
        usb: "Physical USB ports are reference-only; no connectable USB terminal or USB source model.",
        gpioMaxCurrent: "No whole-board draw, pin-drive budget or safe peripheral-rail current is asserted.",
        strappingPins: [{ pin: "P1_11", note: "PC6 / BOOT_SEL4;10k pull-up, preserve sampled state at reset." }, { pin: "P1_13", note: "PC5 / BOOT_SEL3;10k pull-down, preserve sampled state at reset." }],
        notes: [
            "Wiring reference only. Only common header rail/ground continuity is modeled. GPIO drive, Linux boot, firmware execution, regulator output, bus protocols and physical hardware access are unsupported.",
            "P1_n always identifies a physical position. Pad aliases and alternate functions are descriptive; Linux gpiochip/line numbering depends on the installed image/kernel/device tree.",
            "The profile covers only the DIP26 main expansion header of the manufacturer v1.2 ORANGEPI Zero3-4G schematic dated2023-07-13. It does not map the separate13-pin expansion or3-pin debug UART.",
            "Physical header order and pad aliases were cross-checked with manufacturer wiringOP next source. The exact board supply, boot image and alternate-function overlays must be configured independently.",
            "PC5/PC6 are boot straps; I2C3 and GPIO-SDA/SCK have2k pull-ups. PC9 may share PMU_IRQ through R42; all outputs are disabled in this wiring-reference profile.",
            "USB-C, USB-A, micro-HDMI, Ethernet and storage are reference-only. No analog inputs are exposed on this main header.",
        ],
        pins: [
            { keys: ["P1_1"], tags: [tag("3V3", "power")], maxVoltage: "3.3V" },
            { keys: ["P1_2"], tags: [tag("5V", "power")], maxVoltage: "5V" },
            { keys: ["P1_3"], tags: [tag("PH5", "io")], maxVoltage: "3.3V", note: "I2C3 SDA has fitted R31 2k pull-up to 3.3V; alternately shares SPI1 CS0." },
            { keys: ["P1_4"], tags: [tag("5V", "power")], maxVoltage: "5V" },
            { keys: ["P1_5"], tags: [tag("PH4", "io")], maxVoltage: "3.3V", note: "I2C3 SCL has fitted R30 2k pull-up to 3.3V." },
            { keys: ["P1_6"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_7"], tags: [tag("PC9", "system")], maxVoltage: "3.3V", gpioOutput: false, note: "PC9 also connects to PMU_IRQ through R42 0-ohm in the v1.2 schematic. Treat as input until the exact assembly is checked; do not drive against PMU interrupt." },
            { keys: ["P1_8"], tags: [tag("PH2", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_9"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_10"], tags: [tag("PH3", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_11"], tags: [tag("PC6", "system")], maxVoltage: "3.3V", strapping: true, note: "PC6 / BOOT_SEL4 has R20 10k pull-up. Do not override during power-on/reset." },
            { keys: ["P1_12"], tags: [tag("PC11", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_13"], tags: [tag("PC5", "system")], maxVoltage: "3.3V", strapping: true, note: "PC5 / BOOT_SEL3 has R19 10k pull-down. Do not override during power-on/reset." },
            { keys: ["P1_14"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_15"], tags: [tag("PC8", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_16"], tags: [tag("PC15", "io")], maxVoltage: "3.3V", note: "PC15 / GPIO-SDA has fitted R28 2k pull-up to 3.3V." },
            { keys: ["P1_17"], tags: [tag("3V3", "power")], maxVoltage: "3.3V" },
            { keys: ["P1_18"], tags: [tag("PC14", "io")], maxVoltage: "3.3V", note: "PC14 / GPIO-SCK has fitted R29 2k pull-up to 3.3V." },
            { keys: ["P1_19"], tags: [tag("PH7", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_20"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_21"], tags: [tag("PH8", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_22"], tags: [tag("PC7", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_23"], tags: [tag("PH6", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_24"], tags: [tag("PH9", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_25"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_26"], tags: [tag("PC10", "io")], maxVoltage: "3.3V" },
        ],
    },
};

export const board = withControllerPowerModel(baseBoard, {source:"https://www.orangepi.org/orangepiwiki/index.php/Orange_Pi_Zero_3",detail:"Orange Pi Zero3 v1.2 H618: header5V supply domain feeds the documented3V3 output through an aggregate DC conversion model.90% incremental efficiency is configured, not a manufacturer curve or hidden PMIC implementation. Own Linux workload remains unknown; PSU recommendations are not consumption. Main-input protection, source priority, boot/rail sequencing and external current headroom need separate characterization.",loadPin:"P1_2",ground:"P1_6",nominalV:5,range:[4.75,5.25],converters:[switchingRail("header-3v3-incremental","P1_2","P1_1","P1_6",3.3,4.75,5.25)]});
