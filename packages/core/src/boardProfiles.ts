import type { NormalizedBoard, NormalizedPin } from "./schema.js";
import { resolveBoardSilhouette } from "./boardSilhouettes.js";
import { getBoardDatabaseEntry } from "./boardDatabase.js";

export type PinCapabilityCategory =
  | "io"
  | "touch"
  | "adc"
  | "i2c"
  | "spi"
  | "uart"
  | "pwm"
  | "rtc"
  | "power"
  | "gnd"
  | "system";

export interface PinCapabilityTag {
  label: string;
  category: PinCapabilityCategory;
}

export interface PinProfileEntry {
  /** Normalized alias tokens matched against pin.id, pin.label, and pin.aliases */
  keys: string[];
  tags: PinCapabilityTag[];
  strapping?: boolean;
  inputOnly?: boolean;
  maxVoltage?: string;
  note?: string;
}

export interface BoardProfile {
  /** Matches database template ID or silhouette ID (e.g. "espressif/esp32-s3-devkitc-1-n16r8", "arduino-uno") */
  id: string;
  name: string;
  manufacturer?: string;
  revision?: string;
  mcu: string;
  logicVoltage: string;
  inputVoltage: string;
  memory: string;
  usb: string;
  gpioMaxCurrent: string;
  strappingPins: Array<{ pin: string; note: string }>;
  notes: string[];
  pins: PinProfileEntry[];
}

export const PIN_CAPABILITY_META: Record<
  PinCapabilityCategory,
  { label: string; bg: string; text: string }
> = {
  io: { label: "IO Number", bg: "#1D4ED8", text: "#FFFFFF" },
  touch: { label: "Touch", bg: "#15803D", text: "#FFFFFF" },
  adc: { label: "ADC", bg: "#EA580C", text: "#FFFFFF" },
  i2c: { label: "I2C", bg: "#C026D3", text: "#FFFFFF" },
  spi: { label: "SPI", bg: "#DB2777", text: "#FFFFFF" },
  uart: { label: "UART", bg: "#0284C7", text: "#FFFFFF" },
  pwm: { label: "PWM", bg: "#7C3AED", text: "#FFFFFF" },
  rtc: { label: "RTC", bg: "#D97706", text: "#FFFFFF" },
  power: { label: "Power", bg: "#DC2626", text: "#FFFFFF" },
  gnd: { label: "Ground", bg: "#27272A", text: "#F4F4F5" },
  system: { label: "System", bg: "#52525B", text: "#F4F4F5" },
};

function normalizePinToken(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[\s_()-]+/g, "")
    .replace(/^GPIO(\d+)$/, "IO$1")
    .replace(/^GP(\d+)$/, "GP$1");
}

function tag(label: string, category: PinCapabilityCategory): PinCapabilityTag {
  return { label, category };
}

