import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
import { indicativeGnssProfile } from "./powerProfileHelpers.js";

// Manufacturer Table 10 / Figure 2: component-side top view; left pads 10–18,
// right pads 9–1. This is an 18-pad LCC solder-down module, not a jumper breakout.
// https://content.u-blox.com/sites/default/files/documents/MAX-F10S_DataSheet_UBXDOC-963802114-12732.pdf
// Tables 13/14: VCC 1.76–3.6V; V_IO 2.7–3.6V(open VIO_SEL),1.76–1.98V(GND);
// V_IO<=VCC, backup 1.65–3.6V, RF 50 ohm, VCC_RF output operating limit 50 mA.
// This profile deliberately fixes a 3.3V integration baseline with VIO_SEL open.
// F10 SPG 6.00 Table 67: I2C disabled by default; no active address asserted.
// https://content.u-blox.com/sites/default/files/documents/u-blox-F10-SPG-6.00_InterfaceDescription_UBX-23002975.pdf
const id = "ublox/max-f10s-00b-00";
const ioNote = "3.3V V_IO baseline; inputs must stay within 0..V_IO. No 5V tolerance. Other supply/selector configurations need a separately verified profile.";

export const board: BoardDatabaseEntry = {
    id, manufacturer: "u-blox", model: "MAX-F10S-00B-00",
    revision: "R03 (2025-04-09) · ROM SPG 6.00 · 3.3V wiring baseline",
    sku: "MAX-F10S-00B-00", datasheetUrl: "https://content.u-blox.com/sites/default/files/documents/MAX-F10S_DataSheet_UBXDOC-963802114-12732.pdf", silkscreenModel: "MAX-F10S",
    definition: { terminals: { fixed: true }, controller: false, bonds: board => board.powerProfile ? [["GND_1", "GND_10"], ["GND_1", "GND_12"]] : [] },
    spec: {
        powerProfile: indicativeGnssProfile({ source: "https://content.u-blox.com/sites/default/files/documents/MAX-F10S_DataSheet_UBXDOC-963802114-12732.pdf", trackingMa: 16, acquisitionMa: 21, ioMa: 3,
            conditions: "UBXDOC-963802114-12732 R03 Table15, defaultGPS+GAL+BDS at1Hz and representative-130dBm signal: separate VCC16mA tracking/21mA acquisition and V_IO3mA." }),
        // Neutral assembly/interface terminal overview; not a carrier PCB or physical footprint.
        name: "u-blox MAX-F10S-00B-00 (bare module)",
        subtitle: "L1/L5 dual-band GNSS · LCC-18 solder-down · 3.3V profile",
        kind: "sensor", visual: "package-reference", voltage: "3.3V",
        pins: {
            left: [
                pin("GND_10", "GND", { role: "gnd", row: "LCC.10" }),
                pin("RF_IN", "RF_IN", { role: "other", row: "LCC.11", note: "50-ohm GNSS RF input with internal DC block. Requires RF PCB layout/coax and suitable antenna; not a digital/analog jumper signal." }),
                pin("GND_12", "GND", { role: "gnd", row: "LCC.12", note: "RF return/ground; connect every module ground pad." }),
                pin("LNA_EN", "LNA_EN", { role: "other", voltage: "3.3V", row: "LCC.13", note: "Receiver output controlling an external LNA/active-antenna circuit; not a power input or a host-controlled GPIO. " + ioNote }),
                pin("VCC_RF", "VCC_RF OUT", { role: "other", row: "LCC.14", note: "RF-section supply OUTPUT, not external power input. Datasheet operating limit 50 mA and output up to VCC - 0.1V; antenna bias requires the reference circuit. No live output source/current model is supplied." }),
                pin("VIO_SEL", "VIO_SEL", { role: "other", row: "LCC.15", note: "Leave OPEN for this 3.3V V_IO profile. GND selects 1.8V mode on real hardware; do not tie to an antenna supply or assume the app changes operating modes." }),
                pin("SDA", "SDA", { role: "i2c_sda", voltage: "3.3V", row: "LCC.16", note: "I2C peripheral data; F10 SPG 6.00 disables I2C by default. Enable and verify address in receiver configuration before using this bus. Pull-ups must reference V_IO." }),
                pin("SCL", "SCL", { role: "i2c_scl", voltage: "3.3V", row: "LCC.17", note: "I2C peripheral clock with clock stretching; configure host timing to the exact receiver specification. Pull-ups must reference V_IO." }),
                pin("SAFEBOOT_N", "SAFEBOOT_N", { role: "other", voltage: "3.3V", row: "LCC.18", aliases: ["SAFE"], note: "Active-low recovery input; leave open normally. Internally linked to TIMEPULSE through 1 kohm, so holding either low at startup can enter safeboot." }),
            ],
            right: [
                pin("RESET_N", "RESET_N", { role: "other", voltage: "3.3V", row: "LCC.9", aliases: ["RST"], note: "Active-low reset input; low for at least 1 ms resets the receiver. Leave open if unused; reset clears backup information and can require a cold start." }),
                pin("VCC", "VCC", { role: "power_vcc", voltage: "3.3V", row: "LCC.8", note: "Main input supply.3.3V baseline; manufacturer operating range 1.76–3.6V. Provide local decoupling and startup-current capacity from the integration design." }),
                pin("V_IO", "V_IO", { role: "power_vcc", voltage: "3.3V", row: "LCC.7", aliases: ["VCC_IO"], note: "Separate digital IO supply. This baseline supplies 3.3V with VIO_SEL open and VCC>=V_IO; it is not a regulator output." }),
                pin("V_BCKP", "V_BCKP", { role: "power_vcc", voltage: "3.3V", row: "LCC.6", aliases: ["VBAT"], note: "Independent backup input, operating 1.65–3.6V. Leave open without external backup supply; do not short to an onboard charger that this bare module does not have." }),
                pin("EXTINT", "EXTINT", { role: "other", voltage: "3.3V", row: "LCC.5", aliases: ["EINT"], note: "External interrupt/wake input in the default configuration; optional alternative receiver functions require configuration. " + ioNote }),
                pin("TIMEPULSE", "TIMEPULSE", { role: "other", voltage: "3.3V", row: "LCC.4", aliases: ["PPS"], note: "Receiver time-pulse output; do not force low at startup because of the internal 1 kohm SAFEBOOT_N link. No timing/PPS waveform is simulated." }),
                pin("RXD", "RXD", { role: "uart_rx", voltage: "3.3V", row: "LCC.3", aliases: ["RX"], note: "Receiver UART input: connect to host TX. " + ioNote }),
                pin("TXD", "TXD", { role: "uart_tx", voltage: "3.3V", row: "LCC.2", aliases: ["TX"], note: "Receiver UART output: connect to host RX. " + ioNote }),
                pin("GND_1", "GND", { role: "gnd", row: "LCC.1" }),
            ],
        },
    },
    profile: {
        id, name: "u-blox MAX-F10S-00B-00 bare 18-pad LCC GNSS module",
        manufacturer: "u-blox", revision: "R03 (2025-04-09) · ROM SPG 6.00 · 3.3V baseline",
        mcu: "u-blox F10 L1/L5 dual-band GNSS receiver; peripheral sensor, not an MCU development board",
        logicVoltage: "3.3V V_IO baseline with VIO_SEL open; digital inputs 0..V_IO; not 5V tolerant",
        inputVoltage: "Separate VCC and V_IO inputs supplied at 3.3V; V_IO<=VCC. Optional V_BCKP 1.65–3.6V",
        memory: "Receiver ROM/configuration and backup domain; not user-programmable MCU memory",
        usb: "UART; I2C pins require explicit firmware enable/address verification; no USB connector or exposed SPI pinout",
        gpioMaxCurrent: "No host GPIO drive/load budget or total supply-current estimate asserted; RF power output must follow the module integration manual",
        strappingPins: [],
        notes: [
            "Bare 18-pad LCC surface-mount module. Pad order follows the manufacturer top view, left 10–18 and right 9–1; no onboard jumper headers, antenna connector, USB supply, level shifter or battery charger is implied.",
            "This record fixes a 3.3V VCC/V_IO wiring baseline with VIO_SEL open. The physical module also supports a 1.8V IO mode, but changing that requires checking supply ranges, ramp rates and shutdown sequencing; it is not dynamically modeled.",
            "Digital inputs and pull-ups must not exceed V_IO. Main supply, digital IO supply, optional backup supply and VCC_RF output are distinct domains, not interchangeable VCC pins.",
            "RF_IN requires a controlled 50-ohm RF path. VCC_RF is an output(maximum 50 mA in operating conditions), not a supply input; LNA_EN is a control output. RF/antenna performance and output regulation are not simulated.",
            "TIMEPULSE and SAFEBOOT_N are internally linked through 1 kohm; do not pull TIMEPULSE low during startup. Leave SAFEBOOT_N open for normal operation.",
            "Manufacturer R03 Table 20 documents UART 9600 baud, 8N1. F10 SPG 6.00 Table 67 disables I2C by default; enable and verify the address before use. No active factory I2C address is asserted.",
            "Dual-band L1/L5 receiver; supported constellations and GPS L5 activation depend on firmware/signal configuration. No RTK or correction-service capability is implied.",
            "Generic schematic artwork, not a scale-accurate package land pattern. Wiring/reference record only: no GNSS fixes, sky/RF model, NMEA/UBX parsing, PPS timing, receiver firmware execution or hardware adapter.",
        ],
        pins: [
            { keys: ["GND_1", "GND_10", "GND_12"], tags: [tag("MODULE GND", "gnd")], gpioOutput: false },
            { keys: ["VCC", "V_IO", "V_BCKP"], tags: [tag("SEPARATE SUPPLY INPUTS", "power")], gpioOutput: false, maxVoltage: "3.3V" },
            { keys: ["RF_IN"], tags: [tag("50-OHM RF INPUT", "system")], gpioOutput: false, note: "RF/coax/PCB connection; not a GPIO or ADC input." },
            { keys: ["VCC_RF"], tags: [tag("RF POWER OUTPUT", "power")], gpioOutput: false, note: "Output only; operating current limit 50 mA, supply-dependent voltage. No source model." },
            { keys: ["LNA_EN"], tags: [tag("ANTENNA CTRL OUTPUT", "system")], gpioOutput: false, maxVoltage: "3.3V" },
            { keys: ["VIO_SEL"], tags: [tag("LEAVE OPEN:3.3V MODE", "system")], gpioOutput: false, note: "Do not substitute old MAX-module V_ANT wiring; this pin selects the IO supply range." },
            { keys: ["SDA"], tags: [tag("I2C DATA", "i2c")], gpioOutput: false, maxVoltage: "3.3V" },
            { keys: ["SCL"], tags: [tag("I2C CLOCK", "i2c")], gpioOutput: false, inputOnly: true, maxVoltage: "3.3V" },
            { keys: ["RXD"], tags: [tag("RECEIVER UART RX", "uart")], gpioOutput: false, inputOnly: true, maxVoltage: "3.3V" },
            { keys: ["TXD"], tags: [tag("RECEIVER UART TX", "uart")], gpioOutput: false, maxVoltage: "3.3V" },
            { keys: ["RESET_N", "SAFEBOOT_N", "EXTINT"], tags: [tag("RECEIVER CONTROL INPUT", "system")], gpioOutput: false, inputOnly: true, maxVoltage: "3.3V" },
            { keys: ["TIMEPULSE"], tags: [tag("TIME PULSE OUTPUT", "system")], gpioOutput: false, maxVoltage: "3.3V" },
        ],
    },
};
