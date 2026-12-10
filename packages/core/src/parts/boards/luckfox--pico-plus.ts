import { withControllerPowerModel, switchingRail, diodePath } from "./controllerPowerModels.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

// Official current RV1103 overview and exact Pico Plus pin-distribution diagram:
// https://wiki.luckfox.com/Luckfox-Pico/Luckfox-Pico-RV1103/
// https://wiki.luckfox.com/Luckfox-Pico-Plus-Mini/GPIO/
// https://wiki.luckfox.com/assets/images/LUCKFOX-PICO-PLUS-GPIO-4e8d86ba5609716e870c41eb28d9cb21.webp
// Manufacturer schematic, sheets2–4: header,1.8V ADC/recovery,SDMMC and supply paths:
// https://raw.githubusercontent.com/LuckfoxTECH/Luckfox-Pico-docs/main/Hardware/Schematic/Luckfox-Pico-Plus.pdf
const id = "luckfox/pico-plus";
const revision = "RV1103 Pico Plus / official 40-position header and schematic reference";
const baseBoard: BoardDatabaseEntry = {
    id, manufacturer: "Luckfox", model: "Luckfox Pico Plus (RV1103)", revision,
    silkscreenModel: "PICO PLUS",
    datasheetUrl: "https://wiki.luckfox.com/Luckfox-Pico-Plus-Mini/GPIO/",
    definition: { controller: true, firmwareExport: false, terminals: { fixed: true }, controls: { gpio: false, usbPower: false }, power: { usb: false, sources: () => [] } },
    spec: {
        name: "Luckfox Pico Plus (RV1103)", subtitle: "40-position header reference · 1.8V ADC · no Linux simulation",
        // Approximate black solder mask from the exact Pico Plus manufacturer photograph:
        // https://wiki.luckfox.com/img/RV1106/overview/RV1103/Luckfox-Pico-Plus.webp
        kind: "sbc", visual: "sbc-dual-header", color: "#23252B", voltage: "3.3V",
        pins: {
            // Pico-style physical edge numbering:1..20 down left,40..21 down right.
            // This is not an odd/even Raspberry Pi 2x20 header.
            left: [
                pin("P1_1", "GPIO1_B2", { role: "uart_tx", row: "P1.1", voltage: "3.3V", aliases: ["PIN1", "GPIO1_B2", "TX", "UART2_TX_M1", "GPIO1_B2_d"], note: "UART2 TX M1 boot/debug console; avoid reusing while the console is active." }),
                pin("P1_2", "GPIO1_B3", { role: "uart_rx", row: "P1.2", voltage: "3.3V", aliases: ["PIN2", "GPIO1_B3", "RX", "UART2_RX_M1", "GPIO1_B3_u"], note: "UART2 RX M1 boot/debug console; avoid reusing while the console is active." }),
                pin("P1_3", "GND", { role: "gnd", row: "P1.3", aliases: ["PIN3"] }),
                pin("P1_4", "GPIO1_C7", { role: "gpio", row: "P1.4", voltage: "3.3V", aliases: ["PIN4", "GPIO1_C7", "GPIO1_C7_d"] }),
                pin("P1_5", "GPIO1_C6", { role: "gpio", row: "P1.5", voltage: "3.3V", aliases: ["PIN5", "GPIO1_C6", "GPIO1_C6_d"] }),
                pin("P1_6", "GPIO1_C5", { role: "gpio", row: "P1.6", voltage: "3.3V", aliases: ["PIN6", "GPIO1_C5", "GPIO1_C5_d"] }),
                pin("P1_7", "GPIO1_C4", { role: "gpio", row: "P1.7", voltage: "3.3V", aliases: ["PIN7", "GPIO1_C4", "GPIO1_C4_d"] }),
                pin("P1_8", "GND", { role: "gnd", row: "P1.8", aliases: ["PIN8"] }),
                pin("P1_9", "GPIO1_D2", { role: "i2c_sda", row: "P1.9", voltage: "3.3V", aliases: ["PIN9", "GPIO1_D2", "SDA", "I2C3_SDA_M1", "SPI0_CS1_M0", "GPIO1_D2_d"], note: "I2C3 SDA M1 shares SPI0 CS1 M0; configure one compatible function in the device tree." }),
                pin("P1_10", "GPIO1_D3", { role: "i2c_scl", row: "P1.10", voltage: "3.3V", aliases: ["PIN10", "GPIO1_D3", "SCL", "I2C3_SCL_M1", "GPIO1_D3_d"], note: "I2C3 SCL M1; alternate audio/PWM functions require pin-mux coordination." }),
                pin("P1_11", "GPIO1_A2", { role: "gpio", row: "P1.11", voltage: "3.3V", aliases: ["PIN11", "GPIO1_A2", "GPIO1_A2_d"] }),
                pin("P1_12", "GPIO1_C0", { role: "spi_cs", row: "P1.12", voltage: "3.3V", aliases: ["PIN12", "GPIO1_C0", "CS", "SPI0_CS0_M0", "GPIO1_C0_d"] }),
                pin("P1_13", "GND", { role: "gnd", row: "P1.13", aliases: ["PIN13"] }),
                pin("P1_14", "GPIO1_C1", { role: "spi_sck", row: "P1.14", voltage: "3.3V", aliases: ["PIN14", "GPIO1_C1", "SCLK", "SPI0_CLK_M0", "GPIO1_C1_d"] }),
                pin("P1_15", "GPIO1_C2", { role: "spi_mosi", row: "P1.15", voltage: "3.3V", aliases: ["PIN15", "GPIO1_C2", "MOSI", "SPI0_MOSI_M0", "GPIO1_C2_d"] }),
                pin("P1_16", "GPIO1_C3", { role: "spi_miso", row: "P1.16", voltage: "3.3V", aliases: ["PIN16", "GPIO1_C3", "MISO", "SPI0_MISO_M0", "GPIO1_C3_d"] }),
                pin("P1_17", "GPIO0_A4", { role: "gpio", row: "P1.17", voltage: "3.3V", aliases: ["PIN17", "GPIO0_A4", "GPIO0_A4_d"] }),
                pin("P1_18", "GND", { role: "gnd", row: "P1.18", aliases: ["PIN18"] }),
                pin("P1_19", "GPIO1_D0", { role: "gpio", row: "P1.19", voltage: "3.3V", aliases: ["PIN19", "GPIO1_D0", "GPIO1_D0_d"] }),
                pin("P1_20", "GPIO1_D1", { role: "gpio", row: "P1.20", voltage: "3.3V", aliases: ["PIN20", "GPIO1_D1", "GPIO1_D1_d"] }),
            ],
            right: [
                pin("P1_40", "VBUS", { role: "power_5v", row: "P1.40", voltage: "5V", aliases: ["PIN40", "VBUS"], note: "USB-C VBUS nominal5V net before the Schottky diode. VBUS and VSYS are not modeled as a short." }),
                pin("P1_39", "VSYS", { role: "power_vin", row: "P1.39", voltage: "5V", aliases: ["PIN39", "VSYS"], note: "VSYS board supply net after the USB VBUS Schottky diode. Use the exact board supply guidance; no Pico VSYS input range is assumed." }),
                pin("P1_38", "GND", { role: "gnd", row: "P1.38", aliases: ["PIN38"] }),
                pin("P1_37", "3V3_EN", { role: "other", row: "P1.37", voltage: "3.3V", aliases: ["PIN37", "3V3_EN"], note: "PWR_EN / 3V3_EN system enable, not NC or a general GPIO. Its effect on regulator/boot sequencing is not simulated." }),
                pin("P1_36", "3V3", { role: "power_3v3", row: "P1.36", voltage: "3.3V", aliases: ["PIN36", "3V3"], note: "VCC_3V3 output rail; available external current is not asserted." }),
                pin("P1_35", "NC", { role: "other", row: "P1.35", unused: true, aliases: ["PIN35"], note: "NC stock position corresponding to ADC_VREF on a Raspberry Pi Pico." }),
                pin("P1_34", "NC", { role: "other", row: "P1.34", unused: true, aliases: ["PIN34"], note: "NC stock position corresponding to GP28 on a Raspberry Pi Pico." }),
                pin("P1_33", "GND", { role: "gnd", row: "P1.33", aliases: ["PIN33"] }),
                pin("P1_32", "GPIO4_C1", { role: "analog", row: "P1.32", voltage: "0V-1.8V", aliases: ["PIN32", "GPIO4_C1", "ADC1", "SARADC_IN1", "GPIO4_C1_z"], note: "SARADC_IN1 / GPIO4_C1 has a 0–1.8V measurement range; this is not a 3.3V ADC input." }),
                pin("P1_31", "GPIO4_C0", { role: "analog", row: "P1.31", voltage: "0V-1.8V", aliases: ["PIN31", "GPIO4_C0", "ADC0", "SARADC_IN0", "GPIO4_C0_z"], note: "SARADC_IN0 / GPIO4_C0 has a 0–1.8V measurement range and is pulled up to 1.8V through R14 100ohm; shared with the recovery key. Do not drive it against that network." }),
                pin("P1_30", "NC", { role: "other", row: "P1.30", unused: true, aliases: ["PIN30"], note: "NC stock position corresponding to RUN on a Raspberry Pi Pico; not an RV1103 reset terminal." }),
                pin("P1_29", "GPIO3_A1", { role: "gpio", row: "P1.29", voltage: "3.3V", aliases: ["PIN29", "GPIO3_A1", "GPIO3_A1_u"], note: "Shared with the microSD/SDMMC interface. GPIO use requires disabling the relevant pin-mux/storage function and accounting for the fitted card; it is not an independent free pin." }),
                pin("P1_28", "GND", { role: "gnd", row: "P1.28", aliases: ["PIN28"] }),
                pin("P1_27", "GPIO3_A3", { role: "gpio", row: "P1.27", voltage: "3.3V", aliases: ["PIN27", "GPIO3_A3", "GPIO3_A3_u"], note: "Shared with the microSD/SDMMC interface. GPIO use requires disabling the relevant pin-mux/storage function and accounting for the fitted card; it is not an independent free pin." }),
                pin("P1_26", "GPIO3_A2", { role: "gpio", row: "P1.26", voltage: "3.3V", aliases: ["PIN26", "GPIO3_A2", "GPIO3_A2_u"], note: "Shared with the microSD/SDMMC interface. GPIO use requires disabling the relevant pin-mux/storage function and accounting for the fitted card; it is not an independent free pin." }),
                pin("P1_25", "GPIO3_A4", { role: "gpio", row: "P1.25", voltage: "3.3V", aliases: ["PIN25", "GPIO3_A4", "GPIO3_A4_d"], note: "Shared with the microSD/SDMMC interface. GPIO use requires disabling the relevant pin-mux/storage function and accounting for the fitted card; it is not an independent free pin." }),
                pin("P1_24", "GPIO3_A5", { role: "gpio", row: "P1.24", voltage: "3.3V", aliases: ["PIN24", "GPIO3_A5", "GPIO3_A5_u"], note: "Shared with the microSD/SDMMC interface. GPIO use requires disabling the relevant pin-mux/storage function and accounting for the fitted card; it is not an independent free pin." }),
                pin("P1_23", "GND", { role: "gnd", row: "P1.23", aliases: ["PIN23"] }),
                pin("P1_22", "GPIO3_A7", { role: "gpio", row: "P1.22", voltage: "3.3V", aliases: ["PIN22", "GPIO3_A7", "GPIO3_A7_u"], note: "Shared with the microSD/SDMMC interface. GPIO use requires disabling the relevant pin-mux/storage function and accounting for the fitted card; it is not an independent free pin." }),
                pin("P1_21", "GPIO3_A6", { role: "gpio", row: "P1.21", voltage: "3.3V", aliases: ["PIN21", "GPIO3_A6", "GPIO3_A6_u"], note: "Shared with the microSD/SDMMC interface. GPIO use requires disabling the relevant pin-mux/storage function and accounting for the fitted card; it is not an independent free pin." }),
            ],
        },
    },
    profile: {
        id, name: "Luckfox Pico Plus RV1103 header reference", manufacturer: "Luckfox", revision,
        mcu: "Rockchip RV1103 single-core Cortex-A7 up to1.2GHz / NPU / ISP; no processor execution model",
        logicVoltage: "3.3V digital header bank; SARADC_IN0/1 at positions31/32 are0–1.8V inputs",
        inputVoltage: "Nominal5V USB-C VBUS / board VSYS supply; do not assume Raspberry Pi Pico input ranges",
        memory: "64MB DDR2;128MB SPI NAND flash; microSD shares exposed SDMMC signals",
        usb: "One USB-C USB2.0 Host/Device and power port, reference-only in this header profile",
        gpioMaxCurrent: "No board draw, pin-drive current or external peripheral-rail budget is asserted",
        strappingPins: [],
        notes: [
            "Wiring reference only. Common rail/ground continuity is modeled; Linux boot, GPIO drives, onboard regulator power generation, NPU/camera, bus protocols and hardware access are not simulated.",
            "This is the RV1103 Pico Plus, not the RV1106 Pico Pro/Max or Ultra. Its Pico-shaped40-position footprint does not make it pin/function compatible with Raspberry Pi Pico firmware.",
            "Positions1..20 run down the left edge and40..21 down the right with USB-C at the top. P1_n denotes physical position, while GPIO bank/pad aliases identify SoC signals; Linux GPIO numbers depend on the active image/API.",
            "The manufacturer schematic uses a Pico no-debug footprint symbol: stock positions30,34 and35 are NC. Position37 is PWR_EN, not an unused pin; it controls the board supply sequencing.",
            "Positions31/32 expose SARADC_IN0/1, whose documented measurement range is0–1.8V. ADC0 is pulled up through100ohm and shared with recovery; do not connect3.3V signals or drive against the pull-up.",
            "UART2 on positions1/2 is used as a debug console. SDMMC/card-detect signals on positions21/22/24/25/26/27/29 share the microSD interface. All alternate-function use needs matching device-tree configuration.",
            "VBUS and VSYS are separated by a Schottky diode in the real board. This passive header model does not simulate the diode, regulator enable or power sequencing and never supplies GPIO voltage.",
            "Camera FFC, Ethernet, USB-C, user LED, recovery/boot key and additional test points are reference-only, without connectable terminals in this profile.",
        ],
        pins: [
            { keys: ["P1_1"], tags: [tag("GPIO1_B2", "io")], maxVoltage: "3.3V", note: "UART2 TX M1 boot/debug console; avoid reusing while the console is active." },
            { keys: ["P1_2"], tags: [tag("GPIO1_B3", "io")], maxVoltage: "3.3V", note: "UART2 RX M1 boot/debug console; avoid reusing while the console is active." },
            { keys: ["P1_3"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_4"], tags: [tag("GPIO1_C7", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_5"], tags: [tag("GPIO1_C6", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_6"], tags: [tag("GPIO1_C5", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_7"], tags: [tag("GPIO1_C4", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_8"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_9"], tags: [tag("GPIO1_D2", "io")], maxVoltage: "3.3V", note: "I2C3 SDA M1 shares SPI0 CS1 M0; configure one compatible function in the device tree." },
            { keys: ["P1_10"], tags: [tag("GPIO1_D3", "io")], maxVoltage: "3.3V", note: "I2C3 SCL M1; alternate audio/PWM functions require pin-mux coordination." },
            { keys: ["P1_11"], tags: [tag("GPIO1_A2", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_12"], tags: [tag("GPIO1_C0", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_13"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_14"], tags: [tag("GPIO1_C1", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_15"], tags: [tag("GPIO1_C2", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_16"], tags: [tag("GPIO1_C3", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_17"], tags: [tag("GPIO0_A4", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_18"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_19"], tags: [tag("GPIO1_D0", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_20"], tags: [tag("GPIO1_D1", "io")], maxVoltage: "3.3V" },
            { keys: ["P1_21"], tags: [tag("GPIO3_A6", "io")], maxVoltage: "3.3V", note: "Shared with the microSD/SDMMC interface. GPIO use requires disabling the relevant pin-mux/storage function and accounting for the fitted card; it is not an independent free pin." },
            { keys: ["P1_22"], tags: [tag("GPIO3_A7", "io")], maxVoltage: "3.3V", note: "Shared with the microSD/SDMMC interface. GPIO use requires disabling the relevant pin-mux/storage function and accounting for the fitted card; it is not an independent free pin." },
            { keys: ["P1_23"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_24"], tags: [tag("GPIO3_A5", "io")], maxVoltage: "3.3V", note: "Shared with the microSD/SDMMC interface. GPIO use requires disabling the relevant pin-mux/storage function and accounting for the fitted card; it is not an independent free pin." },
            { keys: ["P1_25"], tags: [tag("GPIO3_A4", "io")], maxVoltage: "3.3V", note: "Shared with the microSD/SDMMC interface. GPIO use requires disabling the relevant pin-mux/storage function and accounting for the fitted card; it is not an independent free pin." },
            { keys: ["P1_26"], tags: [tag("GPIO3_A2", "io")], maxVoltage: "3.3V", note: "Shared with the microSD/SDMMC interface. GPIO use requires disabling the relevant pin-mux/storage function and accounting for the fitted card; it is not an independent free pin." },
            { keys: ["P1_27"], tags: [tag("GPIO3_A3", "io")], maxVoltage: "3.3V", note: "Shared with the microSD/SDMMC interface. GPIO use requires disabling the relevant pin-mux/storage function and accounting for the fitted card; it is not an independent free pin." },
            { keys: ["P1_28"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_29"], tags: [tag("GPIO3_A1", "io")], maxVoltage: "3.3V", note: "Shared with the microSD/SDMMC interface. GPIO use requires disabling the relevant pin-mux/storage function and accounting for the fitted card; it is not an independent free pin." },
            { keys: ["P1_30"], tags: [tag("NC", "system")], gpioOutput: false, note: "NC stock position corresponding to RUN on a Raspberry Pi Pico; not an RV1103 reset terminal." },
            { keys: ["P1_31"], tags: [tag("GPIO4_C0", "adc")], maxVoltage: "1.8V", gpioOutput: false, note: "SARADC_IN0 / GPIO4_C0 has a 0–1.8V measurement range and is pulled up to 1.8V through R14 100ohm; shared with the recovery key. Do not drive it against that network." },
            { keys: ["P1_32"], tags: [tag("GPIO4_C1", "adc")], maxVoltage: "1.8V", gpioOutput: false, note: "SARADC_IN1 / GPIO4_C1 has a 0–1.8V measurement range; this is not a 3.3V ADC input." },
            { keys: ["P1_33"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_34"], tags: [tag("NC", "system")], gpioOutput: false, note: "NC stock position corresponding to GP28 on a Raspberry Pi Pico." },
            { keys: ["P1_35"], tags: [tag("NC", "system")], gpioOutput: false, note: "NC stock position corresponding to ADC_VREF on a Raspberry Pi Pico." },
            { keys: ["P1_36"], tags: [tag("3V3", "power")], maxVoltage: "3.3V", note: "VCC_3V3 output rail; available external current is not asserted." },
            { keys: ["P1_37"], tags: [tag("3V3_EN", "system")], maxVoltage: "3.3V", gpioOutput: false, note: "PWR_EN / 3V3_EN system enable, not NC or a general GPIO. Its effect on regulator/boot sequencing is not simulated." },
            { keys: ["P1_38"], tags: [tag("GND", "gnd")] },
            { keys: ["P1_39"], tags: [tag("VSYS", "power")], maxVoltage: "5V", note: "VSYS board supply net after the USB VBUS Schottky diode. Use the exact board supply guidance; no Pico VSYS input range is assumed." },
            { keys: ["P1_40"], tags: [tag("VBUS", "power")], maxVoltage: "5V", note: "USB-C VBUS nominal5V net before the Schottky diode. VBUS and VSYS are not modeled as a short." },
        ],
    },
};

export const board = withControllerPowerModel(baseBoard, {source:"https://raw.githubusercontent.com/LuckfoxTECH/Luckfox-Pico-docs/main/Hardware/Schematic/Luckfox-Pico-Plus.pdf",detail:"Luckfox exact header scope: VBUS→VSYS Schottky path and VSYS→3V3 regulated distribution. Unlike Raspberry Pi Pico no1.8V input capability is inferred; the configured valid5V-domain window is4.5–5.5V. Own Linux/SoC/storage/peripheral current and conversion efficiency need measurements. VBUS and VSYS are directional, not copper-tied;3V3_EN/boot sequencing and GPIO execution remain outside scope.",loadPin:"P1_39",ground:"P1_38",nominalV:5,range:[4.5,5.5],converters:[switchingRail("system-3v3","P1_39","P1_36","P1_38",3.3,4.5,5.5)],paths:[diodePath("vbus-vsys-isolation","P1_40","P1_39")]});
