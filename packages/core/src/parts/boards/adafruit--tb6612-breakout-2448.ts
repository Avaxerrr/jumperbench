import { peripheralCurrentProfile } from "./peripheralPowerProfiles.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

/**
 * TB6612 Motor Driver Breakout (#2448); exact pinout / package reference.
 * https://learn.adafruit.com/adafruit-tb6612-h-bridge-dc-stepper-motor-driver-breakout/pinouts
 * https://github.com/adafruit/Adafruit-TB6612-Motor-Driver-Breakout-PCB/blob/master/Adafruit%20TB6612.brd
 */
export const board: BoardDatabaseEntry = {
    id: "adafruit/tb6612-breakout-2448",
    silkscreenModel: "TB6612",
    manufacturer: "Adafruit",
    model: "TB6612 Motor Driver Breakout (#2448)",
    sku: "2448",
    revision: "Official Eagle JP1 / JP3 / J1 pinout",
    datasheetUrl: "https://learn.adafruit.com/adafruit-tb6612-h-bridge-dc-stepper-motor-driver-breakout/pinouts",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false },  },
    spec: {
    powerProfile: peripheralCurrentProfile({
  "label": "TB6612 carrier · logic baseline and unknown motor demand",
  "source": "https://cdn-shop.adafruit.com/datasheets/TB6612FNG_datasheet_en_20121101.pdf",
  "conditions": "Toshiba2012-11-01 table at VCC3V/VM5V/STBYhigh gives logic1.1mA typical/1.8mA max. Constant-current use at selected3.3V is an indicative approximation. VM demand and actual switching remain unknown. All board grounds and VM terminal aliases are declared copper; logic inputs do not execute the bridge.",
  "port": {
    "id": "supply",
    "pinId": "VCC",
    "returnPinId": "GND",
    "nominalVoltageV": 3.3,
    "minVoltageV": 2.7,
    "maxVoltageV": 3.6
  },
  "modes": [
    {
      "id": "logic-active-indicative",
      "label": "Enabled logic · indicative baseline",
      "typicalMa": 1.1,
      "peakMa": 1.8
    }
  ],
  "auxiliary": [
    {
      "id": "motor-and-bridge",
      "pinId": "VM",
      "returnPinId": "GND",
      "nominalVoltageV": 5,
      "minVoltageV": 4.5,
      "maxVoltageV": 13.5,
      "reason": "Motor energy, bridge quiescent draw, PWM loss and coast/brake operation require actual operating-state and motor parameters."
    },
    {
      "id": "assembly-overhead",
      "pinId": "VCC",
      "returnPinId": "GND",
      "nominalVoltageV": 3.3,
      "minVoltageV": 2.7,
      "maxVoltageV": 3.6,
      "reason": "Carrier pull-up/logic loading and assembly tolerances are not independently characterized."
    }
  ],
  "connections": [
    [
      "VM",
      "VM_TERM"
    ],
    [
      "GND",
      "GND_R4"
    ],
    [
      "GND",
      "GND_R3"
    ],
    [
      "GND",
      "GND_TERM"
    ]
  ]
}),
        visual: "module-overview",

    // Appearance: https://www.adafruit.com/product/2448 (product photograph; coarse PCB hue, not a calibrated color).
    color: "#1565A8",
        name: "TB6612 Motor Driver Breakout (#2448)",
        subtitle: "Dual H-bridge · Separate VCC / VM · Reference only",
        kind: "module",
        voltage: "2.7V-5.5V",
        pins: {
            left: [
                pin("VM", "VM", {"role": "power_vin", "voltage": "4.5V-13.5V", "row": "JP1.1", "aliases": ["VMOTOR", "Vmotor"]}),
                pin("VCC", "VCC", {"role": "power_vcc", "voltage": "2.7V-5.5V", "row": "JP1.2"}),
                pin("GND", "GND", {"role": "gnd", "row": "JP1.3"}),
                pin("PWMB", "PWMB", {"role": "pwm", "row": "JP1.4"}),
                pin("BIN2", "BIN2", {"role": "gpio", "row": "JP1.5", "aliases": ["INB2"]}),
                pin("BIN1", "BIN1", {"role": "gpio", "row": "JP1.6", "aliases": ["INB1"]}),
                pin("STBY", "STBY", {"role": "gpio", "row": "JP1.7", "note": "LOW disables both bridges; carrier has 10k pull-up to VCC."}),
                pin("AIN1", "AIN1", {"role": "gpio", "row": "JP1.8", "aliases": ["INA1"]}),
                pin("AIN2", "AIN2", {"role": "gpio", "row": "JP1.9", "aliases": ["INA2"]}),
                pin("PWMA", "PWMA", {"role": "pwm", "row": "JP1.10"}),
            ],
            right: [
                pin("B1", "B1", {"role": "other", "row": "JP3.6", "aliases": ["MB1", "BOUT1"]}),
                pin("B2", "B2", {"role": "other", "row": "JP3.5", "aliases": ["MB2", "BOUT2"]}),
                pin("GND_R4", "GND", {"role": "gnd", "row": "JP3.4"}),
                pin("GND_R3", "GND", {"role": "gnd", "row": "JP3.3"}),
                pin("A2", "A2", {"role": "other", "row": "JP3.2", "aliases": ["MA2", "AOUT2"]}),
                pin("A1", "A1", {"role": "other", "row": "JP3.1", "aliases": ["MA1", "AOUT1"]}),
            ],
            top: [
                pin("VM_TERM", "Vmotor +", {"role": "power_vin", "voltage": "4.5V-13.5V", "row": "J1.1"}),
                pin("GND_TERM", "Vmotor −", {"role": "gnd", "row": "J1.2"}),
            ],
        },
    },
    profile: {
        id: "adafruit/tb6612-breakout-2448",
        name: "TB6612 Motor Driver Breakout (#2448)",
        manufacturer: "Adafruit",
        revision: "Official Eagle JP1 / JP3 / J1 pinout",
        mcu: "TB6612 Motor Driver Breakout (#2448)",
        logicVoltage: "VCC 2.7–5.5V; all control inputs follow VCC, so use a logic-compatible VCC",
        inputVoltage: "VM 4.5–13.5V per Adafruit carrier guide; VCC is separate; all ground pads common",
        memory: "No programmable memory",
        usb: "No USB; reference pinout only",
        gpioMaxCurrent: "1.2A/channel application rating; 3A is a brief peak, not continuous; verify motor stall current",
        strappingPins: [],
        notes: [
            "Component-side view with the Vmotor terminal block at the top: JP1 runs 1–10 down the left; JP3 runs 6–1 down the right. J1 is the additional two-pad motor supply terminal block. Eighteen physical connections total.",
            "VM on JP1 and VM_TERM on J1 are the same pre-protection motor input. Reverse-polarity FET protection is on the motor supply, not a reason to interchange VCC and VM.",
            "STBY is pulled HIGH through 10k on this Adafruit board; that differs from assuming the bare-chip standby default. Set PWMA/PWMB HIGH when PWM control is not used.",
            "A1/A2 and B1/B2 are bridge outputs, not fixed positive/negative rails. This exact breakout differs from Pololu TB6612 carriers and generic clone modules.",
            "Reference only: pinout and wiring metadata. Motor currents, input/output transfer, PWM, chopping, thermal protection, timing and mechanical motion are not simulated; a powered-state indicator is not proof that this circuit works.",
            "Schematic overview layout; package/header order follows the cited source but dimensions and component placement are illustrative.",
        ],
        pins: [
            { keys: ["VM", "VMOTOR", "Vmotor"], tags: [tag("VM", "power")], gpioOutput: false },
            { keys: ["VCC"], tags: [tag("VCC", "power")], gpioOutput: false },
            { keys: ["GND"], tags: [tag("GND", "gnd")], gpioOutput: false },
            { keys: ["PWMB"], tags: [tag("PWMB", "system")], gpioOutput: false },
            { keys: ["BIN2", "INB2"], tags: [tag("BIN2", "system")], gpioOutput: false },
            { keys: ["BIN1", "INB1"], tags: [tag("BIN1", "system")], gpioOutput: false },
            { keys: ["STBY"], tags: [tag("STBY", "system")], gpioOutput: false, note: "LOW disables both bridges; carrier has 10k pull-up to VCC." },
            { keys: ["AIN1", "INA1"], tags: [tag("AIN1", "system")], gpioOutput: false },
            { keys: ["AIN2", "INA2"], tags: [tag("AIN2", "system")], gpioOutput: false },
            { keys: ["PWMA"], tags: [tag("PWMA", "system")], gpioOutput: false },
            { keys: ["B1", "MB1", "BOUT1"], tags: [tag("B1", "system")], gpioOutput: false },
            { keys: ["B2", "MB2", "BOUT2"], tags: [tag("B2", "system")], gpioOutput: false },
            { keys: ["GND_R4"], tags: [tag("GND", "gnd")], gpioOutput: false },
            { keys: ["GND_R3"], tags: [tag("GND", "gnd")], gpioOutput: false },
            { keys: ["A2", "MA2", "AOUT2"], tags: [tag("A2", "system")], gpioOutput: false },
            { keys: ["A1", "MA1", "AOUT1"], tags: [tag("A1", "system")], gpioOutput: false },
            { keys: ["VM_TERM"], tags: [tag("Vmotor +", "power")], gpioOutput: false },
            { keys: ["GND_TERM"], tags: [tag("Vmotor −", "gnd")], gpioOutput: false },
        ],
    },
};
