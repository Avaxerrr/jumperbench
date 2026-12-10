import { uncharacterizedPeripheral } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

// Exact SparkFun GPS-18037, v1.0 / v10, stock jumpers.
// https://www.sparkfun.com/sparkfun-gnss-receiver-breakout-max-m10s-qwiic.html
// https://docs.sparkfun.com/SparkFun_u-blox_MAX-M10S/hardware_overview/
// https://cdn.sparkfun.com/assets/f/3/f/b/4/SparkFun_u-blox_GNSS_MAX-M10S_Schematic_v10.pdf
// Eagle board coordinates and signal contactrefs verify all PTH positions:
// https://cdn.sparkfun.com/assets/c/5/9/6/8/SparkFun_u-blox_GNSS_MAX-M10S_Board_Files_v10.zip
// Top view: SMA to the right. J5 left pads1..8 top-to-bottom; J3 top pads4..1
// left-to-right; J1 bottom pads1..6 left-to-right. Qwiic sockets parallel J3.
const id = "sparkfun/max-m10s-gps-18037-v1-0";
const bonds: ReadonlyArray<readonly [string, string]> = [
    ["GND_J5_1", "GND_J3_1"], ["GND_J5_1", "GND_J1_6"], ["GND_J5_1", "GND_SMA"],
    ["3V3", "3V3_J3_2"], ["3V3", "3V3_J1_4"],
    ["TXD", "TXD_J1_2"], ["RXD", "RXD_J1_3"],
];

