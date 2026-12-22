# Catalog power coverage

Generated from the registered catalog by `node scripts/validate-power-coverage.mjs --write-docs` after `npm run build:core`.

The catalog contains **252 entries**, including **151 explicit power-profile defaults**. Every entry has a support classification. Unknown consumption stays visible. The counts describe model coverage only.

| Support | Entries | Meaning |
| --- | ---: | --- |
| DC modeled | 91 | An implemented component/source/path model uses its configured parameters. |
| Estimated | 113 | Configured or legacy scenario assumptions; inspect conditions and incomplete ports. |
| Wiring reference | 24 | Pinout/passive contacts without a complete consumption model. |
| Unknown | 24 | Consumption data is not supplied, including explicitly unknown rail allocations. |

`Complete` below means the declared power scope is implemented under its assumptions. It does not establish physical tolerances, safe current capacity, firmware behavior or a successful bench measurement. A manufacturer reference may document only the pinout; it does not automatically verify consumption.

## Selected model data

- [Espressif carriers](espressif-board-power.md) and [other MCU/SBC assemblies](mcu-sbc-board-power.md) have authored input, conversion and exposed output paths. Own consumption and safe output capacity remain unknown where no matching assembly data exists.
- [Peripheral models](peripheral-power-models.md) distinguish known chip contributions, selected current scenarios and unknown carrier overhead. [VIN/signal domains](peripheral-vin-domains.md) retain separate output and host-bus restrictions; SCD41 has separately sourced3.3V/5V scenarios.
- [Passive DC models](passive-dc-models.md) use configured resistance, diode or winding calculations without claiming optical, magnetic, transient or thermal device characterization.
- Pololu D24V5F5 and D36V6ALV use [manufacturer specifications](https://www.pololu.com/product/2843/specs) and the [adjustable-board guide](https://www.pololu.com/product/3798). Fixed efficiency, output resistance and conservative headroom are explicit editable estimates; advertised current capability depends on voltage/cooling. The adjustable board's5V software scenario is not a factory trimmer setting.
- [PowerBoost1000 Basic](https://www.adafruit.com/product/2030) models enabled5.2V conversion and its stated5mA enabled/indicator quiescent current. Conversion-path efficiency is configured separately. Charging and EN/LBO transfer are not implied.
- [TI LM1117](https://www.ti.com/lit/ds/symlink/lm1117.pdf) uses a linear-current model with typical5mA quiescent draw and1.2V configured headroom. Package/PCB thermal conditions still determine achievable current.
- Bare MAX-M10S and MAX-F10S scenarios use separately tabulated VCC/V_IO currents from [u-blox M10 R08](https://content.u-blox.com/sites/default/files/MAX-M10S_DataSheet_UBX-20035208.pdf) and [F10 R03](https://content.u-blox.com/sites/default/files/documents/MAX-F10S_DataSheet_UBXDOC-963802114-12732.pdf). Their3.0V/25°C typical figures are approximations in the selected3.3V integration scenario, not maximum/startup ratings. Backup/current switching remains unknown.
- [ICM-42688-P DS-000347 rev1.6](https://product.tdk.cn/system/files/dam/doc/product/sensor/mortion-inertial/imu/data_sheet/ds-000347-icm-42688-p-v1.6.pdf) reports combined typical mode currents at1.8V. Both independent rail currents remain unknown because the table does not provide a verified split or peak maximum.
- Generic sensor/display entries with older current figures carry them forward as explicitly estimated scenarios. This does not promote chip data into an exact breakout-board rating. Generic buck/boost/SOC starters are synthetic user-configured examples.

See [electrical power profiles](electrical-power-profiles.md) for applicability, interpretation and numerical limits.

## Complete catalog inventory

| Component | Support | Declared profile | Complete | Reference / model source |
| --- | --- | --- | --- | --- |
| ESP32-S3-DevKitC-1 (N16R8) | Partial DC model | system | Incomplete | [Reference](https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-DevKitC-1_V1.1_20221130.pdf) |
| Seeed XIAO ESP32-C3 | Partial DC model | system | Incomplete | [Reference](https://wiki.seeedstudio.com/XIAO_ESP32C3_Getting_Started/) |
| Seeed XIAO ESP32-S3 | Partial DC model | system | Incomplete | [Reference](https://files.seeedstudio.com/wiki/SeeedStudio-XIAO-ESP32S3/res/XIAO_ESP32S3_SCH_v1.2.pdf) |
| ESP32 DevKit V1 (30-Pin) | Partial DC model | system | Incomplete | [Reference](https://www.espressif.com/sites/default/files/documentation/esp32-wroom-32_datasheet_en.pdf) |
| Arduino Uno R3 | Partial DC model | system | Incomplete | [Reference](https://docs.arduino.cc/resources/schematics/A000066-schematics.pdf) |
| Arduino Nano V3 | Partial DC model | system | Incomplete | [Reference](https://docs.arduino.cc/resources/schematics/A000005-schematics.pdf) |
| Raspberry Pi Pico | Partial DC model | system | Incomplete | [Reference](https://datasheets.raspberrypi.com/pico/pico-datasheet.pdf) |
| ESP32-C3 SuperMini | Partial DC model | system | Incomplete | [Reference](https://documentation.espressif.com/esp32-c3_datasheet_en.pdf) |
| GY-521 (MPU-6050 IMU) | Estimated DC | load | Under assumptions | [Configured model](../packages/core/src/parts/boards/invensense--mpu6050-gy521.ts) |
| BME280 Sensor | Estimated DC | load | Under assumptions | [Configured model](../packages/core/src/parts/boards/bosch--bme280-breakout.ts) |
| HC-SR04 Ultrasonic | Estimated DC | load | Under assumptions | [Configured model](../packages/core/src/parts/boards/hc--hc-sr04.ts) |
| I2C Sensor Module | Power unknown | Existing / none | Incomplete | [Configured model](../packages/core/src/parts/sensor/definition.ts) |
| 0.96" OLED (SSD1306) | Estimated DC | load | Under assumptions | [Configured model](../packages/core/src/parts/boards/solomon--ssd1306-oled-096.ts) |
| 1.3" IPS TFT (ST7789) | Estimated DC | load | Under assumptions | [Configured model](../packages/core/src/parts/boards/sitronix--st7789-tft-13.ts) |
| PMIC source priority and rail sequence (configured) | Estimated DC | system | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/tps65217.pdf) |
| Buck / step-down converter (configured) | Estimated DC | converter | Under assumptions | [Configured model](../packages/core/src/parts/module/definition.ts) |
| Boost / step-up converter (configured) | Estimated DC | converter | Under assumptions | [Configured model](../packages/core/src/parts/module/definition.ts) |
| Power Rail | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/rail/definition.ts) |
| Battery pack (configured SOC) | Estimated DC | battery | Under assumptions | [Configured model](../packages/core/src/parts/battery/definition.ts) |
| 4×AA battery pack | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/battery/definition.ts) |
| 9V Battery | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/battery/definition.ts) |
| 3.7V LiPo Pouch (1S) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/battery/definition.ts) |
| 2S LiPo pack (7.4V) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/battery/definition.ts) |
| 3S LiPo pack (11.1V) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/battery/definition.ts) |
| 4S LiPo pack (14.8V) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/battery/definition.ts) |
| 5S LiPo pack (18.5V) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/battery/definition.ts) |
| 6S LiPo pack (22.2V) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/battery/definition.ts) |
| 3.7V 18650 Cell | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/battery/definition.ts) |
| USB-PD negotiated source (configured) | Estimated DC | system | Under assumptions | [Reference](https://www.usb.org/sites/default/files/D2T2-1%20-%20USB%20Power%20Delivery.pdf) |
| PoE negotiated source (configured) | Estimated DC | system | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/tps2373.pdf) |
| USB5V supply | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/psu/definition.ts) |
| Bench Power Supply | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/psu/definition.ts) |
| 3.3V Regulator | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/regulator/definition.ts) |
| Resistor (330Ω) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/resistor/definition.ts) |
| Resistor (1kΩ) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/resistor/definition.ts) |
| Resistor (4.7kΩ) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/resistor/definition.ts) |
| Resistor (100kΩ) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/resistor/definition.ts) |
| Resistor (220Ω) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/resistor/definition.ts) |
| Resistor (10kΩ) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/resistor/definition.ts) |
| Green LED | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/led/definition.ts) |
| Blue LED | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/led/definition.ts) |
| Yellow LED | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/led/definition.ts) |
| White LED | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/led/definition.ts) |
| LED (5mm) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/led/definition.ts) |
| TSAL6200 infrared LED | DC modeled | Existing / none | Under assumptions | [Reference](https://www.vishay.com/docs/81010/tsal6200.pdf) |
| Capacitor (100nF) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/capacitor/definition.ts) |
| Capacitor (1µF) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/capacitor/definition.ts) |
| Capacitor (10µF) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/capacitor/definition.ts) |
| Capacitor (470µF) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/capacitor/definition.ts) |
| Capacitor (100µF) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/capacitor/definition.ts) |
| Diode (1N4007) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/diode/definition.ts) |
| 1N4148 signal diode | DC modeled | Existing / none | Under assumptions | [Reference](https://www.vishay.com/docs/81857/1n4148.pdf) |
| NPN Transistor | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/transistor/definition.ts) |
| N-Ch MOSFET | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/mosfet/definition.ts) |
| Push Button | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/button/definition.ts) |
| Active Buzzer | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/buzzer/definition.ts) |
| Potentiometer | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/potentiometer/definition.ts) |
| Trimmer potentiometer (10kΩ) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/potentiometer/definition.ts) |
| SG90 Servo | Power unknown | Existing / none | Incomplete | [Configured model](../packages/core/src/parts/servo/definition.ts) |
| L298N Motor Driver | DC modeled | Existing / none | Under assumptions | [Reference](https://www.st.com/resource/en/datasheet/l298.pdf) |
| 1-Ch 5V Relay Module | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/boards/songle--relay-1ch-5v.ts) |
| SPST toggle switch | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/switch/definition.ts) |
| Ball tilt switch | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/switch/definition.ts) |
| SPDT changeover switch | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/switch/definition.ts) |
| SPDT limit switch | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/switch/definition.ts) |
| Normally open reed switch | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/switch/definition.ts) |
| Brushed DC motor | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/motor/definition.ts) |
| 400-point breadboard | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/breadboard/definition.ts) |
| 830-point split-rail breadboard | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/breadboard/definition.ts) |
| 4×4 matrix keypad | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/keypad/definition.ts) |
| Two-axis analog joystick | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/joystick/definition.ts) |
| Rotary encoder + pushbutton | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/encoder/definition.ts) |
| Passive piezo transducer | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/piezo/definition.ts) |
| 2-position terminal block | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/connector/definition.ts) |
| 3-position terminal block | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/connector/definition.ts) |
| 4-position terminal block | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/connector/definition.ts) |
| 1×4 header | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/connector/definition.ts) |
| 2×20 header | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/connector/definition.ts) |
| PH-style2-position connector pair | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/connector/definition.ts) |
| RGB LED (common cathode) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/rgb-led/definition.ts) |
| RGB LED (common anode) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/rgb-led/definition.ts) |
| Four-wire350Ω bridge load cell | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/load-cell/definition.ts) |
| Fuse link | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/fuse/definition.ts) |
| Resettable fuse reference | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/fuse/definition.ts) |
| Inductor DC reference | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/inductor/definition.ts) |
| Bipolar stepper winding reference | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/stepper/definition.ts) |
| Five-wire unipolar stepper reference | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/stepper/definition.ts) |
| Brushless motor (configurable) | Wiring reference | reference | Incomplete | [Configured model](../packages/core/src/parts/brushless-motor/definition.ts) |
| iFlight XING2 2207 1855KV | Wiring reference | reference | Incomplete | [Reference](https://shop.iflight.com/xing2-2207-4s-6s-fpv-motor-unibell-pro1464) |
| iFlight XING2 2207 2755KV | Wiring reference | reference | Incomplete | [Reference](https://shop.iflight.com/xing2-2207-4s-6s-fpv-motor-unibell-pro1464) |
| EMAX ECO II 2207 1700KV | Wiring reference | reference | Incomplete | [Reference](https://shop.emaxmodel.com/products/emax-eco-ii-series-2207-3-6s-1700kv-1900kv-2400kv-brushless-motor-for-rc-drone-fpv-racing) |
| EMAX ECO II 2207 1900KV | Wiring reference | reference | Incomplete | [Reference](https://shop.emaxmodel.com/products/emax-eco-ii-series-2207-3-6s-1700kv-1900kv-2400kv-brushless-motor-for-rc-drone-fpv-racing) |
| EMAX ECO II 2207 2400KV | Wiring reference | reference | Incomplete | [Reference](https://shop.emaxmodel.com/products/emax-eco-ii-series-2207-3-6s-1700kv-1900kv-2400kv-brushless-motor-for-rc-drone-fpv-racing) |
| BETAFPV 1103 8000KV | Wiring reference | reference | Incomplete | [Reference](https://betafpv.com/products/1103-brushless-motors) |
| BETAFPV 1103 11000KV | Wiring reference | reference | Incomplete | [Reference](https://betafpv.com/products/1103-brushless-motors) |
| BETAFPV 1103 15000KV | Wiring reference | reference | Incomplete | [Reference](https://betafpv.com/products/1103-brushless-motors) |
| BETAFPV 0802SE (2022) 19500KV | Wiring reference | reference | Incomplete | [Reference](https://betafpv.com/collections/globo_basis_collection/products/0802se-22000kv-brushless-motors) |
| Single ESC (brushless) | Wiring reference | reference | Incomplete | [Configured model](../packages/core/src/parts/esc/definition.ts) |
| 4-in-1 ESC (brushless) | Wiring reference | reference | Incomplete | [Configured model](../packages/core/src/parts/esc/definition.ts) |
| Quad flight controller (FC) | Wiring reference | reference | Incomplete | [Configured model](../packages/core/src/parts/flight-controller/definition.ts) |
| DC barrel jack 5.5 × 2.1 mm | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/barrel-jack/definition.ts) |
| DC barrel jack 5.5 × 2.1 mm switched | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/barrel-jack/definition.ts) |
| DC barrel jack 5.5 × 2.5 mm | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/barrel-jack/definition.ts) |
| DC barrel jack 5.5 × 2.5 mm switched | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/barrel-jack/definition.ts) |
| RGB LED (4 legs, common cathode) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/rgb-led/fourLeg.ts) |
| RGB LED (4 legs, common anode) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/rgb-led/fourLeg.ts) |
| Tactile push button (4 pins) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/button/fourLeg.ts) |
| Switching BEC / UBEC (configurable) | Estimated DC | converter | Under assumptions | [Configured model](../packages/core/src/parts/bec/definition.ts) |
| Power distribution board (PDB) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/pdb/definition.ts) |
| NE555P · Bipolar timer | Estimated DC | load | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/ne555.pdf) |
| TLC555CP · CMOS timer | Estimated DC | load | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/tlc555.pdf) |
| LM358P · Dual op-amp | Estimated DC | load | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/lm358.pdf) |
| LM393P · Dual comparator | Estimated DC | load | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/lm393.pdf) |
| LM386N-1 · Audio amplifier | Estimated DC | load | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/lm386.pdf) |
| L293DNE · Dual H-bridge motor driver | Power unknown | load | Incomplete | [Reference](https://www.ti.com/lit/ds/symlink/l293.pdf) |
| SN74HC00N · Quad NAND | Estimated DC | load | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/sn74hc00.pdf) |
| SN74HC02N · Quad NOR | Estimated DC | load | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/sn74hc02.pdf) |
| SN74HC04N · Hex inverter | Estimated DC | load | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/sn74hc04.pdf) |
| SN74HC08N · Quad AND | Estimated DC | load | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/sn74hc08.pdf) |
| SN74HC32N · Quad OR | Estimated DC | load | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/sn74hc32.pdf) |
| SN74HC86N · Quad XOR | Estimated DC | load | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/sn74hc86.pdf) |
| LM7805 · 5 V regulator | Estimated DC | converter | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/lm340.pdf) |
| LM7812 · 12 V regulator | Estimated DC | converter | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/lm340.pdf) |
| SC56-11EWA · 1 digit 7-segment | DC modeled | Existing / none | Under assumptions | [Reference](https://www.kingbrightusa.com/images/catalog/SPEC/SC56-11EWA.pdf) |
| SA56-11EWA · 1 digit 7-segment | DC modeled | Existing / none | Under assumptions | [Reference](https://www.kingbrightusa.com/images/catalog/SPEC/SA56-11EWA.pdf) |
| CC56-12EWA · 4 digit 7-segment | DC modeled | Existing / none | Under assumptions | [Reference](https://www.kingbrightusa.com/images/catalog/spec/CC56-12EWA.pdf) |
| CA56-12EWA · 4 digit 7-segment | DC modeled | Existing / none | Under assumptions | [Reference](https://www.kingbrightusa.com/images/catalog/spec/CA56-12EWA.pdf) |
| MB102 breadboard supply | Wiring reference | reference | Incomplete | [Reference](https://www.handsontec.com/dataspecs/mb102-ps.pdf) |
| Full-wave bridge rectifier | DC modeled | Existing / none | Under assumptions | [Reference](https://www.vishay.com/docs/88769/w005g.pdf) |
| DC10EWA · 10-segment LED bar graph | DC modeled | Existing / none | Under assumptions | [Reference](https://www.kingbrightusa.com/images/catalog/SPEC/DC10EWA.pdf) |
| TSOP38238 IR receiver | Wiring reference | reference | Incomplete | [Reference](https://www.vishay.com/docs/82491/tsop382.pdf) |
| TEPT4400 phototransistor | Wiring reference | reference | Incomplete | [Reference](https://www.vishay.com/docs/81341/tept4400.pdf) |
| 4-position DIP switch | Passive paths only | Existing / none | Incomplete | [Configured model](../packages/core/src/parts/dip-switch/definition.ts) |
| 8-position DIP switch | Passive paths only | Existing / none | Incomplete | [Configured model](../packages/core/src/parts/dip-switch/definition.ts) |
| Mini speaker | Wiring reference | reference | Incomplete | [Configured model](../packages/core/src/parts/speaker/definition.ts) |
| Quartz crystal | Wiring reference | reference | Incomplete | [Configured model](../packages/core/src/parts/crystal/definition.ts) |
| ESP32-DevKitC V4 (WROOM-32E) | Partial DC model | system | Incomplete | [Reference](https://dl.espressif.com/dl/schematics/esp32_devkitc_v4_sch.pdf) |
| ESP32-C3-DevKitM-1 (N4X) | Partial DC model | system | Incomplete | [Reference](https://dl.espressif.com/dl/schematics/SCH_ESP32-C3-DEVKITM-1_V1_20200915A.pdf) |
| ESP32-C6-DevKitC-1 (N8 v1.2) | Partial DC model | system | Incomplete | [Reference](https://dl.espressif.com/dl/schematics/esp32-c6-devkitc-1-schematics_v1.2.pdf) |
| ESP32-S2-Saola-1M (WROOM, v1.2) | Partial DC model | system | Incomplete | [Reference](https://dl.espressif.com/dl/schematics/ESP32-S2-SAOLA-1_V1.1_schematics.pdf) |
| ESP8684-DevKitM-1 (H4X v1.1) | Partial DC model | system | Incomplete | [Reference](https://dl.espressif.com/dl/schematics/esp8684-devkitm-1-schematics_V1.1.pdf) |
| ESP32-H2-DevKitM-1 (N4S v1.3) | Partial DC model | system | Incomplete | [Reference](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32h2/esp32-h2-devkitm-1/user_guide.html) |
| ESP32-P4X Function EV (sch v1.7) | Partial DC model | system | Incomplete | [Reference](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32p4/esp32-p4x-function-ev-board/user_guide.html) |
| Raspberry Pi Pico W | Partial DC model | system | Incomplete | [Reference](https://datasheets.raspberrypi.com/picow/pico-w-datasheet.pdf) |
| Raspberry Pi Pico 2 | Estimated DC | system | Under assumptions | [Reference](https://datasheets.raspberrypi.com/pico/pico-2-datasheet.pdf) |
| Raspberry Pi Pico 2 W | Partial DC model | system | Incomplete | [Reference](https://datasheets.raspberrypi.com/picow/pico-2-w-datasheet.pdf) |
| Seeed XIAO RP2040 | Partial DC model | system | Incomplete | [Reference](https://files.seeedstudio.com/wiki/XIAO-RP2040/res/Seeed-Studio-XIAO-RP2040-v1.3.pdf) |
| Seeed XIAO RP2350 | Partial DC model | system | Incomplete | [Reference](https://files.seeedstudio.com/wiki/XIAO-RP2350/res/Seeed-Studio-XIAO-RP2350-v1.0.pdf) |
| Seeed XIAO SAMD21 | Partial DC model | system | Incomplete | [Reference](https://files.seeedstudio.com/wiki/Seeeduino-XIAO/res/Seeeduino-XIAO-v1.0-SCH-191112.pdf) |
| Seeed XIAO nRF52840 | Partial DC model | system | Incomplete | [Reference](https://files.seeedstudio.com/wiki/XIAO-BLE/Res/260828_XIAO_nRF52840.pdf) |
| Seeed XIAO ESP32C6 | Partial DC model | system | Incomplete | [Reference](https://files.seeedstudio.com/wiki/SeeedStudio-XIAO-ESP32C6/XIAO_ESP32_C6_v1.0_SCH_260114.pdf) |
| Seeed XIAO ESP32-C5 | Partial DC model | system | Incomplete | [Reference](https://files.seeedstudio.com/wiki/XIAO_ESP32C5/res/Seeed_Studio_XIAO_ESP32C5.pdf) |
| Seeed XIAO MG24 | Partial DC model | system | Incomplete | [Reference](https://files.seeedstudio.com/wiki/XIAO_MG24/Getting_Start/XIAO_MGM240S_KICAD_Prj.pdf) |
| Seeed XIAO RA4M1 | Partial DC model | system | Incomplete | [Reference](https://files.seeedstudio.com/wiki/XIAO-R4AM1/res/XIAO%20RA4M1%20V1.01_SCH_PDF_260114%20.pdf.pdf) |
| u-blox MAX-F10S-00B-00 (bare module) | Partial DC model | load | Incomplete | [Reference](https://content.u-blox.com/sites/default/files/documents/MAX-F10S_DataSheet_UBXDOC-963802114-12732.pdf) |
| u-blox MAX-M10S-00B-01 (bare module) | Partial DC model | load | Incomplete | [Reference](https://content.u-blox.com/sites/default/files/MAX-M10S_DataSheet_UBX-20035208.pdf) |
| SparkFun MAX-M10S GNSS (GPS-18037) | Power unknown | system | Incomplete | [Reference](https://docs.sparkfun.com/SparkFun_u-blox_MAX-M10S/hardware_overview/) |
| Raspberry Pi 5 | Estimated DC | system | Under assumptions | [Reference](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#typical-power-requirements) |
| Raspberry Pi Zero 2 W | Estimated DC | system | Under assumptions | [Reference](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#typical-power-requirements) |
| Orange Pi Zero 3 | Partial DC model | system | Incomplete | [Reference](https://www.orangepi.org/orangepiwiki/index.php/Orange_Pi_Zero_3) |
| Orange Pi 5 Plus | Partial DC model | system | Incomplete | [Reference](https://www.orangepi.org/orangepiwiki/index.php/Orange_Pi_5_Plus) |
| Luckfox Pico Plus (RV1103) | Partial DC model | system | Incomplete | [Reference](https://raw.githubusercontent.com/LuckfoxTECH/Luckfox-Pico-docs/main/Hardware/Schematic/Luckfox-Pico-Plus.pdf) |
| Raspberry Pi Zero W | Estimated DC | system | Under assumptions | [Reference](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#typical-power-requirements) |
| Raspberry Pi 3 Model B+ | Estimated DC | system | Under assumptions | [Reference](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#typical-power-requirements) |
| Raspberry Pi 4 Model B | Estimated DC | system | Under assumptions | [Reference](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#typical-power-requirements) |
| Compute Module 4 + CM4IO (3.3V) | Partial DC model | system | Incomplete | [Reference](https://www.raspberrypi.com/documentation/computers/compute-module.html) |
| Compute Module 5 + CM5IO (3.3V) | Partial DC model | system | Incomplete | [Reference](https://datasheets.raspberrypi.com/cm5/cm5io-datasheet.pdf) |
| ESP32-C5-DevKitC-1 N8R8 (v1.2) | Partial DC model | system | Incomplete | [Reference](https://dl.espressif.com/dl/schematics/SCH_ESP32-C5-DevkitC-1_V1.2_20250211.pdf) |
| ESP32-C61-DevKitC-1 N8R2 (v2.0) | Partial DC model | system | Incomplete | [Reference](https://dl.espressif.com/dl/schematics/esp32-c61-devkitc-1-schematics_v2.0.pdf) |
| Luckfox Pico Max (RV1106G3) | Partial DC model | system | Incomplete | [Reference](https://raw.githubusercontent.com/LuckfoxTECH/Luckfox-Pico-docs/main/Hardware/Schematic/Luckfox-Pico-Max.pdf) |
| Luckfox Pico Ultra W (RV1106G3) | Partial DC model | system | Incomplete | [Reference](https://raw.githubusercontent.com/LuckfoxTECH/Luckfox-Pico-docs/main/Hardware/Schematic/Luckfox-Pico-Ultra-W.pdf) |
| Radxa ZERO 3W (v1.12) | Partial DC model | system | Incomplete | [Reference](https://dl.radxa.com/zero3/docs/hw/3w/radxa_zero_3w_schematic_v1.12_20250116.pdf) |
| NanoPi NEO (v1.4) | Partial DC model | system | Incomplete | [Reference](https://wiki.friendlyelec.com/wiki/index.php/NanoPi_NEO) |
| BeagleBone Black RevC | Partial DC model | system | Incomplete | [Reference](https://docs.beagleboard.org/boards/beaglebone/black/ch08.html) |
| A4988 Stepper Motor Driver Carrier (#1182) | Partial DC model | Existing / none | Incomplete | [Reference](https://www.pololu.com/product/1182) |
| DRV8833 Dual Motor Driver Carrier (#2130) | Partial DC model | Existing / none | Incomplete | [Reference](https://www.pololu.com/product/2130) |
| TB6612 Motor Driver Breakout (#2448) | Partial DC model | Existing / none | Incomplete | [Reference](https://learn.adafruit.com/adafruit-tb6612-h-bridge-dc-stepper-motor-driver-breakout/pinouts) |
| ULN2003AN (PDIP-16) | DC modeled | Existing / none | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/uln2003a.pdf) |
| 4N35 (DIP-6) | DC modeled | Existing / none | Under assumptions | [Reference](https://www.vishay.com/docs/81181/4n35.pdf) |
| IRLZ44NPBF (TO-220AB) | DC modeled | Existing / none | Under assumptions | [Reference](https://www.infineon.com/assets/row/public/documents/24/49/infineon-irlz44n-datasheet-en.pdf) |
| LM1117MP-3.3/NOPB (SOT-223) | Estimated DC | converter | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/lm1117.pdf) |
| Vishay 1N5819 (DO-41) | DC modeled | Existing / none | Under assumptions | [Reference](https://www.vishay.com/docs/88525/1n5817.pdf) |
| Analog Devices DS18B20+ (TO-92) | Estimated DC | load | Under assumptions | [Reference](https://www.analog.com/media/en/technical-documentation/data-sheets/ds18b20.pdf) |
| Analog Devices TMP36GT9Z (TO-92) | Estimated DC | load | Under assumptions | [Reference](https://www.analog.com/media/en/technical-documentation/data-sheets/TMP35_36_37.pdf) |
| Adafruit SHT40 STEMMA QT #4885 | Partial DC model | system | Incomplete | [Reference](https://raw.githubusercontent.com/adafruit/Adafruit-SHT40-PCB/40fe2b3aca1aaa3b2185d3d138e77d5b043a56e1/Adafruit%20SHT40.sch) |
| Adafruit BMP280 STEMMA QT #2651 | Partial DC model | system | Incomplete | [Reference](https://raw.githubusercontent.com/adafruit/Adafruit-BMP280-Breakout-PCB/1ba329baf692f9e681e0deb891c98ce6579a5c26/Adafruit%20BMP280%20STEMMA%20QT.sch) |
| Adafruit BME680 STEMMA QT #3660 | Partial DC model | system | Incomplete | [Reference](https://raw.githubusercontent.com/adafruit/Adafruit-BME680-PCB/2d1e857d88c157422347d2568fdfcd76155c1997/Adafruit%20BME680.sch) |
| Adafruit SCD41 STEMMA QT #5190 | Partial DC model | system | Incomplete | [Reference](https://raw.githubusercontent.com/adafruit/Adafruit-SCD-4x-PCB/c83995482b4c830a835caef158e6196a507025b3/Adafruit%20SCD-41.sch) |
| Adafruit VEML7700 STEMMA QT #4162 | Partial DC model | system | Incomplete | [Reference](https://raw.githubusercontent.com/adafruit/Adafruit-VEML7700-PCB/ab489f03c957f681ed0161fc6d2b786956556e23/Adafruit%20VEML7700%20STEMMA%20QT.sch) |
| Adafruit VL53L0X STEMMA QT #3317 | Partial DC model | load | Incomplete | [Reference](https://www.st.com/resource/en/datasheet/vl53l0x.pdf) |
| Adafruit ADXL345 STEMMA QT #1231 | Partial DC model | system | Incomplete | [Reference](https://raw.githubusercontent.com/adafruit/Adafruit_ADXL345_PCB/0d863e1e75eeb2bbb8324bbc15c622388ea3f0de/ADXL345%20STEMMA%20QT.sch) |
| Adafruit LSM6DSOX STEMMA QT #4438 | Partial DC model | system | Incomplete | [Reference](https://raw.githubusercontent.com/adafruit/Adafruit-LSM6DSOX-PCB/2f8372998857cde1470a07d5a6ed3c48e8dea019/Adafruit_LSM6DSOX.sch) |
| Adafruit ADS1115 STEMMA QT #1085 | Partial DC model | system | Incomplete | [Reference](https://www.ti.com/lit/ds/symlink/ads1115.pdf) |
| Adafruit INA219 STEMMA QT #904 | Partial DC model | system | Incomplete | [Reference](https://www.ti.com/lit/ds/symlink/ina219.pdf) |
| SparkFun Electronics HX711 Load Cell Amplifier | Power unknown | system | Incomplete | [Reference](https://cdn.sparkfun.com/assets/f/5/5/b/c/SparkFun_HX711_Load_Cell.pdf) |
| Plantower PMS5003 | Estimated DC | load | Under assumptions | [Reference](https://cdn-shop.adafruit.com/product-files/3686/plantower-pms5003-manual_v2-3.pdf) |
| PCF8574N (PDIP-16) | Estimated DC | load | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/pcf8574.pdf) |
| PCA9685PW (TSSOP-28) | DC modeled | Existing / none | Under assumptions | [Reference](https://www.nxp.com/docs/en/data-sheet/PCA9685.pdf) |
| MCP23017-I/SP (SPDIP-28) | Estimated DC | load | Under assumptions | [Reference](https://ww1.microchip.com/downloads/en/DeviceDoc/20001952C.pdf) |
| TCA9548APW (TSSOP-24) | Estimated DC | load | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/tca9548a.pdf) |
| SN74HC595N (PDIP-16) | Estimated DC | load | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/sn74hc595.pdf) |
| SN74HC165N (PDIP-16) | Estimated DC | load | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/sn74hc165.pdf) |
| 24LC256-I/P (PDIP-8) | Estimated DC | load | Under assumptions | [Reference](https://ww1.microchip.com/downloads/aemDocuments/documents/MPD/ProductDocuments/DataSheets/24AA256-24LC256-24FC256-256K-I2C-Serial-EEPROM-DS20001203.pdf) |
| DS3231SN# (SOIC-16) | Partial DC model | load | Incomplete | [Reference](https://www.analog.com/media/en/technical-documentation/data-sheets/ds3231.pdf) |
| microSD Transflash Breakout (BOB-00544 v1.4) | Power unknown | load | Incomplete | [Reference](https://sparkfun.com/datasheets/BreakoutBoards/microSD-Breakout-v14.pdf) |
| NRF24L01 RF Board (A) | Power unknown | load | Incomplete | [Reference](https://www.waveshare.net/w/upload/0/07/NRF24L01-RF-Board-UserManual.pdf) |
| RFM95W LoRa Breakout 868/915MHz (#3072) | Partial DC model | load | Incomplete | [Reference](https://www.hoperf.com/uploads/RFM95W-V2.0_1695351437.pdf) |
| MFRC52202HN1 (HVQFN-32) | Power unknown | load | Incomplete | [Reference](https://www.nxp.com/docs/en/data-sheet/MFRC522.pdf) |
| STM32 NUCLEO-F401RE | Partial DC model | system | Incomplete | [Reference](https://www.st.com/resource/en/user_manual/um1724-stm32-nucleo64-boards-mb1136-stmicroelectronics.pdf) |
| STM32 NUCLEO-G431KB | Partial DC model | system | Incomplete | [Reference](https://www.st.com/resource/en/user_manual/um2397-stm32g4-nucleo32-board-mb1430-stmicroelectronics.pdf) |
| Teensy 4.1 | Partial DC model | system | Incomplete | [Reference](https://www.pjrc.com/store/teensy41.html) |
| Mega 2560 Rev3 | Partial DC model | system | Incomplete | [Reference](https://docs.arduino.cc/resources/schematics/A000067-schematics.pdf) |
| UNO R4 Minima | Partial DC model | system | Incomplete | [Reference](https://docs.arduino.cc/resources/schematics/ABX00080-schematics.pdf) |
| ESP8266-DevKitC | Partial DC model | system | Incomplete | [Reference](https://docs.espressif.com/projects/esp8266-rtos-sdk/en/latest/get-started/get-started-devkitc.html) |
| Panasonic EKMC1601111 | Estimated DC | load | Under assumptions | [Reference](https://na.industrial.panasonic.com/products/sensors/motion-displacement-sensors/series/149463/model/149603) |
| Allegro MicroSystems A3144EUA | Estimated DC | load | Under assumptions | [Reference](https://www.allegromicro.com/~/media/Files/Datasheets/A3141-2-3-4-Datasheet.ashx?la=en) |
| Aosong DHT22 bare four-lead | Power unknown | load | Incomplete | [Reference](https://cdn.sparkfun.com/assets/f/7/d/9/c/DHT22.pdf) |
| Vishay BCcomponents NTCLE100E3103JB0 | DC modeled | Existing / none | Under assumptions | [Reference](https://www.vishay.com/docs/29049/ntcle100.pdf) |
| Adafruit CdS photocell #161 | DC modeled | Existing / none | Under assumptions | [Reference](https://www.adafruit.com/product/161) |
| 1602 Parallel LCD (logical 16-pin) | Power unknown | load | Incomplete | [Reference](https://newhavendisplay.com/content/specs/NHD-0216K1Z-FL-YBW.pdf) |
| I2C LCD1602 CN0295D (PCF8574T option) | Power unknown | load | Incomplete | [Reference](https://www.sunfounder.com/products/i2c-lcd1602-module) |
| Grove 4-Digit Display 104030003 v1.0 | Power unknown | load | Incomplete | [Reference](https://wiki.seeedstudio.com/Grove-4-Digit_Display/) |
| MAX7219CNG (PDIP-24) | Power unknown | load | Incomplete | [Reference](https://www.analog.com/media/en/technical-documentation/data-sheets/max7219-max7221.pdf) |
| WS2812B-V5/W (5050) | Power unknown | load | Incomplete | [Reference](https://www.world-semi.com/web/userfiles/productfile/WS2812B_V5WDatasheet_V6.1_EN.pdf) |
| ILI9341 2.8in TFT #1770 v2 (40-header) | Power unknown | system | Incomplete | [Reference](https://www.adafruit.com/product/1770) |
| USB–TTL Serial Cable #954 (3.3V logic) | Partial DC model | Existing / none | Incomplete | [Reference](https://www.adafruit.com/product/954) |
| MAX485CPA+ (PDIP-8) | Estimated DC | load | Under assumptions | [Reference](https://www.analog.com/media/en/technical-documentation/data-sheets/max1487-max491.pdf) |
| SN65HVD230D (SOIC-8) | Estimated DC | load | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/sn65hvd230.pdf) |
| MCP2515-I/P (PDIP-18) | Estimated DC | load | Under assumptions | [Reference](https://ww1.microchip.com/downloads/en/DeviceDoc/MCP2515-Stand-Alone-CAN-Controller-with-SPI-20001801J.pdf) |
| BSS138 4-Channel Level Converter #757 | Power unknown | system | Incomplete | [Reference](https://www.adafruit.com/product/757) |
| PCA9306DCTR (SSOP-8) | Power unknown | load | Incomplete | [Reference](https://www.ti.com/lit/ds/symlink/pca9306.pdf) |
| BZX55C5V1-TAP Zener | DC modeled | Existing / none | Under assumptions | [Reference](https://www.vishay.com/docs/85604/bzx55.pdf) |
| SMBJ5.0A-E3/52 TVS | DC modeled | Existing / none | Under assumptions | [Reference](https://www.vishay.com/docs/88392/smbj.pdf) |
| TS0201 1-Channel Relay (LOW) | Power unknown | load | Incomplete | [Reference](https://www.sunfounder.com/products/1channel-relay-module) |
| G5LE-1 DC5 (SPDT bare relay) | DC modeled | Existing / none | Under assumptions | [Reference](https://omronfs.omron.com/en_US/ecb/products/pdf/en-g5le.pdf) |
| D24V5F5 5V Buck Regulator (#2843) | Estimated DC | converter | Under assumptions | [Reference](https://www.pololu.com/product/2843/specs) |
| PowerBoost 1000 Basic (#2030) | Estimated DC | converter | Under assumptions | [Reference](https://www.adafruit.com/product/2030) |
| USB LiIon/LiPoly Charger #259 v1.2 | Power unknown | system | Incomplete | [Reference](https://ww1.microchip.com/downloads/aemDocuments/documents/APID/ProductDocuments/DataSheets/MCP73833-4-Stand-Alone-Linear-Li-Ion-Li-Polymer-Charge-Management-Controller-DS20002005.pdf) |
| BQ29700DSER (WSON-6 battery protector) | Estimated DC | system | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/bq2970.pdf) |
| DS3231 Precision RTC Breakout (#3013) | Power unknown | system | Incomplete | [Reference](https://www.adafruit.com/product/3013) |
| PCA9685 16-Channel Servo Driver (#815 rev C) | Partial DC model | Existing / none | Incomplete | [Reference](https://www.nxp.com/docs/en/data-sheet/PCA9685.pdf) |
| CAN Bus FeatherWing MCP2515 (#5709) | Power unknown | system | Incomplete | [Reference](https://www.adafruit.com/product/5709) |
| D36V6ALV Adjustable Buck 2.5–7.5V (#3798) | Estimated DC | converter | Under assumptions | [Reference](https://www.pololu.com/product/3798) |
| SBC-RFID-RC522 SPI Reader Module | Power unknown | load | Incomplete | [Reference](https://joy-it.net/en/products/SBC-RFID-RC522) |
| MAX7219 8×8 Red Matrix Module (10-contact) | Power unknown | system | Incomplete | [Reference](https://www.az-delivery.de/en/products/64er-led-matrix-display) |
| Adafruit PIR Motion Sensor #189 | Partial DC model | Existing / none | Incomplete | [Reference](https://www.adafruit.com/product/189) |
| Keyestudio KS0140 28BYJ-48 5V | DC modeled | Existing / none | Under assumptions | [Reference](https://docs.keyestudio.com/projects/KS0140/en/latest/docs/KS0140.html) |
| TDK InvenSense ICM-42688-P (LGA-14) | Power unknown | load | Incomplete | [Reference](https://product.tdk.cn/system/files/dam/doc/product/sensor/mortion-inertial/imu/data_sheet/ds-000347-icm-42688-p-v1.6.pdf) |
| SpeedyBee F405 V4 FC | Wiring reference | reference | Incomplete | [Reference](https://store-fhxxhuiq8q.mybigcommerce.com/product_images/img_SpeedyBee_F405_V4_Stack/SpeedyBee_F405_V4_Stack_Manual_EN.pdf) |
| SpeedyBee BLS 55A 4-in-1 ESC | Wiring reference | reference | Incomplete | [Reference](https://store-fhxxhuiq8q.mybigcommerce.com/product_images/img_SpeedyBee_F405_V4_Stack/SpeedyBee_F405_V4_Stack_Manual_EN.pdf) |
| iFlight BLITZ F7 V1.2 FC | Wiring reference | reference | Incomplete | [Reference](https://iflight-public.oss-cn-hongkong.aliyuncs.com/Support/lnstructions/BLITZ-FC/BLITZ-F7-V1.2-FC-Wiring-Diagram-EN-20251010.pdf) |
| iFlight BLITZ E55S 4-in-1 ESC | Wiring reference | reference | Incomplete | [Reference](https://iflight-public.oss-cn-hongkong.aliyuncs.com/Support/lnstructions/BLITZ-ESC/BLITZ-E55S-4IN1-Wiring-diagram.pdf) |