const BUILTIN_PROFILES: BoardProfile[] = [
  {
    id: "esp32-s3",
    name: "ESP32-S3 DevKitC / WROOM-1",
    mcu: "Dual-Core Xtensa LX7 @ 240 MHz · Wi-Fi + BLE 5",
    logicVoltage: "3.3V (NOT 5V tolerant)",
    inputVoltage: "5V via USB-C or 5V pin (onboard 3.3V LDO)",
    memory: "8–16 MB Flash · 512 KB SRAM + PSRAM",
    usb: "Dual USB-C (Native USB-OTG on IO19/20 + UART)",
    gpioMaxCurrent: "40 mA absolute max (20 mA recommended)",
    strappingPins: [
      { pin: "IO0", note: "Boot mode (LOW = Download Boot, HIGH = SPI Flash Boot)" },
      { pin: "IO3", note: "JTAG signal source select during reset" },
      { pin: "IO45", note: "VDD_SPI flash voltage select (keep LOW for 3.3V flash)" },
      { pin: "IO46", note: "Boot mode / ROM log print control (input-only strapping)" },
    ],
    notes: [
      "All GPIOs are strictly 3.3V — never feed 5V logic directly without a level shifter.",
      "ADC2 channels (IO11–IO20) cannot be read reliably while Wi-Fi is active; prefer ADC1 (IO1–IO10).",
      "IO19 & IO20 are wired to Native USB D− / D+ on most S3 DevKits.",
    ],
    pins: [
      { keys: ["5V", "VBUS", "VIN"], tags: [tag("5V", "power"), tag("MAX 5V IN", "power")], maxVoltage: "5V", note: "5V power input/output rail (diode-protected from USB)" },
      { keys: ["3V3", "3.3V", "VCC"], tags: [tag("3.3V", "power"), tag("MAX 500mA", "power")], maxVoltage: "3.3V", note: "Regulated 3.3V output from onboard LDO" },
      { keys: ["GND", "GROUND"], tags: [tag("GND", "gnd")], note: "Common ground reference" },
      { keys: ["EN", "RST", "RESET"], tags: [tag("RESET", "system"), tag("CHIP_PU", "system")], note: "Active-LOW chip reset / enable" },
      { keys: ["IO0", "GPIO0", "BOOT"], tags: [tag("IO0", "io"), tag("BOOT", "system"), tag("RTC-IO0", "rtc")], strapping: true, maxVoltage: "3.3V", note: "Strapping pin: hold LOW at reset to enter USB/UART bootloader" },
      { keys: ["IO1", "GPIO1", "A0"], tags: [tag("IO1", "io"), tag("ADC1 CH0", "adc"), tag("TCH1", "touch"), tag("RTC-IO1", "rtc")], maxVoltage: "3.3V" },
      { keys: ["IO2", "GPIO2", "A1"], tags: [tag("IO2", "io"), tag("ADC1 CH1", "adc"), tag("TCH2", "touch"), tag("RTC-IO2", "rtc")], maxVoltage: "3.3V" },
      { keys: ["IO3", "GPIO3", "A2"], tags: [tag("IO3", "io"), tag("ADC1 CH2", "adc"), tag("TCH3", "touch"), tag("RTC-IO3", "rtc")], strapping: true, maxVoltage: "3.3V", note: "Strapping pin (JTAG select)" },
      { keys: ["IO4", "GPIO4", "A3"], tags: [tag("IO4", "io"), tag("ADC1 CH3", "adc"), tag("TCH4", "touch"), tag("RTC-IO4", "rtc")], maxVoltage: "3.3V" },
      { keys: ["IO5", "GPIO5", "A4"], tags: [tag("IO5", "io"), tag("ADC1 CH4", "adc"), tag("TCH5", "touch"), tag("RTC-IO5", "rtc")], maxVoltage: "3.3V" },
      { keys: ["IO6", "GPIO6", "A5"], tags: [tag("IO6", "io"), tag("ADC1 CH5", "adc"), tag("TCH6", "touch"), tag("RTC-IO6", "rtc")], maxVoltage: "3.3V" },
      { keys: ["IO7", "GPIO7", "A6"], tags: [tag("IO7", "io"), tag("ADC1 CH6", "adc"), tag("TCH7", "touch"), tag("RTC-IO7", "rtc")], maxVoltage: "3.3V" },
      { keys: ["IO8", "GPIO8", "SDA"], tags: [tag("IO8", "io"), tag("SDA", "i2c"), tag("ADC1 CH7", "adc"), tag("TCH8", "touch")], maxVoltage: "3.3V", note: "Default I2C SDA pin on ESP32-S3" },
      { keys: ["IO9", "GPIO9", "SCL"], tags: [tag("IO9", "io"), tag("SCL", "i2c"), tag("ADC1 CH8", "adc"), tag("TCH9", "touch")], maxVoltage: "3.3V", note: "Default I2C SCL pin on ESP32-S3" },
      { keys: ["IO10", "GPIO10", "CS", "SS"], tags: [tag("IO10", "io"), tag("SPI CS", "spi"), tag("ADC1 CH9", "adc"), tag("TCH10", "touch")], maxVoltage: "3.3V" },
      { keys: ["IO11", "GPIO11", "MOSI"], tags: [tag("IO11", "io"), tag("SPI MOSI", "spi"), tag("ADC2 CH0", "adc"), tag("TCH11", "touch")], maxVoltage: "3.3V" },
      { keys: ["IO12", "GPIO12", "SCK", "SCLK"], tags: [tag("IO12", "io"), tag("SPI SCK", "spi"), tag("ADC2 CH1", "adc"), tag("TCH12", "touch")], maxVoltage: "3.3V" },
      { keys: ["IO13", "GPIO13", "MISO"], tags: [tag("IO13", "io"), tag("SPI MISO", "spi"), tag("ADC2 CH2", "adc"), tag("TCH13", "touch")], maxVoltage: "3.3V" },
      { keys: ["IO14", "GPIO14"], tags: [tag("IO14", "io"), tag("ADC2 CH3", "adc"), tag("TCH14", "touch"), tag("RTC-IO14", "rtc")], maxVoltage: "3.3V" },
      { keys: ["IO15", "GPIO15"], tags: [tag("IO15", "io"), tag("ADC2 CH4", "adc"), tag("RTC-IO15", "rtc")], maxVoltage: "3.3V" },
      { keys: ["IO16", "GPIO16"], tags: [tag("IO16", "io"), tag("ADC2 CH5", "adc"), tag("RTC-IO16", "rtc")], maxVoltage: "3.3V" },
      { keys: ["IO17", "GPIO17"], tags: [tag("IO17", "io"), tag("UART1 TX", "uart"), tag("ADC2 CH6", "adc")], maxVoltage: "3.3V" },
      { keys: ["IO18", "GPIO18"], tags: [tag("IO18", "io"), tag("UART1 RX", "uart"), tag("ADC2 CH7", "adc")], maxVoltage: "3.3V" },
      { keys: ["IO19", "GPIO19"], tags: [tag("IO19", "io"), tag("USB D-", "system"), tag("ADC2 CH8", "adc")], maxVoltage: "3.3V", note: "Shared with Native USB D−" },
      { keys: ["IO20", "GPIO20"], tags: [tag("IO20", "io"), tag("USB D+", "system"), tag("ADC2 CH9", "adc")], maxVoltage: "3.3V", note: "Shared with Native USB D+" },
      { keys: ["IO21", "GPIO21"], tags: [tag("IO21", "io"), tag("RTC-IO21", "rtc"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
      { keys: ["IO35", "GPIO35"], tags: [tag("IO35", "io"), tag("SPI MOSI", "spi")], maxVoltage: "3.3V", note: "Avoid on Octal-PSRAM modules (used internally by PSRAM)" },
      { keys: ["IO36", "GPIO36"], tags: [tag("IO36", "io"), tag("SPI SCK", "spi")], maxVoltage: "3.3V", note: "Avoid on Octal-PSRAM modules (used internally by PSRAM)" },
      { keys: ["IO37", "GPIO37"], tags: [tag("IO37", "io"), tag("SPI MISO", "spi")], maxVoltage: "3.3V", note: "Avoid on Octal-PSRAM modules (used internally by PSRAM)" },
      { keys: ["IO38", "GPIO38"], tags: [tag("IO38", "io"), tag("RGB LED", "system"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
      { keys: ["IO43", "GPIO43", "TX", "TXD0"], tags: [tag("IO43", "io"), tag("UART0 TX", "uart")], maxVoltage: "3.3V" },
      { keys: ["IO44", "GPIO44", "RX", "RXD0"], tags: [tag("IO44", "io"), tag("UART0 RX", "uart")], maxVoltage: "3.3V" },
      { keys: ["IO45", "GPIO45"], tags: [tag("IO45", "io"), tag("STRAPPING", "system")], strapping: true, maxVoltage: "3.3V", note: "Strapping pin: sets VDD_SPI flash voltage (must remain LOW on boot)" },
      { keys: ["IO46", "GPIO46"], tags: [tag("IO46", "io"), tag("STRAPPING", "system")], strapping: true, maxVoltage: "3.3V", note: "Strapping pin (boot mode)" },
      { keys: ["IO48", "GPIO48"], tags: [tag("IO48", "io"), tag("RGB LED", "system"), tag("PWM", "pwm")], maxVoltage: "3.3V", note: "Onboard WS2812 NeoPixel data pin on DevKitC-1" },
    ],
  },
  {
    id: "esp32-devkit",
    name: "ESP32 DevKit V1 (WROOM-32)",
    mcu: "Dual-Core Xtensa LX6 @ 240 MHz · Wi-Fi + BT",
    logicVoltage: "3.3V (NOT 5V tolerant)",
    inputVoltage: "5V via USB or VIN (AMS1117 3.3V LDO)",
    memory: "4 MB Flash · 520 KB SRAM",
    usb: "Micro-USB / USB-C via CP2102 or CH340",
    gpioMaxCurrent: "40 mA max (12–20 mA recommended)",
    strappingPins: [
      { pin: "IO0", note: "LOW = Flash download mode, HIGH = Normal boot" },
      { pin: "IO2", note: "Must be LOW or floating during flashing (onboard LED)" },
      { pin: "IO12", note: "Boot fails if pulled HIGH during reset (sets flash voltage to 1.8V)" },
      { pin: "IO15", note: "Must be HIGH on boot; suppresses ROM debug log if LOW" },
    ],
    notes: [
      "GPIO34, GPIO35, GPIO36 (VP), and GPIO39 (VN) are INPUT ONLY (no internal pull-up/down).",
      "GPIO6–GPIO11 are connected to internal SPI flash — never use them.",
      "ADC2 pins cannot be used while Wi-Fi is active; use ADC1 (GPIO32–39).",
    ],
    pins: [
      { keys: ["VIN", "5V", "VBUS"], tags: [tag("5V", "power"), tag("VIN 5V", "power")], maxVoltage: "5V" },
      { keys: ["3V3", "3.3V", "VCC"], tags: [tag("3.3V", "power")], maxVoltage: "3.3V" },
      { keys: ["GND"], tags: [tag("GND", "gnd")] },
      { keys: ["EN", "RST"], tags: [tag("RESET", "system")] },
      { keys: ["IO0", "GPIO0", "D0"], tags: [tag("IO0", "io"), tag("BOOT", "system"), tag("ADC2 CH1", "adc"), tag("TCH1", "touch")], strapping: true, maxVoltage: "3.3V" },
      { keys: ["IO2", "GPIO2", "D2"], tags: [tag("IO2", "io"), tag("LED", "system"), tag("ADC2 CH2", "adc"), tag("TCH2", "touch")], strapping: true, maxVoltage: "3.3V" },
      { keys: ["IO4", "GPIO4", "D4"], tags: [tag("IO4", "io"), tag("ADC2 CH0", "adc"), tag("TCH0", "touch")], maxVoltage: "3.3V" },
      { keys: ["IO5", "GPIO5", "D5"], tags: [tag("IO5", "io"), tag("VSPI CS", "spi"), tag("PWM", "pwm")], strapping: true, maxVoltage: "3.3V" },
      { keys: ["IO12", "GPIO12", "D12"], tags: [tag("IO12", "io"), tag("HSPI MI", "spi"), tag("TCH5", "touch")], strapping: true, maxVoltage: "3.3V", note: "Boot fails if pulled HIGH at reset" },
      { keys: ["IO13", "GPIO13", "D13"], tags: [tag("IO13", "io"), tag("HSPI MO", "spi"), tag("TCH4", "touch")], maxVoltage: "3.3V" },
      { keys: ["IO14", "GPIO14", "D14"], tags: [tag("IO14", "io"), tag("HSPI SCK", "spi"), tag("TCH6", "touch")], maxVoltage: "3.3V" },
      { keys: ["IO15", "GPIO15", "D15"], tags: [tag("IO15", "io"), tag("HSPI CS", "spi"), tag("TCH3", "touch")], strapping: true, maxVoltage: "3.3V" },
      { keys: ["IO16", "GPIO16", "RX2"], tags: [tag("IO16", "io"), tag("UART2 RX", "uart")], maxVoltage: "3.3V" },
      { keys: ["IO17", "GPIO17", "TX2"], tags: [tag("IO17", "io"), tag("UART2 TX", "uart")], maxVoltage: "3.3V" },
      { keys: ["IO18", "GPIO18", "D18"], tags: [tag("IO18", "io"), tag("VSPI SCK", "spi")], maxVoltage: "3.3V" },
      { keys: ["IO19", "GPIO19", "D19"], tags: [tag("IO19", "io"), tag("VSPI MI", "spi")], maxVoltage: "3.3V" },
      { keys: ["IO21", "GPIO21", "SDA"], tags: [tag("IO21", "io"), tag("SDA", "i2c")], maxVoltage: "3.3V", note: "Default I2C SDA" },
      { keys: ["IO22", "GPIO22", "SCL"], tags: [tag("IO22", "io"), tag("SCL", "i2c")], maxVoltage: "3.3V", note: "Default I2C SCL" },
      { keys: ["IO23", "GPIO23", "D23"], tags: [tag("IO23", "io"), tag("VSPI MO", "spi")], maxVoltage: "3.3V" },
      { keys: ["IO25", "GPIO25", "D25"], tags: [tag("IO25", "io"), tag("DAC1", "adc"), tag("ADC2 CH8", "adc")], maxVoltage: "3.3V" },
      { keys: ["IO26", "GPIO26", "D26"], tags: [tag("IO26", "io"), tag("DAC2", "adc"), tag("ADC2 CH9", "adc")], maxVoltage: "3.3V" },
      { keys: ["IO27", "GPIO27", "D27"], tags: [tag("IO27", "io"), tag("ADC2 CH7", "adc"), tag("TCH7", "touch")], maxVoltage: "3.3V" },
      { keys: ["IO32", "GPIO32", "D32"], tags: [tag("IO32", "io"), tag("ADC1 CH4", "adc"), tag("TCH9", "touch")], maxVoltage: "3.3V" },
      { keys: ["IO33", "GPIO33", "D33"], tags: [tag("IO33", "io"), tag("ADC1 CH5", "adc"), tag("TCH8", "touch")], maxVoltage: "3.3V" },
      { keys: ["IO34", "GPIO34", "D34"], tags: [tag("IO34", "io"), tag("ADC1 CH6", "adc"), tag("IN ONLY", "system")], inputOnly: true, maxVoltage: "3.3V", note: "Input-only pin — no output driver or internal pull-up" },
      { keys: ["IO35", "GPIO35", "D35"], tags: [tag("IO35", "io"), tag("ADC1 CH7", "adc"), tag("IN ONLY", "system")], inputOnly: true, maxVoltage: "3.3V", note: "Input-only pin — no output driver or internal pull-up" },
      { keys: ["IO36", "GPIO36", "VP"], tags: [tag("IO36", "io"), tag("ADC1 CH0", "adc"), tag("IN ONLY", "system")], inputOnly: true, maxVoltage: "3.3V", note: "Input-only pin (SENSOR_VP)" },
      { keys: ["IO39", "GPIO39", "VN"], tags: [tag("IO39", "io"), tag("ADC1 CH3", "adc"), tag("IN ONLY", "system")], inputOnly: true, maxVoltage: "3.3V", note: "Input-only pin (SENSOR_VN)" },
    ],
  },
  {
    id: "seeed-xiao",
    name: "Seeed Studio XIAO (ESP32-C3 / S3 / RP2040)",
    mcu: "Thumb-sized 21 × 17.5 mm XIAO Standard Pinout",
    logicVoltage: "3.3V (NOT 5V tolerant)",
    inputVoltage: "5V via USB-C or 5V pad · 3.7V LiPo pads on back",
    memory: "4–8 MB Flash",
    usb: "USB-C (Power, Programming & Serial)",
    gpioMaxCurrent: "20 mA recommended per GPIO",
    strappingPins: [
      { pin: "D9 / BOOT", note: "Hold BOOT button during reset to enter bootloader mode" },
    ],
    notes: [
      "Unified 14-pin XIAO footprint: D4/D5 are always I2C, D6/D7 are UART, D8/D9/D10 are SPI.",
      "Built-in LiPo battery charger pads (BAT+/BAT−) on bottom side.",
    ],
    pins: [
      { keys: ["5V", "VBUS"], tags: [tag("5V", "power"), tag("USB 5V", "power")], maxVoltage: "5V" },
      { keys: ["3V3", "3.3V"], tags: [tag("3.3V", "power")], maxVoltage: "3.3V" },
      { keys: ["GND"], tags: [tag("GND", "gnd")] },
      { keys: ["D0", "A0"], tags: [tag("D0", "io"), tag("ADC A0", "adc"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
      { keys: ["D1", "A1"], tags: [tag("D1", "io"), tag("ADC A1", "adc"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
      { keys: ["D2", "A2"], tags: [tag("D2", "io"), tag("ADC A2", "adc"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
      { keys: ["D3", "A3"], tags: [tag("D3", "io"), tag("ADC A3", "adc"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
      { keys: ["D4", "SDA"], tags: [tag("D4", "io"), tag("SDA", "i2c"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
      { keys: ["D5", "SCL"], tags: [tag("D5", "io"), tag("SCL", "i2c"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
      { keys: ["D6", "TX"], tags: [tag("D6", "io"), tag("UART TX", "uart"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
      { keys: ["D7", "RX"], tags: [tag("D7", "io"), tag("UART RX", "uart"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
      { keys: ["D8", "SCK"], tags: [tag("D8", "io"), tag("SPI SCK", "spi")], maxVoltage: "3.3V" },
      { keys: ["D9", "MISO"], tags: [tag("D9", "io"), tag("SPI MISO", "spi")], maxVoltage: "3.3V" },
      { keys: ["D10", "MOSI"], tags: [tag("D10", "io"), tag("SPI MOSI", "spi")], maxVoltage: "3.3V" },
    ],
  },
  {
    id: "arduino-uno",
    name: "Arduino Uno R3 (ATmega328P)",
    mcu: "8-bit AVR ATmega328P @ 16 MHz",
    logicVoltage: "5V Logic",
    inputVoltage: "7–12V via Barrel Jack or VIN · 5V via USB-B",
    memory: "32 KB Flash · 2 KB SRAM · 1 KB EEPROM",
    usb: "USB-B (ATmega16U2 USB-Serial)",
    gpioMaxCurrent: "20 mA recommended (40 mA absolute max per pin)",
    strappingPins: [
      { pin: "D0 / D1", note: "Shared with USB Serial — disconnect peripherals during sketch upload" },
    ],
    notes: [
      "5V logic outputs! Always use a voltage divider or level shifter before driving 3.3V sensors/ESP32 inputs.",
      "Hardware PWM is available on 6 pins: D3, D5, D6, D9, D10, and D11.",
      "3.3V pin is limited to ~50–150 mA max (not enough for ESP32/Wi-Fi modules).",
    ],
    pins: [
      { keys: ["VIN"], tags: [tag("VIN", "power"), tag("7-12V IN", "power")], maxVoltage: "12V", note: "Unregulated input before 5V linear regulator" },
      { keys: ["5V", "VCC"], tags: [tag("5V", "power"), tag("REG OUT", "power")], maxVoltage: "5V" },
      { keys: ["3V3", "3.3V"], tags: [tag("3.3V", "power"), tag("50mA MAX", "power")], maxVoltage: "3.3V" },
      { keys: ["GND"], tags: [tag("GND", "gnd")] },
      { keys: ["RESET", "RST"], tags: [tag("RESET", "system")] },
      { keys: ["AREF"], tags: [tag("AREF", "adc")] },
      { keys: ["D0", "RX", "0"], tags: [tag("D0", "io"), tag("UART RX", "uart")], maxVoltage: "5V", note: "Shared with USB serial upload" },
      { keys: ["D1", "TX", "1"], tags: [tag("D1", "io"), tag("UART TX", "uart")], maxVoltage: "5V", note: "Shared with USB serial upload" },
      { keys: ["D2", "2"], tags: [tag("D2", "io"), tag("INT0", "system")], maxVoltage: "5V" },
      { keys: ["D3", "3"], tags: [tag("D3", "io"), tag("PWM", "pwm"), tag("INT1", "system")], maxVoltage: "5V" },
      { keys: ["D4", "4"], tags: [tag("D4", "io")], maxVoltage: "5V" },
      { keys: ["D5", "5"], tags: [tag("D5", "io"), tag("PWM", "pwm")], maxVoltage: "5V" },
      { keys: ["D6", "6"], tags: [tag("D6", "io"), tag("PWM", "pwm")], maxVoltage: "5V" },
      { keys: ["D7", "7"], tags: [tag("D7", "io")], maxVoltage: "5V" },
      { keys: ["D8", "8"], tags: [tag("D8", "io")], maxVoltage: "5V" },
      { keys: ["D9", "9"], tags: [tag("D9", "io"), tag("PWM", "pwm")], maxVoltage: "5V" },
      { keys: ["D10", "10", "SS"], tags: [tag("D10", "io"), tag("SPI SS", "spi"), tag("PWM", "pwm")], maxVoltage: "5V" },
      { keys: ["D11", "11", "MOSI"], tags: [tag("D11", "io"), tag("SPI MOSI", "spi"), tag("PWM", "pwm")], maxVoltage: "5V" },
      { keys: ["D12", "12", "MISO"], tags: [tag("D12", "io"), tag("SPI MISO", "spi")], maxVoltage: "5V" },
      { keys: ["D13", "13", "SCK"], tags: [tag("D13", "io"), tag("SPI SCK", "spi"), tag("LED", "system")], maxVoltage: "5V", note: "Connected to onboard LED_BUILTIN" },
      { keys: ["A0"], tags: [tag("A0", "io"), tag("ADC0", "adc")], maxVoltage: "5V" },
      { keys: ["A1"], tags: [tag("A1", "io"), tag("ADC1", "adc")], maxVoltage: "5V" },
      { keys: ["A2"], tags: [tag("A2", "io"), tag("ADC2", "adc")], maxVoltage: "5V" },
      { keys: ["A3"], tags: [tag("A3", "io"), tag("ADC3", "adc")], maxVoltage: "5V" },
      { keys: ["A4", "SDA"], tags: [tag("A4", "io"), tag("SDA", "i2c"), tag("ADC4", "adc")], maxVoltage: "5V" },
      { keys: ["A5", "SCL"], tags: [tag("A5", "io"), tag("SCL", "i2c"), tag("ADC5", "adc")], maxVoltage: "5V" },
    ],
  },
  {
    id: "arduino-nano",
    name: "Arduino Nano (ATmega328P)",
    mcu: "8-bit AVR ATmega328P @ 16 MHz (TQFP-32)",
    logicVoltage: "5V Logic",
    inputVoltage: "7–12V via VIN · 5V via USB",
    memory: "32 KB Flash · 2 KB SRAM · 1 KB EEPROM",
    usb: "Mini-USB / USB-C (FT232RL or CH340)",
    gpioMaxCurrent: "20 mA recommended (40 mA max)",
    strappingPins: [
      { pin: "D0 / D1", note: "Shared with USB Serial — avoid heavy loads during sketch upload" },
    ],
    notes: [
      "A6 and A7 are ANALOG INPUT ONLY — they cannot be used as digital outputs.",
      "5V logic outputs; use a level shifter when interfacing with 3.3V modules.",
    ],
    pins: [
      { keys: ["VIN"], tags: [tag("VIN", "power"), tag("7-12V IN", "power")], maxVoltage: "12V" },
      { keys: ["5V", "VCC"], tags: [tag("5V", "power")], maxVoltage: "5V" },
      { keys: ["3V3", "3.3V"], tags: [tag("3.3V", "power"), tag("50mA MAX", "power")], maxVoltage: "3.3V" },
      { keys: ["GND"], tags: [tag("GND", "gnd")] },
      { keys: ["RST", "RESET"], tags: [tag("RESET", "system")] },
      { keys: ["D0", "RX"], tags: [tag("D0", "io"), tag("UART RX", "uart")], maxVoltage: "5V" },
      { keys: ["D1", "TX"], tags: [tag("D1", "io"), tag("UART TX", "uart")], maxVoltage: "5V" },
      { keys: ["D2"], tags: [tag("D2", "io"), tag("INT0", "system")], maxVoltage: "5V" },
      { keys: ["D3"], tags: [tag("D3", "io"), tag("PWM", "pwm"), tag("INT1", "system")], maxVoltage: "5V" },
      { keys: ["D4"], tags: [tag("D4", "io")], maxVoltage: "5V" },
      { keys: ["D5"], tags: [tag("D5", "io"), tag("PWM", "pwm")], maxVoltage: "5V" },
      { keys: ["D6"], tags: [tag("D6", "io"), tag("PWM", "pwm")], maxVoltage: "5V" },
      { keys: ["D7"], tags: [tag("D7", "io")], maxVoltage: "5V" },
      { keys: ["D8"], tags: [tag("D8", "io")], maxVoltage: "5V" },
      { keys: ["D9"], tags: [tag("D9", "io"), tag("PWM", "pwm")], maxVoltage: "5V" },
      { keys: ["D10", "SS"], tags: [tag("D10", "io"), tag("SPI SS", "spi"), tag("PWM", "pwm")], maxVoltage: "5V" },
      { keys: ["D11", "MOSI"], tags: [tag("D11", "io"), tag("SPI MOSI", "spi"), tag("PWM", "pwm")], maxVoltage: "5V" },
      { keys: ["D12", "MISO"], tags: [tag("D12", "io"), tag("SPI MISO", "spi")], maxVoltage: "5V" },
      { keys: ["D13", "SCK"], tags: [tag("D13", "io"), tag("SPI SCK", "spi"), tag("LED", "system")], maxVoltage: "5V" },
      { keys: ["A0"], tags: [tag("A0", "io"), tag("ADC0", "adc")], maxVoltage: "5V" },
      { keys: ["A1"], tags: [tag("A1", "io"), tag("ADC1", "adc")], maxVoltage: "5V" },
      { keys: ["A2"], tags: [tag("A2", "io"), tag("ADC2", "adc")], maxVoltage: "5V" },
      { keys: ["A3"], tags: [tag("A3", "io"), tag("ADC3", "adc")], maxVoltage: "5V" },
      { keys: ["A4", "SDA"], tags: [tag("A4", "io"), tag("SDA", "i2c"), tag("ADC4", "adc")], maxVoltage: "5V" },
      { keys: ["A5", "SCL"], tags: [tag("A5", "io"), tag("SCL", "i2c"), tag("ADC5", "adc")], maxVoltage: "5V" },
      { keys: ["A6"], tags: [tag("A6", "adc"), tag("ANALOG ONLY", "system")], inputOnly: true, maxVoltage: "5V", note: "Analog input only — no digital GPIO driver" },
      { keys: ["A7"], tags: [tag("A7", "adc"), tag("ANALOG ONLY", "system")], inputOnly: true, maxVoltage: "5V", note: "Analog input only — no digital GPIO driver" },
    ],
  },
  {
    id: "rpi-pico",
    name: "Raspberry Pi Pico (RP2040)",
    mcu: "Dual-Core ARM Cortex-M0+ @ 133 MHz + 8× PIO",
    logicVoltage: "3.3V (NOT 5V tolerant)",
    inputVoltage: "1.8–5.5V via VSYS · 5V via Micro-USB (VBUS)",
    memory: "2 MB QSPI Flash · 264 KB SRAM",
    usb: "Micro-USB 1.1 (UF2 Drag-and-Drop Bootloader)",
    gpioMaxCurrent: "12 mA max per pin (50 mA total recommended)",
    strappingPins: [
      { pin: "BOOTSEL", note: "Hold BOOTSEL while plugging USB to mount RPI-RP2 UF2 drive" },
    ],
    notes: [
      "Every GPIO (GP0–GP28) supports PWM and Programmable I/O (PIO).",
      "Only 3 user ADC inputs: GP26 (ADC0), GP27 (ADC1), GP28 (ADC2) — strictly 3.3V max.",
      "Keep total current drawn from 3V3(OUT) under 300 mA.",
    ],
    pins: [
      { keys: ["VBUS", "5V"], tags: [tag("VBUS 5V", "power")], maxVoltage: "5V", note: "Direct 5V from Micro-USB port" },
      { keys: ["VSYS", "VIN"], tags: [tag("VSYS", "power"), tag("1.8-5.5V", "power")], maxVoltage: "5.5V", note: "Main system power input to buck-boost regulator" },
      { keys: ["3V3", "3V3OUT", "3.3V"], tags: [tag("3.3V OUT", "power"), tag("300mA", "power")], maxVoltage: "3.3V" },
      { keys: ["3V3EN"], tags: [tag("3V3_EN", "system")], note: "Pull LOW to shut down 3.3V SMPS" },
      { keys: ["RUN", "RST"], tags: [tag("RUN/RST", "system")], note: "Active-LOW chip reset" },
      { keys: ["GND", "AGND"], tags: [tag("GND", "gnd")] },
      { keys: ["GP0", "IO0"], tags: [tag("GP0", "io"), tag("UART0 TX", "uart"), tag("I2C0 SDA", "i2c"), tag("SPI0 RX", "spi")], maxVoltage: "3.3V" },
      { keys: ["GP1", "IO1"], tags: [tag("GP1", "io"), tag("UART0 RX", "uart"), tag("I2C0 SCL", "i2c"), tag("SPI0 CS", "spi")], maxVoltage: "3.3V" },
      { keys: ["GP2", "IO2"], tags: [tag("GP2", "io"), tag("I2C1 SDA", "i2c"), tag("SPI0 SCK", "spi"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
      { keys: ["GP3", "IO3"], tags: [tag("GP3", "io"), tag("I2C1 SCL", "i2c"), tag("SPI0 TX", "spi"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
      { keys: ["GP4", "IO4"], tags: [tag("GP4", "io"), tag("UART1 TX", "uart"), tag("I2C0 SDA", "i2c"), tag("SPI0 RX", "spi")], maxVoltage: "3.3V" },
      { keys: ["GP5", "IO5"], tags: [tag("GP5", "io"), tag("UART1 RX", "uart"), tag("I2C0 SCL", "i2c"), tag("SPI0 CS", "spi")], maxVoltage: "3.3V" },
      { keys: ["GP6", "IO6"], tags: [tag("GP6", "io"), tag("I2C1 SDA", "i2c"), tag("SPI0 SCK", "spi")], maxVoltage: "3.3V" },
      { keys: ["GP7", "IO7"], tags: [tag("GP7", "io"), tag("I2C1 SCL", "i2c"), tag("SPI0 TX", "spi")], maxVoltage: "3.3V" },
      { keys: ["GP16", "IO16"], tags: [tag("GP16", "io"), tag("SPI0 RX", "spi"), tag("I2C0 SDA", "i2c"), tag("UART0 TX", "uart")], maxVoltage: "3.3V" },
      { keys: ["GP17", "IO17"], tags: [tag("GP17", "io"), tag("SPI0 CS", "spi"), tag("I2C0 SCL", "i2c"), tag("UART0 RX", "uart")], maxVoltage: "3.3V" },
      { keys: ["GP18", "IO18"], tags: [tag("GP18", "io"), tag("SPI0 SCK", "spi"), tag("I2C1 SDA", "i2c")], maxVoltage: "3.3V" },
      { keys: ["GP19", "IO19"], tags: [tag("GP19", "io"), tag("SPI0 TX", "spi"), tag("I2C1 SCL", "i2c")], maxVoltage: "3.3V" },
      { keys: ["GP26", "IO26", "ADC0"], tags: [tag("GP26", "io"), tag("ADC0", "adc"), tag("I2C1 SDA", "i2c")], maxVoltage: "3.3V" },
      { keys: ["GP27", "IO27", "ADC1"], tags: [tag("GP27", "io"), tag("ADC1", "adc"), tag("I2C1 SCL", "i2c")], maxVoltage: "3.3V" },
      { keys: ["GP28", "IO28", "ADC2"], tags: [tag("GP28", "io"), tag("ADC2", "adc"), tag("PWM", "pwm")], maxVoltage: "3.3V" },
    ],
  },
];

const PROFILE_REGISTRY = new Map<string, BoardProfile>(
  BUILTIN_PROFILES.map((p) => [p.id, p]),
);

/**
 * Registers or overrides an official/community board datasheet profile in the open registry.
 */
export function registerBoardProfile(profile: BoardProfile): void {
  PROFILE_REGISTRY.set(profile.id, profile);
}

export function getAllBoardProfiles(): BoardProfile[] {
  return [...PROFILE_REGISTRY.values()];
}

export function getBoardProfile(board: NormalizedBoard): BoardProfile | null {
  if (board.template) {
    const dbEntry = getBoardDatabaseEntry(board.template);
    if (dbEntry) return dbEntry.profile;
  }
  const silhouetteId = resolveBoardSilhouette(board);
  return PROFILE_REGISTRY.get(silhouetteId) ?? null;
}

/**
 * Resolves manufacturer pin capability pills & strapping warnings for any pin on an official board.
 */
export function lookupPinProfile(
  board: NormalizedBoard,
  pin: Pick<NormalizedPin, "id" | "label" | "aliases">,
): PinProfileEntry | null {
  const profile = getBoardProfile(board);
  if (!profile) return null;

  const candidates = new Set<string>();
  const addToken = (raw: string) => {
    const norm = normalizePinToken(raw);
    if (norm) candidates.add(norm);
    // Also extract embedded GPIO/IO/D/A/GP tokens from compound labels like "GPIO9 / SCL" or "D13 (LED)"
    const tokens = raw.toUpperCase().match(/\b(?:GPIO\d+|IO\d+|GP\d+|D\d+|A\d+|3V3|3\.3V|5V|VIN|VBUS|VSYS|GND|RST|RESET|EN|BOOT|SDA|SCL|TX|RX|MOSI|MISO|SCK|SS|CS)\b/g);
    if (tokens) {
      for (const t of tokens) candidates.add(normalizePinToken(t));
    }
  };

  addToken(pin.id);
  addToken(pin.label);
  for (const a of pin.aliases ?? []) addToken(a);

  for (const entry of profile.pins) {
    for (const key of entry.keys) {
      if (candidates.has(normalizePinToken(key))) {
        return entry;
      }
    }
  }
  return null;
}
