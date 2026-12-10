import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
import { estimatedSupplyProfile } from "./powerProfileHelpers.js";
export const board: BoardDatabaseEntry = {
    id: "solomon/ssd1306-oled-096",
    manufacturer: "Solomon Systech",
    model: '0.96" OLED (SSD1306)',
    revision: "128×64 · I2C 0x3C",
    silkscreenModel: "SSD1306",
    electrical: {
        typicalMa: 15,
        peakMa: 25,
        defaultI2cAddress: "0x3C",
        altI2cAddress: "0x3D",
        i2cAddrHint: "Move the rear address resistor jumper from 0x78 (0x3C) to 0x7A (0x3D) on one OLED",
    },
    spec: {
        powerProfile: estimatedSupplyProfile({ nominalVoltageV: 3.3, minVoltageV: 3, maxVoltageV: 3.6, typicalMa: 15, peakMa: 25, conditions: "Generic OLED15/25mA scenario; lit-pixel fraction, charge-pump mode, bus activity and exact carrier population are unspecified." }),
        name: '0.96" OLED (SSD1306)',
        subtitle: "128×64 · I2C 0x3C",
        kind: "display",
        visual: "display-ssd1306",
        voltage: "3.3V-5V",
        pins: {
            left: [
                pin("GND", "GND", { role: "gnd" }),
                pin("VCC", "VCC", { role: "power_vcc", voltage: "3.3V-5V" }),
                pin("SCL", "SCL", { role: "i2c_scl", aliases: ["SCK"] }),
                pin("SDA", "SDA", { role: "i2c_sda" }),
            ],
        },
    },
    profile: {
        id: "solomon/ssd1306-oled-096",
        name: '0.96" Monochrome OLED Display (SSD1306)',
        manufacturer: "Solomon Systech",
        revision: "128×64 · I2C 0x3C (or 0x3D)",
        mcu: "SSD1306 OLED Driver Controller",
        logicVoltage: "3.3V–5V tolerant I2C",
        inputVoltage: "3.3V–5V on VCC (onboard charge pump)",
        memory: "128×64 px (1 KB frame buffer)",
        usb: "I2C Interface (default address 0x3C)",
        gpioMaxCurrent: "10–25 mA depending on lit pixels",
        strappingPins: [],
        notes: [
            "Always check pin order printed on your physical module — some modules swap GND and VCC on pins 1 & 2!",
            "Shares the I2C bus cleanly with sensors like GY-521 or BME280 (different I2C addresses).",
        ],
        pins: [
            { keys: ["GND"], tags: [tag("GND", "gnd")] },
            { keys: ["VCC"], tags: [tag("3.3–5V IN", "power")], maxVoltage: "5V" },
            { keys: ["SCL", "SCK"], tags: [tag("I2C SCL", "i2c")], maxVoltage: "5V" },
            { keys: ["SDA"], tags: [tag("I2C SDA", "i2c")], maxVoltage: "5V" },
        ],
    },
};
