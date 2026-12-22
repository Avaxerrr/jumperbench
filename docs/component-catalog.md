# Component catalog and presets

In v0.5.0, **217 cards** cover **252 stock presets**. Click a card to
configure a part and choose **Add**, or double-click for quick placement.
Try searching for `blue LED` or `10k resistor` to start with a specific
setting. Search also includes matching saved parts from **My Library**.

| Card | Choices |
| --- | --- |
| LED | Color swatches, custom color, diameter, forward voltage and maximum current |
| Resistor | Resistance, tolerance and power rating |
| Capacitor | Capacitance, type and voltage rating. The type determines polarity. |
| LiPo battery | 1S through 6S and capacity |
| RGB LED | Common anode or cathode, side terminals or four bottom leads |
| DC barrel jack | 5.5 × 2.1 or 5.5 × 2.5 mm, standard or switched |
| Terminal block and DIP switch | 2, 3 or 4 positions for blocks, 4 or 8 for switches |
| iFlight XING2 2207, EMAX ECO II 2207 and BETAFPV 1103 | Model-specific KV choices and ratings |
| Kingbright 1-digit and 4-digit displays | Common anode or cathode with the exact part number |
| LM78xx | LM7805 or LM7812 |

Select a manufacturer preset to load the specifications for that exact
variant. LED color and package size are starting estimates. Check the actual
dimensions and electrical ratings for the part you have.

To change a placed part, select it on the canvas and choose another
**Catalog preset** in the inspector. Review the details and choose
**Apply preset** to load its stock settings and pin layout. This replaces
custom settings on that part. JumperBench blocks changes that would
disconnect a wire. For example, a switched jack with a wire on its switch
terminal cannot become a standard jack until you move or remove that wire.

### For MCP clients

Use `get_jumperbench_reference` with the `components` topic. A broad lookup
groups presets under `variants`. Query an exact part for details. Keep the
individual template ID as the board's `catalogId`. Existing diagrams retain
their original IDs. To switch an existing stock part to another preset in the
same family, use an `edit_wiring_diagram` revision-checked edit such as
`"updateBoards": [{"id":"motor","catalogId":"emax/eco-ii-2207-1900kv"}]`.
Review the new preset's properties. A change that would drop a connected
terminal is rejected.

## Implemented coverage

The catalog includes 131 board and module profiles. Different board revisions
and clones can have different pinouts. Match the model and revision before wiring.

Search **Add Part** or **Quick Add** for `drone`, `FPV`, `robotics`, `IoT`, a
part number or a motor size and winding. A manufacturer name identifies a linked
reference. **Generic** denotes a configurable layout or example. **Custom** marks
items saved to My Library. Check [power coverage](catalog-power-coverage.md) and
the 3D dimension source separately.

| Catalog tabs | Added parts and references |
| --- | --- |
| Actuators, MCUs, Modules | [Brushless motors](motors-power.md), [flight controllers and ESCs](flight-parts.md). Search for `drone` across tabs. |
| Power | [LiPo packs, BEC, power distribution and MB102](motors-power.md), [LM7805 and LM7812](kit-ics.md) |
| Connectors, Active, Sensors | [Barrel inputs, four-lead RGB LEDs, 1N4148, optical parts and tilt switches](kit-essentials.md), [bridge rectifier](motors-power.md) |
| Passives, Actuators | [Tactile switches and trimmers](kit-essentials.md), [DIP switches, crystal and speaker](kit-passives.md) |
| ICs, Displays | [Timers, amplifiers, comparator, driver, logic, seven-segment displays and LED bar](kit-ics.md) |

Coverage includes the selected ESP32/ESP8266, Pico, STM32, XIAO, Arduino, Teensy and
Linux SBC/carrier profiles; GNSS and environmental/measurement sensors; displays,
storage, buses, radios, motor drivers, power and protection references; and generic
input, passive and construction models. Exact assemblies and bare ICs remain
separate entries. Source links and model restrictions are recorded with each part.

## Earlier expansion checks

The December 10 review of 184 entries passed **1,308 tests across 97 files**, workspace typechecks, catalog
validation, production/demo builds and demo isolation/version checks. Native
browser checks exercised 37 representative Add Part flows, 15 integration checks
and seven targeted breadboard checks, including both themes, custom sizing,
interior socket wiring, persistence and mobile search, with zero recorded errors.
The ICM-42688-P follow-up also passed four targeted browser checks for native
search/Add Part, fourteen-pad rendering, both themes, persistence and mobile layout.

