import { withControllerPowerModel, switchingRail } from "./controllerPowerModels.js";
// Carrier assembly only; main J8 header at stock3.3V VREF.
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

// Physical positions: official Raspberry Pi standard 40-pin header table/diagram.
// https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#gpio
// https://www.raspberrypi.com/documentation/computers/images/GPIO-Pinout-Diagram-2.png
// https://pip-assets.raspberrypi.com/categories/1097-raspberry-pi-compute-module-5-io-board/documents/RP-008182-DS-3-cm5io-datasheet.pdf
const id = "raspberrypi/cm5-cm5io-3v3";
const revision = "Official carrier J8 / default R5 fitted /3.3V GPIO reference";
const baseBoard: BoardDatabaseEntry = {
    id, manufacturer: "Raspberry Pi",
    model: "Compute Module 5 + CM5IO (3.3V)", revision,
    silkscreenModel: "Compute Module 5 + CM5IO (3.3V)",
    datasheetUrl: "https://pip-assets.raspberrypi.com/categories/1097-raspberry-pi-compute-module-5-io-board/documents/RP-008182-DS-3-cm5io-datasheet.pdf",
    definition: { controller: true, firmwareExport: false, terminals: { fixed: true }, controls: { gpio: false, usbPower: false }, power: { usb: false, sources: () => [] } },
    // Deliberately no MCU firmware mapping, hardware adapter or invented power budget.
    spec: {
        name: "Compute Module 5 + CM5IO (3.3V)", subtitle: "40-pin header reference · no OS / GPIO simulation",
        // Approximate green solder mask of the selected CM5IO carrier assembly:
        // https://www.raspberrypi.com/products/compute-module-5-io-board/
        kind: "sbc", visual: "sbc-header", color: "#166534", voltage: "3.3V",
        pins: {
            // One 2x20 physical header, displayed as odd/even logical breakout columns.
            left: [
                pin("P1_1", "3V3", { role: "power_3v3", row: "J8.1", voltage: "3.3V", aliases: ["PIN1"], note: "Stock common header rail; no peripheral current budget or onboard power generation is modeled." }),
                pin("P1_3", "GPIO2", { role: "i2c_sda", row: "J8.3", voltage: "3.3V", aliases: ["PIN3", "GPIO2", "BCM2", "GP2", "SDA", "I2C1_SDA"], note: "GPIO2 / I2C1 SDA at carrier J8.3; check pull-ups against the exact carrier assembly." }),
                pin("P1_5", "GPIO3", { role: "i2c_scl", row: "J8.5", voltage: "3.3V", aliases: ["PIN5", "GPIO3", "BCM3", "GP3", "SCL", "I2C1_SCL"], note: "GPIO3 / I2C1 SCL at carrier J8.5; check pull-ups against the exact carrier assembly." }),
                pin("P1_7", "GPIO4", { role: "gpio", row: "J8.7", voltage: "3.3V", aliases: ["PIN7", "GPIO4", "BCM4", "GP4"] }),
                pin("P1_9", "GND", { role: "gnd", row: "J8.9", aliases: ["PIN9"] }),
                pin("P1_11", "GPIO17", { role: "gpio", row: "J8.11", voltage: "3.3V", aliases: ["PIN11", "GPIO17", "BCM17", "GP17"] }),
                pin("P1_13", "GPIO27", { role: "gpio", row: "J8.13", voltage: "3.3V", aliases: ["PIN13", "GPIO27", "BCM27", "GP27"] }),
                pin("P1_15", "GPIO22", { role: "gpio", row: "J8.15", voltage: "3.3V", aliases: ["PIN15", "GPIO22", "BCM22", "GP22"] }),
                pin("P1_17", "3V3", { role: "power_3v3", row: "J8.17", voltage: "3.3V", aliases: ["PIN17"], note: "Stock common header rail; no peripheral current budget or onboard power generation is modeled." }),
                pin("P1_19", "GPIO10", { role: "spi_mosi", row: "J8.19", voltage: "3.3V", aliases: ["PIN19", "GPIO10", "BCM10", "GP10", "MOSI", "SPI0_MOSI"] }),
                pin("P1_21", "GPIO9", { role: "spi_miso", row: "J8.21", voltage: "3.3V", aliases: ["PIN21", "GPIO9", "BCM9", "GP9", "MISO", "SPI0_MISO"] }),
                pin("P1_23", "GPIO11", { role: "spi_sck", row: "J8.23", voltage: "3.3V", aliases: ["PIN23", "GPIO11", "BCM11", "GP11", "SCLK", "SPI0_SCLK"] }),
                pin("P1_25", "GND", { role: "gnd", row: "J8.25", aliases: ["PIN25"] }),
                pin("P1_27", "GPIO0", { role: "other", row: "J8.27", voltage: "3.3V", aliases: ["PIN27", "GPIO0", "BCM0", "GP0", "ID_SD"], note: "GPIO0 / ID_SD reserved for HAT identification EEPROM; not a default general-purpose I2C bus." }),
                pin("P1_29", "GPIO5", { role: "gpio", row: "J8.29", voltage: "3.3V", aliases: ["PIN29", "GPIO5", "BCM5", "GP5"] }),
                pin("P1_31", "GPIO6", { role: "gpio", row: "J8.31", voltage: "3.3V", aliases: ["PIN31", "GPIO6", "BCM6", "GP6"] }),
                pin("P1_33", "GPIO13", { role: "gpio", row: "J8.33", voltage: "3.3V", aliases: ["PIN33", "GPIO13", "BCM13", "GP13"] }),
                pin("P1_35", "GPIO19", { role: "gpio", row: "J8.35", voltage: "3.3V", aliases: ["PIN35", "GPIO19", "BCM19", "GP19", "PCM_FS"] }),
                pin("P1_37", "GPIO26", { role: "gpio", row: "J8.37", voltage: "3.3V", aliases: ["PIN37", "GPIO26", "BCM26", "GP26"] }),
                pin("P1_39", "GND", { role: "gnd", row: "J8.39", aliases: ["PIN39"] }),
            ],
            right: [
                pin("P1_2", "5V", { role: "power_5v", row: "J8.2", voltage: "5V", aliases: ["PIN2"], note: "Stock common header rail; no peripheral current budget or onboard power generation is modeled." }),
                pin("P1_4", "5V", { role: "power_5v", row: "J8.4", voltage: "5V", aliases: ["PIN4"], note: "Stock common header rail; no peripheral current budget or onboard power generation is modeled." }),
                pin("P1_6", "GND", { role: "gnd", row: "J8.6", aliases: ["PIN6"] }),
                pin("P1_8", "GPIO14", { role: "uart_tx", row: "J8.8", voltage: "3.3V", aliases: ["PIN8", "GPIO14", "BCM14", "GP14", "TX", "TXD"], note: "Header UART TX alias; UART routing and boot console depend on model, OS and device-tree configuration." }),
                pin("P1_10", "GPIO15", { role: "uart_rx", row: "J8.10", voltage: "3.3V", aliases: ["PIN10", "GPIO15", "BCM15", "GP15", "RX", "RXD"], note: "Header UART RX alias; UART routing and boot console depend on model, OS and device-tree configuration." }),
                pin("P1_12", "GPIO18", { role: "gpio", row: "J8.12", voltage: "3.3V", aliases: ["PIN12", "GPIO18", "BCM18", "GP18", "PCM_CLK"] }),
                pin("P1_14", "GND", { role: "gnd", row: "J8.14", aliases: ["PIN14"] }),
                pin("P1_16", "GPIO23", { role: "gpio", row: "J8.16", voltage: "3.3V", aliases: ["PIN16", "GPIO23", "BCM23", "GP23"] }),
                pin("P1_18", "GPIO24", { role: "gpio", row: "J8.18", voltage: "3.3V", aliases: ["PIN18", "GPIO24", "BCM24", "GP24"] }),
                pin("P1_20", "GND", { role: "gnd", row: "J8.20", aliases: ["PIN20"] }),
                pin("P1_22", "GPIO25", { role: "gpio", row: "J8.22", voltage: "3.3V", aliases: ["PIN22", "GPIO25", "BCM25", "GP25"] }),
                pin("P1_24", "GPIO8", { role: "spi_cs", row: "J8.24", voltage: "3.3V", aliases: ["PIN24", "GPIO8", "BCM8", "GP8", "CE0", "SPI0_CE0"] }),
                pin("P1_26", "GPIO7", { role: "spi_cs", row: "J8.26", voltage: "3.3V", aliases: ["PIN26", "GPIO7", "BCM7", "GP7", "CE1", "SPI0_CE1"] }),
                pin("P1_28", "GPIO1", { role: "other", row: "J8.28", voltage: "3.3V", aliases: ["PIN28", "GPIO1", "BCM1", "GP1", "ID_SC"], note: "GPIO1 / ID_SC reserved for HAT identification EEPROM; not a default general-purpose I2C bus." }),
                pin("P1_30", "GND", { role: "gnd", row: "J8.30", aliases: ["PIN30"] }),
                pin("P1_32", "GPIO12", { role: "gpio", row: "J8.32", voltage: "3.3V", aliases: ["PIN32", "GPIO12", "BCM12", "GP12"] }),
                pin("P1_34", "GND", { role: "gnd", row: "J8.34", aliases: ["PIN34"] }),
                pin("P1_36", "GPIO16", { role: "gpio", row: "J8.36", voltage: "3.3V", aliases: ["PIN36", "GPIO16", "BCM16", "GP16"] }),
                pin("P1_38", "GPIO20", { role: "gpio", row: "J8.38", voltage: "3.3V", aliases: ["PIN38", "GPIO20", "BCM20", "GP20", "PCM_DIN"] }),
                pin("P1_40", "GPIO21", { role: "gpio", row: "J8.40", voltage: "3.3V", aliases: ["PIN40", "GPIO21", "BCM21", "GP21", "PCM_DOUT"] }),
            ],
        },
    },
    profile: {
        id, name: "Compute Module 5 + CM5IO (3.3V) header reference", manufacturer: "Raspberry Pi", revision,
        mcu: "BCM2712 Compute Module5 / RP1 on official CM5IO carrier",
        memory: "CM5 RAM/eMMC/wireless vary by installed module; carrier microSD is for CM5Lite only",
        usb: "CM5IO USB-C PSU and USB-C data/rpiboot plus USB-A host; reference-only",
        logicVoltage: "3.3V GPIO; not 5V tolerant. No analog inputs on this header.",
        inputVoltage: "5V board supply; 5V header pins share the board supply rail. Do not parallel independent supplies.",
        gpioMaxCurrent: "No per-pin or peripheral-rail load budget asserted; use external drivers and the exact board documentation.",
        strappingPins: [],
        notes: [
            "Wiring reference only. The model joins documented common header rails/grounds; GPIO outputs, onboard power generation, CPU/OS boot, firmware, bus protocols and hardware operations are not simulated.",
            "P1_n identifies carrier J8 position n, not a bare Compute Module pad. GPIO/BCM aliases name the signal, not the physical position or a portable Linux gpiochip/line number. The logical odd/even breakout is not a PCB-scale layout.",
            "GPIO0/1 at J8 positions27/28 are the HAT identification bus and may also be routed to carrier camera/display interfaces. Verify pull-ups, jumpers and alternate-function routing against the carrier schematic.",
            "This is an assembly reference: a CM5 installed on the official CM5IO carrier, default R5 fitted for3.3V GPIO. It is not a bare CM5 or an arbitrary CM4/CM5 carrier.",
            "J8 is the standard40-position HAT header. The default R5 selects3.3V GPIO VREF. For1.8V GPIO, move R5 to R4 and use a separate verified profile; never fit both. The3.3V supply pins remain the3.3V rail.",
            "The manufacturer data sheet Release3 (2026-09-11) documents5V/5A USB-PD input or external5V through J8. This is not a safe peripheral3.3V rail budget.",
            "CAM/DISP1 needs both J6 I2C-routing jumpers fitted and shares the GPIO connector bus. GPIO aliases retain BCM-style names, while Linux line numbering follows the installed RP1 driver/kernel.",
            "USB data and PSU connectors, M.2, HDMI, Ethernet/PoE, MIPI FFC, fan, RTC, boot/wireless jumpers and module mezzanine connectors are reference-only; no Linux boot or rpiboot/flashing is performed.",
        ],
        pins: [
            { keys: ["P1_1", "P1_17"], tags: [tag("3.3V rail", "power")], maxVoltage: "3.3V" },
            { keys: ["P1_2", "P1_4"], tags: [tag("5V rail", "power")], maxVoltage: "5V" },
            { keys: ["P1_6", "P1_9", "P1_14", "P1_20", "P1_25", "P1_30", "P1_34", "P1_39"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_27", "P1_28"], tags: [tag("HAT EEPROM", "system")], gpioOutput: false, maxVoltage: "3.3V", note: "Reserved for HAT identification, not a default general-purpose bus." },
            { keys: ["P1_3"], tags: [tag("GPIO2", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_5"], tags: [tag("GPIO3", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_7"], tags: [tag("GPIO4", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_8"], tags: [tag("GPIO14", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_10"], tags: [tag("GPIO15", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_11"], tags: [tag("GPIO17", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_12"], tags: [tag("GPIO18", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_13"], tags: [tag("GPIO27", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_15"], tags: [tag("GPIO22", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_16"], tags: [tag("GPIO23", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_18"], tags: [tag("GPIO24", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_19"], tags: [tag("GPIO10", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_21"], tags: [tag("GPIO9", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_22"], tags: [tag("GPIO25", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_23"], tags: [tag("GPIO11", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_24"], tags: [tag("GPIO8", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_26"], tags: [tag("GPIO7", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_29"], tags: [tag("GPIO5", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_31"], tags: [tag("GPIO6", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_32"], tags: [tag("GPIO12", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_33"], tags: [tag("GPIO13", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_35"], tags: [tag("GPIO19", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_36"], tags: [tag("GPIO16", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_37"], tags: [tag("GPIO26", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_38"], tags: [tag("GPIO20", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_40"], tags: [tag("GPIO21", "io")], maxVoltage: "3.3V" },
        ],
    },
};

export const board = withControllerPowerModel(baseBoard, {source:"https://datasheets.raspberrypi.com/cm5/cm5io-datasheet.pdf",detail:"CM5 plus officialCM5IO stock3V3 VREF header: the energized5V supply domain feeds module-generated3V3. Incremental external3V3 conversion is an estimated90% aggregate model, not hidden PMIC reconstruction or a safe header-input assertion. Carrier USB-PD/input selection, VREF rework, boot and main-input loss are outside exposed-header scope. Own draw, efficiency and external current headroom need characterization.",loadPin:"P1_2",ground:"P1_6",nominalV:5,range:[4.75,5.25],converters:[switchingRail("header-3v3-incremental","P1_2","P1_1","P1_6",3.3,4.75,5.25)]});
