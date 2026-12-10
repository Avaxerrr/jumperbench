import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
import { estimatedSupplyProfile } from "./powerProfileHelpers.js";
export const board: BoardDatabaseEntry = {
    id: "invensense/mpu6050-gy521",
    manufacturer: "InvenSense / TDK",
    model: "GY-521 (MPU-6050)",
    revision: "Rev 1.0 · I2C 0x68/0x69",
    silkscreenModel: "GY-521",
    electrical: {
        typicalMa: 4,
        peakMa: 5,
        defaultI2cAddress: "0x68",
        altI2cAddress: "0x69",
        i2cAddrHint: "Tie AD0 to 3.3V on one board to change its address from 0x68 to 0x69",
    },
    spec: {
        powerProfile: estimatedSupplyProfile({ nominalVoltageV: 3.3, minVoltageV: 3.2, maxVoltageV: 5, typicalMa: 4, peakMa: 5, conditions: "Generic GY-521 carrier scenario4/5mA. Carrier regulator/indicator population and configured MPU mode are not identified; current and voltage window remain assumptions." }),
        name: "GY-521 (MPU-6050)",
        subtitle: "6-Axis Accel + Gyro · I2C",
        kind: "sensor",
        visual: "sensor-gy521",
        voltage: "3.3V-5V",
        pins: {
            left: [
                pin("VCC", "VCC", { role: "power_vcc", voltage: "3.3V-5V" }),
                pin("GND", "GND", { role: "gnd" }),
                pin("SCL", "SCL", { role: "i2c_scl" }),
                pin("SDA", "SDA", { role: "i2c_sda" }),
                pin("XDA", "XDA", { role: "other", unused: true, note: "Aux I2C data (leave unconnected unless chaining magnetometer)" }),
                pin("XCL", "XCL", { role: "other", unused: true, note: "Aux I2C clock (leave unconnected)" }),
                pin("AD0", "AD0", { role: "gpio", note: "I2C address select: LOW/floating = 0x68, HIGH = 0x69" }),
                pin("INT", "INT", { role: "gpio", note: "Optional data-ready interrupt output" }),
            ],
        },
    },
    profile: {
        id: "invensense/mpu6050-gy521",
        name: "GY-521 Breakout (MPU-6050 6-Axis IMU)",
        manufacturer: "InvenSense / TDK",
        revision: "I2C 0x68 (AD0 LOW) / 0x69 (AD0 HIGH)",
        mcu: "MPU-6050 3-Axis Gyro + 3-Axis Accelerometer + Temp",
        logicVoltage: "3.3V internal (onboard 3.3V LDO + 4.7kΩ pull-ups)",
        inputVoltage: "3.3V–5V on VCC",
        memory: "16-bit ADC per axis · Onboard DMP",
        usb: "I2C Bus (up to 400 kHz Fast-Mode)",
        gpioMaxCurrent: "~3.9 mA typical supply current",
        strappingPins: [],
        notes: [
            "Only 4 wires are required for basic reading: VCC, GND, SCL, and SDA.",
            "Leave XDA and XCL unconnected unless chaining an external compass (like HMC5883L).",
            "Pull AD0 HIGH (3.3V) to change I2C address from 0x68 to 0x69 when using two IMUs on one bus.",
        ],
        pins: [
            { keys: ["VCC"], tags: [tag("3.3–5V IN", "power")], maxVoltage: "5V" },
            { keys: ["GND"], tags: [tag("GND", "gnd")] },
            { keys: ["SCL"], tags: [tag("I2C SCL", "i2c")], maxVoltage: "3.3V" },
            { keys: ["SDA"], tags: [tag("I2C SDA", "i2c")], maxVoltage: "3.3V" },
            { keys: ["XDA", "XCL"], tags: [tag("AUX I2C", "system")] },
            { keys: ["AD0"], tags: [tag("ADDR 0x68/69", "io")], maxVoltage: "3.3V" },
            { keys: ["INT"], tags: [tag("IRQ OUT", "io")], maxVoltage: "3.3V" },
        ],
    },
};
