import { attachEspressifBoardPower } from "./espressifBoardPower.js";
// PCB appearance (coarse reference color, not a footprint): https://files.seeedstudio.com/wiki/SeeedStudio-XIAO-ESP32S3/img/xiaoesp32s3.jpg
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
export const board: BoardDatabaseEntry = {
    firmware: { family: "esp32" },
    id: "seeed/xiao-esp32s3",
    manufacturer: "Seeed Studio",
    model: "XIAO ESP32-S3",
    revision: "Rev 1.0",
    sku: "113991114",
    datasheetUrl: "https://wiki.seeedstudio.com/xiao_esp32s3_getting_started/",
    silkscreenModel: "XIAO-ESP32S3",
    electrical: { typicalMa: 75, peakMa: 350, railOutputMaxMa: { "3v3": 300, "5v": 500 }, hasUsbPower: true, ratingBasis: "estimate" },
    spec: {
        color: "#242629",
        name: "Seeed XIAO ESP32-S3",
        subtitle: "Dual-Core · 8MB PSRAM · 14 Pads",
        kind: "mcu",
        visual: "seeed-xiao",
        voltage: "3.3V",
        pins: {
            left: [
                pin("D0", "D0", { role: "analog", aliases: ["A0", "GPIO1", "IO1"] }),
                pin("D1", "D1", { role: "analog", aliases: ["A1", "GPIO2", "IO2"] }),
                pin("D2", "D2", { role: "analog", aliases: ["A2", "GPIO3", "IO3"] }),
                pin("D3", "D3", { role: "analog", aliases: ["A3", "GPIO4", "IO4"] }),
                pin("D4", "D4", { role: "i2c_sda", aliases: ["SDA", "GPIO5", "IO5"] }),
                pin("D5", "D5", { role: "i2c_scl", aliases: ["SCL", "GPIO6", "IO6"] }),
                pin("D6", "D6", { role: "uart_tx", aliases: ["TX", "GPIO43", "IO43"] }),
            ],
            right: [
                pin("5V", "5V", { role: "power_5v", voltage: "5V", aliases: ["VBUS"] }),
                pin("GND", "GND", { role: "gnd" }),
                pin("3V3", "3V3", { role: "power_3v3", voltage: "3.3V" }),
                pin("D10", "D10", { role: "spi_mosi", aliases: ["MOSI", "GPIO9", "IO9"] }),
                pin("D9", "D9", { role: "spi_miso", aliases: ["MISO", "GPIO8", "IO8"] }),
                pin("D8", "D8", { role: "spi_sck", aliases: ["SCK", "GPIO7", "IO7"] }),
                pin("D7", "D7", { role: "uart_rx", aliases: ["RX", "GPIO44", "IO44"] }),
            ],
            top: [
                pin("USB", "USB", { role: "usb_power", voltage: "5V", aliases: ["USB_PWR", "USB_PORT"], note: "5V USB-C power port (plug 1 USB cable here)" }),
            ],
        },
    },
    profile: {
        id: "seeed/xiao-esp32s3",
        name: "Seeed Studio XIAO ESP32-S3 (Rev 1.0)",
        manufacturer: "Seeed Studio",
        revision: "Rev 1.0 · SKU 113991114",
        mcu: "Dual-Core Xtensa LX7 @ 240 MHz · Wi-Fi + BLE 5",
        logicVoltage: "3.3V (NOT 5V tolerant)",
        inputVoltage: "5V via USB-C or 5V pad · Built-in LiPo battery charger",
        memory: "8 MB Flash · 8 MB PSRAM · 512 KB SRAM",
        usb: "Native USB-C (OTG + JTAG)",
        gpioMaxCurrent: "Consult the exact chip/module DC characteristics; use external drivers for loads. Drive-test currents are not a universal safe-current rating.",
        strappingPins: [
            { pin: "D2 (GPIO3)", note: "JTAG strapping pin on reset" },
        ],
        notes: [
            "Current draw and rail-output numbers in this legacy profile are generic planning estimates, not measured board ratings or guaranteed safe output limits.",
            "Distinct from XIAO ESP32-C3: D0–D5 map to GPIO1–GPIO6, D8–D10 map to GPIO7–GPIO9, and D6/D7 map to GPIO43/GPIO44.",
            "All 9 ADC pins (D0–D5, D8–D10) are on ADC1 — safe to read while Wi-Fi is active!",
            "Supports capacitive Touch on D0–D5 and D8–D10.",
        ],
        pins: [
            { keys: ["5V", "VBUS"], tags: [tag("5V", "power")], maxVoltage: "5V" },
            { keys: ["3V3"], tags: [tag("3.3V OUT", "power")], maxVoltage: "3.3V" },
            { keys: ["GND"], tags: [tag("GND", "gnd")] },
            { keys: ["D0", "A0", "GPIO1", "IO1"], tags: [tag("D0", "io"), tag("GPIO1", "io"), tag("A0 / ADC1", "adc"), tag("TOUCH1", "touch")], maxVoltage: "3.3V" },
            { keys: ["D1", "A1", "GPIO2", "IO2"], tags: [tag("D1", "io"), tag("GPIO2", "io"), tag("A1 / ADC1", "adc"), tag("TOUCH2", "touch")], maxVoltage: "3.3V" },
            { keys: ["D2", "A2", "GPIO3", "IO3"], tags: [tag("D2", "io"), tag("GPIO3", "io"), tag("A2 / ADC1", "adc"), tag("TOUCH3", "touch")], strapping: true, maxVoltage: "3.3V" },
            { keys: ["D3", "A3", "GPIO4", "IO4"], tags: [tag("D3", "io"), tag("GPIO4", "io"), tag("A3 / ADC1", "adc"), tag("TOUCH4", "touch")], maxVoltage: "3.3V" },
            { keys: ["D4", "SDA", "GPIO5", "IO5"], tags: [tag("D4", "io"), tag("GPIO5", "io"), tag("I2C SDA", "i2c"), tag("ADC1", "adc")], maxVoltage: "3.3V" },
            { keys: ["D5", "SCL", "GPIO6", "IO6"], tags: [tag("D5", "io"), tag("GPIO6", "io"), tag("I2C SCL", "i2c"), tag("ADC1", "adc")], maxVoltage: "3.3V" },
            { keys: ["D6", "TX", "GPIO43", "IO43"], tags: [tag("D6", "io"), tag("GPIO43", "io"), tag("UART0 TX", "uart")], maxVoltage: "3.3V" },
            { keys: ["D7", "RX", "GPIO44", "IO44"], tags: [tag("D7", "io"), tag("GPIO44", "io"), tag("UART0 RX", "uart")], maxVoltage: "3.3V" },
            { keys: ["D8", "SCK", "GPIO7", "IO7"], tags: [tag("D8", "io"), tag("GPIO7", "io"), tag("SPI SCK", "spi"), tag("ADC1", "adc")], maxVoltage: "3.3V" },
            { keys: ["D9", "MISO", "GPIO8", "IO8"], tags: [tag("D9", "io"), tag("GPIO8", "io"), tag("SPI MISO", "spi"), tag("ADC1", "adc")], maxVoltage: "3.3V" },
            { keys: ["D10", "MOSI", "GPIO9", "IO9"], tags: [tag("D10", "io"), tag("GPIO9", "io"), tag("SPI MOSI", "spi"), tag("ADC1", "adc")], maxVoltage: "3.3V" },
        ],
    },
};

attachEspressifBoardPower(board, {"usbCopper": true,
  "source": "https://files.seeedstudio.com/wiki/SeeedStudio-XIAO-ESP32S3/res/XIAO_ESP32S3_SCH_v1.2.pdf",
  "regulator": "switching",
  "regulatorName": "Documented3V3 DCDC converter",
  "usbDropV": 0,
  "conditions": "Standard S3 edge-header/USB-only scenario, no Sense expansion or battery. Official v1.2 schematic revision history identifies mechanical/silkscreen changes fromv1.0; DCDC3V3 power block is retained. Battery/charger switching and extension connectors are outside this pinout."
});
