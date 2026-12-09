# ESP32 carrier profiles

The first ESP32 expansion adds three exact carrier/module combinations. Search
these names in Add Part or Quick Add, or use their template IDs in MCP/JSON.
Existing template and terminal IDs remain compatible with saved circuits.

| Board | Template ID | Physical headers / USB |
| --- | --- | --- |
| ESP32-DevKitC V4, WROOM-32E-N4 | `espressif/esp32-devkitc-v4-wroom-32e` | 19 + 19; Micro-USB UART bridge |
| ESP32-C3-DevKitM-1-N4X | `espressif/esp32-c3-devkitm-1-n4x` | 15 + 15; Micro-USB UART bridge |
| ESP32-C6-DevKitC-1-N8, v1.2 schematic baseline | `espressif/esp32-c6-devkitc-1-v1-2-n8` | 16 + 16; UART USB-C and native USB Serial/JTAG USB-C |

These entries cover wiring, manufacturer pin references, generic DC output tests
and generated pin constants. Catalog presence does not add a physical hardware
adapter, flashing support, CPU execution, radio emulation or sensor firmware.
CircuitPython pin expressions must be checked against the installed board build.
Artwork is an illustrative overview; header sequence and connector centers carry
the wiring meaning, while dimensions and component placement are schematic.

## Primary sources and revision choices

Header positions are transcribed in component-side view, antenna up and USB down.
Each physical ground and repeated supply header retains its own terminal ID.

- Classic: [Espressif DevKitC V4 guide](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitc/user_guide.html),
  [V4 schematic](https://dl.espressif.com/dl/schematics/esp32_devkitc_v4_sch.pdf)
  and [WROOM-32E module datasheet](https://documentation.espressif.com/esp32-wroom-32e_esp32-wroom-32ue_datasheet_en.pdf).
  Module Table 3 note 2 makes module pads 17–22 NC: six carrier positions with
  legacy flash labels therefore remain present as NC, without GPIO6–11 aliases.
  This entry selects the 4 MB N4 module, not WROVER or a PSRAM variant.
- C3: [DevKitM-1 guide and ordering table](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c3/esp32-c3-devkitm-1/user_guide.html)
  and [carrier schematic](https://dl.espressif.com/dl/schematics/SCH_ESP32-C3-DEVKITM-1_V1_20200915A.pdf).
  The current N4X SKU is distinct from the older unsuffixed EOL SKU. Its Micro-USB
  reaches the UART bridge; native USB GPIO18/19 are header breakouts.
- C6: [v1.2 guide](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c6/esp32-c6-devkitc-1/user_guide.html),
  [v1.2 schematic](https://dl.espressif.com/dl/schematics/esp32-c6-devkitc-1-schematics_v1.2.pdf)
  and [module datasheet](https://documentation.espressif.com/esp32-c6-wroom-1_wroom-1u_datasheet_en.pdf).
  Both position-16 header terminals are NC. GPIO12/13 serve fixed USB Serial/JTAG,
  not USB-OTG. The guide also documents later production-lot resistor, jumper and
  calibration changes; the record is explicitly scoped to its v1.2 baseline.

Source review date: December 9, 2026. Two agents independently checked the new
header tables against manufacturer documentation. Tests use independent expected
header sequences and exercise normalization, aliases, persistence and rendering.

## Pin restrictions and corrections

Output controls and the simulator reject input-only GPIOs, reset and explicitly
reserved/NC terminals. Input-only GPIOs remain valid firmware input mappings.
Classic GPIO34/35/36/39 lack output drivers and internal pull resistors.

Existing S3 GPIO46 now permits output, while retaining its boot strap warning,
following the [S3 datasheet](https://documentation.espressif.com/esp32-s3_datasheet_en.pdf).
N16R8 GPIO35–37 remain unavailable for output because of octal PSRAM use.
C3 boot guidance distinguishes normal SPI boot from download mode according to
the [C3 datasheet](https://documentation.espressif.com/esp32-c3_datasheet_en.pdf).
GPIO2 pull-up is recommended against glitches; normal SPI boot does not require
GPIO8 HIGH. Download mode uses GPIO9 LOW with GPIO8 HIGH.
[ADC-183](https://docs.espressif.com/projects/esp-chip-errata/en/latest/esp32c3/03-errata-description/shared/sar-adc-adc2-not-work.html)
affects ADC2 digital/DMA sampling; prefer ADC1. These are hardware caveats, not
firmware behaviors emulated by the DC solver.

## Power model boundaries

Choose USB, 5V header power, or regulated 3.3V header power as documented for the
exact carrier. C6 permits either or both USB sockets; header power modes are
mutually exclusive with USB. GPIOs use a conservative 3.3V wiring ceiling and are
not 5V tolerant. Use external drivers for loads and check exact DC conditions.

The three new entries deliberately omit unverified whole-board current and rail
ratings. Power Summary names unspecified current and excludes it from numerical
planning totals. The shared 300 mA / 500 mA rail assumptions are explicitly marked
as estimates. Existing ESP32 current/rail figures are also marked as estimates;
they are not measured board ratings or guarantees. Simulated current is the
generic steady-state model, not a hardware measurement or RF peak prediction.

Repeated headers on the same MCU supply rail share continuity. The simplified
model accepts external 3.3V with USB disabled and does not create a 5V output from
that input. It does not model regulator thermal limits, transient behavior,
reverse leakage, USB negotiation or protection-device behavior.
