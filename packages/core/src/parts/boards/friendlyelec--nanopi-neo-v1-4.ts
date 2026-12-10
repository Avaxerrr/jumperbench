import { withControllerPowerModel, switchingRail } from "./controllerPowerModels.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

// Manufacturer physical main-header table: https://wiki.friendlyelec.com/wiki/index.php/NanoPi_NEO
const id = "friendlyelec/nanopi-neo-v1-4";
const revision = "NEO v1.4 / 2018-01 schematic reference";
const baseBoard: BoardDatabaseEntry = {
    id, manufacturer: "FriendlyELEC", model: "NanoPi NEO (v1.4)", revision,
    silkscreenModel: "NanoPi NEO (v1.4)", datasheetUrl: "https://wiki.friendlyelec.com/wiki/index.php/NanoPi_NEO",
    definition: { controller: true, firmwareExport: false, terminals: { fixed: true }, controls: { gpio: false, usbPower: false }, power: { usb: false, sources: () => [] } },
    spec: {
        name: "NanoPi NEO (v1.4)", subtitle: "24-position header reference · no Linux / GPIO simulation",
        // Approximate blue solder mask from the exact NEO v1.4 manufacturer photograph:
        // https://wiki.friendlyelec.com/wiki/images/a/a7/NanoPi-NEO-V1.4.jpg
        kind: "sbc", visual: "sbc-header", color: "#1E40AF", voltage: "3.3V",
        pins: {
            left: [
                pin("P1_1", "3V3", { role: "power_3v3", row: "P1.1", aliases: ["PIN1"], voltage: "3.3V" }),
                pin("P1_3", "I2C0_SDA", { role: "i2c_sda", row: "P1.3", aliases: ["PIN3", "I2C0_SDA", "SDA"], voltage: "3.3V" }),
                pin("P1_5", "I2C0_SCL", { role: "i2c_scl", row: "P1.5", aliases: ["PIN5", "I2C0_SCL", "SCL"], voltage: "3.3V" }),
                pin("P1_7", "GPIOG11", { role: "gpio", row: "P1.7", aliases: ["PIN7", "GPIOG11"], voltage: "3.3V", note: "Allwinner GPIOG11, not Raspberry Pi BCM4." }),
                pin("P1_9", "GND", { role: "gnd", row: "P1.9", aliases: ["PIN9"] }),
                pin("P1_11", "GPIOA0", { role: "uart_tx", row: "P1.11", aliases: ["PIN11", "GPIOA0", "UART2_TX"], voltage: "3.3V" }),
                pin("P1_13", "GPIOA2", { role: "gpio", row: "P1.13", aliases: ["PIN13", "GPIOA2"], voltage: "3.3V" }),
                pin("P1_15", "GPIOA3", { role: "gpio", row: "P1.15", aliases: ["PIN15", "GPIOA3"], voltage: "3.3V" }),
                pin("P1_17", "3V3", { role: "power_3v3", row: "P1.17", aliases: ["PIN17"], voltage: "3.3V" }),
                pin("P1_19", "GPIOC0", { role: "spi_mosi", row: "P1.19", aliases: ["PIN19", "GPIOC0", "MOSI", "SPI0_MOSI"], voltage: "3.3V" }),
                pin("P1_21", "GPIOC1", { role: "spi_miso", row: "P1.21", aliases: ["PIN21", "GPIOC1", "MISO", "SPI0_MISO"], voltage: "3.3V" }),
                pin("P1_23", "GPIOC2", { role: "spi_sck", row: "P1.23", aliases: ["PIN23", "GPIOC2", "SCLK", "SPI0_CLK"], voltage: "3.3V" }),
            ],
            right: [
                pin("P1_2", "5V", { role: "power_5v", row: "P1.2", aliases: ["PIN2"], voltage: "5V" }),
                pin("P1_4", "5V", { role: "power_5v", row: "P1.4", aliases: ["PIN4"], voltage: "5V" }),
                pin("P1_6", "GND", { role: "gnd", row: "P1.6", aliases: ["PIN6"] }),
                pin("P1_8", "GPIOG6", { role: "uart_tx", row: "P1.8", aliases: ["PIN8", "GPIOG6", "TX", "UART1_TX"], voltage: "3.3V", note: "UART1 TX / GPIOG6 on the main header; the separate4-pin UART0 debug connector is not mapped here." }),
                pin("P1_10", "GPIOG7", { role: "uart_rx", row: "P1.10", aliases: ["PIN10", "GPIOG7", "RX", "UART1_RX"], voltage: "3.3V", note: "UART1 RX / GPIOG7 on the main header; UART0 debug is a separate connector." }),
                pin("P1_12", "GPIOA6", { role: "gpio", row: "P1.12", aliases: ["PIN12", "GPIOA6"], voltage: "3.3V" }),
                pin("P1_14", "GND", { role: "gnd", row: "P1.14", aliases: ["PIN14"] }),
                pin("P1_16", "GPIOG8", { role: "gpio", row: "P1.16", aliases: ["PIN16", "GPIOG8"], voltage: "3.3V" }),
                pin("P1_18", "GPIOG9", { role: "gpio", row: "P1.18", aliases: ["PIN18", "GPIOG9"], voltage: "3.3V" }),
                pin("P1_20", "GND", { role: "gnd", row: "P1.20", aliases: ["PIN20"] }),
                pin("P1_22", "GPIOA1", { role: "uart_rx", row: "P1.22", aliases: ["PIN22", "GPIOA1", "UART2_RX"], voltage: "3.3V" }),
                pin("P1_24", "GPIOC3", { role: "spi_cs", row: "P1.24", aliases: ["PIN24", "GPIOC3", "CS", "SPI0_CS"], voltage: "3.3V" }),
            ],
        },
    },
    profile: {
        id, name: "NanoPi NEO (v1.4) main-header reference", manufacturer: "FriendlyELEC", revision,
        mcu: "Allwinner H3 quad-core Cortex-A7", memory: "256MB/512MB DDR3 varies by exact assembly; microSD storage", usb: "Micro-USB OTG/power and USB-A host; reference-only",
        logicVoltage: "3.3V main-header GPIO; not5V tolerant",
        inputVoltage: "Nominal5V board supply; main5V header positions share the board supply rail",
        gpioMaxCurrent: "No board draw, safe peripheral-rail budget or per-pin load budget asserted",
        strappingPins: [],
        notes: [
            "Wiring reference only: the model provides passive common header rail/ground continuity. GPIO drive, onboard supply generation, Linux boot, firmware, protocols and hardware operation are unsupported.",
            "P1_n is physical main-header position n; chip pad aliases are not physical numbers or portable Linux gpiochip/line identifiers. The odd/even breakout is not a PCB-scale layout.",
            "This is NanoPi NEO v1.4, not NEO2, NEO Air, or NEO Plus. Only the primary24-position GPIO header is exposed; the additional USB/audio/IR and UART0 debug headers are reference-only.",
            "Physical positions and Allwinner pad names follow the manufacturer v1.4 table. Linux numeric GPIO and wiringNP numbering are different namespaces and may vary with the installed system.",
            "The manufacturer recommends5V/2A and documents the main5V supply as input/output; do not parallel independent USB/header supplies.",
            "No ADC input is provided on the main header. Audio, IR, Ethernet, Micro-USB, USB-A and storage behavior are not simulated.",
        ],
        pins: [
            { keys: ["P1_1"], tags: [tag("3V3", "power")], maxVoltage: "3.3V" },
            { keys: ["P1_2"], tags: [tag("5V", "power")], maxVoltage: "5V" },
            { keys: ["P1_3"], tags: [tag("I2C0_SDA", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_4"], tags: [tag("5V", "power")], maxVoltage: "5V" },
            { keys: ["P1_5"], tags: [tag("I2C0_SCL", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_6"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_7"], tags: [tag("GPIOG11", "io")], maxVoltage: "3.3V", note: "Allwinner GPIOG11, not Raspberry Pi BCM4." },
            { keys: ["P1_8"], tags: [tag("GPIOG6", "io")], maxVoltage: "3.3V", note: "UART1 TX / GPIOG6 on the main header; the separate4-pin UART0 debug connector is not mapped here." },
            { keys: ["P1_9"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_10"], tags: [tag("GPIOG7", "io")], maxVoltage: "3.3V", note: "UART1 RX / GPIOG7 on the main header; UART0 debug is a separate connector." },
            { keys: ["P1_11"], tags: [tag("GPIOA0", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_12"], tags: [tag("GPIOA6", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_13"], tags: [tag("GPIOA2", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_14"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_15"], tags: [tag("GPIOA3", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_16"], tags: [tag("GPIOG8", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_17"], tags: [tag("3V3", "power")], maxVoltage: "3.3V" },
            { keys: ["P1_18"], tags: [tag("GPIOG9", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_19"], tags: [tag("GPIOC0", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_20"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_21"], tags: [tag("GPIOC1", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_22"], tags: [tag("GPIOA1", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_23"], tags: [tag("GPIOC2", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_24"], tags: [tag("GPIOC3", "io")], maxVoltage: "3.3V" },
        ],
    },
};

export const board=withControllerPowerModel(baseBoard,{source:"https://wiki.friendlyelec.com/wiki/index.php/NanoPi_NEO",detail:"NanoPi NEO v1.4 header VDD5V is a documented4.7–5.5V input/output domain and SYS3V3 is a regulated output.5V/2A recommendation is PSU capacity, not own consumption. The incremental3V3 rail model has a configured90% conversion assumption; actual regulator efficiency, available rail current and own Linux workload must be characterized. No USB/OS/GPIO source is invented.",loadPin:"P1_2",ground:"P1_6",nominalV:5,range:[4.7,5.5],converters:[switchingRail("sys-3v3-incremental","P1_2","P1_1","P1_6",3.3,4.7,5.5)]});
