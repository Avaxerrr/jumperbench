import { PART_ICONS } from "../iconCatalog.js";
import type { ComponentDefinition } from "../types.js";
export const definition: ComponentDefinition = {
    mechanical: { model: "controller", width: 25, depth: 45, height: 6, lift: 3 },
    icon: PART_ICONS.mcu,
    kind: "mcu", label: "MCU / Dev Board", category: "mcu",
    sharedSimulation: true,
    frameless: false,
    templates: [{
            templateId: "mcu-esp32-s3",
            searchTerms: ["iot", "robotics"],
            category: "mcu",
            label: "ESP32-S3-DevKitC-1 (N16R8)",
            shortDesc: "Espressif · 44-pin, 16MB/8MB PSRAM, Dual Micro-USB",
            spec: {
                template: "espressif/esp32-s3-devkitc-1-n16r8",
                kind: "mcu",
            },
        },
        {
            templateId: "mcu-seeed-xiao-c3",
            category: "mcu",
            label: "Seeed XIAO ESP32-C3",
            shortDesc: "Seeed Studio · 14-pad RISC-V (D0=GPIO2)",
            spec: {
                template: "seeed/xiao-esp32c3",
                kind: "mcu",
            },
        },
        {
            templateId: "mcu-seeed-xiao",
            category: "mcu",
            label: "Seeed XIAO ESP32-S3",
            shortDesc: "Seeed Studio · 14-pad Dual-Core PSRAM (D0=GPIO1)",
            spec: {
                template: "seeed/xiao-esp32s3",
                kind: "mcu",
            },
        },
        {
            templateId: "mcu-esp32",
            searchTerms: ["iot", "robotics"],
            category: "mcu",
            label: "ESP32 DevKit V1 (30-Pin)",
            shortDesc: "Espressif / DOIT · WROOM-32, 3.3V Wi-Fi/BT",
            spec: {
                template: "espressif/esp32-devkit-v1",
                kind: "mcu",
            },
        },
        {
            templateId: "mcu-uno",
            category: "mcu",
            label: "Arduino Uno R3",
            shortDesc: "Arduino · ATmega328P, 5V, A000066",
            spec: {
                template: "arduino/uno-r3",
                kind: "mcu",
            },
        },
        {
            templateId: "mcu-nano",
            category: "mcu",
            label: "Arduino Nano V3",
            shortDesc: "Arduino · ATmega328P, 30-pin DIP, A000005",
            spec: {
                template: "arduino/nano-v3",
                kind: "mcu",
            },
        },
        {
            templateId: "mcu-pico",
            category: "mcu",
            label: "Raspberry Pi Pico",
            shortDesc: "Raspberry Pi · RP2040, 40+3 pads, 3.3V",
            spec: {
                template: "raspberrypi/pico",
                kind: "mcu",
            },
        },
        {
            templateId: "mcu-esp32-c3-supermini",
            searchTerms: ["iot", "robotics"],
            category: "mcu",
            label: "ESP32-C3 SuperMini",
            shortDesc: "Espressif · 16-pin compact USB-C RISC-V",
            spec: {
                template: "espressif/esp32-c3-supermini",
                kind: "mcu",
            },
        }],
    controls: { gpio: true, usbPower: true },
};
