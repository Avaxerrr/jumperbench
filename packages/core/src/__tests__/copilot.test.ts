import { getPartDefinition } from "../parts/registry.js";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_SIMULATION_INPUT,
  boardHasUsbPower,
  computePowerBudget,
  evaluateProposedWire,
  generateFirmwarePinMap,
  listBoardDatabaseEntries,
  measureMultimeter,
  normalizeWiringSpec,
  runSafetyChecks,
  simulateDiagram,
  updateBoardInSpec,
  type PowerProfileInput,
} from "../index.js";

const configuredLoad = (volts: number, typicalMa: number, peakMa: number): PowerProfileInput => ({
  version: 1, kind: "load", selectedMode: "test",
  evidence: { basis: "configured", conditions: "Synthetic overload fixture, not a manufacturer rating" },
  modes: [{ id: "test", loads: [{ id: "supply", pinId: "VCC", returnPinId: "GND", nominalVoltageV: volts,
    minVoltageV: volts * 0.9, maxVoltageV: volts * 1.1, model: { type: "constant-current", typicalMa, peakMa } }] }],
});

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
    const rail33 = budget.rails.find((r) => r.sourceBoardId === "uno" && r.railId === "uno:3v3-ldo");
    expect(rail33).toBeDefined();
    expect(rail33!.limitMa).toBe(50);
    expect(rail33!.loadPeakMa).toBe(65);
    expect(rail33!.overloadedPeak).toBe(true);

    const issues = runSafetyChecks(diagram);
    expect(issues.some((i) => i.ruleId === "power-budget-limit")).toBe(true);
  });

  it("flags configured servo + relay demand exceeding an explicitly configured500mA USB source", () => {
    const profile=structuredClone(normalizeWiringSpec({title:"S3 fixture",boards:[{id:"mcu",template:"espressif/esp32-s3-devkitc-1-n16r8"}]}).boards[0]!.powerProfile!);
    if(profile.kind!=="system"||!profile.usbSource)throw new Error("Expected authored USB source");
    profile.usbSource.maxCurrentMa=500;
    profile.evidence={basis:"configured",conditions:"Synthetic500mA host-current limit; not an ESP32 board output rating"};
    const diagram = normalizeWiringSpec({
      title: "Servo + Relay on USB",
      boards: [
        { id: "mcu", template: "espressif/esp32-s3-devkitc-1-n16r8", powerProfile: profile },
        { id: "servo1", name: "Configured servo fixture", kind: "servo", powerProfile: configuredLoad(5, 200, 600) },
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

  it("distinguishes USB-capable dev boards from bare MCUs and adapts power budget dynamically", () => {
    const diagram = normalizeWiringSpec({
      title: "Dynamic USB vs Battery Budget",
      boards: [
        { id: "esp", template: "espressif/esp32-s3-devkitc-1-n16r8" },
        { id: "bare", name: "ATtiny85 Bare Chip", kind: "mcu", pins: { left: ["VCC", "GND", "PB0"] } },
        { id: "relay1", template: "songle/relay-1ch-5v" },
      ],
      wires: [
        { from: "esp.5V", to: "relay1.VCC" },
        { from: "esp.GND", to: "relay1.GND" },
      ],
    });

    expect(boardHasUsbPower(diagram.boardMap.get("esp")!)).toBe(true);
    expect(boardHasUsbPower(diagram.boardMap.get("bare")!)).toBe(false);
    expect(boardHasUsbPower(diagram.boardMap.get("relay1")!)).toBe(false);

    // The explicit USB fixture is the primary source. The regulator is a
    // dependent stage and unspecified host capacity is not defaulted to500mA.
    const usbOn = computePowerBudget(diagram, { mcuUsbPower: { esp: true } });
    expect(usbOn.activeSources.some((s) => s.boardId === "esp" && s.sourcePinId === "USB")).toBe(true);
    expect(usbOn.accounting!.sources.some((s) => s.boardId === "esp" && s.primary && s.pinId === "USB")).toBe(true);

    // Unplugging USB removes both its primary source and dependent supply paths.
    const usbOff = computePowerBudget(diagram, { mcuUsbPower: { esp: false } });
    expect(usbOff.activeSources.some((s) => s.boardId === "esp")).toBe(false);
    expect(usbOff.accounting!.sources.some((s) => s.boardId === "esp")).toBe(false);
  });

  it("checks a battery rating against an explicitly configured load", () => {
    const diagram = normalizeWiringSpec({
      title: "9V Battery Power Budget",
      boards: [
        { id: "bat", name: "9V Battery Fixture", kind: "battery", props: { nominalVoltageV: 9, maxCurrentMa: 200 } },
        { id: "servo1", name: "Configured 9V load", kind: "module", pins: { left: ["VCC", "GND"] }, powerProfile: configuredLoad(9, 100, 300) },
      ],
      wires: [
        { from: "bat.POS", to: "servo1.VCC" },
        { from: "bat.NEG", to: "servo1.GND" },
      ],
    });

    const budget = computePowerBudget(diagram);
    expect(budget.activeSources.some((s) => s.boardId === "bat" && s.kind === "battery")).toBe(true);
    const batRail = budget.rails.find((r) => r.sourceBoardId === "bat");
    expect(batRail).toBeDefined();
    expect(batRail!.limitMa).toBe(200);
    expect(batRail!.overloadedPeak).toBe(true);
  });

  it("validates every built-in MCU explicitly declares its USB simulation policy", () => {
    const mcus = listBoardDatabaseEntries().filter((b) => b.spec.kind === "mcu");
    expect(mcus.length).toBeGreaterThanOrEqual(8);
    for (const entry of mcus) {
      const declared = getPartDefinition({ kind: "mcu", template: entry.id })?.power?.usb ?? entry.electrical?.hasUsbPower;
      expect(declared).toBeTypeOf("boolean");
      const d = normalizeWiringSpec({
        title: entry.model,
        boards: [{ id: "u1", template: entry.id }],
        wires: [],
      });
      expect(boardHasUsbPower(d.boardMap.get("u1")!)).toBe(declared);
    }
  });

  it("validates examples/simple-led-lamp.json end-to-end (safety, switch, live resistor edit, multimeter)", () => {
    const filePath = path.resolve(process.cwd(), "examples/simple-led-lamp.json");
    const rawSpec = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const diagram = normalizeWiringSpec(rawSpec);

    // Zero safety warnings or errors
    expect(runSafetyChecks(diagram)).toHaveLength(0);

    // Power budget sees the 5V Power Supply as active source
    const budget = computePowerBudget(diagram);
    expect(budget.activeSources).toHaveLength(1);
    expect(budget.activeSources[0]!.kind).toBe("psu");

    // Button OPEN: Red LED lit (~8-9 mA), Green LED off (0 mA)
    const simOpen = simulateDiagram(diagram, DEFAULT_SIMULATION_INPUT);
    expect(simOpen.boardStates.led_pwr!.status).toBe("lit");
    expect(simOpen.boardStates.led_lamp!.active).toBe(false);
    expect(simOpen.totalCurrentMa).toBeGreaterThan(7);
    expect(simOpen.totalCurrentMa).toBeLessThan(11);

    // Button CLOSED: Both LEDs lit (~20 mA total)
    const closedInput = { ...DEFAULT_SIMULATION_INPUT, switchClosed: { sw_lamp: true } };
    const simClosed = simulateDiagram(diagram, closedInput);
    expect(simClosed.boardStates.led_lamp!.status).toBe("lit");
    expect(simClosed.totalCurrentMa).toBeGreaterThan(18);
    expect(simClosed.totalCurrentMa).toBeLessThan(24);

    // Live inline resistor edit: 220Ω -> 1000Ω lowers current cleanly
    const dimmedSpec = updateBoardInSpec(rawSpec, "r_lamp", {
      value: "1kΩ",
      props: { resistanceOhms: 1000, tolerancePct: 5, powerWatts: 0.25 },
    });
    const simDimmed = simulateDiagram(normalizeWiringSpec(dimmedSpec), closedInput);
    expect(simDimmed.totalCurrentMa).toBeLessThan(simClosed.totalCurrentMa - 6);

    // 2-Probe Multimeter: DC V across PSU = ~5.0V; Power OFF continuity across wire = BEEP
    const psuPosRef = diagram.boardMap.get("psu")!.pins.find((p) => p.role !== "gnd")!.ref;
    const psuGndRef = diagram.boardMap.get("psu")!.pins.find((p) => p.role === "gnd")!.ref;
    const rPwrARef = diagram.boardMap.get("r_pwr")!.pins[0]!.ref;
    const vRead = measureMultimeter(diagram, simClosed, closedInput, psuPosRef, psuGndRef);
    expect(vRead.mode).toBe("voltage");
    expect(vRead.voltageV).toBeCloseTo(5.0, 1);

    const offInput = { ...closedInput, powered: false };
    const simOff = simulateDiagram(diagram, offInput);
    const contRead = measureMultimeter(diagram, simOff, offInput, psuPosRef, rPwrARef);
    expect(contRead.mode).toBe("continuity");
    expect(contRead.continuity).toBe(true);
  });

  it("validates 1-cord USB port power on examples/simple-uno-led-button.json and blocks USB-to-GPIO wiring", () => {
    const filePath = path.resolve(process.cwd(), "examples/simple-uno-led-button.json");
    const rawSpec = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const diagram = normalizeWiringSpec(rawSpec);

    expect(runSafetyChecks(diagram)).toHaveLength(0);

    // Every built-in MCU has a dedicated usb_power port terminal
    const mcus = listBoardDatabaseEntries().filter((b) => b.spec.kind === "mcu");
    for (const entry of mcus) {
      const d = normalizeWiringSpec({ title: entry.model, boards: [{ id: "m", template: entry.id }], wires: [] });
      expect(d.boardMap.get("m")!.pins.some((p) => p.role === "usb_power")).toBe(true);
    }

    // Even with requireExplicitPowerSource: true, the 1-cord USB cable powers the Uno and lights both LEDs!
    const sim = simulateDiagram(diagram, {
      ...DEFAULT_SIMULATION_INPUT,
      requireExplicitPowerSource: true,
      gpioDrive: { "uno.D13": "high" },
    });
    expect(sim.boardStates.uno!.active).toBe(true);
    expect(sim.boardStates.led_pwr!.status).toBe("lit");
    expect(sim.boardStates.led_gpio!.status).toBe("lit");
    expect(sim.totalCurrentMa).toBeGreaterThan(17);

    // Guardrail blocks wiring a USB cable port directly to a GPIO pin
    const badWire = evaluateProposedWire(diagram, "usb5v.USB", "uno.D13");
    expect(badWire.status).toBe("block");
    expect(badWire.ruleId).toBe("usb-port-mismatch");
  });

  it("supports 1-cord DC Barrel Adapter powering Arduino Uno R3 DC_IN and blocks barrel-to-USB mismatch", () => {
    const diagram = normalizeWiringSpec({
      title: "Uno 9V Barrel Jack",
      boards: [
        {
          id: "dc9v",
          name: "9V DC Barrel Adapter",
          kind: "psu",
          voltage: "9V",
          props: { outputVoltageV: 9, maxCurrentA: 1 },
          pins: { right: [{ id: "DC_OUT", label: "DC 9V", role: "barrel_power", voltage: "9V" }] },
        },
        { id: "uno", template: "arduino/uno-r3" },
        { id: "r1", kind: "resistor", props: { resistanceOhms: 330 } },
        { id: "led1", kind: "led", props: { color: "Red", forwardVoltageV: 2.0, maxCurrentMa: 20 } },
      ],
      wires: [
        { from: "dc9v.DC_OUT", to: "uno.DC_IN" },
        { from: "uno.5V", to: "r1.A" },
        { from: "r1.B", to: "led1.A" },
        { from: "led1.K", to: "uno.GND" },
      ],
    });

    expect(runSafetyChecks(diagram)).toHaveLength(0);

    const sim = simulateDiagram(diagram, {
      ...DEFAULT_SIMULATION_INPUT,
      requireExplicitPowerSource: true,
    });
    expect(sim.boardStates.uno!.active).toBe(true);
    expect(sim.boardStates.led1!.status).toBe("lit");
    expect(sim.totalCurrentMa).toBeGreaterThan(7);

    // Blocks plugging a barrel adapter into a USB port or GPIO pin
    const mismatch = evaluateProposedWire(diagram, "dc9v.DC_OUT", "uno.USB");
    expect(mismatch.status).toBe("block");
  });
});