Nine production MCP project workflows covered 33 discovery queries, 53 parts,
143 wires, 18 HTML and 18 SVG exports, nine edits and nine server-restart reloads.
These verify wiring, state, exports and supported DC approximations. They do not
execute firmware, peripheral protocols or physical hardware. The SG90 signal-level
warning in the climate fixture remains visible.

SBCs, Teensy and stock NUCLEO-G431KB use passive header references where required.
Other selected controllers can use the static GPIO approximation; unverified
firmware language mappings stay disabled. Physical duplicate contacts are bonded
without adding independent GPIO drivers. Module-specific power domains, reserved
pins, stock links, output-only rails and legacy/discontinued status remain explicit.

The partial SunFounder ULN2003 carrier research is withheld because its internal
motor/jumper mapping is unverified. The verified TI ULN2003A DIP and named
Keyestudio motor leads provide the documented wiring alternative. The owner
identified the earlier “ICP” shorthand as ICM-42688-P; its exact LGA-14 reference
is now included.

The earlier [appearance review](component-appearance.md) classifies the original 127 manufacturer
records, records 78 source-linked approximate colors and selects 37 neutral
package/assembly references. Appearance checks and
their remaining source gaps are separate from electrical validation.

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
- [x] Expose switch and motor presets: the expansion adds SPST, SPDT, limit and
  reed contacts plus an editable DC motor preset. SPDT uses actual COM/NC/NO
  changeover paths rather than a two-terminal switch approximation.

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
| STM32 | [x] NUCLEO-F401RE MB1136-F401RE-C04; [x] NUCLEO-G431KB MB1430-G431KBT6-A02 | Prefer documented ST boards over an unspecified Blue/Black Pill clone; the selected Arduino headers retain exact stock positions and ST-LINK/solder-link restrictions; unlisted Morpho/debug connectors remain outside this profile. [ST Nucleo boards](https://www.st.com/en/evaluation-tools/stm32-nucleo-boards.html), [MB1136 manual](https://www.st.com/resource/en/user_manual/dm00105823-nucleo-f401re-user-manual-stmicroelectronics.pdf) |
| XIAO | [x] ESP32C6; [x] ESP32C5; [x] RP2040; [x] RP2350; [x] SAMD21; [x] nRF52840; [x] RA4M1; [x] MG24 | Keep D-number aliases distinct from chip GPIOs; battery/USB/backfeed and bottom pads differ. Sense/Plus variants are separate assemblies. [Official Seeed index](https://wiki.seeedstudio.com/xiao_topic_page/) |
| ESP additions | [x] ESP32-C5-DevKitC-1 v1.2 N8R8; [x] ESP32-C61-DevKitC-1 v2.0 N8R2; [x] ESP8266-DevKitC V1 -02D-F | Current C5 docs include v1.2; old v1.1 remains indexed. Select current exact carrier/module, not a merged pinout. [C5 guide](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c5/index.html), [C61 guide](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c61/index.html), [ESP8266 guide](https://docs.espressif.com/projects/esp8266-rtos-sdk/en/latest/get-started/get-started-devkitc.html) |
| Arduino | [x] Mega 2560 Rev3 A000067; [x] UNO R4 Minima ABX00080 V1.2 | Adds larger AVR headers and a documented modern 5V board. Do not infer Nano/UNO interchangeability. [Arduino hardware documentation](https://docs.arduino.cc/hardware/) |
| Adjacent MCU | [x] Teensy 4.1 TEENSY41 main headers | Exact PJRC assembly/revision and supported language mapping required; a 3.3V controller is not necessarily 5V tolerant. [PJRC pinouts](https://www.pjrc.com/teensy/pinout.html) |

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
| Luckfox alternatives | [x] Pico Max RV1106G3; [x] Pico Ultra W RV1106G3 | Max has SPI NAND; Ultra W has eMMC and a different expansion/display arrangement. Pin mux and bank voltage require schematic review. [Max documentation](https://wiki.luckfox.com/Luckfox-Pico-Pro-Max/), [Ultra documentation](https://wiki.luckfox.com/Luckfox-Pico-Ultra/) |
| Adjacent SBCs | [x] Radxa ZERO 3W v1.12; [x] NanoPi NEO v1.4; [x] BeagleBone Black Rev C | Finite additional coverage after requested platforms. Board revisions, debug UART, analog voltage and eMMC/display pin reservations require independent review. [Radxa hardware](https://docs.radxa.com/en/zero/zero3/hardware-design/hardware-interface), [NanoPi documentation](https://wiki.friendlyelec.com/wiki/index.php/NanoPi_NEO), [BeagleBone documentation](https://docs.beagleboard.org/latest/boards/beaglebone/index.html) |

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
| Temperature | [x] DS18B20+ TO-92; [x] TMP36GT9Z TO-92; [x] Vishay NTCLE100E3103JB0 10kΩ NTC | Package orientation, pull-up, parasite power and thermistor curve matter. [DS18B20](https://www.analog.com/en/products/ds18b20.html) |
| Climate / pressure | [x] Adafruit SHT40 #4885; [x] BMP280 #2651 QT; [x] BME680 #3660 QT; [x] bare Aosong DHT22 four-pin | Sensor silicon is not a regulated 5V breakout. I2C address and pull-up rails depend on exact assembly. [Sensirion data sheets](https://sensirion.com/products/downloads), [Bosch downloads](https://www.bosch-sensortec.com/en/products/downloads) |
| Air quality | [x] Adafruit SCD41 #5190; [x] Plantower PMS5003 cable module | Supply/peak current and cable orientation; CO2 and particulate readings remain unmodelled. [SCD4x documentation](https://sensirion.com/products/downloads) |
| Light | [x] Adafruit CdS photocell #161 wiring reference; [x] Adafruit VEML7700 #4162 QT | LDR can use a declared resistive approximation; a digital lux sensor needs protocol support for readings |
| Presence / distance | [x] Panasonic EKMC1601111 bare PIR; [x] Adafruit regulated PIR #189 (selected component-back view); [x] Adafruit VL53L0X #3317 QT; [x] generic reed-contact preset; [x] legacy Allegro A3144EUA bare Hall switch | Open-drain outputs need pull-ups; configurable address and XSHUT do not imply protocol emulation. [VL53L0X data sheet](https://www.st.com/resource/en/datasheet/vl53l0x.pdf) |
| Motion / orientation | [x] Adafruit ADXL345 #1231 QT; [x] LSM6DSOX #4438; [x] TDK InvenSense ICM-42688-P LGA-14 | Existing MPU-6050 remains available. ICM-42688-P is a bare six-axis IMU, with separate VDD/VDDIO, externally grounded reserved pin 7 and a selected 3.3V I/O profile; no motion/protocol simulation. [LSM6DSOX data sheet](https://www.st.com/resource/en/datasheet/lsm6dsox.pdf), [ICM-42688-P DS-000347 rev 1.6](https://product.tdk.cn/system/files/dam/doc/product/sensor/mortion-inertial/imu/data_sheet/ds-000347-icm-42688-p-v1.6.pdf) |
| Measurement | [x] Adafruit ADS1115 #1085 QT; [x] INA219 #904 QT; [x] SparkFun HX711 SEN-13879; [x] generic four-wire 350Ω bridge load-cell reference | ADC/reference limits, shunt/bus rails and bridge excitation are distinct. [ADS1115](https://www.ti.com/product/ADS1115), [INA219](https://www.ti.com/product/INA219) |

The user's shorthand “F10S” and “N10S” is consistent with research targets
MAX-F10S and MAX-M10S, but **N10S is not added as a verified model or alias**.
The owner clarified “ICP” as **ICM-42688-P**. Its exact bare-chip profile is
included under `tdk/icm-42688-p-lga14`; no fictional ICP model/alias or unverified
breakout pinout is created. I2C address 0x68 assumes an external AD0 LOW strap;
the CS, pull-up, bypass and multiplexed interrupt/sync requirements are documented
with the part.

## Inputs, outputs and interfaces checklist

| Category | Finite additions | Scope |
| --- | --- | --- |
| Human input | [x] SPST switch; [x] SPDT switch; [x] limit switch; [x] rotary encoder + pushbutton; [x] analog joystick; [x] 4×4 matrix keypad | State/contact topology first; debounce and quadrature timing are not steady-state DC |
| Basic indication | [x] green/blue/yellow/white LEDs; [x] RGB common-cathode LED; [x] RGB common-anode LED; [x] existing active buzzer; [x] passive piezo | Keep pin polarity and passive piezo behavior distinct |
| Displays | [x] logical HD44780 1602 parallel; [x] SunFounder CN0295D PCF8574T LCD1602; [x] Seeed Grove TM1637 104030003 v1.0; [x] bare MAX7219CNG; [x] AZ-Delivery MAX7219 8×8 ten-contact display module; [x] bare WS2812B-V5/W 5050 pixel; [x] Adafruit ILI9341 #1770 v2 40-header | Wiring and load profiles initially; no fabricated pixels/characters. Existing SSD1306/ST7789 retained. [PCF8574](https://www.nxp.com/products/PCF8574AP) |
| Time / storage | [x] DS3231SN bare SOIC16; [x] Adafruit DS3231 RTC #3013 original carrier; [x] 24LC256-I/P DIP8; [x] SparkFun microSD Transflash BOB-00544 v1.4 | Battery charging circuitry, address, pull-ups and card logic voltage depend on assembly. [DS3231](https://www.analog.com/en/products/ds3231.html) |
| Expansion | [x] MCP23017-I/SP DIP28; [x] TCA9548APW TSSOP24; [x] PCA9685PW TSSOP28; [x] Adafruit PCA9685 #815 rev C servo carrier; [x] SN74HC595N DIP16; [x] SN74HC165N DIP16; [x] PCF8574N DIP16 | I2C mux channels must stay separate; PWM/shift registers are not transparent GPIO wires. [PCA9685](https://www.nxp.com/products/PCA9685) |
| Level translation | [x] Adafruit BSS138 #757 four-channel level-shifter carrier; [x] PCA9306DCTR SSOP8 | Open-drain translation is not a general push-pull level shifter. Keep voltage domains separate. [PCA9306](https://www.ti.com/product/PCA9306) |
| Wired links | [x] Adafruit USB-TTL serial cable #954 (5V supply / 3.3V logic); [x] MAX485CPA DIP8; [x] SN65HVD230D SOIC8; [x] MCP2515-I/P DIP18; [x] Adafruit MCP2515+CAN transceiver FeatherWing #5709 | Distinguish USB-UART from RS-232; termination, direction and 3.3V/5V logic differ. [MAX485](https://www.analog.com/en/products/max485.html) |
| Wireless / identity | [x] Waveshare nRF24L01 RF Board A; [x] Adafruit RFM95W #3072 LoRa carrier; [x] MFRC52202HN1 HVQFN32 bare reference; [x] Joy-IT SBC-RFID-RC522 SPI carrier | Wiring only until radio/RFID protocols exist; carrier supply and SPI/reset/IRQ are explicit |

## Motion, power and construction checklist

These are finite target families. Exact manufacturer carrier/SKU selection is a
release gate wherever generic modules lack a trustworthy universal pinout.

| Category | Finite targets | Required behavior |
| --- | --- | --- |
| Motion | [x] brushed DC motor preset; [x] Adafruit TB6612 #2448; [x] Pololu DRV8833 #2130; [x] ULN2003AN DIP16; [x] generic five-wire unipolar winding reference; [x] Keyestudio KS0140 28BYJ-48 5V color-lead reference; [x] Pololu A4988 #1182; [x] generic four-wire bipolar stepper reference | Motor winding resistance and driver truth tables may have DC approximations; no speed/torque/steps/thermal claims without models. [DRV8833](https://www.ti.com/product/DRV8833) |
| Load switching | [x] SunFounder TS0201 active-low relay carrier; [x] Omron G5LE-1 DC5 bare SPDT relay; [x] IRLZ44NPBF TO-220; [x] Vishay 4N35 DIP6 | Separate coil/contact domains, polarity, flyback paths and optocoupler isolation |
| Supplies | [x] four-AA battery pack; [x] USB 5V supply; [x] Pololu D36V6ALV #3798 adjustable buck and D24V5F5 #2843 fixed buck; [x] Adafruit PowerBoost 1000 Basic #2030 boost carrier; [x] TI LM1117MP-3.3 SOT223 | Input/output/ground semantics, regulator dropout and reverse power; current ratings need provenance |
| Batteries | [x] Adafruit USB LiPo Charger #259 v1.2; [x] separate TI BQ29700DSER bare protection-controller reference | Charging is not a battery voltage source; omit charging dynamics and state of charge unless modelled |
| Protection | [x] manual fuse reference; [x] resettable fuse reference; [x] Vishay 1N5819 DO41; [x] Vishay BZX55C5V1 DO35 Zener; [x] Vishay SMBJ5.0A SMB TVS reference | DC limits/continuity where meaningful; surge/thermal behavior remains unsupported |
| Construction | [x] 400-point breadboard; [x] 830-point split-rail breadboard; [x] logical 2/3/4-pin terminal blocks; [x] 1×4 header; [x] 2×20 header; [x] PH-style two-position logical connector pair (no universal mating-face/polarity claim) | Actual connected hole groups, rail splits and connector mating orientation; do not join all “power” or “ground” roles implicitly |
| Passive values | [x] resistor 330Ω/1kΩ/4.7kΩ/100kΩ; [x] ceramic capacitor 100nF/1µF; [x] electrolytic 10µF/470µF; [x] inductor DC winding reference | Variants share one family; capacitors are open at steady-state DC, inductive transients are unsupported |

Exact carriers and assembled displays above remain distinct from
implemented bare ICs; their supplies, headers and physical bonds are cataloged separately. A MAX7219 IC has no LED matrix attached; a DS3231 IC has no
battery holder; and PCA9685, MCP2515, SN65HVD230 and MFRC522 package references
do not supply a breakout's regulator, pull-ups, termination, connector or oscillator.
Generic winding and connector references do not establish an arbitrary motor's
ratings or a manufacturer's mechanical mating orientation. The separately named
KS0140 record selects its documented 5V assembly and color leads; the partially
verified SunFounder ULN2003 carrier is withheld from the shipped catalog. Bare GNSS
RF inputs and microSD socket contacts require a real compatible antenna/card;
those accessories are not independently modeled catalog entries.

## Architecture and validation gates

- [x] Keep existing IDs and physical terminal positions stable; new assemblies get new IDs.
- [x] Add a distinct SBC family with GPIO output controls off and
  `firmwareExport: false`. Controller identity is retained for wiring/safety, while
  the firmware generator explicitly excludes these boards. Omitting firmware
  mappings alone would still allow generic MCU constant inference.
- [x] Keep all fifteen SBC/carrier profiles reference-only: no automatic MCU
  USB source, forced GPIO drive, invented safe rail budget or active CPU claim.
  Their explicit models provide passive documented header continuity only; BeagleBone VDD_5V and SYS_5V remain separate rails;
  the capability value `simulation: model` must be read with that limitation.
- [x] Separate protocol/address metadata from required current figures:
  `BoardElectricalSpec` current fields are optional, so documented I2C addresses
  can be provided without inventing board draw. Missing draw remains unknown in
  budgets and does not create a generic simulated load.
- [x] Model true duplicate physical header contacts through explicit `bonds`,
  independently of function aliases. Restrict supply inference to documented
  input contacts where output-only regulator rails must not power a controller.
- [x] Do not use wire pass-through for active buffers, translators, I2C muxes or
  independent ADC channels without their documented directional/channel policy.
- [x] Verify raw package pin numbering and orientation against the package drawing;
  expose bare-module supply/enable/reference pins rather than a fictional breakout.
- [x] Validate registration, discovery/MCP pin IDs, aliases,
  exact header/package tables, voltage restrictions, firmware eligibility,
  continuity, actual supported simulation and persistence.
- [x] Review representative connector centers and labels in both themes and at default/custom
  sizes; test Add Part and saved circuits in an isolated owned preview.
- [x] Run catalog validation, relevant tests/typechecks, full checks and isolated
  production build before integrating a batch. Catalog preparation does not itself
  publish, flash hardware or restart an installation.

Per-instance I2C address selection and firmware-selected mux channels remain
outside the current bus model. Default/alternate address hints do not configure a
physical device or establish that a multi-sensor project is conflict-free. Raw
modules without a verified DC model stay wiring references: RF, backup, I/O and
core supplies are not collapsed into a fictitious generic load. Protocol, RF,
processor, mechanical, surge and thermal simulation remain separate future work.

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
