import { attachEspressifBoardPower } from "./espressifBoardPower.js";
// PCB appearance (coarse reference color, not a footprint): https://files.seeedstudio.com/wiki/XIAO_WiFi/board-pic.png
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
// Boot Table 3-3 and GPIO2 footnote: https://documentation.espressif.com/esp32-c3_datasheet_en.pdf
// ADC2 digital/DMA erratum ADC-183 (not a blanket digital-GPIO restriction):
// https://docs.espressif.com/projects/esp-chip-errata/en/latest/esp32c3/03-errata-description/shared/sar-adc-adc2-not-work.html
export const board: BoardDatabaseEntry = {
    firmware: { family: "esp32" },
    id: "seeed/xiao-esp32c3",
    manufacturer: "Seeed Studio",
    model: "XIAO ESP32-C3",
    revision: "Rev 1.0",
    sku: "113991054",
    datasheetUrl: "https://wiki.seeedstudio.com/XIAO_ESP32C3_Getting_Started/",
    silkscreenModel: "XIAO-ESP32C3",
    electrical: { typicalMa: 50, peakMa: 300, railOutputMaxMa: { "3v3": 300, "5v": 500 }, hasUsbPower: true, ratingBasis: "estimate" },
    spec: {
        color: "#242629",
        name: "Seeed XIAO ESP32-C3",
        subtitle: "RISC-V · Wi-Fi/BLE · 14 Pads",
        kind: "mcu",
        visual: "seeed-xiao",
        voltage: "3.3V",
        pins: {
            left: [
                pin("D0", "D0", { role: "analog", aliases: ["A0", "GPIO2", "IO2"], note: "GPIO2 strapping: pull-up recommended to avoid glitches; not itself the SPI/download-mode selector." }),
                pin("D1", "D1", { role: "analog", aliases: ["A1", "GPIO3", "IO3"] }),
                pin("D2", "D2", { role: "analog", aliases: ["A2", "GPIO4", "IO4"] }),
                pin("D3", "D3", { role: "analog", aliases: ["A3", "GPIO5", "IO5"], note: "ADC2_CH0: ADC-183 can stop the ADC2 digital/DMA controller; prefer ADC1." }),
                pin("D4", "D4", { role: "i2c_sda", aliases: ["SDA", "GPIO6", "IO6"] }),
                pin("D5", "D5", { role: "i2c_scl", aliases: ["SCL", "GPIO7", "IO7"] }),
                pin("D6", "D6", { role: "uart_tx", aliases: ["TX", "GPIO21", "IO21"] }),
            ],
            right: [
                pin("5V", "5V", { role: "power_5v", voltage: "5V", aliases: ["VBUS"] }),
                pin("GND", "GND", { role: "gnd" }),
                pin("3V3", "3V3", { role: "power_3v3", voltage: "3.3V" }),
                pin("D10", "D10", { role: "spi_mosi", aliases: ["MOSI", "GPIO10", "IO10"] }),
                pin("D9", "D9", { role: "spi_miso", aliases: ["MISO", "GPIO9", "IO9"] }),
                pin("D8", "D8", { role: "spi_sck", aliases: ["SCK", "GPIO8", "IO8"] }),
                pin("D7", "D7", { role: "uart_rx", aliases: ["RX", "GPIO20", "IO20"] }),
            ],
            top: [
                pin("USB", "USB", { role: "usb_power", voltage: "5V", aliases: ["USB_PWR", "USB_PORT"], note: "5V USB-C power port (plug 1 USB cable here)" }),
            ],
        },
    },
    profile: {
        id: "seeed/xiao-esp32c3",
        name: "Seeed Studio XIAO ESP32-C3 (Rev 1.0)",
        manufacturer: "Seeed Studio",
        revision: "Rev 1.0 · SKU 113991054",
        mcu: "Single-Core 32-bit RISC-V @ 160 MHz · Wi-Fi + BLE 5",
        logicVoltage: "3.3V (NOT 5V tolerant)",
        inputVoltage: "5V via USB-C or 5V pad · LiPo charger pads on underside",
        memory: "4 MB Flash · 400 KB SRAM",
        usb: "Native USB-C (CDC + JTAG)",
        gpioMaxCurrent: "Consult the exact chip/module DC characteristics; use external drivers for loads. Drive-test currents are not a universal safe-current rating.",
        strappingPins: [
            { pin: "D0 (GPIO2)", note: "Pull-up recommended to avoid glitches; does not itself select SPI or joint download boot." },
            { pin: "D8 (GPIO8)", note: "HIGH for joint download boot; either state for normal SPI boot when GPIO9 is HIGH." },
            { pin: "D9 (GPIO9)", note: "BOOT button; HIGH for SPI boot, LOW with GPIO8 HIGH for joint download boot." },
        ],
        notes: [
            "Current draw and rail-output numbers in this legacy profile are generic planning estimates, not measured board ratings or guaranteed safe output limits.",
            "Always attach the included external u.FL Wi-Fi/BLE antenna before transmitting.",
            "On XIAO ESP32-C3, D0–D3 map to GPIO2–GPIO5 (different from XIAO ESP32-S3 where D0–D3 map to GPIO1–GPIO4!).",
            "All 11 digital pins (D0–D10) support PWM. D0–D2 are ADC1; D3/GPIO5 is ADC2_CH0, whose digital/DMA controller is affected by ADC-183. Espressif recommends ADC1 for analog acquisition.",
        ],
        pins: [
            { keys: ["5V", "VBUS"], tags: [tag("5V", "power")], maxVoltage: "5V", note: "USB 5V power rail" },
            { keys: ["3V3"], tags: [tag("3.3V OUT", "power")], maxVoltage: "3.3V", note: "Regulated 3.3V output" },
            { keys: ["GND"], tags: [tag("GND", "gnd")] },
            { keys: ["D0", "A0", "GPIO2", "IO2"], tags: [tag("D0", "io"), tag("GPIO2", "io"), tag("A0 / ADC1", "adc"), tag("PWM", "pwm")], strapping: true, maxVoltage: "3.3V", note: "GPIO2: pull-up recommended to avoid glitches; not itself the SPI/download boot selector." },
            { keys: ["D1", "A1", "GPIO3", "IO3"], tags: [tag("D1", "io"), tag("GPIO3", "io"), tag("A1 / ADC1", "adc"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
            { keys: ["D2", "A2", "GPIO4", "IO4"], tags: [tag("D2", "io"), tag("GPIO4", "io"), tag("A2 / ADC1", "adc"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
            { keys: ["D3", "A3", "GPIO5", "IO5"], tags: [tag("D3", "io"), tag("GPIO5", "io"), tag("A3 / ADC2", "adc"), tag("PWM", "pwm")], maxVoltage: "3.3V", note: "ADC-183: ADC2 digital/DMA controller can stop after false sampling signals; prefer ADC1. Digital GPIO use is separate." },
            { keys: ["D4", "SDA", "GPIO6", "IO6"], tags: [tag("D4", "io"), tag("GPIO6", "io"), tag("I2C SDA", "i2c"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
            { keys: ["D5", "SCL", "GPIO7", "IO7"], tags: [tag("D5", "io"), tag("GPIO7", "io"), tag("I2C SCL", "i2c"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
            { keys: ["D6", "TX", "GPIO21", "IO21"], tags: [tag("D6", "io"), tag("GPIO21", "io"), tag("UART TX", "uart"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
            { keys: ["D7", "RX", "GPIO20", "IO20"], tags: [tag("D7", "io"), tag("GPIO20", "io"), tag("UART RX", "uart"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
            { keys: ["D8", "SCK", "GPIO8", "IO8"], tags: [tag("D8", "io"), tag("GPIO8", "io"), tag("SPI SCK", "spi"), tag("PWM", "pwm")], strapping: true, maxVoltage: "3.3V", note: "HIGH for joint download boot; either state for normal SPI boot when GPIO9 is HIGH." },
            { keys: ["D9", "MISO", "GPIO9", "IO9"], tags: [tag("D9", "io"), tag("GPIO9", "io"), tag("SPI MISO", "spi"), tag("BOOT", "system")], strapping: true, maxVoltage: "3.3V", note: "BOOT button; HIGH selects SPI boot, LOW with GPIO8 HIGH selects joint download boot." },
            { keys: ["D10", "MOSI", "GPIO10", "IO10"], tags: [tag("D10", "io"), tag("GPIO10", "io"), tag("SPI MOSI", "spi"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
        ],
    },
};

attachEspressifBoardPower(board, {"usbCopper": true,
  "source": "https://wiki.seeedstudio.com/XIAO_ESP32C3_Getting_Started/",
  "regulatorName": "Early-board3V3 LDO; fitted part requires revision verification",
  "usbDropV": 0,
  "conditions": "Rev1.0 standard edge-header/USB scope, no battery attached. Current wiki schematic is v1.3 with a different charger/regulator and is not substituted for this older assembly.5V is VBUS; internal regulator path losses and capacity require the fitted assembly. Manufacturer3.8V battery sleep figures do not describe5VUSB assembly consumption.",
  "regulator": "linear"
});
