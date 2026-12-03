# JumperBench Wiring Spec & Reference

This document describes the declarative JSON schema accepted by JumperBench's CLI (`render`, `serve`, `validate`) and MCP tool (`render_wiring_diagram`).

---

## Top-Level Spec

```json
{
  "id": "optional-stable-id",
  "title": "My Wiring Diagram",
  "description": "Optional subtitle or build note",
  "boards": [ ... ],
  "wires": [ ... ]
}
```

| Field | Required | Description |
| :--- | :---: | :--- |
| `title` | Yes | Diagram title (shown in top bar, SVG export, and Markdown summary). |
| `id` | No | Stable persistence key for checked-off wires & layout overrides. Auto-derived from `title` if omitted. |
| `description` | No | Optional short description displayed under the title. |
| `boards` | Yes | Array of boards, modules, power supplies, or discrete electronic components. |
| `wires` | No | Array of point-to-point jumper wires connecting `boardId.pinId` endpoints. |

---

## Board / Part Schema

```json
{
  "id": "esp32",
  "name": "ESP32-S3-WROOM-1",
  "subtitle": "DevKitC-1",
  "kind": "mcu",
  "visual": "auto",
  "voltage": "3.3V",
  "value": "220Ω",
  "polarized": false,
  "color": "#1E293B",
  "pins": {
    "left": ["3V3", "GND", "GPIO4"],
    "right": ["5V", "GPIO21", "GPIO22"],
    "top": [],
    "bottom": []
  }
}
```

### Built-in `kind` Values (Open String)
- **Boards & Modules (boxed with PCB silhouettes):** `mcu`, `sensor`, `display`, `module`, `rail`, `psu`, `actuator`
- **Discrete Electronic Parts (frameless / box-free with realistic symbols):** `resistor`, `led`, `capacitor`, `diode`, `transistor`, `mosfet`, `button`, `buzzer`, `potentiometer`, `battery`, `regulator`, `servo`
- **Custom kinds:** Any string registered via `registerComponent()` is accepted.

### Built-in `visual` Silhouettes (Open String)
- `"auto"` *(default — auto-detects from `name`, `subtitle`, and `kind`)*
- `"esp32-s3"` — ESP32-S3 DevKitC (dark PCB, silver WROOM shield, dual USB-C, BOOT/RST)
- `"esp32-devkit"` — Classic ESP32 DevKit V1 (30/38-pin with Wi-Fi PCB antenna & Micro-USB)
- `"seeed-xiao"` — Seeed Studio XIAO (compact thumb-sized board with USB-C & castellated pads)
- `"arduino-uno"` — Arduino Uno R3 (teal notched PCB, USB-B, DC barrel jack, ATmega328P DIP)
- `"arduino-nano"` — Arduino Nano (slim teal PCB, USB port, ICSP header)
- `"rpi-pico"` — Raspberry Pi Pico / Pico W (green PCB, RP2040 chip, BOOTSEL button)
- `"display"` — TFT / OLED / LCD module (dark glass bezel + mounting holes)
- `"breakout"` — Sensor / IC breakout module (blue/purple PCB + mounting holes)
- `"breadboard-rail"` — Breadboard `+` / `−` power bus rail
- `"generic"` — Clean standard module card

---

## Pin Schema & Auto-Inferred Roles

Pins on each side (`left`, `right`, `top`, `bottom`) accept either a **string shorthand** or a **detailed object**:

```json
"pins": {
  "right": [
    "3V3",
    "GND",
    {
      "id": "GPIO21",
      "label": "GPIO21 (SDA)",
      "role": "i2c_sda",
      "voltage": "3.3V",
      "row": "Row 14",
      "aliases": ["D21"],
      "unused": false,
      "note": "Default hardware I2C SDA"
    }
  ]
}
```

Valid `role` values:
`power_5v`, `power_3v3`, `power_vin`, `power_vcc`, `gnd`, `i2c_sda`, `i2c_scl`, `spi_mosi`, `spi_miso`, `spi_sck`, `spi_cs`, `uart_tx`, `uart_rx`, `pwm`, `adc`, `gpio`, `reset`, `enable`, `signal`, `nc`.

If `role` is omitted, JumperBench automatically infers it from the pin `id`/`label`.

---

## Wire Schema & Color Presets

```json
{
  "id": "optional-wire-id",
  "from": "esp32.GPIO21",
  "to": "imu.SDA",
  "color": "sda",
  "label": "Optional label",
  "groups": ["I2C", "GY-521"],
  "note": "Connect with short jumper"
}
```

If `color` is omitted, JumperBench automatically chooses a high-contrast semantic color from the connected pins.

- **Semantic Presets:** `5v`, `3v3`, `vin`, `vcc`, `gnd`, `sda`, `scl`, `mosi`, `miso`, `sck`, `cs`, `tx`, `rx`, `pwm`, `adc`, `gpio`
- **10-Color Dupont Ribbon:** `red`, `orange`, `yellow`, `green`, `blue`, `purple`, `white`, `gray`, `brown`, `black`
- **Custom Hex:** Any `#RRGGBB` value (e.g. `"#14B8A6"`).

---

## Built-in Safety Guardrails

| Rule ID | Severity | Checks For |
| :--- | :--- | :--- |
| `direct-power-short` | Error | Positive power rail (`5V`/`3V3`/`VIN`/`VCC`) wired directly to `GND`. |
| `overvoltage-mismatch` | Error | `5V` supply/logic driving a `3.3V`-only pin/board without a level-shifter/divider note. |
| `missing-common-ground` | Warning | Signal wires connecting two boards that don't share a common `GND` reference. |
| `uart-crossover` | Warning | `TX → TX` or `RX → RX` wired straight instead of crossed (`TX → RX`). |
| `i2c-swap` | Warning | `SDA → SCL` accidental crossover. |
| `wired-unused-pin` | Warning | Wire connected to a pin marked `unused: true` or `NC`. |
| `led-missing-resistor` | Error / Warning | LED connected straight to a power rail or MCU GPIO without a series resistor. |
| `reverse-polarity` | Error | Polarized part (LED, electrolytic capacitor, diode) wired backwards (`+` to `GND` or `−` to `VCC`). |
