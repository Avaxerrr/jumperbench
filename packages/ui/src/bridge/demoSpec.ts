import type { WiringSpecInput } from "@jumperbench/core";

/**
 * Built-in demo spec displayed when opening the viewer standalone without an injected spec.
 */
export const DEMO_WIRING_SPEC: WiringSpecInput = {
  version: "1.0",
  id: "demo-esp32-gy521-tft",
  title: "ESP32 + GY-521 IMU + ST7789 TFT",
  description: "3.3V breadboard prototype with shared power rail, I2C IMU, and SPI display.",
  boards: [
    {
      id: "esp32",
      name: "ESP32 DevKit V1",
      subtitle: "3.3V Logic MCU",
      kind: "mcu",
      voltage: "3.3V",
      position: "left",
      pins: {
        left: [
          { id: "VIN", label: "VIN (5V)", role: "power_5v", unused: true, note: "Powered via USB cable" },
          { id: "EN", label: "EN", unused: true, note: "Reset button pin" },
        ],
        right: [
          { id: "3V3", label: "3V3", role: "power_3v3", row: "J1" },
          { id: "GND", label: "GND", role: "gnd", row: "J2" },
          { id: "GPIO21", label: "GPIO21", aliases: ["SDA"], row: "J8" },
          { id: "GPIO22", label: "GPIO22", aliases: ["SCL"], row: "J9" },
          { id: "GPIO23", label: "GPIO23", aliases: ["MOSI"], row: "J12" },
          { id: "GPIO18", label: "GPIO18", aliases: ["SCK"], row: "J13" },
          { id: "GPIO5", label: "GPIO5", aliases: ["CS"], row: "J14" },
          { id: "GPIO2", label: "GPIO2", aliases: ["DC"], row: "J15" },
          { id: "GPIO4", label: "GPIO4", aliases: ["RST"], row: "J16" },
        ],
      },
    },
    {
      id: "rail",
      name: "Breadboard Rail",
      subtitle: "3.3V + GND Bus",
      kind: "rail",
      voltage: "3.3V",
      position: "center",
      pins: {
        left: [
          { id: "3V3_IN", label: "+3.3V", role: "power_3v3" },
          { id: "GND_IN", label: "GND", role: "gnd" },
        ],
        right: [
          { id: "3V3_A", label: "+3.3V", role: "power_3v3" },
          { id: "GND_A", label: "GND", role: "gnd" },
          { id: "3V3_B", label: "+3.3V", role: "power_3v3" },
          { id: "GND_B", label: "GND", role: "gnd" },
        ],
      },
    },
    {
      id: "gy521",
      name: "GY-521 (MPU-6050)",
      subtitle: "I2C 6-Axis IMU",
      kind: "sensor",
      voltage: "3.3V-5V",
      position: "right",
      pins: {
        left: [
          { id: "VCC", label: "VCC", role: "power_vcc", row: "E1" },
          { id: "GND", label: "GND", role: "gnd", row: "E2" },
          { id: "SCL", label: "SCL", role: "i2c_scl", row: "E3" },
          { id: "SDA", label: "SDA", role: "i2c_sda", row: "E4" },
          { id: "AD0", label: "AD0", unused: true, note: "Leave floating for I2C address 0x68" },
          { id: "INT", label: "INT", unused: true, note: "Optional motion interrupt" },
        ],
      },
    },
    {
      id: "tft",
      name: "ST7789 1.3\" TFT",
      subtitle: "SPI IPS Display",
      kind: "display",
      voltage: "3.3V",
      position: "right",
      pins: {
        left: [
          { id: "VCC", label: "VCC", role: "power_3v3", row: "E12" },
          { id: "GND", label: "GND", role: "gnd", row: "E13" },
          { id: "SCL", label: "SCK", role: "spi_sck", row: "E14" },
          { id: "SDA", label: "MOSI", role: "spi_mosi", row: "E15" },
          { id: "RES", label: "RST", role: "gpio", row: "E16" },
          { id: "DC", label: "DC", role: "gpio", row: "E17" },
          { id: "CS", label: "CS", role: "spi_cs", row: "E18" },
        ],
      },
    },
  ],
  wires: [
    { from: "esp32.3V3", to: "rail.3V3_IN", color: "3v3", groups: ["Power"], note: "Feed 3.3V rail from ESP32" },
    { from: "esp32.GND", to: "rail.GND_IN", color: "gnd", groups: ["Power"], note: "Feed common GND rail" },
    { from: "rail.3V3_A", to: "gy521.VCC", color: "3v3", groups: ["Power", "GY-521"] },
    { from: "rail.GND_A", to: "gy521.GND", color: "gnd", groups: ["Power", "GY-521"] },
    { from: "rail.3V3_B", to: "tft.VCC", color: "3v3", groups: ["Power", "TFT"] },
    { from: "rail.GND_B", to: "tft.GND", color: "gnd", groups: ["Power", "TFT"] },
    { from: "esp32.GPIO21", to: "gy521.SDA", color: "sda", groups: ["GY-521"], note: "I2C Data" },
    { from: "esp32.GPIO22", to: "gy521.SCL", color: "scl", groups: ["GY-521"], note: "I2C Clock" },
    { from: "esp32.GPIO23", to: "tft.SDA", color: "mosi", groups: ["TFT"], note: "SPI MOSI (labeled SDA on ST7789)" },
    { from: "esp32.GPIO18", to: "tft.SCL", color: "sck", groups: ["TFT"], note: "SPI Clock (labeled SCL on ST7789)" },
    { from: "esp32.GPIO5", to: "tft.CS", color: "cs", groups: ["TFT"], note: "Chip Select" },
    { from: "esp32.GPIO2", to: "tft.DC", color: "purple", groups: ["TFT"], note: "Data / Command select" },
    { from: "esp32.GPIO4", to: "tft.RES", color: "white", groups: ["TFT"], note: "Display hardware reset" },
  ],
};
