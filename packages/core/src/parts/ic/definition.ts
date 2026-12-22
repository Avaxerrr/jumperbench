import { pin } from "../../database/types.js";
import type { PowerProfileInput } from "../../powerProfiles.js";
import { peripheralCurrentProfile, uncharacterizedPeripheral } from "../boards/peripheralPowerProfiles.js";
import type { ComponentDefinition, ComponentTemplate } from "../types.js";
import { packageKey } from "./artwork.js";

const manufacturer = "Texas Instruments";
const sheet = (part: string) => "https://www.ti.com/lit/ds/symlink/" + part + ".pdf";

interface Dip {
  name: string;
  datasheet: string;
  description: string;
  // Manufacturer top view, listed in ascending physical pin number.
  pins: string;
  positive: string;
  limits: [number, number];
  idle?: [nominalVoltageV: number, typicalMa: number, peakMa: number, conditions: string];
  tags?: string[];
}

const labels: Record<string, string> = {
  IN1_NEG: "1IN−", IN1_POS: "1IN+", IN2_NEG: "2IN−", IN2_POS: "2IN+",
  IN_NEG: "IN−", IN_POS: "IN+", EN12: "1,2EN", EN34: "3,4EN", VNEG: "V−", VPOS: "V+",
};

function dip({ name, datasheet, description, pins, positive, limits, idle, tags = [] }: Dip): ComponentTemplate {
  const source = sheet(datasheet);
  const ids = pins.split(" ");
  const [minVoltageV, maxVoltageV] = limits;
  const hasMotorRail = ids.includes("VCC2");
  const returnPinId = hasMotorRail ? "GND4" : ids.includes("VNEG") ? "VNEG" : "GND";
  const port = { id: "supply", pinId: positive, returnPinId, nominalVoltageV: idle?.[0] ?? 5, minVoltageV, maxVoltageV };
  const powerProfile = idle ? peripheralCurrentProfile({
    label: name + " · unloaded supply", source, port,
    conditions: idle[3] + " Currents outside the stated test point are planning estimates. Signal processing and output loads are excluded.",
    modes: [{ id: "unloaded", label: "Unloaded supply", typicalMa: idle[1], peakMa: idle[2] }],
  }) : uncharacterizedPeripheral({
    label: name + " · logic and motor supplies", source,
    conditions: "VCC2 must be at least VCC1. Load, enable states and PWM determine current. Bridge switching and motor drive are absent.",
    ports: [
      { ...port, reason: "Logic current depends on enable and output states." },
      { id: "motor", pinId: "VCC2", returnPinId, nominalVoltageV: 12, minVoltageV: 4.5, maxVoltageV: 36,
        reason: "Motor demand and bridge losses depend on load and duty cycle." },
    ],
  });
  const contacts = ids.map((id, i) => {
    const voltage = id === positive ? minVoltageV + "V-" + maxVoltageV + "V" : id === "VCC2" ? "4.5V-36V" : undefined;
    const ground = id.startsWith("GND") || id === "VNEG";
    const row = String(i + 1);
    const label = labels[id] ?? id;
    return pin(id, label, {
      row, role: voltage ? "power_vcc" : ground ? "gnd" : "other", voltage,
      aliases: ["PIN" + row, ...(label !== id ? [label.replace("−", "-")] : [])],
      note: id === "VNEG" ? "Negative rail. This model uses a single supply with V− at ground."
        : id === "VCC2" ? "Driver supply. Keep VCC2 at or above the logic supply VCC1."
        : datasheet === "lm393" && id.startsWith("OUT") ? "Open collector. Provide an external pull-up."
        : "Pin " + row + " · " + name,
    });
  });
  const n = contacts.length;
  return {
    templateId: "ti/" + name.toLowerCase() + "-pdip" + n, manufacturer, datasheetUrl: source,
    category: "ic", label: name + " · " + description, shortDesc: "PDIP-" + n + " · " + minVoltageV + "–" + maxVoltageV + " V · " + (idle ? "supply only" : "wiring reference"),
    searchTerms: ["DIP" + n, "through hole", "breadboard", ...tags],
    spec: { kind: "ic", name, visual: "ic-package", subtitle: description,
      pins: { left: contacts.slice(0, n / 2), right: contacts.slice(n / 2).reverse() }, powerProfile },
  };
}

const dualInputs = "OUT1 IN1_NEG IN1_POS VNEG IN2_POS IN2_NEG OUT2 VPOS";
const logicPins = "1A 1B 1Y 2A 2B 2Y GND 3Y 3A 3B 4Y 4A 4B VCC";
const logicGates = [
  ["00", "Quad NAND", logicPins],
  ["02", "Quad NOR", "1Y 1A 1B 2Y 2A 2B GND 3A 3B 3Y 4A 4B 4Y VCC"],
  ["04", "Hex inverter", "1A 1Y 2A 2Y 3A 3Y GND 4Y 4A 5Y 5A 6Y 6A VCC"],
  ["08", "Quad AND", logicPins],
  ["32", "Quad OR", logicPins],
  ["86", "Quad XOR", logicPins],
] as const;

