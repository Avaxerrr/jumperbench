import { describe, expect, it } from "vitest";
import {
  computePowerBudget,
  generateFirmwarePinMap,
  normalizeWiringSpec,
  runSafetyChecks,
} from "../index.js";

describe("Physical Desk Co-Pilot: Power Budget, Bus Conflicts & Firmware Pin Map", () => {
  it("flags Arduino Uno 3.3V regulator overload (50 mA limit vs 65 mA ST7789 TFT)", () => {
    const diagram = normalizeWiringSpec({
      title: "Uno 3.3V Overload",
      boards: [
        { id: "uno", template: "arduino/uno-r3" },
        { id: "tft", template: "sitronix/st7789-tft-13" },
      ],
      wires: [
        { from: "uno.3V3", to: "tft.VCC" },
        { from: "uno.GND", to: "tft.GND" },
      ],
    });

    const budget = computePowerBudget(diagram);
    const rail33 = budget.rails.find((r) => r.railLabel === "3.3V");
    expect(rail33).toBeDefined();
    expect(rail33!.limitMa).toBe(50);
    expect(rail33!.loadPeakMa).toBe(65);
    expect(rail33!.overloadedPeak).toBe(true);

    const issues = runSafetyChecks(diagram);
    expect(issues.some((i) => i.ruleId === "power-budget-limit")).toBe(true);
  });

  it("flags SG90 servo + relay exceeding ESP32-S3 5V USB rail (500 mA limit)", () => {
    const diagram = normalizeWiringSpec({
      title: "Servo + Relay on USB",
      boards: [
        { id: "mcu", template: "espressif/esp32-s3-devkitc-1-n16r8" },
        { id: "servo1", name: "SG90 Servo", kind: "servo" },
        { id: "relay1", template: "songle/relay-1ch-5v" },
      ],
      wires: [
        { from: "mcu.5V", to: "servo1.VCC" },
        { from: "mcu.GND", to: "servo1.GND" },
        { from: "mcu.5V", to: "relay1.VCC" },
        { from: "mcu.GND", to: "relay1.GND" },
      ],
    });

    const issues = runSafetyChecks(diagram);
    const pb = issues.find((i) => i.ruleId === "power-budget-limit");
    expect(pb).toBeDefined();
    expect(pb!.message).toMatch(/500 mA/);
  });

  it("detects I2C address conflict between two BME280s at 0x76, and clears it when SDO is pulled HIGH", () => {
    const conflictDiagram = normalizeWiringSpec({
      title: "Dual BME280 Conflict",
      boards: [
        { id: "mcu", template: "espressif/esp32-s3-devkitc-1-n16r8" },
        { id: "bme1", name: "BME280 Indoor", template: "bosch/bme280-breakout" },
        { id: "bme2", name: "BME280 Outdoor", template: "bosch/bme280-breakout" },
      ],
      wires: [
        { from: "mcu.3V3", to: "bme1.VCC" },
        { from: "mcu.GND", to: "bme1.GND" },
        { from: "mcu.GPIO8", to: "bme1.SDA" },
        { from: "mcu.GPIO9", to: "bme1.SCL" },
        { from: "mcu.3V3", to: "bme2.VCC" },
        { from: "mcu.GND", to: "bme2.GND" },
        { from: "mcu.GPIO8", to: "bme2.SDA" },
        { from: "mcu.GPIO9", to: "bme2.SCL" },
      ],
    });

    const conflictIssues = runSafetyChecks(conflictDiagram);
    expect(conflictIssues.some((i) => i.ruleId === "i2c-address-conflict" && i.title.includes("0X76"))).toBe(true);

    // Pull SDO HIGH on bme2 => moves bme2 to 0x77, resolving the conflict!
    const fixedDiagram = normalizeWiringSpec({
      title: "Dual BME280 Fixed",
      boards: [
        { id: "mcu", template: "espressif/esp32-s3-devkitc-1-n16r8" },
        { id: "bme1", name: "BME280 Indoor", template: "bosch/bme280-breakout" },
        { id: "bme2", name: "BME280 Outdoor", template: "bosch/bme280-breakout" },
      ],
      wires: [
        { from: "mcu.3V3", to: "bme1.VCC" },
        { from: "mcu.GND", to: "bme1.GND" },
        { from: "mcu.GPIO8", to: "bme1.SDA" },
        { from: "mcu.GPIO9", to: "bme1.SCL" },
        { from: "mcu.3V3", to: "bme2.VCC" },
        { from: "mcu.GND", to: "bme2.GND" },
        { from: "mcu.GPIO8", to: "bme2.SDA" },
        { from: "mcu.GPIO9", to: "bme2.SCL" },
        { from: "mcu.3V3", to: "bme2.SDO" },
      ],
    });
    const fixedIssues = runSafetyChecks(fixedDiagram);
    expect(fixedIssues.some((i) => i.ruleId === "i2c-address-conflict")).toBe(false);
  });

  it("detects shared SPI Chip Select (CS/CSB) pin conflict between two SPI devices", () => {
    const diagram = normalizeWiringSpec({
      title: "Shared SPI CS",
      boards: [
        { id: "mcu", template: "espressif/esp32-s3-devkitc-1-n16r8" },
        { id: "bme1", name: "BME280 #1", template: "bosch/bme280-breakout" },
        { id: "bme2", name: "BME280 #2", template: "bosch/bme280-breakout" },
      ],
      wires: [
        { from: "mcu.3V3", to: "bme1.VCC" },
        { from: "mcu.GND", to: "bme1.GND" },
        { from: "mcu.3V3", to: "bme2.VCC" },
        { from: "mcu.GND", to: "bme2.GND" },
        { from: "mcu.GPIO10", to: "bme1.CSB" },
        { from: "mcu.GPIO10", to: "bme2.CSB" },
      ],
    });

    const issues = runSafetyChecks(diagram);
    const csErr = issues.find((i) => i.ruleId === "spi-cs-conflict");
    expect(csErr).toBeDefined();
    expect(csErr!.severity).toBe("error");
  });

  it("generates accurate Arduino C++, MicroPython, and CircuitPython pin maps (following series LED resistor)", () => {
    const diagram = normalizeWiringSpec({
      title: "Smart Climate Node",
      boards: [
        { id: "mcu", template: "espressif/esp32-s3-devkitc-1-n16r8" },
        { id: "oled", template: "solomon/ssd1306-oled-096" },
        { id: "bme", template: "bosch/bme280-breakout" },
        { id: "r1", name: "R1", kind: "resistor", props: { resistanceOhms: 220 } },
        { id: "led1", name: "Status LED", kind: "led", props: { color: "green" } },
        { id: "relay1", name: "Fan Relay", template: "songle/relay-1ch-5v" },
      ],
      wires: [
        { from: "mcu.3V3", to: "oled.VCC" },
        { from: "mcu.GND", to: "oled.GND" },
        { from: "mcu.GPIO8", to: "oled.SDA" },
        { from: "mcu.GPIO9", to: "oled.SCL" },
        { from: "mcu.3V3", to: "bme.VCC" },
        { from: "mcu.GND", to: "bme.GND" },
        { from: "mcu.GPIO8", to: "bme.SDA" },
        { from: "mcu.GPIO9", to: "bme.SCL" },
        { from: "mcu.GPIO6", to: "r1.A" },
        { from: "r1.B", to: "led1.A" },
        { from: "led1.K", to: "mcu.GND" },
        { from: "mcu.GPIO13", to: "relay1.IN" },
      ],
    });

    const arduino = generateFirmwarePinMap(diagram, "arduino");
    expect(arduino.code).toContain("#define PIN_I2C_SDA");
    expect(arduino.code).toContain("8");
    expect(arduino.code).toContain("#define PIN_I2C_SCL");
    expect(arduino.code).toContain("9");
    expect(arduino.code).toContain("#define PIN_STATUS_LED");
    expect(arduino.code).toContain("6");
    expect(arduino.code).toContain("#define PIN_FAN_RELAY_IN");
    expect(arduino.code).toContain("13");
    expect(arduino.code).toContain("0x3C");
    expect(arduino.code).toContain("0x76");

    const mpy = generateFirmwarePinMap(diagram, "micropython");
    expect(mpy.code).toContain("PIN_I2C_SDA = 8");
    expect(mpy.code).toContain("i2c = I2C(0, sda=Pin(PIN_I2C_SDA), scl=Pin(PIN_I2C_SCL)");

    const cpy = generateFirmwarePinMap(diagram, "circuitpython");
    expect(cpy.code).toContain("PIN_STATUS_LED = board.IO6");
  });
});
