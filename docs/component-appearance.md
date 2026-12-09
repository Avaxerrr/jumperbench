# Component appearance and reference coverage

Reviewed December 10, 2026. This describes the prepared catalog changes; it does
not mean an installed app or published demo has been updated.

The catalog's electrical references and its artwork have different evidence.
Manufacturer datasheets, schematics and header tables support the named pinouts
and restrictions. A product photograph supports a broad PCB color and visible
assembly identity. Neither a successful software test nor a matching board color
establishes that a real circuit is electrically correct.

## Appearance review

All **127 manufacturer board/module records** were classified in this pass:

| Scope | Checked | Limits |
| --- | --- | --- |
| 34 MCU records | 32 have manufacturer photograph/figure references and explicit approximate PCB colors, including all added MCUs | Inherited DOIT DevKit V1 and C3 SuperMini lack verified exact manufacturer carrier-photo provenance |
| 15 SBC/carrier records | All have source-linked approximate colors; 13 use official photographs | Orange Pi Zero 3 uses a manufacturer-authored manual mirror; Orange Pi 5 Plus uses a named-board distributor photograph |
| 78 peripheral records | 31 have individually reviewed product-photo colors; 37 use neutral package/assembly references | Three retain existing source metadata only; seven inherited generic carriers do not identify an exact manufacturer assembly |

There are **78 explicit approximate colors** and **37 package/assembly overview
selections**. The remaining records retain their documented illustrative artwork.
The shared overview renderer previously painted MCU/SBC profiles green regardless
of the selected model. It now uses each record's color, with contrasting labels
for light boards such as Nucleo. Revised PCB renderers also honor an explicit
instance color; saved owner colors take precedence over catalog defaults.

Bare ICs, loose sensors, cable/housing assemblies and logical interfaces use
neutral terminal references where a PCB drawing would invent a carrier. These
references omit fictional mounting holes, regulators and other support parts.
Their neutral color and rectangular body are illustrative rather than a claim
about the package's actual color, dimensions or shape.

The 31 photo-reviewed peripheral PCBs explicitly select a carrier/module overview
without invented component placement. Auto-detection now reserves the L298N
heatsink drawing for a named L298N; an A4988, DRV8833 or TB6612 is not identified
as that board merely because its description says “motor driver” or “H-bridge”.

## Source examples and exceptions

Per-record appearance comments identify the photo/product source in
[`parts/boards/`](../packages/core/src/parts/boards/), alongside the separate
electrical references. Source examples include:

- [Seeed XIAO RP2040](https://wiki.seeedstudio.com/XIAO-RP2040/) and the other
  model-specific XIAO guides: black boards, checked individually.
- [ST Nucleo-64 manual](https://www.st.com/resource/en/user_manual/um1724-stm32-nucleo64-boards-mb1136-stmicroelectronics.pdf):
  board figures and the separately documented factory header configuration.
- [Pico 2 datasheet](https://datasheets.raspberrypi.com/pico/pico-2-datasheet.pdf):
  green PCB and the named non-wireless assembly.
- [Adafruit ADS1115 #1085](https://www.adafruit.com/product/1085) and
  [DS3231 #3013](https://www.adafruit.com/product/3013): the selected QT ADC is
  black while the RTC breakout is blue; a brand name does not determine color.
- [SparkFun HX711 SEN-13879](https://www.sparkfun.com/products/13879): the named
  carrier is distinct from a bare HX711 chip or an unspecified clone.

Some Espressif appearance references show a related board revision: C5 v1.1 for
the v1.2 electrical profile, C61 v1.1 for v2.0, H2 v1.2 for v1.3, and the P4X
mixed v1.7 schematic/v1.6 PCB reference bundle. Those photographs support only a
coarse color; they do not verify the selected revision's component placement.
Per-record electrical sources and pinout revision restrictions remain unchanged.

Fresh product-photo lookups failed for the AZ-Delivery MAX7219 assembly and
Waveshare NRF24L01 RF Board. Their existing manufacturer documents remain; no
color was inferred from a similar clone. The 1N5819 already uses a diode symbol.
The seven inherited generic peripheral carriers are GY-521, BME280 breakout,
HC-SR04, SSD1306 OLED, ST7789 TFT, L298N and the one-channel relay module.

## What the drawings and checks establish

Header and package drawings remain **schematic wiring overviews**, not physical
footprints, fabrication files or exact component-placement drawings. Connector
identities and terminal ordering carry the wiring meaning; spacing and decorative
IC shapes are illustrative. Production lots, clones and fitted options can differ.

Validation passed **1,308 tests across 97 files**, workspace typechecks and
production/demo builds. A comparison against the preceding implementation covered
all 127 records: terminal data, voltage domains, ratings, firmware mappings, pin
restrictions, functional capabilities and simulation results were unchanged.
Registered package artwork is now discoverable where a generic fallback was used.

The subsequent label review uses compact authored pin names and shared canvas/SVG
placement. Chromium geometry checks cover all 127 manufacturer records; 254 native
app cases across both themes found no text/control overlaps or label-placement
differences. Full endpoint, header-position and alias details remain available;
see [pin labels and canvas controls](canvas-controls.md).

This was a targeted appearance/source audit, not a fresh certification of every
electrical rating. The existing circuit tests and source work remain relevant,
with their documented scope. No physical hardware, firmware execution or new
peripheral protocol model was validated by this pass.
