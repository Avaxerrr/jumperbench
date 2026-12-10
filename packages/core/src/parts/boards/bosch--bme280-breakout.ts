import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
import { estimatedSupplyProfile } from "./powerProfileHelpers.js";
export const board: BoardDatabaseEntry = {
    id: "bosch/bme280-breakout",
    manufacturer: "Bosch Sensortec",
    model: "BME280 Breakout",
    revision: "I2C 0x76/0x77 · 3.3V",
    silkscreenModel: "BME280",
    electrical: {
        typicalMa: 1,
        peakMa: 2,
        defaultI2cAddress: "0x76",
        altI2cAddress: "0x77",
        i2cAddrHint: "Pull SDO HIGH (3.3V) on one BME280 to switch its address from 0x76 to 0x77",
    },
    spec: {
        powerProfile: estimatedSupplyProfile({ nominalVoltageV: 3.3, minVoltageV: 3, maxVoltageV: 3.6, typicalMa: 1, peakMa: 2, conditions: "Generic breakout scenario:1/2mA at nominal3.3V; no exact carrier assembly or oversampling/ODR mode is claimed." }),
        name: "BME280 Sensor",
        subtitle: "Temp · Humidity · Pressure",
        kind: "sensor",
        visual: "sensor-bme280",
        voltage: "3.3V",
        pins: {
            left: [
                pin("VCC", "VCC", { role: "power_3v3", voltage: "3.3V" }),
                pin("GND", "GND", { role: "gnd" }),
                pin("SCL", "SCL", { role: "i2c_scl", aliases: ["SCK"] }),
                pin("SDA", "SDA", { role: "i2c_sda", aliases: ["SDI", "MOSI"] }),
                pin("CSB", "CSB", { role: "spi_cs", aliases: ["CS"], note: "HIGH for I2C mode (default); LOW for SPI" }),
                pin("SDO", "SDO", { role: "spi_miso", aliases: ["MISO"], note: "I2C addr: GND=0x76, 3.3V=0x77" }),
            ],
        },
    },
    profile: {
        id: "bosch/bme280-breakout",
        name: "Bosch BME280 Environmental Sensor Breakout",
        manufacturer: "Bosch Sensortec",
        revision: "I2C 0x76/0x77 or SPI · 3.3V",
        mcu: "BME280 Temperature, Barometric Pressure & Humidity",
        logicVoltage: "3.3V (Check if your module includes a 5V regulator)",
        inputVoltage: "3.3V on VCC (<1 mA)",
        memory: "±1 hPa pressure · ±3% RH · ±1°C accuracy",
        usb: "I2C (0x76 / 0x77) or 4-Wire SPI",
        gpioMaxCurrent: "0.7 mA active · 0.1 µA sleep",
        strappingPins: [],
        notes: [
            "Most purple GY-BME280 breakouts are 3.3V-only — power from 3.3V on ESP32 / Pico / Uno.",
            "For I2C mode, only wire VCC, GND, SCL, and SDA (CSB has a pull-up on most boards).",
        ],
        pins: [
            { keys: ["VCC"], tags: [tag("3.3V IN", "power")], maxVoltage: "3.3V" },
            { keys: ["GND"], tags: [tag("GND", "gnd")] },
            { keys: ["SCL", "SCK"], tags: [tag("I2C SCL", "i2c"), tag("SPI SCK", "spi")], maxVoltage: "3.3V" },
            { keys: ["SDA", "SDI"], tags: [tag("I2C SDA", "i2c"), tag("SPI MOSI", "spi")], maxVoltage: "3.3V" },
            { keys: ["CSB", "CS"], tags: [tag("SPI CS", "spi")], maxVoltage: "3.3V" },
            { keys: ["SDO", "MISO"], tags: [tag("ADDR/MISO", "spi")], maxVoltage: "3.3V" },
        ],
    },
};
