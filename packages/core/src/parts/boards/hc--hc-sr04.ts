import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
import { estimatedSupplyProfile } from "./powerProfileHelpers.js";
export const board: BoardDatabaseEntry = {
    id: "hc/hc-sr04",
    manufacturer: "ElecFreaks / Generic",
    model: "HC-SR04 Ultrasonic",
    revision: "5V · 2cm–400cm",
    silkscreenModel: "HC-SR04",
    electrical: { typicalMa: 15, peakMa: 20 },
    spec: {
        powerProfile: estimatedSupplyProfile({ nominalVoltageV: 5, minVoltageV: 4.75, maxVoltageV: 5.25, typicalMa: 15, peakMa: 20, conditions: "Generic5V module scenario15/20mA; this is not a verified echo/transducer waveform or exact HC-SR04 assembly rating." }),
        name: "HC-SR04 Ultrasonic",
        subtitle: "5V · 2–400 cm Sonar",
        kind: "sensor",
        visual: "ultrasonic-hcsr04",
        voltage: "5V",
        pins: {
            bottom: [
                pin("VCC", "VCC", { role: "power_5v", voltage: "5V" }),
                pin("TRIG", "TRIG", { role: "gpio", voltage: "5V" }),
                pin("ECHO", "ECHO", { role: "gpio", voltage: "5V", note: "Outputs 5V pulse — use 1kΩ/2kΩ voltage divider on 3.3V MCUs!" }),
                pin("GND", "GND", { role: "gnd" }),
            ],
        },
    },
    profile: {
        id: "hc/hc-sr04",
        name: "HC-SR04 Ultrasonic Distance Sensor",
        manufacturer: "Generic Standard",
        revision: "5V Classic (2 cm – 400 cm)",
        mcu: "40 kHz Dual Ultrasonic Transducer (TX + RX)",
        logicVoltage: "5V ECHO output (needs divider for 3.3V ESP32/Pico!)",
        inputVoltage: "5V on VCC (~15 mA)",
        memory: "3 mm resolution · 15° measuring cone",
        usb: "2-Pin Digital Pulse (10 µs TRIG → Echo width)",
        gpioMaxCurrent: "15 mA working current",
        strappingPins: [],
        notes: [
            "CRITICAL on 3.3V boards (ESP32 / Pico): ECHO outputs a 5V pulse! Put a 1kΩ + 2kΩ resistor voltage divider on ECHO so you don't fry your 3.3V GPIO.",
            "Distance (cm) = Echo pulse duration (µs) / 58.",
        ],
        pins: [
            { keys: ["VCC"], tags: [tag("5V IN", "power")], maxVoltage: "5V" },
            { keys: ["TRIG"], tags: [tag("TRIG IN", "io")], maxVoltage: "5V" },
            { keys: ["ECHO"], tags: [tag("5V ECHO OUT", "io")], maxVoltage: "5V", note: "Needs voltage divider on 3.3V MCUs" },
            { keys: ["GND"], tags: [tag("GND", "gnd")] },
        ],
    },
};
