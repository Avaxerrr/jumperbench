import { PART_ICONS } from "../iconCatalog.js";
import type { ComponentDefinition } from "../types.js";
export const definition: ComponentDefinition = {
    icon: PART_ICONS.sensor,
    kind: "sensor", label: "Sensor Breakout", category: "sensor",
    frameless: false,
    templates: [{
            templateId: "sensor-gy521",
            searchTerms: ["robotics", "drone", "iot"],
            category: "sensor",
            label: "GY-521 (MPU-6050 IMU)",
            shortDesc: "InvenSense · 6-axis Accel + Gyro, I2C",
            spec: {
                template: "invensense/mpu6050-gy521",
                kind: "sensor",
            },
        },
        {
            templateId: "sensor-bme280",
            category: "sensor",
            label: "BME280 Sensor",
            shortDesc: "Bosch · Temp, Humidity & Pressure (3.3V)",
            spec: {
                template: "bosch/bme280-breakout",
                kind: "sensor",
            },
        },
        {
            templateId: "sensor-hcsr04",
            category: "sensor",
            label: "HC-SR04 Ultrasonic",
            shortDesc: "5V sonar distance sensor (2–400 cm)",
            spec: {
                template: "hc/hc-sr04",
                kind: "sensor",
            },
        },
        {
            templateId: "sensor-i2c",
            category: "sensor",
            label: "I2C Sensor Module",
            shortDesc: "4-pin VCC/GND/SCL/SDA breakout",
            spec: {
                name: "I2C Sensor",
                subtitle: "Breakout Module",
                kind: "sensor",
                voltage: "3.3V-5V",
                pins: {
                    left: [
                        { id: "VCC", label: "VCC", role: "power_vcc" },
                        { id: "GND", label: "GND", role: "gnd" },
                        { id: "SCL", label: "SCL", role: "i2c_scl" },
                        { id: "SDA", label: "SDA", role: "i2c_sda" },
                    ],
                },
            },
        }],
};
