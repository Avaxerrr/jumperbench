# Catalog power coverage

Generated from the registered catalog by `node scripts/validate-power-coverage.mjs --write-docs` after `npm run build:core`.

The catalog contains **187 entries**, including **15 explicit power-profile defaults**. Every entry has a support classification. Entries without verified consumption retain unknowns; a coverage count is not a hardware accuracy score.

| Support | Entries | Meaning |
| --- | ---: | --- |
| DC modeled | 57 | An implemented component/source/path model uses its configured parameters. |
| Estimated | 22 | Configured or legacy scenario assumptions; inspect conditions and incomplete ports. |
| Wiring reference | 105 | Pinout/passive contacts without a complete consumption model. |
| Unknown | 3 | Consumption data is not supplied, including explicitly unknown rail allocations. |

`Complete` below means the declared power scope is implemented under its assumptions. It does not establish physical tolerances, safe current capacity, firmware behavior or a successful bench measurement. A manufacturer reference may document only the pinout; it does not automatically verify consumption.

## Selected model data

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
| ESP32-S3-DevKitC-1 (N16R8) | Current estimate | Existing / none | Incomplete | [Reference](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/) |
| Seeed XIAO ESP32-C3 | Current estimate | Existing / none | Incomplete | [Reference](https://wiki.seeedstudio.com/XIAO_ESP32C3_Getting_Started/) |
| Seeed XIAO ESP32-S3 | Current estimate | Existing / none | Incomplete | [Reference](https://wiki.seeedstudio.com/xiao_esp32s3_getting_started/) |
| ESP32 DevKit V1 (30-Pin) | Current estimate | Existing / none | Incomplete | [Reference](https://www.espressif.com/sites/default/files/documentation/esp32-wroom-32_datasheet_en.pdf) |
| Arduino Uno R3 | Current estimate | Existing / none | Incomplete | [Reference](https://docs.arduino.cc/hardware/uno-rev3/) |
| Arduino Nano V3 | Current estimate | Existing / none | Incomplete | [Reference](https://docs.arduino.cc/hardware/nano/) |
| Raspberry Pi Pico | Current estimate | Existing / none | Incomplete | [Reference](https://datasheets.raspberrypi.com/pico/pico-datasheet.pdf) |
| ESP32-C3 SuperMini | Current estimate | Existing / none | Incomplete | [Configured model](../packages/core/src/parts/boards/espressif--esp32-c3-supermini.ts) |
| GY-521 (MPU-6050 IMU) | Estimated DC | load | Under assumptions | [Configured model](../packages/core/src/parts/boards/invensense--mpu6050-gy521.ts) |
| BME280 Sensor | Estimated DC | load | Under assumptions | [Configured model](../packages/core/src/parts/boards/bosch--bme280-breakout.ts) |
| HC-SR04 Ultrasonic | Estimated DC | load | Under assumptions | [Configured model](../packages/core/src/parts/boards/hc--hc-sr04.ts) |
| I2C Sensor Module | Power unknown | Existing / none | Incomplete | [Configured model](../packages/core/src/parts/sensor/definition.ts) |
| 0.96" OLED (SSD1306) | Estimated DC | load | Under assumptions | [Configured model](../packages/core/src/parts/boards/solomon--ssd1306-oled-096.ts) |
| 1.3" IPS TFT (ST7789) | Estimated DC | load | Under assumptions | [Configured model](../packages/core/src/parts/boards/sitronix--st7789-tft-13.ts) |
| Buck / step-down converter (configured) | Estimated DC | converter | Under assumptions | [Configured model](../packages/core/src/parts/module/definition.ts) |
| Boost / step-up converter (configured) | Estimated DC | converter | Under assumptions | [Configured model](../packages/core/src/parts/module/definition.ts) |
| Power Rail | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/rail/definition.ts) |
| Battery pack (configured SOC) | Estimated DC | battery | Under assumptions | [Configured model](../packages/core/src/parts/battery/definition.ts) |
| 4×AA battery pack | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/battery/definition.ts) |
| 9V Battery | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/battery/definition.ts) |
| 3.7V LiPo Pouch | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/battery/definition.ts) |
| 3.7V 18650 Cell | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/battery/definition.ts) |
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
| Capacitor (100nF) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/capacitor/definition.ts) |
| Capacitor (1µF) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/capacitor/definition.ts) |
| Capacitor (10µF) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/capacitor/definition.ts) |
| Capacitor (470µF) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/capacitor/definition.ts) |
| Capacitor (100µF) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/capacitor/definition.ts) |
| Diode (1N4007) | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/diode/definition.ts) |
| NPN Transistor | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/transistor/definition.ts) |
| N-Ch MOSFET | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/mosfet/definition.ts) |
| Push Button | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/button/definition.ts) |
| Active Buzzer | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/buzzer/definition.ts) |
| Potentiometer | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/potentiometer/definition.ts) |
| SG90 Servo | Power unknown | Existing / none | Incomplete | [Configured model](../packages/core/src/parts/servo/definition.ts) |
| L298N Motor Driver | Passive paths only | Existing / none | Incomplete | [Configured model](../packages/core/src/parts/boards/st--l298n-motor-driver.ts) |
| 1-Ch 5V Relay Module | Passive paths only | Existing / none | Incomplete | [Configured model](../packages/core/src/parts/boards/songle--relay-1ch-5v.ts) |
| SPST toggle switch | DC modeled | Existing / none | Under assumptions | [Configured model](../packages/core/src/parts/switch/definition.ts) |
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
| ESP32-DevKitC V4 (WROOM-32E) | Wiring reference | Existing / none | Incomplete | [Reference](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitc/user_guide.html) |
| ESP32-C3-DevKitM-1 (N4X) | Wiring reference | Existing / none | Incomplete | [Reference](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c3/esp32-c3-devkitm-1/user_guide.html) |
| ESP32-C6-DevKitC-1 (N8 v1.2) | Wiring reference | Existing / none | Incomplete | [Reference](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c6/esp32-c6-devkitc-1/user_guide.html) |
| ESP32-S2-Saola-1M (WROOM, v1.2) | Wiring reference | Existing / none | Incomplete | [Reference](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s2/esp32-s2-saola-1/user_guide_v1.2.html) |
| ESP8684-DevKitM-1 (H4X v1.1) | Wiring reference | Existing / none | Incomplete | [Reference](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c2/esp8684-devkitm-1/user_guide.html) |
| ESP32-H2-DevKitM-1 (N4S v1.3) | Wiring reference | Existing / none | Incomplete | [Reference](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32h2/esp32-h2-devkitm-1/user_guide.html) |
| ESP32-P4X Function EV (sch v1.7) | Wiring reference | Existing / none | Incomplete | [Reference](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32p4/esp32-p4x-function-ev-board/user_guide.html) |
| Raspberry Pi Pico W | Wiring reference | Existing / none | Incomplete | [Reference](https://datasheets.raspberrypi.com/picow/pico-w-datasheet.pdf) |
| Raspberry Pi Pico 2 | Wiring reference | Existing / none | Incomplete | [Reference](https://datasheets.raspberrypi.com/pico/pico-2-datasheet.pdf) |
| Raspberry Pi Pico 2 W | Wiring reference | Existing / none | Incomplete | [Reference](https://datasheets.raspberrypi.com/picow/pico-2-w-datasheet.pdf) |
| Seeed XIAO RP2040 | Wiring reference | Existing / none | Incomplete | [Reference](https://wiki.seeedstudio.com/XIAO-RP2040/) |
| Seeed XIAO RP2350 | Wiring reference | Existing / none | Incomplete | [Reference](https://wiki.seeedstudio.com/xiao_rp2350_arduino/) |
| Seeed XIAO SAMD21 | Wiring reference | Existing / none | Incomplete | [Reference](https://wiki.seeedstudio.com/Seeeduino-XIAO/) |
| Seeed XIAO nRF52840 | Wiring reference | Existing / none | Incomplete | [Reference](https://wiki.seeedstudio.com/XIAO_BLE/) |
| Seeed XIAO ESP32C6 | Wiring reference | Existing / none | Incomplete | [Reference](https://wiki.seeedstudio.com/xiao_esp32c6_getting_started/) |
| Seeed XIAO ESP32-C5 | Wiring reference | Existing / none | Incomplete | [Reference](https://wiki.seeedstudio.com/xiao_esp32c5_getting_started/) |
| Seeed XIAO MG24 | Wiring reference | Existing / none | Incomplete | [Reference](https://wiki.seeedstudio.com/xiao_mg24_getting_started/) |
| Seeed XIAO RA4M1 | Wiring reference | Existing / none | Incomplete | [Reference](https://wiki.seeedstudio.com/getting_started_xiao_ra4m1/) |
| u-blox MAX-F10S-00B-00 (bare module) | Partial DC model | load | Incomplete | [Reference](https://content.u-blox.com/sites/default/files/documents/MAX-F10S_DataSheet_UBXDOC-963802114-12732.pdf) |
| u-blox MAX-M10S-00B-01 (bare module) | Partial DC model | load | Incomplete | [Reference](https://content.u-blox.com/sites/default/files/MAX-M10S_DataSheet_UBX-20035208.pdf) |
| SparkFun MAX-M10S GNSS (GPS-18037) | Passive paths only | Existing / none | Incomplete | [Reference](https://docs.sparkfun.com/SparkFun_u-blox_MAX-M10S/hardware_overview/) |
| Raspberry Pi 5 | Passive paths only | Existing / none | Incomplete | [Reference](https://www.raspberrypi.com/products/raspberry-pi-5/) |
| Raspberry Pi Zero 2 W | Passive paths only | Existing / none | Incomplete | [Reference](https://www.raspberrypi.com/products/raspberry-pi-zero-2-w/) |
| Orange Pi Zero 3 | Passive paths only | Existing / none | Incomplete | [Reference](https://www.orangepi.org/orangepiwiki/index.php/Orange_Pi_Zero_3) |
| Orange Pi 5 Plus | Passive paths only | Existing / none | Incomplete | [Reference](https://www.orangepi.org/orangepiwiki/index.php/Orange_Pi_5_Plus) |
| Luckfox Pico Plus (RV1103) | Passive paths only | Existing / none | Incomplete | [Reference](https://wiki.luckfox.com/Luckfox-Pico-Plus-Mini/GPIO/) |
| Raspberry Pi Zero W | Passive paths only | Existing / none | Incomplete | [Reference](https://www.raspberrypi.com/products/raspberry-pi-zero-w/) |
| Raspberry Pi 3 Model B+ | Passive paths only | Existing / none | Incomplete | [Reference](https://www.raspberrypi.com/products/raspberry-pi-3-model-b-plus/) |
| Raspberry Pi 4 Model B | Passive paths only | Existing / none | Incomplete | [Reference](https://www.raspberrypi.com/products/raspberry-pi-4-model-b/) |
| Compute Module 4 + CM4IO (3.3V) | Passive paths only | Existing / none | Incomplete | [Reference](https://www.raspberrypi.com/documentation/computers/compute-module.html) |
| Compute Module 5 + CM5IO (3.3V) | Passive paths only | Existing / none | Incomplete | [Reference](https://pip-assets.raspberrypi.com/categories/1097-raspberry-pi-compute-module-5-io-board/documents/RP-008182-DS-3-cm5io-datasheet.pdf) |
| ESP32-C5-DevKitC-1 N8R8 (v1.2) | Wiring reference | Existing / none | Incomplete | [Reference](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c5/esp32-c5-devkitc-1/user_guide.html) |
| ESP32-C61-DevKitC-1 N8R2 (v2.0) | Wiring reference | Existing / none | Incomplete | [Reference](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c61/esp32-c61-devkitc-1/user_guide.html) |
| Luckfox Pico Max (RV1106G3) | Passive paths only | Existing / none | Incomplete | [Reference](https://wiki.luckfox.com/Luckfox-Pico-Pro-Max/) |
| Luckfox Pico Ultra W (RV1106G3) | Passive paths only | Existing / none | Incomplete | [Reference](https://wiki.luckfox.com/Luckfox-Pico-Ultra/) |
| Radxa ZERO 3W (v1.12) | Passive paths only | Existing / none | Incomplete | [Reference](https://docs.radxa.com/en/zero/zero3/hardware-design/hardware-interface) |
| NanoPi NEO (v1.4) | Passive paths only | Existing / none | Incomplete | [Reference](https://wiki.friendlyelec.com/wiki/index.php/NanoPi_NEO) |
| BeagleBone Black RevC | Passive paths only | Existing / none | Incomplete | [Reference](https://docs.beagleboard.org/boards/beaglebone/black/ch07.html) |
| A4988 Stepper Motor Driver Carrier (#1182) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.pololu.com/product/1182) |
| DRV8833 Dual Motor Driver Carrier (#2130) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.pololu.com/product/2130) |
| TB6612 Motor Driver Breakout (#2448) | Wiring reference | Existing / none | Incomplete | [Reference](https://learn.adafruit.com/adafruit-tb6612-h-bridge-dc-stepper-motor-driver-breakout/pinouts) |
| ULN2003AN (PDIP-16) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.ti.com/lit/ds/symlink/uln2003a.pdf) |
| 4N35 (DIP-6) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.vishay.com/docs/81181/4n35.pdf) |
| IRLZ44NPBF (TO-220AB) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.infineon.com/assets/row/public/documents/24/49/infineon-irlz44n-datasheet-en.pdf) |
| LM1117MP-3.3/NOPB (SOT-223) | Estimated DC | converter | Under assumptions | [Reference](https://www.ti.com/lit/ds/symlink/lm1117.pdf) |
| Vishay 1N5819 (DO-41) | DC modeled | Existing / none | Under assumptions | [Reference](https://www.vishay.com/docs/88525/1n5817.pdf) |
| Analog Devices DS18B20+ (TO-92) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.analog.com/media/en/technical-documentation/data-sheets/ds18b20.pdf) |
| Analog Devices TMP36GT9Z (TO-92) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.analog.com/media/en/technical-documentation/data-sheets/TMP35_36_37.pdf) |
| Adafruit SHT40 STEMMA QT #4885 | Wiring reference | Existing / none | Incomplete | [Reference](https://learn.adafruit.com/adafruit-sht40-temperature-humidity-sensor/pinouts) |
| Adafruit BMP280 STEMMA QT #2651 | Wiring reference | Existing / none | Incomplete | [Reference](https://learn.adafruit.com/adafruit-bmp280-barometric-pressure-plus-temperature-sensor-breakout/pinouts) |
| Adafruit BME680 STEMMA QT #3660 | Wiring reference | Existing / none | Incomplete | [Reference](https://learn.adafruit.com/adafruit-bme680-humidity-temperature-barometic-pressure-voc-gas/pinouts) |
| Adafruit SCD41 STEMMA QT #5190 | Wiring reference | Existing / none | Incomplete | [Reference](https://learn.adafruit.com/adafruit-scd-40-and-scd-41/pinouts) |
| Adafruit VEML7700 STEMMA QT #4162 | Wiring reference | Existing / none | Incomplete | [Reference](https://learn.adafruit.com/adafruit-veml7700/pinouts) |
| Adafruit VL53L0X STEMMA QT #3317 | Wiring reference | Existing / none | Incomplete | [Reference](https://learn.adafruit.com/adafruit-vl53l0x-micro-lidar-distance-sensor-breakout/pinouts) |
| Adafruit ADXL345 STEMMA QT #1231 | Passive paths only | Existing / none | Incomplete | [Reference](https://learn.adafruit.com/adxl345-digital-accelerometer/pinouts) |
| Adafruit LSM6DSOX STEMMA QT #4438 | Passive paths only | Existing / none | Incomplete | [Reference](https://learn.adafruit.com/lsm6dsox-and-ism330dhc-6-dof-imu/pinouts) |
| Adafruit ADS1115 STEMMA QT #1085 | Passive paths only | Existing / none | Incomplete | [Reference](https://learn.adafruit.com/adafruit-4-channel-adc-breakouts/pinouts) |
| Adafruit INA219 STEMMA QT #904 | Passive paths only | Existing / none | Incomplete | [Reference](https://learn.adafruit.com/adafruit-ina219-current-sensor-breakout/pinouts) |
| SparkFun Electronics HX711 Load Cell Amplifier | Passive paths only | Existing / none | Incomplete | [Reference](https://cdn.sparkfun.com/assets/f/5/5/b/c/SparkFun_HX711_Load_Cell.pdf) |
| Plantower PMS5003 | Wiring reference | Existing / none | Incomplete | [Reference](https://cdn-shop.adafruit.com/product-files/3686/plantower-pms5003-manual_v2-3.pdf) |
| PCF8574N (PDIP-16) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.ti.com/lit/ds/symlink/pcf8574.pdf) |
| PCA9685PW (TSSOP-28) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.nxp.com/docs/en/data-sheet/PCA9685.pdf) |
| MCP23017-I/SP (SPDIP-28) | Wiring reference | Existing / none | Incomplete | [Reference](https://ww1.microchip.com/downloads/aemDocuments/documents/APID/ProductDocuments/DataSheets/MCP23017-Data-Sheet-DS20001952.pdf) |
| TCA9548APW (TSSOP-24) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.ti.com/lit/ds/symlink/tca9548a.pdf) |
| SN74HC595N (PDIP-16) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.ti.com/lit/ds/symlink/sn74hc595.pdf) |
| SN74HC165N (PDIP-16) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.ti.com/lit/ds/symlink/sn74hc165.pdf) |
| 24LC256-I/P (PDIP-8) | Wiring reference | Existing / none | Incomplete | [Reference](https://ww1.microchip.com/downloads/aemDocuments/documents/MPD/ProductDocuments/DataSheets/24AA256-24LC256-24FC256-256K-I2C-Serial-EEPROM-DS20001203.pdf) |
| DS3231SN# (SOIC-16) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.analog.com/media/en/technical-documentation/data-sheets/ds3231.pdf) |
| microSD Transflash Breakout (BOB-00544 v1.4) | Wiring reference | Existing / none | Incomplete | [Reference](https://sparkfun.com/datasheets/BreakoutBoards/microSD-Breakout-v14.pdf) |
| NRF24L01 RF Board (A) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.waveshare.net/w/upload/0/07/NRF24L01-RF-Board-UserManual.pdf) |
| RFM95W LoRa Breakout 868/915MHz (#3072) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.adafruit.com/product/3072) |
| MFRC52202HN1 (HVQFN-32) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.nxp.com/docs/en/data-sheet/MFRC522.pdf) |
| STM32 NUCLEO-F401RE | Wiring reference | Existing / none | Incomplete | [Reference](https://www.st.com/resource/en/user_manual/um1724-stm32-nucleo64-boards-mb1136-stmicroelectronics.pdf) |
| STM32 NUCLEO-G431KB | Passive paths only | Existing / none | Incomplete | [Reference](https://www.st.com/resource/en/user_manual/um2397-stm32g4-nucleo32-board-mb1430-stmicroelectronics.pdf) |
| Teensy 4.1 | Passive paths only | Existing / none | Incomplete | [Reference](https://www.pjrc.com/store/teensy41.html) |
| Mega 2560 Rev3 | Wiring reference | Existing / none | Incomplete | [Reference](https://docs.arduino.cc/resources/pinouts/A000067-full-pinout.pdf) |
| UNO R4 Minima | Wiring reference | Existing / none | Incomplete | [Reference](https://docs.arduino.cc/resources/schematics/ABX00080-schematics.pdf) |
| ESP8266-DevKitC | Wiring reference | Existing / none | Incomplete | [Reference](https://docs.espressif.com/projects/esp8266-rtos-sdk/en/latest/get-started/get-started-devkitc.html) |
| Panasonic EKMC1601111 | Wiring reference | Existing / none | Incomplete | [Reference](https://industrial.panasonic.com/cdbs/www-data/pdf/EWA0000/bltn_eng_ekmc160611_ast-ind-247327.pdf) |
| Allegro MicroSystems A3144EUA | Wiring reference | Existing / none | Incomplete | [Reference](https://www.allegromicro.com/~/media/Files/Datasheets/A3141-2-3-4-Datasheet.ashx?la=en) |
| Aosong DHT22 bare four-lead | Wiring reference | Existing / none | Incomplete | [Reference](https://cdn.sparkfun.com/assets/f/7/d/9/c/DHT22.pdf) |
| Vishay BCcomponents NTCLE100E3103JB0 | Passive paths only | Existing / none | Incomplete | [Reference](https://www.vishay.com/docs/29049/ntcle100.pdf) |
| Adafruit CdS photocell #161 | Wiring reference | Existing / none | Incomplete | [Reference](https://www.adafruit.com/product/161) |
| 1602 Parallel LCD (logical 16-pin) | Wiring reference | Existing / none | Incomplete | [Reference](https://newhavendisplay.com/content/specs/NHD-0216K1Z-FL-YBW.pdf) |
| I2C LCD1602 CN0295D (PCF8574T option) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.sunfounder.com/products/i2c-lcd1602-module) |
| Grove 4-Digit Display 104030003 v1.0 | Wiring reference | Existing / none | Incomplete | [Reference](https://wiki.seeedstudio.com/Grove-4-Digit_Display/) |
| MAX7219CNG (PDIP-24) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.analog.com/media/en/technical-documentation/data-sheets/max7219-max7221.pdf) |
| WS2812B-V5/W (5050) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.world-semi.com/web/userfiles/productfile/WS2812B_V5WDatasheet_V6.1_EN.pdf) |
| ILI9341 2.8in TFT #1770 v2 (40-header) | Passive paths only | Existing / none | Incomplete | [Reference](https://www.adafruit.com/product/1770) |
| USB–TTL Serial Cable #954 (3.3V logic) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.adafruit.com/product/954) |
| MAX485CPA+ (PDIP-8) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.analog.com/media/en/technical-documentation/data-sheets/MAX1487-MAX491.pdf) |
| SN65HVD230D (SOIC-8) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.ti.com/lit/ds/symlink/sn65hvd230.pdf) |
| MCP2515-I/P (PDIP-18) | Wiring reference | Existing / none | Incomplete | [Reference](https://ww1.microchip.com/downloads/aemDocuments/documents/APID/ProductDocuments/DataSheets/MCP2515-Family-Data-Sheet-DS20001801K.pdf) |
| BSS138 4-Channel Level Converter #757 | Passive paths only | Existing / none | Incomplete | [Reference](https://www.adafruit.com/product/757) |
| PCA9306DCTR (SSOP-8) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.ti.com/lit/ds/symlink/pca9306.pdf) |
| BZX55C5V1-TAP Zener | Wiring reference | Existing / none | Incomplete | [Reference](https://www.vishay.com/docs/85604/bzx55.pdf) |
| SMBJ5.0A-E3/52 TVS | Wiring reference | Existing / none | Incomplete | [Reference](https://www.vishay.com/docs/88392/smbj.pdf) |
| TS0201 1-Channel Relay (LOW) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.sunfounder.com/products/1channel-relay-module) |
| G5LE-1 DC5 (SPDT bare relay) | Wiring reference | Existing / none | Incomplete | [Reference](https://omronfs.omron.com/en_US/ecb/products/pdf/en-g5le.pdf) |
| D24V5F5 5V Buck Regulator (#2843) | Estimated DC | converter | Under assumptions | [Reference](https://www.pololu.com/product/2843/specs) |
| PowerBoost 1000 Basic (#2030) | Estimated DC | converter | Under assumptions | [Reference](https://www.adafruit.com/product/2030) |
| USB LiIon/LiPoly Charger #259 v1.2 | Passive paths only | Existing / none | Incomplete | [Reference](https://www.adafruit.com/product/259) |
| BQ29700DSER (WSON-6 battery protector) | Wiring reference | Existing / none | Incomplete | [Reference](https://www.ti.com/lit/ds/symlink/bq2970.pdf) |
| DS3231 Precision RTC Breakout (#3013) | Passive paths only | Existing / none | Incomplete | [Reference](https://www.adafruit.com/product/3013) |
| PCA9685 16-Channel Servo Driver (#815 rev C) | Passive paths only | Existing / none | Incomplete | [Reference](https://www.adafruit.com/product/815) |
| CAN Bus FeatherWing MCP2515 (#5709) | Passive paths only | Existing / none | Incomplete | [Reference](https://www.adafruit.com/product/5709) |
| D36V6ALV Adjustable Buck 2.5–7.5V (#3798) | Estimated DC | converter | Under assumptions | [Reference](https://www.pololu.com/product/3798) |
| SBC-RFID-RC522 SPI Reader Module | Wiring reference | Existing / none | Incomplete | [Reference](https://joy-it.net/en/products/SBC-RFID-RC522) |
| MAX7219 8×8 Red Matrix Module (10-contact) | Passive paths only | Existing / none | Incomplete | [Reference](https://www.az-delivery.de/en/products/64er-led-matrix-display) |
| Adafruit PIR Motion Sensor #189 | Passive paths only | Existing / none | Incomplete | [Reference](https://www.adafruit.com/product/189) |
| Keyestudio KS0140 28BYJ-48 5V | DC modeled | Existing / none | Under assumptions | [Reference](https://docs.keyestudio.com/projects/KS0140/en/latest/docs/KS0140.html) |
| TDK InvenSense ICM-42688-P (LGA-14) | Power unknown | load | Incomplete | [Reference](https://product.tdk.cn/system/files/dam/doc/product/sensor/mortion-inertial/imu/data_sheet/ds-000347-icm-42688-p-v1.6.pdf) |
