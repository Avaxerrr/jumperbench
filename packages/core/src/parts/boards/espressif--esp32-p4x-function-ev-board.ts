import { attachEspressifBoardPower } from "./espressifBoardPower.js";
// PCB appearance (coarse reference color, not a footprint): https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32p4/_images/esp32-p4x-function-ev-board-isometric_v1.6.png
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

// Current P4X guide: J1 header, stock NC links, C6 companion and three USB-C inputs.
// https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32p4/esp32-p4x-function-ev-board/user_guide.html
// Official reference bundle: SCH_ESP32-P4X_FUNCTION_EV_BOARD_V1.7_20260203.pdf,
// pp2–6. The same bundle contains PCB/layout v1.6 (2025-09-25), not v1.7 PCB files.
// https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32p4/_downloads/3ccd3fcf4b943035f2313b42bcff07e7/ESP32-P4X-Function-EV-Board-EN.zip
// Arduino's current page calls the carrier v1.6 and distinguishes P4 silicon >=v3.1.
// https://docs.espressif.com/projects/arduino-esp32/en/latest/boards/ESP32-P4X-Function-EV-Board.html
// P4 datasheet v0.7 Tables 2-1/2-7 and section 3: IO domains, ADCs and straps.
// https://documentation.espressif.com/esp32-p4_datasheet_en.pdf
const id = "espressif/esp32-p4x-function-ev-board-sch-v1-7";
const revision = "PCB/layout v1.6 · schematic v1.7 (2026-02-03) · stock links";
const restricted = "VDD_IO_5 is supplied by software-controlled ESP_LDO_VO4 (off/1.8V/3.3V). This profile uses a conservative 1.8V planning ceiling and disables GPIO output/firmware assignment until the actual domain is verified; it does not emulate LDO configuration.";
const gpio = (n: number, position: number, note?: string) => pin(`GPIO${n}`, `${n}`, {
    role: "gpio", voltage: [46, 47, 48].includes(n) ? "1.8V" : "3.3V",
    row: `J1.${position}`, aliases: [`IO${n}`, `${n}`], ...(note ? { note } : {}),
});
const ground = (position: number) => pin(`GND_J1_${position}`, "GND", { role: "gnd", row: `J1.${position}` });
const nc = (position: number, label: string, note: string) => pin(`NC_J1_${position}`, label, {
    role: "other", row: `J1.${position}`, unused: true, note,
});

