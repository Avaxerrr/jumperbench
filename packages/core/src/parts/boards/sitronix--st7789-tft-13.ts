import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
import { estimatedSupplyProfile } from "./powerProfileHelpers.js";
export const board: BoardDatabaseEntry = {
    id: "sitronix/st7789-tft-13",
    manufacturer: "Sitronix",
    model: '1.3" IPS TFT (ST7789)',
    revision: "240×240 · SPI · 3.3V",
    silkscreenModel: "ST7789",
    electrical: { typicalMa: 40, peakMa: 65 },
    spec: {
        powerProfile: estimatedSupplyProfile({ nominalVoltageV: 3.3, minVoltageV: 3, maxVoltageV: 3.6, typicalMa: 40, peakMa: 65, conditions: "Generic display40/65mA scenario with backlight assumed active. Display image/backlight PWM and separate BLK supply loading are not executed; no exact panel assembly rating is claimed." }),
        name: '1.3" IPS TFT (ST7789)',
        subtitle: "240×240 · SPI · 3.3V Only",
        kind: "display",
        visual: "display-st7789",
        voltage: "3.3V",
        pins: {
            left: [
                pin("GND", "GND", { role: "gnd" }),
                pin("VCC", "VCC", { role: "power_3v3", voltage: "3.3V" }),
                pin("SCL", "SCL (SCK)", { role: "spi_sck", aliases: ["SCK", "SCLK"] }),
                pin("SDA", "SDA (MOSI)", { role: "spi_mosi", aliases: ["MOSI", "DIN"] }),
                pin("RES", "RES", { role: "gpio", aliases: ["RST", "RESET"] }),
                pin("DC", "DC", { role: "gpio", aliases: ["RS", "A0"] }),
                pin("BLK", "BLK", { role: "pwm", aliases: ["BL", "LED"], note: "Backlight PWM (or tie to 3.3V for always-on)" }),
            ],
        },
    },
    profile: {
        id: "sitronix/st7789-tft-13",
        name: '1.3" 240×240 Color IPS TFT (ST7789V)',
        manufacturer: "Sitronix",
        revision: "240×240 · 7-Pin SPI · 3.3V",
        mcu: "ST7789V RGB565 Display Controller",
        logicVoltage: "3.3V ONLY (Do NOT feed 5V!)",
        inputVoltage: "3.3V on VCC (~40–80 mA with backlight)",
        memory: "240×240 16-bit color IPS",
        usb: "High-Speed SPI (Mode 3 on CS-less 7-pin breakouts)",
        gpioMaxCurrent: "~60 mA typical with backlight on",
        strappingPins: [],
        notes: [
            "Strictly 3.3V power and logic — feeding 5V from an Arduino Uno without a level shifter will damage the panel.",
            "7-pin ST7789 modules omit CS and require SPI Mode 3 in software (SCL = SPI SCK, SDA = SPI MOSI).",
        ],
        pins: [
            { keys: ["GND"], tags: [tag("GND", "gnd")] },
            { keys: ["VCC"], tags: [tag("3.3V ONLY", "power")], maxVoltage: "3.3V" },
            { keys: ["SCL", "SCK"], tags: [tag("SPI SCK", "spi")], maxVoltage: "3.3V" },
            { keys: ["SDA", "MOSI"], tags: [tag("SPI MOSI", "spi")], maxVoltage: "3.3V" },
            { keys: ["RES", "RST"], tags: [tag("RESET", "system")], maxVoltage: "3.3V" },
            { keys: ["DC"], tags: [tag("DATA/CMD", "io")], maxVoltage: "3.3V" },
            { keys: ["BLK", "BL"], tags: [tag("BACKLIGHT", "pwm")], maxVoltage: "3.3V" },
        ],
    },
};
