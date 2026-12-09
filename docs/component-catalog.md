# Component catalog coverage

This is an **implementation checklist**, reviewed on December 10, 2026.
Checked items describe implemented catalog coverage in the expansion checkout;
unchecked items are research or implementation work. These statuses do not claim
that a prepared change has been published or loaded into an existing installation.
The scope is representative project coverage, rather than every board revision,
memory option, clone, breakout or component sold under a similar name.

## Current expansion status

The first prepared expansion adds **24 records**, bringing the catalog to **64
selectable entries** and **22 registered families**: three Pico boards, eight XIAO
boards, three GNSS parts and ten SBC/carrier header references. Validation covered
776 tests across 76 files, catalog validation, typechecks and an isolated production
build. Browser checks cover the recorded MCU/GNSS flows; header simulation does
not establish physical SBC operation. Remaining checklist items continue separately.

## Historical baseline

At commit `339a2ab`, the baseline had **40 selectable catalog entries**: 33 family presets plus seven
manufacturer records not already represented by those presets. There are 22
manufacturer board/module records and 21 registered component families. These
counts describe different things; a generic family is not an exact hardware model.

- [x] MCU boards: Arduino UNO R3 and Nano V3; Raspberry Pi Pico; ESP32 DevKit V1,
  official DevKitC V4 WROOM-32E, ESP32-S2-Saola-1, ESP32-S3-DevKitC-1 N16R8,
  ESP8684-DevKitM-1 v1.1 H4X, ESP32-C3 SuperMini and official DevKitM-1 N4X,
  ESP32-C6-DevKitC-1 v1.2 N8, ESP32-H2-DevKitM-1, current ESP32-P4X Function EV;
  Seeed XIAO ESP32C3 and ESP32S3.
- [x] Modules: GY-521/MPU-6050, BME280 breakout, HC-SR04, SSD1306 0.96-inch OLED,
  ST7789 1.3-inch TFT, L298N module and one-channel 5V relay module.
- [x] Generic presets: I2C sensor, resistor 220Ω/10kΩ, red LED, 100µF capacitor,
  1N4007, NPN transistor, N-channel MOSFET, button, buzzer, 10kΩ potentiometer,
  SG90 servo, 9V/LiPo/18650 batteries, bench PSU, 3.3V regulator and rail bus.
- [ ] Expose useful switch and motor presets: their registered families currently
  have no selectable templates. A two-terminal SPST preset fits the existing
  switch model; SPDT requires an actual three-terminal contact model.

The existing relay's carrier identity/polarity and the motor's simplified
resistive model need review before using them as templates for larger families.
Catalog presence does not establish accurate timing, protocol or mechanical
simulation.

## Support descriptions

Use independent capabilities instead of a single “fully supported” label:

| Capability | What must be demonstrated |
| --- | --- |
| Wiring reference | Exact assembly, physical terminal order, stable IDs, aliases, voltage domains and restrictions |
| DC model | Documented steady-state approximation, conductive paths, polarity and meaningful controls |
| Firmware constants | Verified mapping for each offered language; constants do not execute firmware |
| Protocol simulation | Only when a specific protocol model exists; I2C/SPI/UART labels alone do not qualify |
| Hardware operation | Explicit registered adapter and separate tested hardware workflow |

An unmodelled sensor can be useful as a wiring reference. It must not appear to
produce measured readings. A Linux SBC wiring profile does not boot Linux,
configure a device tree, execute Python, or emulate its processor or peripherals.

## Controller checklist

The next batches cover all platforms explicitly requested, with a small number
of additional controllers that broaden voltage, connector and firmware coverage.
Each model needs an exact revision/SKU and schematic review before registration.

