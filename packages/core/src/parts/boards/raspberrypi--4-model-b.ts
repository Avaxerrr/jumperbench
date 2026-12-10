import { withControllerPowerModel, switchingRail } from "./controllerPowerModels.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

// Physical positions: official Raspberry Pi standard 40-pin header table/diagram.
// https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#gpio
// https://www.raspberrypi.com/documentation/computers/images/GPIO-Pinout-Diagram-2.png
// https://www.raspberrypi.com/products/raspberry-pi-4-model-b/
const id = "raspberrypi/4-model-b";
const revision = "Standard40-pin header reference / BCM2711";
const baseBoard: BoardDatabaseEntry = {
    id, manufacturer: "Raspberry Pi",
    model: "Raspberry Pi 4 Model B", revision,
    silkscreenModel: "Raspberry Pi 4 Model B",
    datasheetUrl: "https://www.raspberrypi.com/products/raspberry-pi-4-model-b/",
    definition: { controller: true, firmwareExport: false, terminals: { fixed: true }, controls: { gpio: false, usbPower: false }, power: { usb: false, sources: () => [] } },
    // Deliberately no MCU firmware mapping, hardware adapter or invented power budget.
    spec: {
        name: "Raspberry Pi 4 Model B", subtitle: "40-pin header reference · no OS / GPIO simulation",
        // Approximate green solder mask from the official Raspberry Pi 4 board image:
        // https://assets.raspberrypi.com/static/raspberry-pi-4-labelled-f5e5dcdf6a34223235f83261fa42d1e8.png
        kind: "sbc", visual: "sbc-header", color: "#166534", voltage: "3.3V",
        pins: {
            // One 2x20 physical header, displayed as odd/even logical breakout columns.
            left: [
                pin("P1_1", "3V3", { role: "power_3v3", row: "P1.1", voltage: "3.3V", aliases: ["PIN1"], note: "Stock common header rail; no peripheral current budget or onboard power generation is modeled." }),
                pin("P1_3", "GPIO2", { role: "i2c_sda", row: "P1.3", voltage: "3.3V", aliases: ["PIN3", "GPIO2", "BCM2", "GP2", "SDA", "I2C1_SDA"], note: "GPIO2 / I2C1 SDA; fitted 1.8k pull-up to 3.3V." }),
                pin("P1_5", "GPIO3", { role: "i2c_scl", row: "P1.5", voltage: "3.3V", aliases: ["PIN5", "GPIO3", "BCM3", "GP3", "SCL", "I2C1_SCL"], note: "GPIO3 / I2C1 SCL; fitted 1.8k pull-up to 3.3V." }),
                pin("P1_7", "GPIO4", { role: "gpio", row: "P1.7", voltage: "3.3V", aliases: ["PIN7", "GPIO4", "BCM4", "GP4"] }),
                pin("P1_9", "GND", { role: "gnd", row: "P1.9", aliases: ["PIN9"] }),
                pin("P1_11", "GPIO17", { role: "gpio", row: "P1.11", voltage: "3.3V", aliases: ["PIN11", "GPIO17", "BCM17", "GP17"] }),
                pin("P1_13", "GPIO27", { role: "gpio", row: "P1.13", voltage: "3.3V", aliases: ["PIN13", "GPIO27", "BCM27", "GP27"] }),
                pin("P1_15", "GPIO22", { role: "gpio", row: "P1.15", voltage: "3.3V", aliases: ["PIN15", "GPIO22", "BCM22", "GP22"] }),
                pin("P1_17", "3V3", { role: "power_3v3", row: "P1.17", voltage: "3.3V", aliases: ["PIN17"], note: "Stock common header rail; no peripheral current budget or onboard power generation is modeled." }),
                pin("P1_19", "GPIO10", { role: "spi_mosi", row: "P1.19", voltage: "3.3V", aliases: ["PIN19", "GPIO10", "BCM10", "GP10", "MOSI", "SPI0_MOSI"] }),
                pin("P1_21", "GPIO9", { role: "spi_miso", row: "P1.21", voltage: "3.3V", aliases: ["PIN21", "GPIO9", "BCM9", "GP9", "MISO", "SPI0_MISO"] }),
                pin("P1_23", "GPIO11", { role: "spi_sck", row: "P1.23", voltage: "3.3V", aliases: ["PIN23", "GPIO11", "BCM11", "GP11", "SCLK", "SPI0_SCLK"] }),
                pin("P1_25", "GND", { role: "gnd", row: "P1.25", aliases: ["PIN25"] }),
                pin("P1_27", "GPIO0", { role: "other", row: "P1.27", voltage: "3.3V", aliases: ["PIN27", "GPIO0", "BCM0", "GP0", "ID_SD"], note: "GPIO0 / ID_SD reserved for HAT identification EEPROM; not a default general-purpose I2C bus." }),
                pin("P1_29", "GPIO5", { role: "gpio", row: "P1.29", voltage: "3.3V", aliases: ["PIN29", "GPIO5", "BCM5", "GP5"] }),
                pin("P1_31", "GPIO6", { role: "gpio", row: "P1.31", voltage: "3.3V", aliases: ["PIN31", "GPIO6", "BCM6", "GP6"] }),
                pin("P1_33", "GPIO13", { role: "gpio", row: "P1.33", voltage: "3.3V", aliases: ["PIN33", "GPIO13", "BCM13", "GP13"] }),
                pin("P1_35", "GPIO19", { role: "gpio", row: "P1.35", voltage: "3.3V", aliases: ["PIN35", "GPIO19", "BCM19", "GP19", "PCM_FS"] }),
                pin("P1_37", "GPIO26", { role: "gpio", row: "P1.37", voltage: "3.3V", aliases: ["PIN37", "GPIO26", "BCM26", "GP26"] }),
                pin("P1_39", "GND", { role: "gnd", row: "P1.39", aliases: ["PIN39"] }),
            ],
            right: [
                pin("P1_2", "5V", { role: "power_5v", row: "P1.2", voltage: "5V", aliases: ["PIN2"], note: "Stock common header rail; no peripheral current budget or onboard power generation is modeled." }),
                pin("P1_4", "5V", { role: "power_5v", row: "P1.4", voltage: "5V", aliases: ["PIN4"], note: "Stock common header rail; no peripheral current budget or onboard power generation is modeled." }),
                pin("P1_6", "GND", { role: "gnd", row: "P1.6", aliases: ["PIN6"] }),
                pin("P1_8", "GPIO14", { role: "uart_tx", row: "P1.8", voltage: "3.3V", aliases: ["PIN8", "GPIO14", "BCM14", "GP14", "TX", "TXD"], note: "Header UART TX alias; UART routing and boot console depend on model, OS and device-tree configuration." }),
                pin("P1_10", "GPIO15", { role: "uart_rx", row: "P1.10", voltage: "3.3V", aliases: ["PIN10", "GPIO15", "BCM15", "GP15", "RX", "RXD"], note: "Header UART RX alias; UART routing and boot console depend on model, OS and device-tree configuration." }),
                pin("P1_12", "GPIO18", { role: "gpio", row: "P1.12", voltage: "3.3V", aliases: ["PIN12", "GPIO18", "BCM18", "GP18", "PCM_CLK"] }),
                pin("P1_14", "GND", { role: "gnd", row: "P1.14", aliases: ["PIN14"] }),
                pin("P1_16", "GPIO23", { role: "gpio", row: "P1.16", voltage: "3.3V", aliases: ["PIN16", "GPIO23", "BCM23", "GP23"] }),
                pin("P1_18", "GPIO24", { role: "gpio", row: "P1.18", voltage: "3.3V", aliases: ["PIN18", "GPIO24", "BCM24", "GP24"] }),
                pin("P1_20", "GND", { role: "gnd", row: "P1.20", aliases: ["PIN20"] }),
                pin("P1_22", "GPIO25", { role: "gpio", row: "P1.22", voltage: "3.3V", aliases: ["PIN22", "GPIO25", "BCM25", "GP25"] }),
                pin("P1_24", "GPIO8", { role: "spi_cs", row: "P1.24", voltage: "3.3V", aliases: ["PIN24", "GPIO8", "BCM8", "GP8", "CE0", "SPI0_CE0"] }),
                pin("P1_26", "GPIO7", { role: "spi_cs", row: "P1.26", voltage: "3.3V", aliases: ["PIN26", "GPIO7", "BCM7", "GP7", "CE1", "SPI0_CE1"] }),
                pin("P1_28", "GPIO1", { role: "other", row: "P1.28", voltage: "3.3V", aliases: ["PIN28", "GPIO1", "BCM1", "GP1", "ID_SC"], note: "GPIO1 / ID_SC reserved for HAT identification EEPROM; not a default general-purpose I2C bus." }),
                pin("P1_30", "GND", { role: "gnd", row: "P1.30", aliases: ["PIN30"] }),
                pin("P1_32", "GPIO12", { role: "gpio", row: "P1.32", voltage: "3.3V", aliases: ["PIN32", "GPIO12", "BCM12", "GP12"] }),
                pin("P1_34", "GND", { role: "gnd", row: "P1.34", aliases: ["PIN34"] }),
                pin("P1_36", "GPIO16", { role: "gpio", row: "P1.36", voltage: "3.3V", aliases: ["PIN36", "GPIO16", "BCM16", "GP16"] }),
                pin("P1_38", "GPIO20", { role: "gpio", row: "P1.38", voltage: "3.3V", aliases: ["PIN38", "GPIO20", "BCM20", "GP20", "PCM_DIN"] }),
                pin("P1_40", "GPIO21", { role: "gpio", row: "P1.40", voltage: "3.3V", aliases: ["PIN40", "GPIO21", "BCM21", "GP21", "PCM_DOUT"] }),
            ],
        },
    },
    profile: {
        id, name: "Raspberry Pi 4 Model B header reference", manufacturer: "Raspberry Pi", revision,
        mcu: "Broadcom BCM2711 quad-core Cortex-A72",
        memory: "LPDDR4 capacity varies by exact SKU; microSD storage",
        usb: "USB-C5V power; USB2.0/USB3.0 host ports are reference-only",
        logicVoltage: "3.3V GPIO; not 5V tolerant. No analog inputs on this header.",
        inputVoltage: "5V board supply; 5V header pins share the board supply rail. Do not parallel independent supplies.",
        gpioMaxCurrent: "No per-pin or peripheral-rail load budget asserted; use external drivers and the exact board documentation.",
        strappingPins: [],
        notes: [
            "Wiring reference only. The model joins documented common header rails/grounds; GPIO outputs, onboard power generation, CPU/OS boot, firmware, bus protocols and hardware operations are not simulated.",
            "P1_n is a physical header-position identity. GPIO/BCM aliases name the signal, not the physical position or a portable Linux gpiochip/line number. The logical odd/even breakout is not a PCB-scale layout.",
            "GPIO2/3 have onboard 1.8k pull-ups to 3.3V. GPIO0/1 (positions27/28) are reserved for HAT identification EEPROM. Alternate functions require model-appropriate OS/device-tree configuration.",
            "The model is Raspberry Pi4 Model B with its standard fitted40-pin header. RAM and retail PCB revision are not inferred from the GPIO header.",
            "Use a compatible5V/3A USB-C supply class and check the actual board revision. This input requirement does not establish a header-rail current budget.",
            "Dual micro-HDMI, camera/display FFC, Ethernet, audio/composite, PoE and USB are reference-only and not connectable in this header profile.",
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

export const board = withControllerPowerModel(baseBoard, {source:"https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#typical-power-requirements",detail:"Raspberry Pi published typical bare-board active input scenario: 600mA at nominal5V. This is not PSU capacity, worst-case current, a measured local assembly or a selected OS workload. Header3V3 incremental load conversion uses a configured90% approximation; external rail capacity remains unspecified. USB-PD/PoE/input connectors not exposed in this header profile are not invented, and this is not authorization to back-feed a header. No OS or GPIO execution is enabled.",loadPin:"P1_2",ground:"P1_6",nominalV:5,range:[4.75,5.25],scenarios:[{id:"bare-board-active-typical",label:"Published bare-board active typical",model:{type:"constant-current",typicalMa:600,peakMa:600}}],converters:[switchingRail("header-3v3-incremental","P1_2","P1_1","P1_6",3.3,4.75,5.25)]});
