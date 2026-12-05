# Bundled firmware

JB stock 0.1.0 is JumperBench's configurable ESP32-S3 controller, not an Espressif product. Its corresponding source/build configuration is in `source/jb-stock/` in this package and `firmware/jb-stock/` in the repository. JumperBench source is MIT licensed; see the repository LICENSE. It uses Arduino ESP32 2.0.17 (LGPL 2.1), ESP-IDF 4.4.7 (Apache 2.0 plus component notices), and ArduinoJson 7.4.2 (MIT). Corresponding upstream sources and build material:

- https://github.com/espressif/arduino-esp32/tree/2.0.17
- https://github.com/espressif/esp-idf/tree/v4.4.7
- https://github.com/bblanchon/ArduinoJson/tree/v7.4.2

The two MicroPython 1.29.0 merged binaries were retrieved from the official download links recorded in their adjacent JSON metadata. MicroPython is an independent project, not JumperBench firmware. Its source is https://github.com/micropython/micropython/tree/v1.29.0; its license, including the ESP32 port licensing note, is in MICROPYTHON-LICENSE.txt. The ESP32 port incorporates Espressif components and their licenses.

Upstream license texts are included in this directory. Binary SHA-256 values in the adjacent release JSON files pin exactly which images this package distributes; they are locally recorded checksums, not a claim of upstream signatures. Firmware is verified again when staged and before installation. No automatic download or replacement occurs when a panel is opened.
