import {numeric} from "./installDeviceSoftwareModel.js";
import { simulation } from "./st--l298n-motor-driver.simulation.js";
import {l298DependentSources} from "./motorBridgeModels.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
export const board: BoardDatabaseEntry = {
    simulation,
    id: "st/l298n-motor-driver",
    manufacturer: "STMicroelectronics",
    model: "L298N Motor Driver",
    revision: "Dual H-Bridge · 2A/Ch",
    silkscreenModel: "L298N",
    electrical: { typicalMa: 36, peakMa: 1500, ratingBasis:"estimate" },
    datasheetUrl:"https://www.st.com/resource/en/datasheet/l298.pdf",
    powerSupport:{scope:"dc",sources:["https://www.st.com/resource/en/datasheet/l298.pdf"],detail:"Configured generic carrier DC scenario: 36mA own draw from selected supply, 1.4V bridge offset plus 1.5Ω per output leg. ENA/ENB wired levels override configured enable jumpers; input truth table applies 2.3V HIGH/1.5V LOW. Exact regulator jumper, separate VSS supply, switching and regenerative hardware require exact carrier data."},
    definition:{power:{dependentSources:l298DependentSources},guide:{kind:"actuator",title:"L298 configured bridge",designator:"U",category:"electromechanical",summary:"Two enabled bridges with explicit DC loss assumptions and source-current conservation.",howItWorks:"Each enabled channel follows IN truth table. Equal inputs brake; low enable makes outputs high impedance. The selected input rail supplies configured own draw and positive high-side output current.",pinGuide:[],tips:["An unwired enable uses the selected jumper scenario. A physical enable wire always controls that channel.","This generic carrier combines own draw on the selected input rail. Exact separate VSS/regulator paths need the carrier schematic and its profile.","PWM can be stepped in time; carrier-frequency switching, motor inductance and regenerative energy need an appropriate transient model."],properties:[{key:"enaJumper",label:"ENA jumper when unwired",type:"select",defaultValue:"true",options:[{value:"true",label:"Enabled"},{value:"false",label:"Removed"}]},{key:"enbJumper",label:"ENB jumper when unwired",type:"select",defaultValue:"true",options:[{value:"true",label:"Enabled"},{value:"false",label:"Removed"}]},numeric("idleCurrentMa","Configured own draw",36,0,1e6,"mA"),numeric("bridgeOffsetV","Bridge offset",1.4,0,50,"V"),numeric("legResistanceOhms","Output leg resistance",1.5,.001,1e6,"Ω")] }},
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
