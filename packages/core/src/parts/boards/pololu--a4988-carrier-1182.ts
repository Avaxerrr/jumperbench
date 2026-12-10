import {a4988Model,a4988DependentSources} from "./a4988Model.js";
import {installDeviceSoftwareModel,numeric} from "./installDeviceSoftwareModel.js";
import type { BoardDatabaseEntry } from "../../database/types.js";
import { pin, tag } from "../../database/types.js";

/**
 * A4988 Stepper Motor Driver Carrier (#1182); exact pinout / package reference.
 * https://www.pololu.com/product/1182
 * https://www.pololu.com/file/0J1082/a4988-stepper-motor-driver-carrier-dimension-diagram.pdf
 * https://www.pololu.com/file/0J450/a4988_Datasheet.pdf
 */
export const board: BoardDatabaseEntry = {
    id: "pololu/a4988-carrier-1182",
    silkscreenModel: "md09b",
    manufacturer: "Pololu",
    model: "A4988 Stepper Motor Driver Carrier (#1182)",
    sku: "1182",
    revision: "Green md09b carrier · post-2017 sense-resistor baseline",
    datasheetUrl: "https://www.pololu.com/product/1182",
    definition: { controller: false, terminals: { fixed: true }, controls: { gpio: false },  },
    spec: {
        visual: "module-overview",

        // Appearance: https://www.pololu.com/product/1182 (selected product photograph; coarse PCB hue only).
        color: "#15803D",
        name: "A4988 Stepper Motor Driver Carrier (#1182)",
        subtitle: "STEP / DIR · 8–35V · configured winding drive",
        kind: "module",
        voltage: "3V-5.5V",
        pins: {
            left: [
                pin("EN", "EN", {"role": "gpio", "row": "L1", "aliases": ["nENABLE"], "note": "Active LOW output enable."}),
                pin("MS1", "MS1", {"role": "gpio", "row": "L2"}),
                pin("MS2", "MS2", {"role": "gpio", "row": "L3"}),
                pin("MS3", "MS3", {"role": "gpio", "row": "L4"}),
                pin("RST", "RST", {"role": "gpio", "row": "L5", "aliases": ["nRESET"], "note": "Active LOW reset; floating by default. Tie to SLP if unused as documented."}),
                pin("SLP", "SLP", {"role": "gpio", "row": "L6", "aliases": ["nSLEEP"], "note": "Active LOW sleep."}),
                pin("STEP", "STEP", {"role": "gpio", "row": "L7", "note": "Pulse input; do not leave floating."}),
                pin("DIR", "DIR", {"role": "gpio", "row": "L8", "note": "Direction input; do not leave floating."}),
            ],
            right: [
                pin("VMOT", "VMOT", {"role": "power_vin", "voltage": "8V-35V", "row": "R1"}),
                pin("GND_M", "GND", {"role": "gnd", "row": "R2"}),
                pin("2B", "2B", {"role": "other", "row": "R3"}),
                pin("2A", "2A", {"role": "other", "row": "R4"}),
                pin("1A", "1A", {"role": "other", "row": "R5"}),
                pin("1B", "1B", {"role": "other", "row": "R6"}),
                pin("VDD", "VDD", {"role": "power_vcc", "voltage": "3V-5.5V", "row": "R7"}),
                pin("GND", "GND", {"role": "gnd", "row": "R8"}),
            ],
        },
    },
    profile: {
        id: "pololu/a4988-carrier-1182",
        name: "A4988 Stepper Motor Driver Carrier (#1182)",
        manufacturer: "Pololu",
        revision: "Green md09b carrier · post-2017 sense-resistor baseline",
        mcu: "A4988 Stepper Motor Driver Carrier (#1182)",
        logicVoltage: "Logic supply 3–5.5V; HIGH threshold follows VDD (minimum 0.7×VDD), not unconditional 3.3V compatibility at 5V VDD",
        inputVoltage: "VMOT 8–35V; VDD 3–5.5V; grounds common",
        memory: "No programmable memory; runtime translator position and control state",
        usb: "No USB; wired STEP/DIR/control interface",
        gpioMaxCurrent: "About 1A/phase without extra cooling; 2A IC rating requires adequate cooling and is not a guaranteed continuous carrier rating",
        strappingPins: [],
        notes: [
            "Component-side view with the capacitors at the top and adjustment potentiometer at the bottom: controls left, motor/power connections right. Sixteen header positions; VREF is a measurement via, not an extra header pin.",
            "This exact Pololu green carrier is not a generic clone or the black edition. Since 2017 Pololu fits 0.068-ohm sense resistors; older units used 0.050 ohms. Verify the actual resistors before using Imax = Vref / (8×Rsense).",
            "Set coil current to the motor rating before operation. Supply current is not coil current; full-step coil current is approximately 70% of the configured current limit. Microstep operation requires current limiting to engage.",
            "Fit at least 47uF bulk capacitance close to VMOT/GND to reduce destructive LC spikes; onboard ceramic capacitors alone are insufficient with long power leads. Never connect or disconnect motor coils while powered.",
            "Configured software model executes STEP/DIR translation, microstep current targets, reset/sleep timing, voltage compliance and averaged winding transfer with real VMOT power accounting. Explicit junction temperature exercises shutdown/recovery. Chopping waveforms, motor inductance/back-EMF, rotor motion and actual assembly thermal/protection performance remain outside the DC prediction and need matching physical parameters/characterization.",
            "Schematic overview layout; package/header order follows the cited source but dimensions and component placement are illustrative.",
        ],
        pins: [
            { keys: ["EN", "nENABLE"], tags: [tag("EN", "system")], gpioOutput: false, note: "Active LOW output enable." },
            { keys: ["MS1"], tags: [tag("MS1", "system")], gpioOutput: false },
            { keys: ["MS2"], tags: [tag("MS2", "system")], gpioOutput: false },
            { keys: ["MS3"], tags: [tag("MS3", "system")], gpioOutput: false },
            { keys: ["RST", "nRESET"], tags: [tag("RST", "system")], gpioOutput: false, note: "Active LOW reset; floating by default. Tie to SLP if unused as documented." },
            { keys: ["SLP", "nSLEEP"], tags: [tag("SLP", "system")], gpioOutput: false, note: "Active LOW sleep." },
            { keys: ["STEP"], tags: [tag("STEP", "system")], gpioOutput: false, note: "Pulse input; do not leave floating." },
            { keys: ["DIR"], tags: [tag("DIR", "system")], gpioOutput: false, note: "Direction input; do not leave floating." },
            { keys: ["VMOT"], tags: [tag("VMOT", "power")], gpioOutput: false },
            { keys: ["GND_M"], tags: [tag("GND", "gnd")], gpioOutput: false },
            { keys: ["2B"], tags: [tag("2B", "system")], gpioOutput: false },
            { keys: ["2A"], tags: [tag("2A", "system")], gpioOutput: false },
            { keys: ["1A"], tags: [tag("1A", "system")], gpioOutput: false },
            { keys: ["1B"], tags: [tag("1B", "system")], gpioOutput: false },
            { keys: ["VDD"], tags: [tag("VDD", "power")], gpioOutput: false },
            { keys: ["GND"], tags: [tag("GND", "gnd")], gpioOutput: false },
        ],
    },
};
installDeviceSoftwareModel(board,a4988Model,'STEP/DIR translator with full through1/16microsteps, reset/sleep/wake and enabled current-limited averaged winding drives. VMOT supplies delivered coil power and configured bridge/conversion loss; no hidden motor energy is created.',[
 {key:'currentData',label:'Carrier current/trim data',type:'select',defaultValue:'unknown',options:[{value:'unknown',label:'Uncharacterized carrier scenario'},{value:'configured',label:'Use configured trim, currents and losses'}]},
 numeric('vrefFraction','VREF/VDD trim fraction',.272/3.3,0,1),numeric('senseResistanceOhms','Per-phase sense resistance',.068,.001,1,'Ω'),numeric('bridgePathResistanceOhms','Two-FET winding path resistance',.64,.002,1e6,'Ω'),numeric('conversionEfficiency','Configured averaged conversion efficiency',.9,.001,1),
 numeric('activeLogicMa','Active logic own current',8,0,1000,'mA'),numeric('disabledLogicMa','Outputs-off logic own current',5,0,1000,'mA'),numeric('sleepLogicMa','Configured sleep logic current',.01,0,1000,'mA'),numeric('activeMotorMa','Active VMOT own current',4,0,1000,'mA'),numeric('disabledMotorMa','Outputs-off VMOT own current',2,0,1000,'mA'),numeric('sleepMotorMa','Configured sleep VMOT current',.01,0,1000,'mA'),
 numeric('junctionTemperatureC','Configured junction temperature',25,-100,1000,'°C'),
]);
board.powerSupport={scope:'partial-dc',sources:[board.datasheetUrl!,'https://www.pololu.com/file/0J450/A4988.pdf'],detail:'Functional STEP/DIR and microstep translator, current limit and averaged winding drive are implemented. Stock VREF potentiometer position, carrier currents, motor parameters and losses are uncharacterized until explicitly configured. Switching ripple, inductance/back-EMF and mechanical/thermal behavior need matched physical parameters and measurements.'};
board.definition!.power={...board.definition!.power,inputPins:['VDD','VMOT'],returnPin:(_board,id)=>id==='VMOT'?'GND_M':'GND',connections:()=>[['GND','GND_M']],dependentSources:a4988DependentSources,characterized:b=>b.props?.currentData==='configured'};
board.profile.notes.push('The software model follows the Allegro Table2 DAC sequence and actual wired STEP edges. It models a fixed-position averaged winding operating point, not rotor motion or chopping waveforms. RST/STEP/DIR and EN need explicit unambiguous levels. MS pins retain documented pull-downs; SLP has the carrier pull-up. VREF/VDD is an editable trim fraction; no extra VREF header is invented. Timing violations invalidate the modeled sequence until reset.');