export const board: BoardDatabaseEntry = {
    id,
    manufacturer: "Espressif Systems",
    model: "ESP32-P4X Function EV (sch v1.7)",
    revision,
    sku: "ESP32-P4X-Function-EV-Board",
    datasheetUrl: "https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32p4/esp32-p4x-function-ev-board/user_guide.html",
    silkscreenModel: "ESP32-P4X",
    firmware: { family: "esp32" },
    definition: { terminals: { fixed: true }, power: { usb: true } },
    // No board current draw or peripheral rail-current budget is asserted.
    spec: {
        color: "#242629",
        name: "ESP32-P4X Function EV (sch v1.7)",
        subtitle: "J1 breakout · GPIO46–48 restricted · 16MB flash / 32MB PSRAM",
        kind: "mcu", visual: "esp32-p4-function", voltage: "3.3V",
        pins: {
            // Logical breakout of one 2x20 J1 header: odd positions down the left,
            // even positions down the right. These are not opposite PCB edge rows.
            left: [
                pin("3V3", "3V3", { role: "power_3v3", voltage: "3.3V", row: "J1.1", note: "ESP_3V3 board rail; same rail as J1.17. No available peripheral current budget is asserted." }),
                pin("GPIO7", "7", { role: "i2c_sda", voltage: "3.3V", row: "J1.3", aliases: ["IO7", "7", "SDA", "ESP_I2C_SDA"], note: "Shared onboard I2C SDA for ES8311 codec and camera/display connectors; pull-ups fitted. Avoid push-pull GPIO drive while the shared bus is active." }),
                pin("GPIO8", "8", { role: "i2c_scl", voltage: "3.3V", row: "J1.5", aliases: ["IO8", "8", "SCL", "ESP_I2C_SCL"], note: "Shared onboard I2C SCL for ES8311 codec and camera/display connectors; pull-ups fitted. Coordinate with onboard devices." }),
                gpio(23, 7, "ADC1 channel 7; analog conversion range depends on attenuation/calibration, not the digital 3.3V ceiling."),
                ground(9),
                gpio(21, 11, "ADC1 channel 5."),
                gpio(20, 13, "ADC1 channel 4."),
                gpio(6, 15, "Shared C6_WAKEUP connection to companion ESP32-C6 IO2; coordinate both processors before GPIO drive."),
                pin("3V3_J1_17", "3V3", { role: "power_3v3", voltage: "3.3V", row: "J1.17", note: "Same ESP_3V3 rail as J1.1." }),
                gpio(3, 19, "Touch channel 2; alternate JTAG MTDI."),
                gpio(2, 21, "Touch channel 1; alternate JTAG MTCK."),
                nc(23, "NC (0)", "Stock J1.23 is disconnected from GPIO0. The guide requires moving R61 to R199 and disabling XTAL_32K to expose it; modified assemblies need a separate profile."),
                ground(25),
                nc(27, "NC", "J1.27 has no connection in the current guide and reference schematic."),
                gpio(33, 29),
                gpio(26, 31, "Shared with USB OTG Full-Speed D- on J20 through a 33-ohm series path. Disconnect/reconfigure USB use before treating it as GPIO."),
                gpio(48, 33, restricted),
                gpio(53, 35, "ADC2 channel 4 / analog comparator alternate function, shared with NS4150B amplifier PA_CTRL. External use can change amplifier state."),
                gpio(47, 37, restricted),
                ground(39),
            ],
            right: [
                pin("5V", "5V", { role: "power_5v", voltage: "5V", row: "J1.2", note: "VCC_5V rail after board power selection/switch; same rail as J1.4. Documented board power inputs are the three USB-C ports." }),
                pin("5V_J1_4", "5V", { role: "power_5v", voltage: "5V", row: "J1.4", note: "Same VCC_5V rail as J1.2." }),
                ground(6),
                pin("GPIO37", "37", { role: "uart_tx", voltage: "3.3V", row: "J1.8", aliases: ["IO37", "37", "TX", "U0TXD"], note: "UART0 TX and boot strap; no onboard USB-UART bridge. Avoid forcing the sampled strap during reset." }),
                pin("GPIO38", "38", { role: "uart_rx", voltage: "3.3V", row: "J1.10", aliases: ["IO38", "38", "RX", "U0RXD"], note: "UART0 RX and boot strap; no onboard USB-UART bridge. Avoid forcing the sampled strap during reset." }),
                gpio(22, 12, "ADC1 channel 6."),
                ground(14),
                gpio(5, 16, "Touch channel 4; alternate JTAG MTDO."),
                gpio(4, 18, "Touch channel 3; alternate JTAG MTMS."),
                ground(20),
                nc(22, "NC (1)", "Stock J1.22 is disconnected from GPIO1. The guide requires moving R59 to R197 and disabling XTAL_32K to expose it; modified assemblies need a separate profile."),
                gpio(36, 24, "Boot and ROM-message strap. Joint download boot requires GPIO35 LOW and GPIO36 HIGH; preserve the board's reset/BOOT configuration."),
                gpio(32, 26),
                nc(28, "NC", "J1.28 has no connection in the current guide and reference schematic."),
                ground(30),
                gpio(54, 32, "ADC2 channel 5 / analog comparator alternate function, shared with companion C6_EN/CHIP_PU. Driving LOW resets/disables the companion radio processor."),
                ground(34),
                gpio(46, 36, restricted),
                gpio(27, 38, "Shared with USB OTG Full-Speed D+ on J20 through a 33-ohm series path. Disconnect/reconfigure USB use before treating it as GPIO."),
                nc(40, "NC (45)", "Stock J1.40 is disconnected from GPIO45, which controls SD_PWRn. The guide requires moving R231 to R100 and disabling SD_PWRn to expose it; modified assemblies need a separate profile."),
            ],
            bottom: [
                pin("USB", "USB Serial/JTAG", { role: "usb_power", voltage: "5V", row: "J19", aliases: ["USB_SERIAL_JTAG", "J19"], note: "USB-C J19, 5V bundled power input. Native Serial/JTAG uses GPIO24/25; this is not a USB-UART bridge." }),
                pin("USB_FS", "USB Full-Speed", { role: "usb_power", voltage: "5V", row: "J20", aliases: ["J20"], note: "USB-C J20, 5V bundled power input. Full-Speed OTG data share GPIO26/27 with J1; data protocol is not simulated." }),
                pin("USB_HS", "USB High-Speed", { role: "usb_power", voltage: "5V", row: "J15", aliases: ["J15"], note: "USB-C J15, 5V bundled power input and High-Speed OTG device connector. Shares its controller with reference-only Type-A J18; do not use both together." }),
            ],
        },
    },
    profile: {
        id, name: "Espressif ESP32-P4X Function EV (schematic v1.7 stock links)",
        manufacturer: "Espressif Systems", revision,
        mcu: "ESP32-P4 silicon v3.1 or later · dual-core RISC-V up to 400MHz + 40MHz LP core · ESP32-C6 companion radio",
        logicVoltage: "3.3V fixed J1 banks; GPIO46/47/48 have a software-controlled off/1.8V/3.3V bank and a restricted 1.8V planning ceiling",
        inputVoltage: "5V through USB-C J19 (Serial/JTAG), J20 (Full-Speed), or J15 (High-Speed); board switch must be ON",
        memory: "16MB board SPI flash · 32MB P4 in-package PSRAM",
        usb: "Three native USB-C ports: Serial/JTAG, OTG Full-Speed, OTG High-Speed; High-Speed Type-A is reference-only in this profile",
        gpioMaxCurrent: "No per-pin load or peripheral-rail current budget asserted; consult exact silicon/board configuration and use external load drivers",
        strappingPins: [
            { pin: "GPIO36", note: "Boot/ROM-message strap. Joint download requires GPIO35 LOW and GPIO36 HIGH; GPIO35 HIGH selects SPI boot." },
            { pin: "GPIO37", note: "Sampled boot strap and UART0 TX; coordinate external circuitry during reset." },
            { pin: "GPIO38", note: "Sampled boot strap and UART0 RX; coordinate external circuitry during reset." },
        ],
        notes: [
            "Baseline is the official bundle's v1.7 schematic dated 2026-02-03 with stock resistor links; that bundle includes v1.6 PCB/layout files dated 2025-09-25. Arduino documentation calls the current board v1.6. This identity does not assert all retail v1.6 assemblies have identical wiring.",
            "Current P4X uses P4 silicon v3.1 or later; legacy P4 Function EV v1.4/v1.5.2 are different EOL variants. P4 itself has no Wi-Fi/Bluetooth radio; the fitted ESP32-C6-MINI-1 provides those functions.",
            "The profile exposes J1's 40 positions and three bundled USB-C power inputs only. MIPI, RJ45, audio, microSD, Type-A host, companion programming and other interfaces in the artwork are reference-only and are not connectable or simulated here.",
            "J1 is one 2x20 header represented as a logical breakout: odd positions 1–39 run down the left and even positions 2–40 down the right. These are not opposite physical PCB-edge headers. Every J1 terminal includes its physical position.",
            "Stock J1.22/23 are NC while GPIO1/0 serve the 32kHz crystal. J1.40 is NC while GPIO45 serves SD_PWRn. J1.27/28 are unconnected. Rework instructions do not make these stock terminals available GPIOs.",
            restricted,
            "GPIO7/8 share the codec/camera/display I2C bus; GPIO6 shares companion C6_WAKEUP; GPIO53 controls the amplifier; GPIO54 controls companion enable/reset. Coordinate onboard peripherals before external GPIO or ADC use.",
            "GPIO26/27 share the Full-Speed USB data pair. UART0 on GPIO37/38 is a header connection, not USB-UART. Other chip straps GPIO34/35 are not exposed through this stock J1 profile.",
            "USB-C inputs are selected through board power circuitry and SW3. The simplified DC model assumes the board switch is ON; it does not emulate port negotiation, power-source selection, LDO enable/voltage changes, or USB data.",
            "No total board current draw or safe peripheral-rail current budget is asserted. Fixed-bank 3.3V and restricted-bank 1.8V limits are conservative planning ceilings, not absolute-maximum stress ratings.",
            "Schematic overview artwork is illustrative; exact physical connector placement is not promised. Catalog presence does not enable hardware access, flashing, CPU execution, radio, multimedia or firmware-driven USB simulation.",
        ],
        pins: [
            { keys: ["3V3", "3V3_J1_17"], tags: [tag("ESP_3V3 RAIL", "power")], gpioOutput: false, maxVoltage: "3.3V" },
            { keys: ["5V", "5V_J1_4"], tags: [tag("VCC_5V RAIL", "power")], gpioOutput: false, maxVoltage: "5V" },
            { keys: ["GND_J1_6", "GND_J1_9", "GND_J1_14", "GND_J1_20", "GND_J1_25", "GND_J1_30", "GND_J1_34", "GND_J1_39"], tags: [tag("COMMON GND", "gnd")], gpioOutput: false },
            { keys: ["NC_J1_22", "NC_J1_23", "NC_J1_27", "NC_J1_28", "NC_J1_40"], tags: [tag("STOCK NC", "system")], gpioOutput: false, note: "Not connected as assembled; no GPIO assignment in this stock profile." },
            { keys: ["USB", "USB_FS", "USB_HS"], tags: [tag("USB-C POWER IN", "power")], gpioOutput: false, maxVoltage: "5V" },
            { keys: ["GPIO2", "GPIO3", "GPIO4", "GPIO5"], tags: [tag("GPIO / TOUCH", "touch"), tag("JTAG ALT", "system")], maxVoltage: "3.3V" },
            { keys: ["GPIO6"], tags: [tag("C6 WAKEUP SHARED", "system"), tag("TOUCH5", "touch")], maxVoltage: "3.3V", note: "Coordinate companion GPIO2 firmware before external drive." },
            { keys: ["GPIO7"], tags: [tag("SHARED I2C SDA", "i2c"), tag("TOUCH6", "touch")], maxVoltage: "3.3V", note: "Onboard codec and camera/display I2C SDA; pull-ups fitted." },
            { keys: ["GPIO8"], tags: [tag("SHARED I2C SCL", "i2c"), tag("TOUCH7", "touch")], maxVoltage: "3.3V", note: "Onboard codec and camera/display I2C SCL; pull-ups fitted." },
            { keys: ["GPIO20", "GPIO21", "GPIO22", "GPIO23"], tags: [tag("ADC1 CH4–7", "adc"), tag("GPIO", "io")], maxVoltage: "3.3V", note: "ADC measurement range depends on attenuation and calibration." },
            { keys: ["GPIO26", "GPIO27"], tags: [tag("FULL-SPEED USB SHARED", "system")], maxVoltage: "3.3V", note: "Shared with J20 native USB data through series resistors; disconnect/reconfigure before GPIO use." },
            { keys: ["GPIO32", "GPIO33"], tags: [tag("GPIO", "io")], maxVoltage: "3.3V" },
            { keys: ["GPIO36"], tags: [tag("BOOT / ROM STRAP", "system")], strapping: true, maxVoltage: "3.3V", note: "Joint download: GPIO35 LOW and GPIO36 HIGH; preserve stock boot straps." },
            { keys: ["GPIO37"], tags: [tag("UART0 TX", "uart"), tag("BOOT STRAP", "system")], strapping: true, maxVoltage: "3.3V", note: "No USB-UART bridge; header UART0 TX also sampled at reset." },
            { keys: ["GPIO38"], tags: [tag("UART0 RX", "uart"), tag("BOOT STRAP", "system")], strapping: true, maxVoltage: "3.3V", note: "No USB-UART bridge; header UART0 RX also sampled at reset." },
            { keys: ["GPIO46", "GPIO47", "GPIO48"], tags: [tag("VARIABLE SDIO BANK", "system"), tag("OUTPUT RESTRICTED", "system")], gpioOutput: false, maxVoltage: "1.8V", note: restricted },
            { keys: ["GPIO53"], tags: [tag("ADC2 CH4 / COMPARATOR", "adc"), tag("AMPLIFIER CTRL SHARED", "system")], maxVoltage: "3.3V", note: "Shared amplifier control; external use can change audio amplifier state." },
            { keys: ["GPIO54"], tags: [tag("ADC2 CH5 / COMPARATOR", "adc"), tag("C6 ENABLE SHARED", "system")], maxVoltage: "3.3V", note: "Shared companion C6 enable/reset; LOW disables the companion." },
        ],
    },
};

attachEspressifBoardPower(board, {
  "source": "https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32p4/esp32-p4x-function-ev-board/user_guide.html",
  "regulator": "switching",
  "regulatorName": "Documented3V3 buck power rail",
  "conditions": "P4X stock links, physical board power switch ON and USB device supply scenario. ThreeUSB inputs represented by estimated one-way selected paths; no USB host output, PD, internal VDD_HP or firmwareLDO_VO3/4 behavior is inferred. GPIO46\u201348 stay restricted by their existing profile."
});
