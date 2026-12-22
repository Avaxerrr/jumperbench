import { attachEspressifBoardPower } from "./espressifBoardPower.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
// C3 boot Table 3-3: https://documentation.espressif.com/esp32-c3_datasheet_en.pdf
// https://docs.espressif.com/projects/esp-chip-errata/en/latest/esp32c3/03-errata-description/shared/sar-adc-adc2-not-work.html
export const board: BoardDatabaseEntry = {
    definition: { mechanical: {
        model: "controller", width: 18, depth: 23, height: 4.5, lift: 3,
        accuracy: "estimated", source: "Illustrative 16-pin SuperMini layout, 2.54 mm pitch",
        anchors: [
            { id: "USB", x: 0, y: 11.5, z: 2.79, angle: 0, accuracy: "estimated" },
            ...["GPIO5", "GPIO6", "GPIO7", "GPIO8", "GPIO9", "GPIO10", "GPIO20", "GPIO21",
                "5V", "GND", "3V3", "GPIO4", "GPIO3", "GPIO2", "GPIO1", "GPIO0"].map((id, i) => ({
                id, x: i < 8 ? -7.62 : 7.62, y: (7 - 2 * (i % 8)) * 127 / 100, z: 0, angle: 0, accuracy: "estimated" as const,
            })),
        ],
    } },
    firmware: { family: "esp32" },
    id: "espressif/esp32-c3-supermini",
    manufacturer: "Espressif / Community",
    model: "ESP32-C3 SuperMini",
    revision: "Rev 1.0 · 16-Pin",
    silkscreenModel: "ESP32-C3",
    electrical: { typicalMa: 45, peakMa: 300, railOutputMaxMa: { "3v3": 300, "5v": 500 }, hasUsbPower: true, ratingBasis: "estimate" },
    spec: {
        name: "ESP32-C3 SuperMini",
        subtitle: "RISC-V · 16-Pin · USB-C",
        kind: "mcu",
        visual: "esp32-c3-supermini",
        voltage: "3.3V",
        pins: {
            left: [
                pin("GPIO5", "5", { role: "analog", aliases: ["IO5", "A5", "MISO"] }),
                pin("GPIO6", "6", { role: "spi_mosi", aliases: ["IO6", "MOSI"] }),
                pin("GPIO7", "7", { role: "spi_cs", aliases: ["IO7", "SS", "CS"] }),
                pin("GPIO8", "8", { role: "i2c_sda", aliases: ["IO8", "SDA", "LED"], note: "Default SDA + onboard blue LED (active LOW)" }),
                pin("GPIO9", "9", { role: "i2c_scl", aliases: ["IO9", "SCL", "BOOT"], note: "Default SCL + BOOT strapping pin" }),
                pin("GPIO10", "10", { role: "gpio", aliases: ["IO10"] }),
                pin("GPIO20", "20", { role: "uart_rx", aliases: ["IO20", "RX"] }),
                pin("GPIO21", "21", { role: "uart_tx", aliases: ["IO21", "TX"] }),
            ],
            right: [
                pin("5V", "5V", { role: "power_5v", voltage: "5V", aliases: ["VBUS"] }),
                pin("GND", "GND", { role: "gnd" }),
                pin("3V3", "3V3", { role: "power_3v3", voltage: "3.3V" }),
                pin("GPIO4", "4", { role: "spi_sck", aliases: ["IO4", "A4", "SCK"] }),
                pin("GPIO3", "3", { role: "analog", aliases: ["IO3", "A3"] }),
                pin("GPIO2", "2", { role: "analog", aliases: ["IO2", "A2"], note: "GPIO2: pull-up recommended to avoid glitches; not itself the SPI/download boot selector." }),
                pin("GPIO1", "1", { role: "analog", aliases: ["IO1", "A1"] }),
                pin("GPIO0", "0", { role: "analog", aliases: ["IO0", "A0"] }),
            ],
            top: [
                pin("USB", "USB", { role: "usb_power", voltage: "5V", aliases: ["USB_PWR", "USB_PORT"], note: "5V USB-C power port (plug 1 USB cable here)" }),
            ],
        },
    },
    profile: {
        id: "espressif/esp32-c3-supermini",
        name: "ESP32-C3 SuperMini (16-Pin Compact)",
        manufacturer: "Espressif / Community",
        revision: "Rev 1.0 · 16-Pin",
        mcu: "Single-Core 32-bit RISC-V @ 160 MHz · Wi-Fi + BLE 5",
        logicVoltage: "3.3V (NOT 5V tolerant)",
        inputVoltage: "5V via USB-C or 5V pin (3.3V onboard LDO)",
        memory: "4 MB Flash · 400 KB SRAM",
        usb: "Native USB-C (CDC + JTAG)",
        gpioMaxCurrent: "Consult the exact chip/module DC characteristics; use external drivers for loads. Drive-test currents are not a universal safe-current rating.",
        strappingPins: [
            { pin: "GPIO2", note: "Pull-up recommended to avoid glitches; does not itself select SPI or joint download boot." },
            { pin: "GPIO8", note: "HIGH for joint download boot; either state for SPI boot when GPIO9 is HIGH. Also shares the onboard LED on this profile." },
            { pin: "GPIO9", note: "BOOT button; HIGH for SPI boot, LOW with GPIO8 HIGH for joint download boot." },
        ],
        notes: [
            "Current draw and rail-output numbers in this legacy profile are generic planning estimates, not measured board ratings or guaranteed safe output limits.",
            "Default I2C is GPIO8 (SDA) & GPIO9 (SCL); SPI is GPIO4 (SCK), GPIO5 (MISO), GPIO6 (MOSI), GPIO7 (CS).",
            "GPIO0–GPIO4 are ADC1. GPIO5 is ADC2_CH0; ADC-183 can stop the ADC2 digital/DMA controller after false sampling signals. Espressif recommends ADC1 for analog acquisition.",
        ],
        pins: [
            { keys: ["5V", "VBUS"], tags: [tag("5V", "power")], maxVoltage: "5V" },
            { keys: ["3V3"], tags: [tag("3.3V OUT", "power")], maxVoltage: "3.3V" },
            { keys: ["GND"], tags: [tag("GND", "gnd")] },
            { keys: ["GPIO0", "IO0", "A0"], tags: [tag("IO0", "io"), tag("ADC1_0", "adc"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
            { keys: ["GPIO1", "IO1", "A1"], tags: [tag("IO1", "io"), tag("ADC1_1", "adc"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
            { keys: ["GPIO2", "IO2", "A2"], tags: [tag("IO2", "io"), tag("ADC1_2", "adc")], strapping: true, maxVoltage: "3.3V", note: "Pull-up recommended to avoid glitches; not itself the SPI/download boot selector." },
            { keys: ["GPIO3", "IO3", "A3"], tags: [tag("IO3", "io"), tag("ADC1_3", "adc"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
            { keys: ["GPIO4", "IO4", "A4", "SCK"], tags: [tag("IO4", "io"), tag("SPI SCK", "spi"), tag("ADC1_4", "adc")], maxVoltage: "3.3V" },
            { keys: ["GPIO5", "IO5", "A5", "MISO"], tags: [tag("IO5", "io"), tag("SPI MISO", "spi"), tag("ADC2", "adc")], maxVoltage: "3.3V", note: "ADC-183: ADC2 digital/DMA controller may stop; prefer ADC1. Digital GPIO use is separate." },
            { keys: ["GPIO6", "IO6", "MOSI"], tags: [tag("IO6", "io"), tag("SPI MOSI", "spi")], maxVoltage: "3.3V" },
            { keys: ["GPIO7", "IO7", "CS", "SS"], tags: [tag("IO7", "io"), tag("SPI CS", "spi")], maxVoltage: "3.3V" },
            { keys: ["GPIO8", "IO8", "SDA"], tags: [tag("IO8", "io"), tag("I2C SDA", "i2c"), tag("LED", "system")], strapping: true, maxVoltage: "3.3V", note: "HIGH for joint download boot; either state for SPI boot when GPIO9 HIGH." },
            { keys: ["GPIO9", "IO9", "SCL", "BOOT"], tags: [tag("IO9", "io"), tag("I2C SCL", "i2c"), tag("BOOT", "system")], strapping: true, maxVoltage: "3.3V", note: "BOOT button; HIGH selects SPI boot, LOW with GPIO8 HIGH selects joint download boot." },
            { keys: ["GPIO10", "IO10"], tags: [tag("IO10", "io"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
            { keys: ["GPIO20", "IO20", "RX"], tags: [tag("IO20", "io"), tag("UART0 RX", "uart")], maxVoltage: "3.3V" },
            { keys: ["GPIO21", "IO21", "TX"], tags: [tag("IO21", "io"), tag("UART0 TX", "uart")], maxVoltage: "3.3V" },
        ],
    },
};

attachEspressifBoardPower(board, {"usbCopper": true,
  "source": "https://documentation.espressif.com/esp32-c3_datasheet_en.pdf",
  "regulatorName": "Configured generic5V-to3V3 LDO assumption",
  "usbDropV": 0,
  "unverifiedAssembly": true,
  "conditions": "Generic SuperMini carriers vary. Source identifies the chip only. USB-to5V path and linear3V3 conversion are editable assumptions with unspecified capacity; isolation may differ or be absent on the physical board.",
  "regulator": "linear"
});