export const board: BoardDatabaseEntry = {
    id, manufacturer: "SparkFun Electronics", model: "MAX-M10S GNSS Breakout (GPS-18037)",
    revision: "v1.0 / v10 · stock jumpers · 3.3V", sku: "GPS-18037",
    datasheetUrl: "https://docs.sparkfun.com/SparkFun_u-blox_MAX-M10S/hardware_overview/",
    silkscreenModel: "MAX-M10S",
    electrical: { defaultI2cAddress: "0x42", i2cAddrHint: "Default 7-bit address 0x42; receiver configuration can change it. The I2C pull-up jumper is open on the stock board." },
    definition: {
        controller: false, terminals: { fixed: true }, trace: () => bonds,
        power: { connections: () => bonds },
    },
    // Passive duplicate-pad bonds only. No receiver, UART/I2C, RF, PPS or battery model.
    simulation: {
        connections: () => bonds, continuity: () => bonds,
        stamp: ({ resistor }) => { for (const [a, b] of bonds) resistor(a, b, 0.01); },
    },
    spec: {
    powerProfile: uncharacterizedPeripheral({
  "label": "SparkFun MAX-M10S GNSS (GPS-18037) · explicit incomplete supply scope",
  "source": "https://docs.sparkfun.com/SparkFun_u-blox_MAX-M10S/hardware_overview/",
  "conditions": "The exact GNSS breakout adds a backup cell, antenna bias and indicator paths. Receiver VCC/VIO tracking data alone is not the whole assembled board draw or backup-transfer behavior.",
  "ports": [
    {
      "id": "3V3",
      "pinId": "3V3",
      "returnPinId": "GND_J5_1",
      "nominalVoltageV": 3.3,
      "minVoltageV": 3.3,
      "maxVoltageV": 3.3,
      "reason": "The exact GNSS breakout adds a backup cell, antenna bias and indicator paths. Receiver VCC/VIO tracking data alone is not the whole assembled board draw or backup-transfer behavior."
    }
  ],
  "connections": bonds
}),
        // Appearance: https://www.sparkfun.com/sparkfun-gnss-receiver-breakout-max-m10s-qwiic.html (selected product photograph; coarse PCB hue only).
        color: "#B91C1C",
        name: "SparkFun MAX-M10S GNSS (GPS-18037)",
        subtitle: "v1.0 · 3.3V · UART / I2C · SMA antenna",
        kind: "sensor", visual: "module-overview", voltage: "3.3V",
        pins: {
            left: [
                pin("GND_J5_1", "GND", { role: "gnd", row: "J5.1" }),
                pin("3V3", "3V3", { role: "power_3v3", voltage: "3.3V", row: "J5.2", note: "3.3V input; no 5V input regulator or level shifter is implied. Shared with Qwiic and other 3V3 headers." }),
                pin("SAFEBOOT_N", "SAFE", { role: "other", voltage: "3.3V", row: "J5.3", aliases: ["SAFE"], note: "Active-low recovery input; leave open normally. Internally linked to PPS through the receiver's 1 kohm resistor." }),
                pin("TXD", "TX", { role: "uart_tx", voltage: "3.3V", row: "J5.4", aliases: ["TX"], note: "Receiver TX output; connect to host RX. Same signal as J1.2." }),
                pin("RXD", "RX", { role: "uart_rx", voltage: "3.3V", row: "J5.5", aliases: ["RX"], note: "Receiver RX input; connect to host TX. Same signal as J1.3." }),
                pin("TIMEPULSE", "PPS", { role: "other", voltage: "3.3V", row: "J5.6", aliases: ["PPS"], note: "Time-pulse output shared with PPS LED. Do not hold low at startup; waveform and position lock are not simulated." }),
                pin("EXTINT", "EINT", { role: "other", voltage: "3.3V", row: "J5.7", aliases: ["EINT"], note: "Receiver external-interrupt/control signal; optional functions depend on receiver configuration." }),
                pin("RESET_N", "RST", { role: "other", voltage: "3.3V", row: "J5.8", aliases: ["RST"], note: "Active-low receiver reset input; leave open if unused." }),
            ],
            top: [
                pin("SCL", "SCL", { role: "i2c_scl", voltage: "3.3V", row: "J3.4", note: "I2C clock; Qwiic J2/J4 pin4 shares this net. Stock board's 2.2 kohm pull-up jumper is OPEN; host/bus pull-ups are required." }),
                pin("SDA", "SDA", { role: "i2c_sda", voltage: "3.3V", row: "J3.3", note: "I2C data, default 7-bit 0x42; Qwiic J2/J4 pin3 shares this net. Stock pull-up jumper is OPEN." }),
                pin("3V3_J3_2", "3V3", { role: "power_3v3", voltage: "3.3V", row: "J3.2", note: "Common 3.3V input rail; same as Qwiic pin2 and J5.2." }),
                pin("GND_J3_1", "GND", { role: "gnd", row: "J3.1" }),
            ],
            bottom: [
                pin("NC_J1_1", "NC", { role: "other", row: "J1.1", unused: true, note: "Unused serial-adapter header position; no DTR function is connected." }),
                pin("TXD_J1_2", "TX", { role: "uart_tx", voltage: "3.3V", row: "J1.2", note: "Same receiver TX net as J5.4; connect to host RX." }),
                pin("RXD_J1_3", "RX", { role: "uart_rx", voltage: "3.3V", row: "J1.3", note: "Same receiver RX net as J5.5; connect to host TX." }),
                pin("3V3_J1_4", "3V3", { role: "power_3v3", voltage: "3.3V", row: "J1.4", note: "3.3V input connected through the stock closed MEAS jumper. Cut-jumper measurement mode is not represented by this profile." }),
                pin("NC_J1_5", "NC", { role: "other", row: "J1.5", unused: true, note: "Unused serial-adapter header position; no CTS flow control is connected." }),
                pin("GND_J1_6", "GND", { role: "gnd", row: "J1.6" }),
            ],
            right: [
                pin("RF_IN", "SMA center", { role: "other", row: "E1.SIG", note: "SMA GNSS antenna center contact, with active-antenna bias circuitry on the stock PCB. Use a suitable antenna/coax; not a GPIO/ADC jumper. RF and antenna bias are not simulated." }),
                pin("GND_SMA", "SMA shell", { role: "gnd", row: "E1.GND", note: "Logical SMA shell/ground contact; represents the connector shell, not each separate mounting pad." }),
            ],
        },
    },
    profile: {
        id, name: "SparkFun GPS-18037 MAX-M10S GNSS breakout v1.0",
        manufacturer: "SparkFun Electronics", revision: "v1.0 / v10 · stock jumpers",
        mcu: "u-blox MAX-M10S L1 GNSS receiver; peripheral breakout, not an MCU board",
        logicVoltage: "3.3V input and signal baseline; not 5V tolerant",
        inputVoltage: "3.3V through a PTH 3V3 terminal or Qwiic; stock MEAS jumper closed",
        memory: "Receiver configuration/backup domain; onboard rechargeable backup cell",
        usb: "UART and I2C (default 7-bit 0x42); no USB connector or exposed SPI interface",
        gpioMaxCurrent: "No total board current draw or per-signal load budget asserted; use the exact receiver/antenna integration specifications",
        strappingPins: [],
        notes: [
            "Exact SparkFun GPS-18037 hardware v1.0, with SMA at right in the component-side top view. Header order comes from the Eagle board's pad coordinates and contactrefs.",
            "Models all 18 PTH header positions plus two logical SMA contacts. Qwiic J2/J4 sockets parallel J3: pin1 GND, pin2 3.3V, pin3 SDA, pin4 SCL. Separate Qwiic cable sockets are reference-only here.",
            "J1.1 and J1.5 are NC. Duplicated UART, supply and ground terminals are electrically bonded by a passive continuity model; no UART data or receiver behavior is generated.",
            "Stock I2C pull-up jumper is open. Supply appropriate bus pull-ups; avoid blindly enabling multiple 2.2 kohm pull-ups across a long Qwiic chain. Receiver configuration can change the 0x42 address.",
            "The hookup guide quotes UART 38400 baud; current bare-module R08 lists 9600 baud. Check the fitted receiver's saved configuration instead of assuming one universal baud rate.",
            "Stock MEAS jumper is closed; PWR/PPS LED jumpers are closed. The onboard rechargeable backup cell and charging circuit are board features, not exposed backup-supply terminals in this profile.",
            "Do not force PPS/SAFE low at startup. Supply a suitable GNSS antenna; RF layout, antenna bias, fixes, PPS timing, NMEA/UBX parsing and battery behavior are not simulated.",
            "Generic schematic artwork; no hardware adapter, firmware execution, USB power port or invented supply-current estimate is included.",
        ],
        pins: [
            { keys: ["3V3", "3V3_J3_2", "3V3_J1_4"], tags: [tag("3.3V INPUT", "power")], gpioOutput: false, maxVoltage: "3.3V" },
            { keys: ["GND_J5_1", "GND_J3_1", "GND_J1_6", "GND_SMA"], tags: [tag("COMMON GND", "gnd")], gpioOutput: false },
            { keys: ["SCL"], tags: [tag("I2C CLOCK", "i2c")], gpioOutput: false, maxVoltage: "3.3V" },
            { keys: ["SDA"], tags: [tag("I2C DATA", "i2c")], gpioOutput: false, maxVoltage: "3.3V" },
            { keys: ["TXD", "TXD_J1_2"], tags: [tag("RECEIVER UART TX", "uart")], gpioOutput: false, maxVoltage: "3.3V" },
            { keys: ["RXD", "RXD_J1_3"], tags: [tag("RECEIVER UART RX", "uart")], gpioOutput: false, inputOnly: true, maxVoltage: "3.3V" },
            { keys: ["RESET_N", "SAFEBOOT_N", "EXTINT"], tags: [tag("RECEIVER CONTROL", "system")], gpioOutput: false, maxVoltage: "3.3V" },
            { keys: ["TIMEPULSE"], tags: [tag("PPS OUTPUT / LED", "system")], gpioOutput: false, maxVoltage: "3.3V" },
            { keys: ["NC_J1_1", "NC_J1_5"], tags: [tag("NOT CONNECTED", "system")], gpioOutput: false },
            { keys: ["RF_IN"], tags: [tag("SMA RF / BIAS", "system")], gpioOutput: false, note: "Antenna RF connector, not a digital/ADC input." },
        ],
    },
};
