import { simulation } from "./st--l298n-motor-driver.simulation.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
export const board: BoardDatabaseEntry = {
    simulation,
    id: "st/l298n-motor-driver",
    manufacturer: "STMicroelectronics",
    model: "L298N Motor Driver",
    revision: "Dual H-Bridge · 2A/Ch",
    silkscreenModel: "L298N",
    electrical: { typicalMa: 36, peakMa: 1500 },
    spec: {
        name: "L298N Motor Driver",
        subtitle: "Dual H-Bridge · 7–12V · 2A",
        kind: "actuator",
        visual: "motor-l298n",
        voltage: "5V",
        pins: {
            left: [
                pin("12V", "+12V", { role: "power_vin", voltage: "7V-12V", aliases: ["VM", "VIN"] }),
                pin("GND", "GND", { role: "gnd" }),
                pin("5V", "+5V", { role: "power_5v", voltage: "5V" }),
                pin("ENA", "ENA", { role: "pwm" }),
                pin("IN1", "IN1", { role: "gpio" }),
                pin("IN2", "IN2", { role: "gpio" }),
                pin("IN3", "IN3", { role: "gpio" }),
                pin("IN4", "IN4", { role: "gpio" }),
                pin("ENB", "ENB", { role: "pwm" }),
            ],
            right: [
                pin("OUT1", "OUT1 (M1+)", { role: "other" }),
                pin("OUT2", "OUT2 (M1−)", { role: "other" }),
                pin("OUT3", "OUT3 (M2+)", { role: "other" }),
                pin("OUT4", "OUT4 (M2−)", { role: "other" }),
            ],
        },
    },
    profile: {
        id: "st/l298n-motor-driver",
        name: "L298N Dual H-Bridge DC / Stepper Motor Driver",
        manufacturer: "STMicroelectronics",
        revision: "Red Module · Dual 2A Channel",
        mcu: "L298N Dual Full-Bridge Driver + 78M05 5V Regulator",
        logicVoltage: "3.3V–5V compatible logic inputs (HIGH ≥ 2.3V)",
        inputVoltage: "7V–12V motor supply on +12V (up to 35V without 5V jumper)",
        memory: "2× DC motors or 1× Bipolar Stepper",
        usb: "PWM Speed (ENA/ENB) + Direction (IN1–IN4)",
        gpioMaxCurrent: "2 A max per channel (~2V internal voltage drop)",
        strappingPins: [],
        notes: [
            "Always connect L298N GND to your MCU's GND so IN1–IN4 logic signals have a common reference.",
            "Remove the ENA/ENB jumper caps to control motor speed with MCU PWM pins.",
            "Remove the onboard 5V regulator jumper if supplying >12V on the +12V terminal.",
        ],
        pins: [
            { keys: ["12V", "VM", "VIN"], tags: [tag("7–12V MOTOR", "power")], maxVoltage: "12V" },
            { keys: ["GND"], tags: [tag("COMMON GND", "gnd")] },
            { keys: ["5V"], tags: [tag("5V LOGIC/OUT", "power")], maxVoltage: "5V" },
            { keys: ["ENA", "ENB"], tags: [tag("PWM SPEED", "pwm")], maxVoltage: "5V" },
            { keys: ["IN1", "IN2", "IN3", "IN4"], tags: [tag("DIR CTRL", "io")], maxVoltage: "5V" },
            { keys: ["OUT1", "OUT2", "OUT3", "OUT4"], tags: [tag("MOTOR OUT", "system")] },
        ],
    },
};