function regulator(volts: 5 | 12, min: number, max: number): ComponentTemplate {
  const name = volts === 5 ? "LM7805" : "LM7812";
  const source = sheet("lm340");
  const powerProfile: PowerProfileInput = {
    version: 1, kind: "converter", topology: "linear", label: name + " · static linear supply",
    input: { pinId: "IN", returnPinId: "GND", minVoltageV: min, maxVoltageV: max },
    output: { pinId: "OUT", returnPinId: "GND", voltageV: volts, maxCurrentMa: 1000 },
    efficiency: 1, quiescentMa: 8.5, dropoutV: 2, outputResistanceOhms: 0.008,
    evidence: { basis: "estimate", source,
      conditions: "TI sections 6.6–6.7. Conservative 1 A planning cap, 8.5 mA quiescent ceiling, 2 V typical dropout at 1 A. The 8 mΩ small-signal figure approximates series resistance. Check heat sinking separately.",
      notes: "No dynamic regulation, thermal shutdown, fault response or capacitor stability model." },
  };
  return {
    templateId: "ti/" + name.toLowerCase() + "-to220", category: "power", manufacturer, datasheetUrl: source,
    label: name + " · " + volts + " V regulator", shortDesc: "TO-220 · fixed linear supply",
    searchTerms: ["78xx", "voltage regulator", volts + "V", "NDE", "TO220"],
    spec: { kind: "ic", visual: "ic-package", iconId: "regulator", name, subtitle: "TO-220 · marked face", powerProfile,
      pins: { bottom: [
        pin("IN", "IN", { row: "1", role: "power_vin", voltage: min + "V-" + max + "V", aliases: ["VIN"] }),
        pin("GND", "GND", { row: "2", role: "gnd", aliases: ["TAB"], note: "Ground and TO-220 metal tab." }),
        pin("OUT", "OUT", { row: "3", role: "other", voltage: volts + "V", aliases: ["VOUT"] }),
      ] } },
  };
}

const templates = [
  dip({ name: "NE555P", datasheet: "ne555", description: "Bipolar timer", positive: "VCC", limits: [4.5, 16],
    pins: "GND TRIG OUT RESET CONT THRES DISCH VCC", tags: ["555 timer", "oscillator"],
    idle: [5, 3, 6, "5 V, unloaded output held low. Timing and switching are excluded."] }),
  dip({ name: "TLC555CP", datasheet: "tlc555", description: "CMOS timer", positive: "VDD", limits: [2, 15],
    pins: "GND TRIG OUT RESET CONT THRES DISCH VDD", tags: ["555 timer", "oscillator"],
    idle: [5, 0.18, 0.35, "TLC555C at 5 V, 25 °C. Timing and switching are excluded."] }),
  dip({ name: "LM358P", datasheet: "lm358", description: "Dual op-amp", positive: "VPOS", limits: [3, 30],
    pins: dualInputs, tags: ["opamp", "operational amplifier", "op amp"],
    idle: [5, 0.7, 1.2, "5 V, both amplifiers unloaded with outputs at 2.5 V. The two channels are counted once each."] }),
  dip({ name: "LM393P", datasheet: "lm393", description: "Dual comparator", positive: "VCC", limits: [2, 30],
    pins: "OUT1 IN1_NEG IN1_POS GND IN2_POS IN2_NEG OUT2 VCC", tags: ["open collector"],
    idle: [5, 0.45, 1, "LM393 at 5 V and 25 °C, both outputs unloaded. External pull-up current is excluded."] }),
  dip({ name: "LM386N-1", datasheet: "lm386", description: "Audio amplifier", positive: "VS", limits: [4, 12],
    pins: "GAIN1 IN_NEG IN_POS GND OUT VS BYPASS GAIN8", tags: ["speaker"],
    idle: [6, 4, 8, "LM386N-1 at 6 V with zero input. Audio waveforms and speaker demand are excluded."] }),
  dip({ name: "L293DNE", datasheet: "l293", description: "Dual H-bridge motor driver", positive: "VCC1", limits: [4.5, 7],
    pins: "EN12 1A 1Y GND4 GND5 2Y 2A VCC2 EN34 3A 3Y GND12 GND13 4Y 4A VCC1", tags: ["robotics", "DC motor", "stepper"] }),
  ...logicGates.map(([code, description, pins]) => dip({
    name: "SN74HC" + code + "N", datasheet: "sn74hc" + code, description, pins, positive: "VCC", limits: [2, 6],
    tags: ["logic gate", "74HC series", code === "04" ? "NOT gate" : description.slice(5) + " gate"],
    idle: [5, 0.02, 0.02, "Uses a 20 µA static bound at 6 V through 85 °C with inputs at the rails and outputs unloaded. No truth table or switching demand."],
  })),
  regulator(5, 7.5, 20), regulator(12, 14.6, 27),
];

export const definition: ComponentDefinition = {
  kind: "ic", label: "Integrated circuit", category: "ic", templates, terminals: { fixed: true },
  renderInlineGlyph: packageKey,
  icon: { paths: ["M5 4H19V20H5Z M2 7H5 M2 12H5 M2 17H5 M19 7H22 M19 12H22 M19 17H22 M9 8H10"] },
  bonds: board => {
    const pads = board.pins.filter(p => /^GND(4|5|12|13)$/.test(p.id));
    return pads.slice(1).map(p => [pads[0]!.id, p.id] as const);
  },
  mechanical: board => {
    const count = board.pins.length;
    if (count === 3) return { model: "to220", width: 10.2, depth: 4.7, height: 16, accuracy: "estimated" };
    return { model: "box", width: 9.5, depth: count === 16 ? 20 : count === 14 ? 19.3 : 10,
      height: 5.1, accuracy: "estimated" };
  },
  guide: { kind: "ic", title: "Integrated circuit", designator: "U", category: "active",
    summary: "Package pin numbers follow the selected Texas Instruments datasheet.",
    howItWorks: "Power profiles describe the stated supply scenario. Timers, gate transitions, analog transfer and bridge drive are outside this model.",
    pinGuide: [{ pin: "PDIP", cue: "Top view, notch up. Pin 1 is upper left. Count down the left and back up the right." },
      { pin: "TO-220", cue: "Read the three terminals from the front with the printed face toward you and leads down." }],
    tips: ["Check the package suffix, rail limits, decoupling and signal levels in the datasheet."], properties: [] },
};
