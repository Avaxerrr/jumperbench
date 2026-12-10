import { numeric } from "./installDeviceSoftwareModel.js";
import {moduleRelayLiveConnections} from './deviceSoftwareModels.js';
import { simulation } from "./songle--relay-1ch-5v.simulation.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";
export const board: BoardDatabaseEntry = {
    simulation,
    id: "songle/relay-1ch-5v",
    manufacturer: "Songle",
    model: "1-Ch 5V Relay Module",
    revision: "SRD-05VDC-SL-C · 10A",
    silkscreenModel: "SRD-05VDC",
    electrical: { typicalMa: 5, peakMa: 75, ratingBasis: "estimate" },
    powerSupport: {scope:"dc",sources:[],detail:"Configured generic 5V relay carrier: 70Ω coil-on, 2500Ω idle, 0.1Ω contacts, selectable trigger polarity, 10ms pickup/5ms release defaults. Exact carrier LEDs/driver/optocoupler require characterization."},
    definition: {power:{liveConnections:moduleRelayLiveConnections},guide:{kind:"actuator",title:"Configured relay carrier",designator:"K",category:"electromechanical",summary:"Transistor-driven 5V SPDT relay; polarity and mechanical times are explicit scenario inputs.",howItWorks:"IN controls the coil load. Contact position follows configured pickup/release delays in timelines; the contact circuit remains galvanically separate.",pinGuide:[],tips:["Default trigger is active HIGH for compatibility. Select LOW to match an active-low carrier.","Coil-on current is VCC/70Ω; idle is VCC/2500Ω. Exact board LEDs, flyback and thermal behavior need measured data."],properties:[{key:"triggerPolarity",label:"Trigger polarity",type:"select",defaultValue:"high",options:[{value:"high",label:"Active HIGH"},{value:"low",label:"Active LOW"}]},numeric("operateTimeMs","Pickup delay",10,0,10000,"ms"),numeric("releaseTimeMs","Release delay",5,0,10000,"ms")] }},
    spec: {
        name: "1-Ch 5V Relay",
        subtitle: "SRD-05VDC · 10A Switch",
        kind: "actuator",
        visual: "relay-module",
        voltage: "5V",
        pins: {
            left: [
                pin("VCC", "VCC", { role: "power_5v", voltage: "5V" }),
                pin("GND", "GND", { role: "gnd" }),
                pin("IN", "IN", { role: "gpio", aliases: ["SIG"] }),
            ],
            right: [
                pin("NO", "NO", { role: "other", note: "Normally Open — closes when relay energizes" }),
                pin("COM", "COM", { role: "other", note: "Common switched terminal" }),
                pin("NC", "NC", { role: "other", note: "Normally Closed — opens when relay energizes" }),
            ],
        },
    },
    profile: {
        id: "songle/relay-1ch-5v",
        name: "Songle 1-Channel 5V Relay Module (SRD-05VDC-SL-C)",
        manufacturer: "Songle",
        revision: "5V Coil · 10A 250VAC / 30VDC Contacts",
        mcu: "Opto-isolated / Transistor-Driven Mechanical Relay",
        logicVoltage: "3.3V–5V trigger on IN (often Active-LOW!)",
        inputVoltage: "5V on VCC (~70 mA coil draw when energized)",
        memory: "SPDT isolated contacts (NO / COM / NC)",
        usb: "1-Pin Digital Trigger (IN)",
        gpioMaxCurrent: "~70 mA coil current from 5V rail",
        strappingPins: [],
        notes: [
            "Most blue relay modules are Active-LOW (pulling IN to LOW turns the relay ON) — check your module's jumper.",
            "Keep high-voltage AC mains wiring strictly isolated from the low-voltage MCU side.",
        ],
        pins: [
            { keys: ["VCC"], tags: [tag("5V COIL", "power")], maxVoltage: "5V" },
            { keys: ["GND"], tags: [tag("GND", "gnd")] },
            { keys: ["IN", "SIG"], tags: [tag("TRIGGER IN", "io")], maxVoltage: "5V" },
            { keys: ["NO"], tags: [tag("NORMALLY OPEN", "system")] },
            { keys: ["COM"], tags: [tag("COMMON", "system")] },
            { keys: ["NC"], tags: [tag("NORMALLY CLOSED", "system")] },
        ],
    },
};
