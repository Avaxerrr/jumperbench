import { withControllerPowerModel, switchingRail } from "./controllerPowerModels.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

// Manufacturer-maintained physical header/pad tables (both models):
// https://github.com/orangepi-xunlong/wiringOP/blob/0bb861127a77864775a306bd7cfc2e36836a66d1/wiringPi/wiringPi.c
// https://github.com/orangepi-xunlong/wiringOP/blob/0bb861127a77864775a306bd7cfc2e36836a66d1/gpio/readall.c
// Manufacturer-authored manual, main header section3.16 (printed pp213-215):
// https://device.report/m/78a40710607e12ea2c0374d621cd2e7a4be3e145542de3c1a8b1fb73c87185ed
const id = "xunlong/orange-pi-5-plus";
const revision = "RK3588 main-header reference / manufacturer manual v1.5.1";
const baseBoard: BoardDatabaseEntry = {
    id, manufacturer: "Shenzhen Xunlong Software", model: "Orange Pi 5 Plus", revision, silkscreenModel: "Orange Pi 5 Plus",
    datasheetUrl: "https://www.orangepi.org/orangepiwiki/index.php/Orange_Pi_5_Plus",
    definition: { controller: true, firmwareExport: false, terminals: { fixed: true }, controls: { gpio: false, usbPower: false }, power: { usb: false, sources: () => [] } },
    spec: {
        name: "Orange Pi 5 Plus", subtitle: "40-position header reference · no Linux / GPIO simulation",
        // Approximate blue solder mask from the named board's distributor photograph.
        // Manufacturer host unavailable; this is a coarse color, not a revision-certified drawing:
        // https://www.orangepi.net/product.html?slug=orange-pi-5-plus-16gb
        kind: "sbc", visual: "sbc-header", color: "#1E40AF", voltage: "3.3V",
        pins: {
            // One two-row header, drawn as logical odd/even breakout columns.
            left: [
                pin("P1_1", "3V3", { role: "power_3v3", row: "P1.1", voltage: "3.3V", aliases: ["PIN1"] }),
                pin("P1_3", "GPIO0_C0", { role: "i2c_sda", row: "P1.3", voltage: "3.3V", aliases: ["PIN3", "GPIO0_C0", "SDA", "I2C2_SDA_M0"], note: "GPIO0_C0 / I2C2 SDA M0; boot/default mux must be checked against the installed image." }),
                pin("P1_5", "GPIO0_B7", { role: "i2c_scl", row: "P1.5", voltage: "3.3V", aliases: ["PIN5", "GPIO0_B7", "SCL", "I2C2_SCL_M0"], note: "GPIO0_B7 / I2C2 SCL M0; boot/default mux must be checked against the installed image." }),
                pin("P1_7", "GPIO1_D6", { role: "gpio", row: "P1.7", voltage: "3.3V", aliases: ["PIN7", "GPIO1_D6"] }),
                pin("P1_9", "GND", { role: "gnd", row: "P1.9", aliases: ["PIN9"] }),
                pin("P1_11", "GPIO1_A4", { role: "gpio", row: "P1.11", voltage: "3.3V", aliases: ["PIN11", "GPIO1_A4"] }),
                pin("P1_13", "GPIO1_A7", { role: "gpio", row: "P1.13", voltage: "3.3V", aliases: ["PIN13", "GPIO1_A7"] }),
                pin("P1_15", "GPIO1_B0", { role: "gpio", row: "P1.15", voltage: "3.3V", aliases: ["PIN15", "GPIO1_B0"] }),
                pin("P1_17", "3V3", { role: "power_3v3", row: "P1.17", voltage: "3.3V", aliases: ["PIN17"] }),
                pin("P1_19", "GPIO1_B2", { role: "spi_mosi", row: "P1.19", voltage: "3.3V", aliases: ["PIN19", "GPIO1_B2", "MOSI", "SPI0_MOSI_M2"] }),
                pin("P1_21", "GPIO1_B1", { role: "spi_miso", row: "P1.21", voltage: "3.3V", aliases: ["PIN21", "GPIO1_B1", "MISO", "SPI0_MISO_M2"] }),
                pin("P1_23", "GPIO1_B3", { role: "spi_sck", row: "P1.23", voltage: "3.3V", aliases: ["PIN23", "GPIO1_B3", "SCLK", "SPI0_CLK_M2"] }),
                pin("P1_25", "GND", { role: "gnd", row: "P1.25", aliases: ["PIN25"] }),
                pin("P1_27", "GPIO1_B7", { role: "gpio", row: "P1.27", voltage: "3.3V", aliases: ["PIN27", "GPIO1_B7"] }),
                pin("P1_29", "GPIO1_D7", { role: "gpio", row: "P1.29", voltage: "3.3V", aliases: ["PIN29", "GPIO1_D7"] }),
                pin("P1_31", "GPIO3_A0", { role: "gpio", row: "P1.31", voltage: "3.3V", aliases: ["PIN31", "GPIO3_A0"] }),
                pin("P1_33", "GPIO3_C2", { role: "gpio", row: "P1.33", voltage: "3.3V", aliases: ["PIN33", "GPIO3_C2"] }),
                pin("P1_35", "GPIO3_A2", { role: "gpio", row: "P1.35", voltage: "3.3V", aliases: ["PIN35", "GPIO3_A2"] }),
                pin("P1_37", "GPIO3_C1", { role: "gpio", row: "P1.37", voltage: "3.3V", aliases: ["PIN37", "GPIO3_C1"] }),
                pin("P1_39", "GND", { role: "gnd", row: "P1.39", aliases: ["PIN39"] }),
            ],
            right: [
                pin("P1_2", "5V", { role: "power_5v", row: "P1.2", voltage: "5V", aliases: ["PIN2"] }),
                pin("P1_4", "5V", { role: "power_5v", row: "P1.4", voltage: "5V", aliases: ["PIN4"] }),
                pin("P1_6", "GND", { role: "gnd", row: "P1.6", aliases: ["PIN6"] }),
                pin("P1_8", "GPIO1_A1", { role: "gpio", row: "P1.8", voltage: "3.3V", aliases: ["PIN8", "GPIO1_A1"], note: "GPIO1_A1; optional UART6 TX M1/I2C2 SCL M4/SPI4 MOSI M2, not Raspberry Pi BCM14." }),
                pin("P1_10", "GPIO1_A0", { role: "gpio", row: "P1.10", voltage: "3.3V", aliases: ["PIN10", "GPIO1_A0"], note: "GPIO1_A0; optional UART6 RX M1/I2C2 SDA M4/SPI4 MISO M2, not Raspberry Pi BCM15." }),
                pin("P1_12", "GPIO3_A1", { role: "gpio", row: "P1.12", voltage: "3.3V", aliases: ["PIN12", "GPIO3_A1"] }),
                pin("P1_14", "GND", { role: "gnd", row: "P1.14", aliases: ["PIN14"] }),
                pin("P1_16", "GPIO3_B5", { role: "gpio", row: "P1.16", voltage: "3.3V", aliases: ["PIN16", "GPIO3_B5"] }),
                pin("P1_18", "GPIO3_B6", { role: "gpio", row: "P1.18", voltage: "3.3V", aliases: ["PIN18", "GPIO3_B6"] }),
                pin("P1_20", "GND", { role: "gnd", row: "P1.20", aliases: ["PIN20"] }),
                pin("P1_22", "GPIO1_A2", { role: "gpio", row: "P1.22", voltage: "3.3V", aliases: ["PIN22", "GPIO1_A2"] }),
                pin("P1_24", "GPIO1_B4", { role: "spi_cs", row: "P1.24", voltage: "3.3V", aliases: ["PIN24", "GPIO1_B4", "CS", "SPI0_CS0_M2"] }),
                pin("P1_26", "GPIO1_B5", { role: "spi_cs", row: "P1.26", voltage: "3.3V", aliases: ["PIN26", "GPIO1_B5", "SPI0_CS1_M2"] }),
                pin("P1_28", "GPIO1_B6", { role: "gpio", row: "P1.28", voltage: "3.3V", aliases: ["PIN28", "GPIO1_B6"] }),
                pin("P1_30", "GND", { role: "gnd", row: "P1.30", aliases: ["PIN30"] }),
                pin("P1_32", "GPIO1_A3", { role: "gpio", row: "P1.32", voltage: "3.3V", aliases: ["PIN32", "GPIO1_A3"] }),
                pin("P1_34", "GND", { role: "gnd", row: "P1.34", aliases: ["PIN34"] }),
                pin("P1_36", "GPIO3_A5", { role: "gpio", row: "P1.36", voltage: "3.3V", aliases: ["PIN36", "GPIO3_A5"] }),
                pin("P1_38", "GPIO3_A4", { role: "gpio", row: "P1.38", voltage: "3.3V", aliases: ["PIN38", "GPIO3_A4"] }),
                pin("P1_40", "GPIO3_A3", { role: "gpio", row: "P1.40", voltage: "3.3V", aliases: ["PIN40", "GPIO3_A3"] }),
            ],
        },
    },
    profile: {
        id, name: "Orange Pi 5 Plus main-header reference", manufacturer: "Shenzhen Xunlong Software", revision,
        mcu: "Rockchip RK3588 quad-core Cortex-A76 + quad-core Cortex-A55", memory: "RAM and eMMC vary by exact assembly; microSD and M.2 storage are reference-only",
        logicVoltage: "3.3V header signals; not5V tolerant. No main-header analog input.",
        inputVoltage: "5V board supply. Header5V positions share the supply rail; do not parallel independent supplies.",
        usb: "Physical USB ports are reference-only; no connectable USB terminal or USB source model.",
        gpioMaxCurrent: "No whole-board draw, pin-drive budget or safe peripheral-rail current is asserted.",
        strappingPins: [],
        notes: [
            "Wiring reference only. Only common header rail/ground continuity is modeled. GPIO drive, Linux boot, firmware execution, regulator output, bus protocols and physical hardware access are unsupported.",
            "P1_n always identifies a physical position. Pad aliases and alternate functions are descriptive; Linux gpiochip/line numbering depends on the installed image/kernel/device tree.",
            "The exact40-position main header is cross-checked against manufacturer wiringOP next physToGpio_5PLUS and physNames_5PLUS. This profile does not assert a retail PCB revision or RAM SKU from the header alone.",
            "Rockchip pad aliases such as GPIO1_A1 are not Raspberry Pi BCM numbers. Linux gpiochip/line and wiringOP wPi numbers are separate OS-dependent namespaces.",
            "SPI4_M1 and SPI4_M2 are alternative pin mappings of the same controller, not independent buses. Enable only a compatible set of device-tree overlays.",
            "The manufacturer manual recommends5V/4A or5V/5A through the dedicated Type-C power port; a USB data Type-C port is distinct. This is not a header peripheral-current budget.",
            "Debug UART, USB, display/camera, Ethernet, M.2, eMMC, audio, fan and RTC connectors are reference-only and not connectable in this main-header profile.",
        ],
        pins: [
            { keys: ["P1_1"], tags: [tag("3V3", "power")], maxVoltage: "3.3V" },
            { keys: ["P1_2"], tags: [tag("5V", "power")], maxVoltage: "5V" },
            { keys: ["P1_3"], tags: [tag("GPIO0_C0", "io")], maxVoltage: "3.3V", note: "GPIO0_C0 / I2C2 SDA M0; boot/default mux must be checked against the installed image." },
            { keys: ["P1_4"], tags: [tag("5V", "power")], maxVoltage: "5V" },
            { keys: ["P1_5"], tags: [tag("GPIO0_B7", "io")], maxVoltage: "3.3V", note: "GPIO0_B7 / I2C2 SCL M0; boot/default mux must be checked against the installed image." },
            { keys: ["P1_6"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_7"], tags: [tag("GPIO1_D6", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_8"], tags: [tag("GPIO1_A1", "io")], maxVoltage: "3.3V", note: "GPIO1_A1; optional UART6 TX M1/I2C2 SCL M4/SPI4 MOSI M2, not Raspberry Pi BCM14." },
            { keys: ["P1_9"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_10"], tags: [tag("GPIO1_A0", "io")], maxVoltage: "3.3V", note: "GPIO1_A0; optional UART6 RX M1/I2C2 SDA M4/SPI4 MISO M2, not Raspberry Pi BCM15." },
            { keys: ["P1_11"], tags: [tag("GPIO1_A4", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_12"], tags: [tag("GPIO3_A1", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_13"], tags: [tag("GPIO1_A7", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_14"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_15"], tags: [tag("GPIO1_B0", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_16"], tags: [tag("GPIO3_B5", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_17"], tags: [tag("3V3", "power")], maxVoltage: "3.3V" },
            { keys: ["P1_18"], tags: [tag("GPIO3_B6", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_19"], tags: [tag("GPIO1_B2", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_20"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_21"], tags: [tag("GPIO1_B1", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_22"], tags: [tag("GPIO1_A2", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_23"], tags: [tag("GPIO1_B3", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_24"], tags: [tag("GPIO1_B4", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_25"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_26"], tags: [tag("GPIO1_B5", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_27"], tags: [tag("GPIO1_B7", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_28"], tags: [tag("GPIO1_B6", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_29"], tags: [tag("GPIO1_D7", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_30"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_31"], tags: [tag("GPIO3_A0", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_32"], tags: [tag("GPIO1_A3", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_33"], tags: [tag("GPIO3_C2", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_34"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_35"], tags: [tag("GPIO3_A2", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_36"], tags: [tag("GPIO3_A5", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_37"], tags: [tag("GPIO3_C1", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_38"], tags: [tag("GPIO3_A4", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_39"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_40"], tags: [tag("GPIO3_A3", "io")], maxVoltage: "3.3V" },
        ],
    },
};

export const board = withControllerPowerModel(baseBoard, {source:"https://www.orangepi.org/orangepiwiki/index.php/Orange_Pi_5_Plus",detail:"Orange Pi5Plus: energized header5V supply domain feeds its3V3 distribution through an aggregate90% estimated incremental-load converter. This is a powered-header boundary, not a reconstructed RK3588 PMIC or permission to use output pins as an unprotected main input. Own Linux workload, actual efficiency, source priority, boot/rail sequencing and external current headroom remain unspecified.",loadPin:"P1_2",ground:"P1_6",nominalV:5,range:[4.75,5.25],converters:[switchingRail("header-3v3-incremental","P1_2","P1_1","P1_6",3.3,4.75,5.25)]});