| Batch | Finite representative additions | Scope and source |
| --- | --- | --- |
| Pico | [x] Pico W SC0918; [x] Pico 2 SC1631; [x] Pico 2 W SC1633 | Header/debug-port differences, VSYS/VBUS/3V3_EN and wireless pin sharing. [Official Pico documentation](https://www.raspberrypi.com/documentation/microcontrollers/pico-series.html) |
| STM32 | [ ] NUCLEO-F401RE MB1136; [ ] NUCLEO-G431KB | Prefer documented ST boards over an unspecified Blue/Black Pill clone; preserve Arduino and Morpho connector positions and ST-LINK/solder-link restrictions. [ST Nucleo boards](https://www.st.com/en/evaluation-tools/stm32-nucleo-boards.html), [MB1136 manual](https://www.st.com/resource/en/user_manual/dm00105823-nucleo-f401re-user-manual-stmicroelectronics.pdf) |
| XIAO | [x] ESP32C6; [x] ESP32C5; [x] RP2040; [x] RP2350; [x] SAMD21; [x] nRF52840; [x] RA4M1; [x] MG24 | Keep D-number aliases distinct from chip GPIOs; battery/USB/backfeed and bottom pads differ. Sense/Plus variants are separate assemblies. [Official Seeed index](https://wiki.seeedstudio.com/xiao_topic_page/) |
| ESP additions | [ ] ESP32-C5-DevKitC-1; [ ] ESP32-C61-DevKitC-1; [ ] ESP8266-DevKitC | Current C5 docs include v1.2; old v1.1 remains indexed. Select current exact carrier/module, not a merged pinout. [C5 guide](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c5/index.html), [C61 guide](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c61/index.html), [ESP8266 guide](https://docs.espressif.com/projects/esp8266-rtos-sdk/en/latest/get-started/get-started-devkitc.html) |
| Arduino | [ ] Mega 2560 Rev3; [ ] UNO R4 Minima | Adds larger AVR headers and a documented modern 5V board. Do not infer Nano/UNO interchangeability. [Arduino hardware documentation](https://docs.arduino.cc/hardware/) |
| Adjacent MCU | [ ] Teensy 4.1 | Exact PJRC assembly/revision and supported language mapping required; a 3.3V controller is not necessarily 5V tolerant. [PJRC pinouts](https://www.pjrc.com/teensy/pinout.html) |

The finite expansion does not silently grow to every new product. XIAO Sense/Plus,
nRF54L15/nRF54LM20A/STM32C5, ESP32-S31/ESP-Mosaico, alternate antenna modules,
cloned Pill boards and keyboard-format Linux computers are separate follow-up
decisions. Their existence is not a reason to label the current set complete.

## Linux SBC and compute-module checklist

| Batch | Representative models | Required distinctions |
| --- | --- | --- |
| First SBC profiles | [x] Raspberry Pi 5; [x] Raspberry Pi Zero 2 W; [x] Orange Pi Zero 3; [x] Orange Pi 5 Plus; [x] Luckfox Pico Plus | Wiring reference only; physical-position IDs, explicit chip-GPIO aliases, no MCU firmware export or simulated GPIO output |
| Raspberry Pi compatibility | [x] Raspberry Pi Zero W; [x] Raspberry Pi 3 Model B+; [x] Raspberry Pi 4 Model B | Similar 40-position header does not make power, UART, camera cables or board outline identical. [Official hardware documentation](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html) |
| Compute carriers | [x] CM4 + official CM4IO; [x] CM5 + official CM5IO | Catalog the assembled carrier separately from the bare module. Do not attach a 40-pin header to the module itself. Carrier power, GPIO_VREF, storage and camera/display connections matter. [Official Compute Module documentation](https://www.raspberrypi.com/documentation/computers/compute-module.html) |
| Luckfox alternatives | [ ] Pico Max; [ ] Pico Ultra W | Max has SPI NAND; Ultra W has eMMC and a different expansion/display arrangement. Pin mux and bank voltage require schematic review. [Max documentation](https://wiki.luckfox.com/Luckfox-Pico-Pro-Max/), [Ultra documentation](https://wiki.luckfox.com/Luckfox-Pico-Ultra/) |
| Adjacent SBCs | [ ] Radxa ZERO 3W; [ ] NanoPi NEO v1.4; [ ] BeagleBone Black Rev C | Finite additional coverage after requested platforms. Board revisions, debug UART, analog voltage and eMMC/display pin reservations require independent review. [Radxa hardware](https://docs.radxa.com/en/zero/zero3/hardware-design/hardware-interface), [NanoPi documentation](https://wiki.friendlyelec.com/wiki/index.php/NanoPi_NEO), [BeagleBone documentation](https://docs.beagleboard.org/latest/boards/beaglebone/index.html) |

Orange Pi's [Zero 3 manual page](https://www.orangepi.org/orangepiwiki/index.php/Orange_Pi_Zero_3)
and [5 Plus manual page](https://www.orangepi.org/orangepiwiki/index.php/Orange_Pi_5_Plus)
are the intended primary references. If unavailable during authoring, obtain an
identifiable manufacturer-authored schematic/manual and independently verify the
header; never substitute Raspberry Pi GPIO numbers. Zero 3's main header has 26
positions, while 5 Plus has 40.

SBC profiles must distinguish physical position, SoC pad name, alternate function,
and Linux gpiochip/line numbering. Linux numbering and enabled functions depend
on the OS/kernel/device tree. A debug UART may be occupied by the boot console.
Raspberry Pi 5 uses RP1; older BCM-numbered GPIO aliases do not imply the same
software GPIO implementation. Camera/DSI FFC pitch, pin count and contact side
need explicit cable models before those ports become connectable.

## Sensor and navigation checklist

Exact breakout assemblies and bare packages are separate entries. The part name
below selects a research target; it does not specify a universal clone pinout.

| Project need | Finite target set | Important modeling boundary / primary source |
| --- | --- | --- |
| GNSS | [x] u-blox MAX-F10S-00B-00 bare 18-pad LCC; [x] MAX-M10S-00B-01 bare 18-pad LCC; [x] SparkFun MAX-M10S GPS-18037 breakout | Separate VCC, V_IO, backup, RF/antenna and timepulse; no fictitious position fix. [MAX-F10S](https://www.u-blox.com/en/product/max-f10s-module), [MAX-M10S data sheet](https://content.u-blox.com/sites/default/files/MAX-M10S_DataSheet_UBX-20035208.pdf) |
| Temperature | [ ] DS18B20 TO-92; [ ] TMP36 TO-92; [ ] 10kΩ NTC | Package orientation, pull-up, parasite power and thermistor curve matter. [DS18B20](https://www.analog.com/en/products/ds18b20.html) |
| Climate / pressure | [ ] SHT40 breakout; [ ] BMP280 breakout; [ ] BME680 breakout | Sensor silicon is not a regulated 5V breakout. I2C address and pull-up rails depend on exact assembly. [Sensirion data sheets](https://sensirion.com/products/downloads), [Bosch downloads](https://www.bosch-sensortec.com/en/products/downloads) |
| Air quality | [ ] SCD41 breakout; [ ] PMS5003 cable module | Supply/peak current and cable orientation; CO2 and particulate readings remain unmodelled. [SCD4x documentation](https://sensirion.com/products/downloads) |
| Light | [ ] LDR; [ ] VEML7700 breakout | LDR can use a declared resistive approximation; a digital lux sensor needs protocol support for readings |
| Presence / distance | [ ] documented PIR carrier; [ ] VL53L0X breakout; [ ] reed switch; [ ] A3144-type Hall switch | Open-drain outputs need pull-ups; configurable address and XSHUT do not imply protocol emulation. [VL53L0X data sheet](https://www.st.com/resource/en/datasheet/vl53l0x.pdf) |
| Motion / orientation | [ ] ADXL345 breakout; [ ] LSM6DSOX breakout | Existing MPU-6050 remains available; choose a newer documented complementary IMU. [LSM6DSOX data sheet](https://www.st.com/resource/en/datasheet/lsm6dsox.pdf) |
| Measurement | [ ] ADS1115 breakout; [ ] INA219 breakout; [ ] HX711 + four-wire load cell | ADC/reference limits, shunt/bus rails and bridge excitation are distinct. [ADS1115](https://www.ti.com/product/ADS1115), [INA219](https://www.ti.com/product/INA219) |

The user's shorthand “F10S” and “N10S” is consistent with research targets
MAX-F10S and MAX-M10S, but **N10S is not added as a verified model or alias**.
“ICP” remains unidentified; no part, guessed full name or alias is created from
it. Identification needs an exact model or product reference. This does not block
the other catalog categories.

## Inputs, outputs and interfaces checklist

| Category | Finite additions | Scope |
| --- | --- | --- |
| Human input | [ ] SPST switch; [ ] SPDT switch; [ ] limit switch; [ ] rotary encoder + pushbutton; [ ] analog joystick; [ ] 4×4 matrix keypad | State/contact topology first; debounce and quadrature timing are not steady-state DC |
| Basic indication | [ ] green/blue/yellow/white LEDs; [ ] RGB common-cathode LED; [ ] RGB common-anode LED; [ ] active buzzer; [ ] passive piezo | Keep pin polarity and passive piezo behavior distinct |
| Displays | [ ] HD44780-compatible 1602 parallel; [ ] exact PCF8574-backed 1602 carrier; [ ] TM1637 four-digit module; [ ] MAX7219 8×8 module; [ ] WS2812B pixel; [ ] documented ILI9341 breakout | Wiring and load profiles initially; no fabricated pixels/characters. Existing SSD1306/ST7789 retained. [PCF8574](https://www.nxp.com/products/PCF8574AP) |
| Time / storage | [ ] DS3231 RTC breakout; [ ] 24LC256 EEPROM; [ ] documented SPI microSD breakout | Battery charging circuitry, address, pull-ups and card logic voltage depend on assembly. [DS3231](https://www.analog.com/en/products/ds3231.html) |
| Expansion | [ ] MCP23017; [ ] TCA9548A; [ ] PCA9685 carrier; [ ] 74HC595 DIP; [ ] 74HC165 DIP | I2C mux channels must stay separate; PWM/shift registers are not transparent GPIO wires. [PCA9685](https://www.nxp.com/products/PCA9685) |
| Level translation | [ ] BSS138 two-channel I2C carrier; [ ] PCA9306 | Open-drain translation is not a general push-pull level shifter. Keep voltage domains separate. [PCA9306](https://www.ti.com/product/PCA9306) |
| Wired links | [ ] 3.3V USB-UART carrier; [ ] MAX485 DIP/reference carrier; [ ] SN65HVD230 CAN carrier; [ ] MCP2515 CAN controller carrier | Distinguish USB-UART from RS-232; termination, direction and 3.3V/5V logic differ. [MAX485](https://www.analog.com/en/products/max485.html) |
| Wireless / identity | [ ] nRF24L01+ module; [ ] documented SX1276 LoRa carrier; [ ] MFRC522 reference carrier | Wiring only until radio/RFID protocols exist; carrier supply and SPI/reset/IRQ are explicit |

## Motion, power and construction checklist

These are finite target families. Exact manufacturer carrier/SKU selection is a
release gate wherever generic modules lack a trustworthy universal pinout.

| Category | Finite targets | Required behavior |
| --- | --- | --- |
| Motion | [ ] brushed DC motor preset; [ ] TB6612FNG carrier; [ ] DRV8833 carrier; [ ] ULN2003A DIP/carrier + 28BYJ-48; [ ] A4988 carrier + bipolar stepper | Motor winding resistance and driver truth tables may have DC approximations; no speed/torque/steps/thermal claims without models. [DRV8833](https://www.ti.com/product/DRV8833) |
| Load switching | [ ] documented active-low relay carrier; [ ] bare SPDT relay; [ ] logic-level N-MOSFET exact package; [ ] 4N35 DIP | Separate coil/contact domains, polarity, flyback paths and optocoupler isolation |
| Supplies | [ ] AA battery pack; [ ] USB 5V supply; [ ] documented adjustable buck carrier; [ ] documented boost carrier; [ ] LDO 3.3V exact package | Input/output/ground semantics, regulator dropout and reverse power; current ratings need provenance |
| Batteries | [ ] documented Li-ion charger carrier; [ ] separate protection/BMS reference | Charging is not a battery voltage source; omit charging dynamics and state of charge unless modelled |
| Protection | [ ] fuse; [ ] resettable fuse; [ ] Schottky diode; [ ] Zener diode; [ ] TVS reference | DC limits/continuity where meaningful; surge/thermal behavior remains unsupported |
| Construction | [ ] 400-point breadboard; [ ] 830-point split-rail breadboard; [ ] 2/3/4-pin terminal blocks; [ ] 1×4 header; [ ] 2×20 header; [ ] JST-PH two-pin connector pair | Actual connected hole groups, rail splits and connector mating orientation; do not join all “power” or “ground” roles implicitly |
| Passive values | [ ] resistor 330Ω/1kΩ/4.7kΩ/100kΩ; [ ] ceramic capacitor 100nF/1µF; [ ] electrolytic 10µF/470µF; [ ] inductor reference | Variants share one family; capacitors are open at steady-state DC, inductive transients are unsupported |

## Architecture and validation gates

- [ ] Keep IDs and physical terminal positions stable; new assemblies get new IDs.
- [x] Add a distinct SBC family with GPIO output controls off and
  `firmwareExport: false`. Controller identity is retained for wiring/safety, while
  the firmware generator explicitly excludes these boards. Omitting firmware
  mappings alone would still allow generic MCU constant inference.
- [x] Keep the first ten SBC/carrier profiles reference-only: no automatic MCU
  USB source, forced GPIO drive, invented safe rail budget or active CPU claim.
  Their explicit model provides passive common header rail/ground continuity only;
  the capability value `simulation: model` must be read with that limitation.
- [x] Separate protocol/address metadata from required current figures:
  `BoardElectricalSpec` current fields are optional, so documented I2C addresses
  can be provided without inventing board draw. Missing draw remains unknown in
  budgets and does not create a generic simulated load.
- [ ] Represent per-instance addresses and mux bus channels before promising
  conflict-free multi-sensor projects. A default/alternate address hint is not a
  complete bus configuration or device model.
- [ ] Extend low-voltage/raw-module DC modeling beyond the legacy generic
  breakout fallback only with verified per-model behavior. The added bare GNSS
  entries use wiring references rather than collapsing RF, backup, I/O and core
  supply domains into one fictitious load.
- [ ] Do not use wire pass-through for active buffers, translators, I2C muxes or
  independent ADC channels without their documented directional/channel policy.
- [ ] Verify raw package pin numbering and orientation against the package drawing;
  expose bare-module supply/enable/reference pins rather than a fictional breakout.
- [ ] For every batch: validate registration, discovery/MCP pin IDs, aliases,
  exact header/package tables, voltage restrictions, firmware eligibility,
  continuity, actual supported simulation and persistence.
- [ ] Review connector centers and labels in both themes and at default/custom
  sizes; test Add Part and saved circuits in an isolated owned preview.
- [ ] Run catalog validation, relevant tests/typechecks, full checks and isolated
  production build before integrating a batch. Catalog preparation does not itself
  publish, flash hardware or restart an installation.

Use end-to-end reference circuits as the completion test: climate station,
CO2/particulate monitor, GNSS logger, load-cell scale, battery-powered sensor,
two-motor rover, stepper/limit-switch assembly, and a Linux SBC with an external
ADC and mixed-voltage peripheral. Each should be wireable without inventing a
missing supply, connector, interface or protection part. They need not claim
firmware or protocol emulation.

Catalog data and reusable vector artwork increase bundle size approximately with
the records added. Keep datasheets, OS images, firmware binaries, generated PDFs
and demonstration circuits out of runtime payloads. Broad MCP discovery should
retain compact summaries and return pin lists only for narrow queries; measure
token/bundle changes instead of assuming the catalog is free.

The [Arduino Starter Kit](https://store.arduino.cc/products/arduino-starter-kit-multi-language)
provides a useful project-coverage cross-check for basic construction, inputs,
indication, motor drive and displays. This checklist uses documented project
needs, not sales or popularity rankings.
