# ESP32 carrier profiles

The ESP32 expansions add six exact carrier/module combinations. Search
these names in Add Part or Quick Add, or use their template IDs in MCP/JSON.
Existing template and terminal IDs remain compatible with saved circuits.

| Board | Template ID | Physical headers / USB |
| --- | --- | --- |
| ESP32-DevKitC V4, WROOM-32E-N4 | `espressif/esp32-devkitc-v4-wroom-32e` | 19 + 19; Micro-USB UART bridge |
| ESP32-C3-DevKitM-1-N4X | `espressif/esp32-c3-devkitm-1-n4x` | 15 + 15; Micro-USB UART bridge |
| ESP32-C6-DevKitC-1-N8, v1.2 schematic baseline | `espressif/esp32-c6-devkitc-1-v1-2-n8` | 16 + 16; UART USB-C and native USB Serial/JTAG USB-C |
| ESP32-S2-Saola-1M, v1.2 (legacy/EOL WROOM-N4) | `espressif/esp32-s2-saola-1m-v1-2` | 21 + 21; Micro-USB UART bridge |
| ESP8684-DevKitM-1-H4X, v1.1 (ESP32-C2) | `espressif/esp8684-devkitm-1-v1-1-h4x` | 15 + 15; Micro-USB UART bridge |
| ESP32-H2-DevKitM-1-N4S, v1.3 | `espressif/esp32-h2-devkitm-1-v1-3-n4s` | 15 + 15; UART and native USB Serial/JTAG USB-C |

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

- S2: [Saola-1 v1.2 guide](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s2/esp32-s2-saola-1/user_guide_v1.2.html),
  [schematic](https://dl.espressif.com/dl/schematics/ESP32-S2-SAOLA-1_V1.1_schematics.pdf),
  [WROOM module datasheet](https://documentation.espressif.com/esp32-s2-wroom_esp32-s2-wroom-i_datasheet_en.pdf)
  and [carrier EOL list](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s2/eol/eol-boards.html).
  The Saola-1M selects WROOM-N4 without fitted PSRAM; the guide's WROVER example
  has a different memory assembly. The schematic title blocks identify v1.2
  despite the older filename. Its J3 table misnumbers three positions, so the
  physical order follows the schematic. This is an explicitly legacy/EOL entry.
- C2: [ESP8684-DevKitM-1 v1.1 guide](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c2/esp8684-devkitm-1/user_guide.html),
  [schematic](https://dl.espressif.com/dl/schematics/esp8684-devkitm-1-schematics_V1.1.pdf),
  [chip datasheet](https://documentation.espressif.com/esp8684_datasheet_en.pdf)
  and [module datasheet](https://documentation.espressif.com/esp8684-mini-1_mini-1u_datasheet_en.pdf).
  H4X is the 4 MB PCB-antenna assembly; older H4 is NRND. The carrier v1.1 has
  discrete RGB channels on GPIO0/1/8. Only GPIO0–4 have ADC channels; the guide's
  GPIO5 ADC2 annotation is incorrect. UART is TX20/RX19, not C3's TX21/RX20.
- H2: [DevKitM-1 guide](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32h2/esp32-h2-devkitm-1/user_guide.html),
  [v1.3 schematic](https://dl.espressif.com/dl/schematics/esp32-h2-devkitm-1_v1.3_schematics.pdf)
  and [module datasheet](https://documentation.espressif.com/esp32-h2-mini-1_mini-1u_datasheet_en.pdf).
  The N4S v1.3 baseline uses a 32.768 kHz crystal. R26/R27 are unpopulated, so
  header labels 13/N and 14/N are isolated NC positions, not available GPIOs.
  The schematic shows both USB inputs reaching 5V through separate diodes.
  The model assumes the factory J5 shunt and internal VBAT–3V3 link; modified
  module power domains are not represented. VBAT is not a charger or a direct
  4.2V Li-ion input. H2 has BLE/802.15.4 and no Wi-Fi radio.

Source review date: December 9, 2026. Two agents independently checked the new
header tables against manufacturer documentation. Tests use independent expected
header sequences and exercise normalization, aliases, persistence and rendering.

## Pin restrictions and corrections

Output controls and the simulator reject input-only GPIOs, reset and explicitly
reserved/NC terminals. Input-only GPIOs remain valid firmware input mappings.
Classic GPIO34/35/36/39 lack output drivers and internal pull resistors.
S2 GPIO46 is input-only with a fixed pull-down; S3 GPIO46 supports output.
S2 WROOM GPIO26 remains available because this assembly has no fitted PSRAM.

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

The six added entries deliberately omit unverified whole-board current and rail
ratings. Power Summary names unspecified current and excludes it from numerical
planning totals. The shared 300 mA / 500 mA rail assumptions are explicitly marked
as estimates. Existing ESP32 current/rail figures are also marked as estimates;
they are not measured board ratings or guarantees. Simulated current is the
generic steady-state model, not a hardware measurement or RF peak prediction.

Repeated headers on the same MCU supply rail share continuity. The simplified
model accepts external 3.3V with USB disabled and does not create a 5V output from
that input. It does not model regulator thermal limits, transient behavior,
reverse leakage, USB negotiation or protection-device behavior.
