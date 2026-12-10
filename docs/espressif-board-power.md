# Espressif and XIAO ESP32 power models

These catalog entries now declare their supply routing, 3.3V conversion and GPIO
supply explicitly. An external load draws through those paths. A connected USB
supply replaces the workbench's optional USB source fixture, so the same input is
not supplied twice. Repeated named rail/ground terminals are connected without
renaming the existing contacts.

The models deliberately retain unknown assembly and auxiliary consumption. Their
default mode is **Firmware / assembly draw unspecified**. A working external rail
or GPIO does not establish a complete system wattage. The complete board includes
its processor/module, memory, radio, LEDs, USB bridge where fitted, and regulator
overhead. None of these entries is labeled as an independently measured assembly.

## Exact catalog scope

| Catalog assembly | Implemented power path | Primary reference and remaining conditions |
| --- | --- | --- |
| ESP32-DevKitC V4 WROOM-32E | USB isolation path → EXT_5V → AMS1117 linear 3.3V; external 5V/3V3 alternatives | [V4 schematic](https://dl.espressif.com/dl/schematics/esp32_devkitc_v4_sch.pdf), 2020-02-25. Fitted regulator manufacturer, thermal capacity and carrier draw need verification. |
| ESP32-C3-DevKitM-1 N4X | USB D1 → 5V → U2 SGM2212 linear 3.3V | [V1 schematic](https://dl.espressif.com/dl/schematics/SCH_ESP32-C3-DEVKITM-1_V1_20200915A.pdf). Stock links and onboard bridge/indicators; whole-board consumption is not module current. |
| ESP8684-DevKitM-1 H4X | USB D1 → 5V → U2 SGM2212 linear 3.3V | [v1.1 schematic](https://dl.espressif.com/dl/schematics/esp8684-devkitm-1-schematics_V1.1.pdf). This revision has discrete RGB channels; the earlier addressable-LED assembly is different. |
| ESP32-C6-DevKitC-1 N8 | Two USB isolation paths → 5V → U2 SGM2212 linear 3.3V | [v1.2 schematic](https://dl.espressif.com/dl/schematics/esp32-c6-devkitc-1-schematics_v1.2.pdf). Factory J5 fitted. Later LED/UART component substitutions are not assumed to provide the same measured draw. |
| ESP32-C61-DevKitC-1 N8R2 | Two DSS24 USB paths → 5V → U2 SGM2212 linear 3.3V | [v2.0 schematic](https://dl.espressif.com/dl/schematics/esp32-c61-devkitc-1-schematics_v2.0.pdf). Source-current recommendations do not specify actual running consumption. |
| ESP32-S3-DevKitC-1 N16R8 | UART/native USB isolation → 5V → U2 SGM2212 linear 3.3V | [v1.1 schematic](https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-DevKitC-1_V1.1_20221130.pdf). PSRAM, radio and RGB content materially affect assembly draw. |
| ESP32-S2-Saola-1M | USB → 5V → U5 SGM2212 linear 3.3V | [linked carrier schematic](https://dl.espressif.com/dl/schematics/ESP32-S2-SAOLA-1_V1.1_schematics.pdf) and [v1.2 guide](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s2/esp32-s2-saola-1/user_guide_v1.2.html). Keep physical board revisions identifiable. |
| ESP32-H2-DevKitM-1 N4S | Two USB paths → 5V → 3.3V LDO; stock J5 | [assembly guide](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32h2/esp32-h2-devkitm-1/user_guide.html). Carrier crystal population, USB bridge and LEDs require assembly-specific measurement. Regulator spare current remains unspecified. |
| ESP32-C5-DevKitC-1 N8R8 | Two USB diode paths → 5V → U2 SY8088AAC **switching buck** | [v1.2 schematic](https://dl.espressif.com/dl/schematics/SCH_ESP32-C5-DevkitC-1_V1.2_20250211.pdf). This is not an LDO. Its configured efficiency needs validation across load and input conditions. |
| ESP8266-DevKitC 02D-F | USB → EXT_5V → 3.3V linear conversion | [official guide](https://docs.espressif.com/projects/esp8266-rtos-sdk/en/latest/get-started/get-started-devkitc.html). Guide's 800mA figure is total LDO capability, shared with the module, not remaining external current. |
| ESP32-P4X Function EV, schematic v1.7 | Three USB inputs → selected 5V board rail → 3.3V buck; repeated J1 rails | [P4X guide](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32p4/esp32-p4x-function-ev-board/user_guide.html). Assumes physical power switch ON, stock links and USB device mode. Internal VDD_HP, software-controlled LDO_VO3/4 and Type-A host distribution are not emulated. Existing GPIO46–48 restrictions remain. |
| ESP32 DevKit V1 30-pin | Configured USB/VIN → assumed linear 3.3V → GPIO | Generic carrier. The linked module datasheet does not identify the board regulator or isolation. Manufacturer/BOM inspection is required; this is explicitly an unverified assembly assumption. |
| ESP32-C3 SuperMini | Configured USB/5V → assumed linear 3.3V → GPIO | Generic cloned carrier. Regulator identity, USB backfeed protection and available current vary; none is inferred from the ESP32-C3 chip datasheet. |
| XIAO ESP32C3 Rev1.0 | USB/VBUS → early-board linear 3.3V scenario | [board guide](https://wiki.seeedstudio.com/XIAO_ESP32C3_Getting_Started/). Current guide links a v1.3 schematic with changed power components. The model does not substitute those later parts for an unidentified earlier assembly. |
| XIAO ESP32S3 standard Rev1.0 | USB/VBUS → 3.3V **DC/DC** scenario | [v1.2 schematic and revision history](https://files.seeedstudio.com/wiki/SeeedStudio-XIAO-ESP32S3/res/XIAO_ESP32S3_SCH_v1.2.pdf). Edge header only, no Sense expansion/battery. It is not a generic 5V-to-3.3V LDO. |
| XIAO ESP32C6 standard | USB/VBUS → SGM6029C buck → edge 3V3/GPIO | [v1.0 schematic](https://files.seeedstudio.com/wiki/SeeedStudio-XIAO-ESP32C6/XIAO_ESP32_C6_v1.0_SCH_260114.pdf). Battery pads/charging are outside the existing header scope. |
| XIAO ESP32C5 standard | USB/VBUS → assumed selected TPS2116/TPS22916 path → SGM6029C buck | [v1.1 schematic](https://files.seeedstudio.com/wiki/XIAO_ESP32C5/res/Seeed_Studio_XIAO_ESP32C5.pdf). USB-only configuration, battery absent, load switches closed. Battery priority/handover and charger behavior remain outside this pinout model. |

Manufacturer-declared mutually exclusive USB, 5V-header and 3V3-header supply
groups are recorded on the ten official Espressif development carriers. USB ports
belong to the same group where both are allowed by the guide. A supply arriving
internally through a diode is not a second external feed. The P4X and XIAO entries
do not inherit this rule by name or family.

Those ten carriers explicitly allow an external regulated 3.3V source while their
5V converter input is unpowered. This runs the supplied logic/GPIO model without
pretending the regulator is generating power or boosting 3.3V back into5V. An
active regulator absorbing current remains a backfeed diagnostic. This optional
stage allowance is not applied to unidentified clones or XIAO output-only headers.

## Numerical assumptions

Diode paths use an estimated 0.1Ω resistance and, for the Espressif USB diode scenarios,
a 0.3V forward offset. XIAO VBUS/header connections are bidirectional copper ties;
external header power also energizes USB VBUS. The generic SuperMini configuration
likewise assumes an unprotected shared VBUS net. These are not zero-drop blocking
diodes. These are simplified path models, not diode I–V curves, USB
negotiation, exact fuse/selector protection or permissions to parallel supplies.

Converter output resistance is configured at 0.05Ω. Linear conversion conserves
output current upstream; switching examples use 85% path efficiency. Unknown
quiescent consumption remains explicit in the auxiliary unknown load instead of
being claimed as measured zero. GPIO uses the shared 25Ω output approximation.
Change these values to match characterized hardware before relying on losses.

Where included, the [SGM2212](https://www.sg-micro.com/product/SGM2212) 800mA,
[SY8088 family](https://www.silergy.com/productsview/sy20018aac) 1A and
[SGM6029C](https://www.sg-micro.com/product/SGM6029) 1A limits describe converter
component scope under its conditions. They do not subtract board own load or
establish a safe external current budget. Unidentified capacities are omitted.

## What needs hardware

Identify the fitted PCB/revision and supply method first. Measure complete-board
and rail consumption under identified firmware, radio, memory and LED states;
measure USB bridge/charger and regulator overhead separately where possible.
Record input/output voltages, load current, cable/contact drops, temperature,
equipment accuracy and thermal conditions. Use the board's documented current
measurement jumper when present, distinguishing module-only from whole-board
measurements. Repeat startup, sleep/wake and load steps with suitable instruments;
the DC scenarios do not establish waveform peaks or protection thresholds.

Seeed's published sleep-mode examples at **3.8V battery input** are not copied to
the **5V USB** input as identical current figures. Battery charging and source
selection require separate models and measurements. A changed clone regulator
requires a separate identified configuration rather than a family-wide rating.

The software tests exercise all seventeen canonical pinouts, external3V3 loads,
linear/switching input-current conservation, supplied GPIO draw, USB toggles and
every exposed USB power connector. Additional regressions cover valid alternative
3V3 inputs, prohibited simultaneous supplies, indirect external feeds, same-board
jumpers and raw VBUS reverse conduction. They establish the implemented model's
behavior and source accounting, not measured physical hardware accuracy.
