import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

/**
 * DRV8833 Dual Motor Driver Carrier (#2130); exact pinout / package reference.
 * https://www.pololu.com/product/2130
 * https://www.pololu.com/file/0J1615/drv8833-dual-motor-driver-carrier-dimensions.pdf
 * https://www.ti.com/lit/ds/symlink/drv8833.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "pololu/drv8833-carrier-2130",
    silkscreenModel: "md17a",
    manufacturer: "Pololu",
    model: "DRV8833 Dual Motor Driver Carrier (#2130)",
    sku: "2130",
    revision: "md17a carrier · stock sense links intact",
    datasheetUrl: "https://www.pololu.com/product/2130",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false },  },
    spec: {
    powerProfile: peripheralCurrentProfile({
  "label": "DRV8833 carrier · quiescent contribution and protected input path",
  "source": "https://www.ti.com/lit/ds/symlink/drv8833.pdf",
  "conditions": "TI SLVSAR1E at VM5V/25°C with both inputs low: operating1.7mA typical/3mA max, sleep1.6µA/2.5µA. The carrier VIN-to-VMM reverse-protection path is approximated as a one-way0.05Ω connection; this resistance is configured, not a measured MOSFET value. Motor/PWM/chopper demand remains unknown. Direct VMM feeding bypasses the protection; no current capacity or hardware protection trip is asserted.",
  "port": {
    "id": "supply",
    "pinId": "VMM",
    "returnPinId": "GND",
    "nominalVoltageV": 5,
    "minVoltageV": 2.7,
    "maxVoltageV": 10.8
  },
  "modes": [
    {
      "id": "inputs-low-quiescent",
      "label": "Inputs LOW · driver quiescent",
      "typicalMa": 1.7,
      "peakMa": 3
    },
    {
      "id": "sleep-quiescent",
      "label": "Sleep · driver quiescent",
      "typicalMa": 0.0016,
      "peakMa": 0.0025
    }
  ],
  "auxiliary": [
    {
      "id": "motor-and-assembly",
      "pinId": "VMM",
      "returnPinId": "GND",
      "nominalVoltageV": 5,
      "minVoltageV": 2.7,
      "maxVoltageV": 10.8,
      "reason": "External motor current, PWM switching loss and exact carrier protection/pullup leakage are not characterized. Mode selection does not execute the H bridge or sleep pin."
    }
  ],
  "connections": [
    [
      "GND",
      "GND_R"
    ]
  ],
  "inputPaths": [
    {
      "id": "vin-reverse-protection",
      "fromPinId": "VIN",
      "toPinId": "VMM",
      "forwardVoltageV": 0,
      "resistanceOhms": 0.05
    }
  ]
}),
        visual: "module-overview",

        // Appearance: https://www.pololu.com/product/2130 (selected product photograph; coarse PCB hue only).
        color: "#15803D",
        name: "DRV8833 Dual Motor Driver Carrier (#2130)",
        subtitle: "Dual H-bridge · 2.7–10.8V · Reference only",
        kind: "module",
        voltage: "2.7V-10.8V",
        pins: {
            left: [
                pin("GND", "GND", {"role": "gnd", "row": "L1"}),
                pin("VMM", "VMM", {"role": "power_vcc", "voltage": "2.7V-10.8V", "row": "L2", "note": "Motor rail after reverse-polarity MOSFET; generally an output, also an alternate supply input. Not a 3.3V logic rail."}),
                pin("BIN1", "BIN1", {"role": "gpio", "voltage": "3.3V-5V", "row": "L3"}),
                pin("BIN2", "BIN2", {"role": "gpio", "voltage": "3.3V-5V", "row": "L4"}),
                pin("AIN2", "AIN2", {"role": "gpio", "voltage": "3.3V-5V", "row": "L5"}),
                pin("AIN1", "AIN1", {"role": "gpio", "voltage": "3.3V-5V", "row": "L6"}),
                pin("SLP", "SLP", {"role": "gpio", "voltage": "3.3V-5V", "row": "L7", "aliases": ["nSLEEP"], "note": "Active LOW sleep; carrier pulls HIGH by default."}),
                pin("FLT", "FLT", {"role": "other", "row": "L8", "aliases": ["nFAULT"], "note": "Active LOW open-drain fault output; needs external pull-up to the MCU logic rail."}),
            ],
            right: [
                pin("GND_R", "GND", {"role": "gnd", "row": "R1"}),
                pin("VIN", "VIN", {"role": "power_vin", "voltage": "2.7V-10.8V", "row": "R2"}),
                pin("BOUT1", "OUT B1", {"role": "other", "row": "R3"}),
                pin("BOUT2", "OUT B2", {"role": "other", "row": "R4"}),
                pin("AOUT2", "OUT A2", {"role": "other", "row": "R5"}),
                pin("AOUT1", "OUT A1", {"role": "other", "row": "R6"}),
                pin("AISEN", "AISEN", {"role": "other", "row": "R7", "note": "Stock copper link ties this sense terminal to ground; not a general signal input."}),
                pin("BISEN", "BISEN", {"role": "other", "row": "R8", "note": "Stock copper link ties this sense terminal to ground; not a general signal input."}),
            ],
        },
    },
    profile: {
        id: "pololu/drv8833-carrier-2130",
        name: "DRV8833 Dual Motor Driver Carrier (#2130)",
        manufacturer: "Pololu",
        revision: "md17a carrier · stock sense links intact",
        mcu: "DRV8833 Dual Motor Driver Carrier (#2130)",
        logicVoltage: "3.3V and 5V control inputs; no separate logic supply. FLT is open-drain, not a driven HIGH output",
        inputVoltage: "VIN 2.7–10.8V; VMM is the protected motor rail; common ground",
        memory: "No programmable memory",
        usb: "No USB; reference pinout only",
        gpioMaxCurrent: "Manufacturer carrier tests: about 1.2A/channel continuously, 2A brief peaks; assess motor stall current and cooling",
        strappingPins: [],
        notes: [
            "Component-side view, larger input capacitor at the top: left column GND/VMM/controls, right column GND/VIN/motor outputs/sense pads. Both 1×8 rows are represented, including AISEN/BISEN.",
            "Stock AISEN/BISEN ground links disable current chopping. Current limiting requires cutting the documented links and adding correctly sized sense resistors; it is not enabled automatically on this carrier.",
            "Inputs default LOW; SLP is pulled HIGH by the carrier. FLT needs a pull-up and goes LOW for overcurrent, overtemperature or undervoltage.",
            "VMM is after reverse-polarity protection and can supply other circuitry, but there is no regulated logic output. Do not confuse this carrier with DRV8835 or a clone with a different pinout.",
            "Reference only: pinout and wiring metadata. Motor currents, input/output transfer, PWM, chopping, thermal protection, timing and mechanical motion are not simulated; a powered-state indicator is not proof that this circuit works.",
            "Schematic overview layout; package/header order follows the cited source but dimensions and component placement are illustrative.",
        ],
        pins: [
            { keys: ["GND"], tags: [tag("GND", "gnd")], gpioOutput: false },
            { keys: ["VMM"], tags: [tag("VMM", "power")], gpioOutput: false, note: "Motor rail after reverse-polarity MOSFET; generally an output, also an alternate supply input. Not a 3.3V logic rail." },
            { keys: ["BIN1"], tags: [tag("BIN1", "system")], gpioOutput: false },
            { keys: ["BIN2"], tags: [tag("BIN2", "system")], gpioOutput: false },
            { keys: ["AIN2"], tags: [tag("AIN2", "system")], gpioOutput: false },
            { keys: ["AIN1"], tags: [tag("AIN1", "system")], gpioOutput: false },
            { keys: ["SLP", "nSLEEP"], tags: [tag("SLP", "system")], gpioOutput: false, note: "Active LOW sleep; carrier pulls HIGH by default." },
            { keys: ["FLT", "nFAULT"], tags: [tag("FLT", "system")], gpioOutput: false, note: "Active LOW open-drain fault output; needs external pull-up to the MCU logic rail." },
            { keys: ["GND_R"], tags: [tag("GND", "gnd")], gpioOutput: false },
            { keys: ["VIN"], tags: [tag("VIN", "power")], gpioOutput: false },
            { keys: ["BOUT1"], tags: [tag("OUT B1", "system")], gpioOutput: false },
            { keys: ["BOUT2"], tags: [tag("OUT B2", "system")], gpioOutput: false },
            { keys: ["AOUT2"], tags: [tag("OUT A2", "system")], gpioOutput: false },
            { keys: ["AOUT1"], tags: [tag("OUT A1", "system")], gpioOutput: false },
            { keys: ["AISEN"], tags: [tag("AISEN", "system")], gpioOutput: false, note: "Stock copper link ties this sense terminal to ground; not a general signal input." },
            { keys: ["BISEN"], tags: [tag("BISEN", "system")], gpioOutput: false, note: "Stock copper link ties this sense terminal to ground; not a general signal input." },
        ],
    },
};
