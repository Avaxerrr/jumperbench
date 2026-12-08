import { getAllComponentTemplates } from "@jumperbench/core";
import type { BoardSpec, Point, WireSpec, WiringSpecInput } from "@jumperbench/core";

// This file belongs only to the website entry point, never the packaged MCP viewer.
const catalog = getAllComponentTemplates();
function stock(id: string, catalogId: string, overrides: Partial<BoardSpec> = {}): BoardSpec {
  const entry = catalog.find(part => part.templateId === catalogId);
  if (!entry) throw new Error(`Showcase component is missing from the stock catalog: ${catalogId}`);
  return { ...entry.spec, id, catalogId, ...overrides };
}
function wire(from: string, to: string, group: string, note: string, color?: string): WireSpec {
  return { from, to, groups: [group], note, ...(color ? { color } : {}) };
}

export const GREENHOUSE_SPEC: WiringSpecInput = {
  version: "1.0",
  id: "showcase-greenhouse",
  title: "Greenhouse control station",
  description: "A compact greenhouse controller: BME280 climate sensing, shared-bus OLED, adjustable temperature threshold, servo ventilation, status LEDs and a transistor-driven alarm. Explore the wiring and DC behavior here; sensor data, OLED content and automatic climate control require firmware on real hardware.",
  boards: [
    stock("supply", "bench-psu", { name: "Greenhouse power", subtitle: "USB for logic / 5V for servo", props: { benchPsu: true, masterEnabled: true, usbEnabled: true, usbCurrentA: 0.5, barrelEnabled: false, barrelVoltageV: 9, barrelCurrentA: 1, dcEnabled: true, dcVoltageV: 5, dcCurrentA: 2 } }),
    stock("esp32", "mcu-esp32", { name: "Climate controller" }),
    stock("climate", "sensor-bme280", { name: "Air temperature & humidity" }),
    stock("oled", "display-ssd1306", { name: "Climate display" }),
    stock("vent", "servo-sg90", { name: "Ventilation flap", subtitle: "SG90 / external 5V supply" }),
    stock("vent_driver", "transistor-npn", { name: "Vent signal shifter", value: "2N2222", subtitle: "Inverting 3.3V to 5V stage" }),
    stock("vent_base", "resistor-220", { name: "Vent base resistor", value: "1kΩ", props: { resistanceOhms: 1000 } }),
    stock("vent_pd", "resistor-10k", { name: "Vent boot pull-down", value: "100kΩ", props: { resistanceOhms: 100000 } }),
    stock("vent_pullup", "resistor-10k", { name: "Vent signal pull-up" }),
    stock("bulk", "capacitor-100uf", { name: "Servo rail buffer", value: "470µF", props: { capacitanceUf: 470, voltageRatingV: 16 } }),
    stock("threshold", "potentiometer-10k", { name: "Temperature setpoint", subtitle: "10k / ADC1 input", props: { resistanceOhms: 10000, taper: "linear", wiperPct: 50 } }),
    stock("ack", "button-tactile", { name: "Acknowledge alarm" }),
    stock("pullup", "resistor-10k", { name: "Button pull-up" }),
    stock("ready_r", "resistor-220", { name: "Ready LED limit", value: "330Ω", props: { resistanceOhms: 330 } }),
    stock("ready", "led-red", { name: "System ready", value: "Green", props: { color: "Green", forwardVoltageV: 2.2, maxCurrentMa: 20 } }),
    stock("alarm_r", "resistor-220", { name: "Alarm LED limit", value: "330Ω", props: { resistanceOhms: 330 } }),
    stock("alarm", "led-red", { name: "Climate alert", value: "Red", props: { color: "Red", forwardVoltageV: 2, maxCurrentMa: 20 } }),
    stock("base_r", "resistor-220", { name: "Alarm base resistor", value: "1kΩ", props: { resistanceOhms: 1000 } }),
    stock("base_pd", "resistor-10k", { name: "Alarm boot pull-down", value: "100kΩ", props: { resistanceOhms: 100000 } }),
    stock("driver", "transistor-npn", { name: "Alarm driver", value: "2N2222" }),
    stock("buzzer", "buzzer", { name: "Audible alarm", value: "5V active", props: { type: "active", operatingVoltageV: 5, currentMa: 30 } }),
    stock("flyback", "diode-1n4007", { name: "Alarm flyback diode" }),
  ],
  wires: [
    wire("supply.USB", "esp32.USB", "Power", "USB powers only the controller and low-current 3.3V peripherals.", "usb"),
    wire("supply.GND", "esp32.GND_L", "Power", "Common reference for the separately powered servo and the 3.3V controller.", "gnd"),
    wire("supply.V5", "vent.VCC", "Ventilation", "Use the independent 5V / 2A binding-post output, not the ESP32 3.3V pin.", "5v"),
    wire("vent.GND", "supply.GND", "Ventilation", "Servo current returns directly to the external supply.", "gnd"),
    wire("esp32.GPIO25", "vent_base.A", "Ventilation", "3.3V PWM command. This NPN stage INVERTS the signal: firmware must output inverted servo PWM.", "orange"),
    wire("vent_base.B", "vent_driver.B", "Ventilation", "1k limits current into the level-shifter base.", "orange"),
    wire("vent_driver.B", "vent_pd.A", "Ventilation", "100k pull-down defines the driver state while the controller boots.", "orange"),
    wire("vent_pd.B", "supply.GND", "Ventilation", "Base pull-down return.", "gnd"),
    wire("vent_driver.E", "supply.GND", "Ventilation", "Level-shifter emitter to common ground.", "gnd"),
    wire("supply.V5", "vent_pullup.A", "Ventilation", "10k pull-up provides a 5V servo signal without exposing an ESP32 pin to 5V.", "5v"),
    wire("vent_pullup.B", "vent_driver.C", "Ventilation", "Collector output is high when the GPIO is low, and low when the GPIO is high.", "orange"),
    wire("vent_driver.C", "vent.SIG", "Ventilation", "5V servo command. Firmware must invert its PWM waveform; servo motion is not emulated.", "orange"),
    wire("supply.V5", "bulk.POS", "Ventilation", "470µF buffer near the servo connector; observe capacitor polarity.", "5v"),
    wire("bulk.NEG", "supply.GND", "Ventilation", "Negative capacitor terminal to common ground.", "gnd"),
    wire("esp32.3V3", "climate.VCC", "Climate bus", "Power the BME280 from the 3.3V rail.", "3v3"),
    wire("esp32.GND", "climate.GND", "Climate bus", "Sensor ground.", "gnd"),
    wire("esp32.GPIO21", "climate.SDA", "Climate bus", "I2C data / BME280 address 0x76.", "sda"),
    wire("esp32.GPIO22", "climate.SCL", "Climate bus", "I2C clock shared with the OLED.", "scl"),
    wire("esp32.3V3", "climate.CSB", "Climate bus", "Hold CSB high to select I2C mode.", "3v3"),
    wire("climate.SDO", "esp32.GND", "Climate bus", "Hold SDO low to select address 0x76.", "gnd"),
    wire("esp32.3V3", "oled.VCC", "Climate bus", "3.3V keeps the OLED I2C pull-ups compatible with the ESP32.", "3v3"),
    wire("esp32.GND", "oled.GND", "Climate bus", "Display ground.", "gnd"),
    wire("climate.SDA", "oled.SDA", "Climate bus", "Shared SDA / OLED at 0x3C does not collide with BME280 at 0x76.", "sda"),
    wire("climate.SCL", "oled.SCL", "Climate bus", "Shared SCL; keep physical I2C jumpers short.", "scl"),
    wire("esp32.3V3", "threshold.VCC", "User controls", "The full knob travel stays inside the 3.3V ADC range.", "3v3"),
    wire("threshold.GND", "esp32.GND_L", "User controls", "Potentiometer ground.", "gnd"),
    wire("threshold.OUT", "esp32.GPIO34", "User controls", "ADC1 input. Intended firmware mapping: 18–35°C target temperature.", "purple"),
    wire("esp32.3V3", "pullup.A", "User controls", "External 10k pull-up keeps the acknowledge input high at rest.", "3v3"),
    wire("pullup.B", "ack.A", "User controls", "Button input node.", "blue"),
    wire("ack.A", "esp32.GPIO32", "User controls", "Pressing the button pulls GPIO32 low.", "blue"),
    wire("ack.B", "esp32.GND_L", "User controls", "Button return.", "gnd"),
    wire("esp32.GPIO26", "ready_r.A", "Status & alarm", "Set GPIO26 HIGH in the DC tools to light the ready indicator.", "green"),
    wire("ready_r.B", "ready.A", "Status & alarm", "330Ω series resistor protects the green LED.", "green"),
    wire("ready.K", "esp32.GND_L", "Status & alarm", "Green LED cathode to ground.", "gnd"),
    wire("esp32.GPIO27", "alarm_r.A", "Status & alarm", "GPIO27 drives the visual alert.", "orange"),
    wire("alarm_r.B", "alarm.A", "Status & alarm", "330Ω series resistor protects the red LED.", "orange"),
    wire("alarm.K", "esp32.GND_L", "Status & alarm", "Red LED cathode to ground.", "gnd"),
    wire("esp32.GPIO33", "base_r.A", "Status & alarm", "GPIO33 controls the buzzer through a transistor, not directly.", "yellow"),
    wire("base_r.B", "driver.B", "Status & alarm", "1k limits the base current.", "yellow"),
    wire("driver.B", "base_pd.A", "Status & alarm", "100k keeps the driver off while the GPIO is floating at boot.", "yellow"),
    wire("base_pd.B", "esp32.GND_L", "Status & alarm", "Pull-down return.", "gnd"),
    wire("driver.E", "supply.GND", "Status & alarm", "NPN emitter to the common ground.", "gnd"),
    wire("driver.C", "buzzer.NEG", "Status & alarm", "NPN low-side switch carries the buzzer current.", "yellow"),
    wire("supply.V5", "buzzer.POS", "Status & alarm", "Buzzer draws its power from the external 5V rail.", "5v"),
    wire("flyback.A", "driver.C", "Status & alarm", "Reverse-biased protection across the buzzer load.", "yellow"),
    wire("flyback.K", "supply.V5", "Status & alarm", "Diode cathode stripe faces positive 5V.", "5v"),
  ],
  canvasGroups: [
    { id: "logic", name: "01 / Power & controller", color: "#34D399", boardIds: ["supply", "esp32"] },
    { id: "sensing", name: "02 / Shared climate bus", color: "#38BDF8", boardIds: ["climate", "oled"] },
    { id: "inputs", name: "03 / Setpoint & acknowledge", color: "#A78BFA", boardIds: ["threshold", "ack", "pullup"] },
    { id: "actuation", name: "04 / Ventilation & level shift", color: "#FB923C", boardIds: ["vent", "bulk", "vent_driver", "vent_base", "vent_pd", "vent_pullup"] },
    { id: "outputs", name: "05 / Status & alarm", color: "#FBBF24", boardIds: ["ready_r", "ready", "alarm_r", "alarm", "base_r", "base_pd", "driver", "buzzer", "flyback"] },
  ],
};

export const GREENHOUSE_POSITIONS: Record<string, Point> = {
  supply: { x: 20, y: 50 }, esp32: { x: 40, y: 480 },
  threshold: { x: 500, y: 50 }, pullup: { x: 750, y: 50 }, ack: { x: 750, y: 200 },
  climate: { x: 500, y: 460 }, oled: { x: 800, y: 460 },
  vent: { x: 1220, y: 50 }, bulk: { x: 1220, y: 390 },
  vent_driver: { x: 1570, y: 50 }, vent_base: { x: 1820, y: 50 },
  vent_pd: { x: 1820, y: 270 }, vent_pullup: { x: 1570, y: 400 },
  ready_r: { x: 1220, y: 800 }, ready: { x: 1440, y: 720 },
  alarm_r: { x: 1220, y: 1030 }, alarm: { x: 1440, y: 950 },
  base_r: { x: 1640, y: 800 }, base_pd: { x: 1640, y: 1030 },
  driver: { x: 1860, y: 800 }, buzzer: { x: 2100, y: 780 }, flyback: { x: 2100, y: 1030 },
};
