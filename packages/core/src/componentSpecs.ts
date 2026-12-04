import type { BoardKind, NormalizedBoard } from "./schema.js";

export type ComponentPropValue = string | number | boolean;
export type ComponentPropsMap = Record<string, ComponentPropValue>;

export interface ComponentPropertyDef {
  key: string;
  label: string;
  unit?: string;
  type: "number" | "select" | "text";
  options?: ReadonlyArray<{ value: string; label: string }>;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  defaultValue: ComponentPropValue;
  hint?: string;
}

export interface ResistorBandMeaning {
  position: string;
  colorName: string;
  hex: string;
  meaning: string;
}

export interface ComponentGuide {
  kind: string;
  title: string;
  designator: string;
  category: "power" | "passive" | "active" | "electromechanical";
  summary: string;
  howItWorks: string;
  pinGuide: Array<{ pin: string; cue: string }>;
  formula?: { label: string; expression: string; note: string };
  tips: string[];
  properties: readonly ComponentPropertyDef[];
}

const DIGIT_BANDS: ReadonlyArray<{ name: string; hex: string }> = [
  { name: "Black", hex: "#111827" },
  { name: "Brown", hex: "#78350F" },
  { name: "Red", hex: "#DC2626" },
  { name: "Orange", hex: "#EA580C" },
  { name: "Yellow", hex: "#EAB308" },
  { name: "Green", hex: "#16A34A" },
  { name: "Blue", hex: "#2563EB" },
  { name: "Violet", hex: "#7C3AED" },
  { name: "Gray", hex: "#64748B" },
  { name: "White", hex: "#F8FAFC" },
];

/** Parses human resistance strings like "220Ω", "4.7k", "10kΩ", "1M" into Ohms. */
export function parseOhmsString(raw: string | undefined): number | null {
  if (!raw) return null;
  const m = raw.trim().match(/^(\d+(?:\.\d+)?)\s*([kKmM]?)\s*[Ωohm]*$/i);
  if (!m || !m[1]) return null;
  let val = Number(m[1]);
  if (!Number.isFinite(val) || val <= 0) return null;
  const suffix = (m[2] ?? "").toLowerCase();
  if (suffix === "k") val *= 1_000;
  else if (suffix === "m") val *= 1_000_000;
  return val;
}

/** Formats Ohms into crisp standard maker notation (e.g. 220Ω, 4.7kΩ, 1MΩ). */
export function formatOhms(ohms: number): string {
  if (!Number.isFinite(ohms) || ohms <= 0) return "220Ω";
  if (ohms >= 1_000_000) {
    const v = Number((ohms / 1_000_000).toFixed(2));
    return `${v}MΩ`;
  }
  if (ohms >= 1_000) {
    const v = Number((ohms / 1_000).toFixed(2));
    return `${v}kΩ`;
  }
  const v = Number(ohms.toFixed(1));
  return `${v}Ω`;
}

/** Parses capacitance strings like "100µF", "10uF", "100nF", "22pF" into microfarads (µF). */
export function parseCapacitanceUf(raw: string | undefined): number | null {
  if (!raw) return null;
  const m = raw.trim().match(/^(\d+(?:\.\d+)?)\s*(p|n|u|µ|m)?f?$/i);
  if (!m || !m[1]) return null;
  const val = Number(m[1]);
  if (!Number.isFinite(val) || val <= 0) return null;
  const unit = (m[2] ?? "u").toLowerCase();
  if (unit === "p") return val / 1_000_000;
  if (unit === "n") return val / 1_000;
  if (unit === "m") return val * 1_000;
  return val;
}

export function formatCapacitance(uf: number): string {
  if (!Number.isFinite(uf) || uf <= 0) return "100µF";
  if (uf < 0.001) return `${Number((uf * 1_000_000).toFixed(1))}pF`;
  if (uf < 1) return `${Number((uf * 1_000).toFixed(1))}nF`;
  return `${Number(uf.toFixed(2))}µF`;
}

/** Returns typical LED forward voltage (Vf) in Volts based on emission color. */
export function inferLedForwardVoltage(colorValue: string | undefined): number {
  const s = (colorValue ?? "red").toLowerCase();
  if (/ir|infrared/.test(s)) return 1.4;
  if (/red|crimson|ruby/.test(s)) return 2.0;
  if (/orange|amber|yellow/.test(s)) return 2.1;
  if (/green|lime|emerald|mint/.test(s)) return 2.2;
  if (/blue|cyan|aqua|white|purple|violet|uv|pink|magenta/.test(s)) return 3.2;
  return 2.0;
}

/** Decodes a resistor value in Ohms into human-readable 4-band EIA color meanings. */
export function decodeResistorBands(
  ohms: number,
  tolerancePct = 5,
): ResistorBandMeaning[] {
  const safeOhms = Number.isFinite(ohms) && ohms >= 1 ? ohms : 220;
  let exp = Math.floor(Math.log10(safeOhms)) - 1;
  let sig = Math.round(safeOhms / Math.pow(10, exp));
  if (sig >= 100) {
    sig = Math.round(sig / 10);
    exp += 1;
  }
  const d1 = Math.max(0, Math.min(9, Math.floor(sig / 10)));
  const d2 = Math.max(0, Math.min(9, sig % 10));

  const b1 = DIGIT_BANDS[d1]!;
  const b2 = DIGIT_BANDS[d2]!;

  let multName = "Black";
  let multHex = "#111827";
  let multLabel = "×1 Ω";
  if (exp === -1) {
    multName = "Gold";
    multHex = "#D97706";
    multLabel = "×0.1 Ω";
  } else if (exp === -2) {
    multName = "Silver";
    multHex = "#94A3B8";
    multLabel = "×0.01 Ω";
  } else {
    const clampedExp = Math.max(0, Math.min(9, exp));
    const bm = DIGIT_BANDS[clampedExp]!;
    multName = bm.name;
    multHex = bm.hex;
    const factor = Math.pow(10, clampedExp);
    multLabel =
      factor >= 1_000_000
        ? `×${factor / 1_000_000}M Ω`
        : factor >= 1_000
          ? `×${factor / 1_000}k Ω`
          : `×${factor} Ω`;
  }

  const tolBand =
    tolerancePct <= 1
      ? { name: "Brown", hex: "#78350F", meaning: "±1% precision" }
      : tolerancePct <= 2
        ? { name: "Red", hex: "#DC2626", meaning: "±2% tolerance" }
        : tolerancePct >= 10
          ? { name: "Silver", hex: "#94A3B8", meaning: "±10% tolerance" }
          : { name: "Gold", hex: "#D97706", meaning: "±5% standard" };

  return [
    { position: "Band 1 (1st Digit)", colorName: b1.name, hex: b1.hex, meaning: `Digit ${d1}` },
    { position: "Band 2 (2nd Digit)", colorName: b2.name, hex: b2.hex, meaning: `Digit ${d2}` },
    { position: "Band 3 (Multiplier)", colorName: multName, hex: multHex, meaning: multLabel },
    { position: "Band 4 (Tolerance)", colorName: tolBand.name, hex: tolBand.hex, meaning: tolBand.meaning },
  ];
}

export const BUILTIN_COMPONENT_GUIDES: ReadonlyArray<ComponentGuide> = [
  {
    kind: "resistor",
    title: "Resistor (Through-Hole Axial)",
    designator: "R",
    category: "passive",
    summary:
      "Limits electrical current and divides voltages using a calibrated resistive element. Non-polarized — can be wired in either direction.",
    howItWorks:
      "Resistors convert excess electrical energy into heat to protect sensitive parts like LEDs, pull floating logic inputs HIGH/LOW, or form voltage dividers.",
    pinGuide: [
      { pin: "Lead 1 / Lead 2", cue: "Non-polarized (orientation does not matter electrically)." },
      { pin: "Color Bands", cue: "Read starting from the band closest to a lead; the spaced Gold/Silver/Brown band on the far end is tolerance." },
    ],
    formula: {
      label: "Ohm's Law & Power",
      expression: "V = I × R   ·   P = I² × R",
      note: "Keep dissipated power below 50% of the resistor's wattage rating (e.g. <0.125W on a 1/4W resistor).",
    },
    tips: [
      "Use 220Ω–330Ω for standard 5mm LEDs on 3.3V–5V logic.",
      "Use 4.7kΩ–10kΩ for I2C pull-ups or push-button pull-up/pull-down resistors.",
    ],
    properties: [
      { key: "resistanceOhms", label: "Resistance", unit: "Ω", type: "number", min: 1, max: 10_000_000, step: 10, defaultValue: 220, hint: "Ohms (e.g. 220, 1000, 10000)" },
      {
        key: "tolerancePct",
        label: "Tolerance",
        unit: "±%",
        type: "select",
        options: [
          { value: "1", label: "±1% (Metal Film)" },
          { value: "2", label: "±2%" },
          { value: "5", label: "±5% (Carbon Film)" },
          { value: "10", label: "±10%" },
        ],
        defaultValue: "5",
      },
      {
        key: "powerWatts",
        label: "Power Rating",
        unit: "W",
        type: "select",
        options: [
          { value: "0.25", label: "1/4 W (0.25W)" },
          { value: "0.5", label: "1/2 W (0.5W)" },
          { value: "1", label: "1 W" },
          { value: "2", label: "2 W" },
        ],
        defaultValue: "0.25",
      },
    ],
  },
  {
    kind: "led",
    title: "Light-Emitting Diode (5mm LED)",
    designator: "D / LED",
    category: "passive",
    summary:
      "A polarized semiconductor diode that emits light when forward current flows from Anode (+) to Cathode (−). Always requires a current-limiting resistor.",
    howItWorks:
      "Once supply voltage exceeds the LED's forward voltage (Vf), current rises rapidly. A series resistor drops the remaining voltage (Vs − Vf) and sets safe brightness.",
    pinGuide: [
      { pin: "Anode (+)", cue: "Longer leg · smaller internal anvil inside the clear epoxy lens." },
      { pin: "Cathode (−)", cue: "Shorter leg · flat notch on the plastic rim · connects toward GND." },
    ],
    formula: {
      label: "Series Resistor Formula",
      expression: "R = (Vs − Vf) / If",
      note: "Example: 5V supply with Red LED (Vf = 2.0V) at 15 mA → R = (5 − 2.0) / 0.015 = 200Ω → use 220Ω.",
    },
    tips: [
      "Never connect an LED directly to 3.3V/5V or an MCU GPIO without a series resistor — it will burn out instantly.",
      "Blue and White LEDs have Vf ≈ 3.2V, so they appear dim or barely turn on from a 3.3V pin with a large resistor.",
    ],
    properties: [
      { key: "forwardVoltageV", label: "Forward Voltage (Vf)", unit: "V", type: "number", min: 1.0, max: 5.0, step: 0.1, defaultValue: 2.0 },
      { key: "maxCurrentMa", label: "Max Current (If)", unit: "mA", type: "number", min: 1, max: 100, step: 1, defaultValue: 20 },
    ],
  },
  {
    kind: "capacitor",
    title: "Capacitor (Electrolytic / Ceramic)",
    designator: "C",
    category: "passive",
    summary:
      "Stores electrical charge to smooth power supply ripples, decouple IC noise, or create RC timing circuits.",
    howItWorks:
      "Acts like a tiny local energy reservoir. Large electrolytic caps (10µF–1000µF) stabilize power rails; small 0.1µF (100nF) ceramic caps filter high-frequency switching noise near chips.",
    pinGuide: [
      { pin: "Positive (+)", cue: "Longer lead on electrolytic cans (connect to higher voltage rail)." },
      { pin: "Negative (−)", cue: "Shorter lead · marked by the bold minus (−) stripe running down the can." },
    ],
    formula: {
      label: "RC Time Constant",
      expression: "τ = R × C",
      note: "Voltage reaches ~63% in 1τ and ~99% in 5τ.",
    },
    tips: [
      "Always choose a rated voltage at least 2× your rail voltage (e.g. 16V or 25V cap on a 5V rail).",
      "Reversing an electrolytic capacitor can make it overheat, vent, or pop — double-check the minus stripe!",
    ],
    properties: [
      { key: "capacitanceUf", label: "Capacitance", unit: "µF", type: "number", min: 0.0001, max: 100000, step: 1, defaultValue: 100 },
      { key: "ratedVoltageV", label: "Rated Voltage", unit: "V", type: "number", min: 3, max: 450, step: 1, defaultValue: 25 },
      {
        key: "capType",
        label: "Type",
        type: "select",
        options: [
          { value: "electrolytic", label: "Electrolytic (Polarized)" },
          { value: "ceramic", label: "Ceramic (Non-Polar)" },
          { value: "film", label: "Film (Non-Polar)" },
        ],
        defaultValue: "electrolytic",
      },
    ],
  },
  {
    kind: "diode",
    title: "Rectifier / Flyback Diode",
    designator: "D",
    category: "passive",
    summary:
      "One-way electrical valve that conducts from Anode (A) to Cathode (K) and blocks reverse current. Essential for reverse-polarity and inductive flyback protection.",
    howItWorks:
      "Drops roughly 0.7V (silicon like 1N4007) or 0.3V (Schottky like 1N5819) when forward-biased. Placed backwards across relay/motor coils to absorb destructive back-EMF spikes.",
    pinGuide: [
      { pin: "Anode (A)", cue: "Plain black/glass end — current flows IN here." },
      { pin: "Cathode (K)", cue: "Marked by the silver/white ring band — current flows OUT here." },
    ],
    tips: [
      "For a flyback diode across a relay or DC motor, connect the silver band (Cathode) to the positive supply side.",
      "Use Schottky diodes (1N5819) when you need lower voltage drop (0.3V) on 3.3V/5V rails.",
    ],
    properties: [
      { key: "partNumber", label: "Part Number", type: "text", defaultValue: "1N4007", placeholder: "e.g. 1N4007, 1N4148, 1N5819" },
      { key: "forwardVoltageV", label: "Forward Drop (Vf)", unit: "V", type: "number", min: 0.1, max: 2.0, step: 0.1, defaultValue: 0.7 },
      { key: "maxReverseVoltageV", label: "Max Reverse Voltage", unit: "V", type: "number", min: 10, max: 1200, step: 10, defaultValue: 1000 },
      { key: "maxCurrentA", label: "Max Current (If)", unit: "A", type: "number", min: 0.1, max: 20, step: 0.1, defaultValue: 1 },
    ],
  },
  {
    kind: "potentiometer",
    title: "Rotary Potentiometer (Variable Resistor)",
    designator: "RV / POT",
    category: "active",
    summary:
      "Three-terminal adjustable voltage divider. Turning the shaft slides a wiper between the two outer resistive ends.",
    howItWorks:
      "Connect outer pins to VCC and GND, and read the center Wiper (OUT) pin with an MCU analog input (ADC) to get a smooth 0V → VCC signal.",
    pinGuide: [
      { pin: "Pin 1 (VCC)", cue: "Outer terminal — connect to 3.3V or 5V reference (match your MCU ADC max voltage!)." },
      { pin: "Pin 2 (OUT / Wiper)", cue: "Center terminal — variable output voltage sent to ADC pin." },
      { pin: "Pin 3 (GND)", cue: "Outer terminal — connect to common ground." },
    ],
    formula: {
      label: "Voltage Divider Output",
      expression: "Vout = Vin × (Wiper % / 100)",
      note: "A 10kΩ linear (B10K) pot draws only 0.33 mA at 3.3V while giving a clean ADC impedance.",
    },
    tips: [
      "10kΩ Linear (marked B10K) is the universal sweet spot for Arduino / ESP32 analog inputs.",
      "Always power the potentiometer from 3.3V (not 5V) when feeding an ESP32 or Raspberry Pi Pico ADC.",
    ],
    properties: [
      { key: "resistanceOhms", label: "Total Resistance", unit: "Ω", type: "number", min: 100, max: 1_000_000, step: 1000, defaultValue: 10000 },
      {
        key: "taper",
        label: "Taper Curve",
        type: "select",
        options: [
          { value: "linear", label: "Linear (B — Controls / ADC)" },
          { value: "log", label: "Logarithmic (A — Audio Volume)" },
        ],
        defaultValue: "linear",
      },
      { key: "wiperPct", label: "Wiper Position", unit: "%", type: "number", min: 0, max: 100, step: 5, defaultValue: 50 },
    ],
  },
  {
    kind: "transistor",
    title: "Bipolar Junction Transistor (BJT)",
    designator: "Q",
    category: "active",
    summary:
      "Current-controlled semiconductor switch/amplifier. Lets a tiny 3.3V/5V MCU GPIO current switch a higher-current load like a relay, buzzer, or LED strip.",
    howItWorks:
      "On an NPN low-side switch, feeding ~1–5 mA through a base resistor (1kΩ) into Base (B) opens the path from Collector (C) to Emitter (E) at GND.",
    pinGuide: [
      { pin: "Flat Face (TO-92)", cue: "Hold the flat side facing you with legs down: 2N2222 / 2N3904 are E-B-C; BC547 is C-B-E — always verify your datasheet!" },
      { pin: "Base (B)", cue: "Control input — always place a 1kΩ resistor between MCU GPIO and Base." },
      { pin: "Collector (C) & Emitter (E)", cue: "NPN switches the load's negative side (Collector) down to GND (Emitter)." },
    ],
    formula: {
      label: "Base Resistor",
      expression: "Rb ≈ (Vgpio − 0.7V) / Ib",
      note: "For saturation switching, drive Ib ≈ Ic / 10 (1kΩ works cleanly for most 50–200 mA loads).",
    },
    tips: [
      "Always connect the MCU's GND and the load power supply's GND together at the Emitter.",
      "Never drive a BJT Base directly from a GPIO pin without a base resistor (it behaves like a diode to GND).",
    ],
    properties: [
      {
        key: "polarity",
        label: "Polarity",
        type: "select",
        options: [
          { value: "NPN", label: "NPN (Low-Side Switch)" },
          { value: "PNP", label: "PNP (High-Side Switch)" },
        ],
        defaultValue: "NPN",
      },
      { key: "partNumber", label: "Part Number", type: "text", defaultValue: "2N2222", placeholder: "e.g. 2N2222, 2N3904, BC547" },
      {
        key: "pinout",
        label: "Pinout (Flat Face)",
        type: "select",
        options: [
          { value: "E-B-C", label: "E-B-C (2N2222 / 2N3904)" },
          { value: "C-B-E", label: "C-B-E (BC547 / BC548)" },
          { value: "E-C-B", label: "E-C-B (2SC1815)" },
        ],
        defaultValue: "E-B-C",
      },
      { key: "maxIcMa", label: "Max Collector Current (Ic)", unit: "mA", type: "number", min: 10, max: 5000, step: 50, defaultValue: 800 },
      { key: "hfe", label: "DC Gain (hFE)", type: "number", min: 10, max: 1000, step: 10, defaultValue: 100 },
    ],
  },
  {
    kind: "mosfet",
    title: "Power MOSFET (Logic-Level Switch)",
    designator: "Q / M",
    category: "active",
    summary:
      "Voltage-controlled high-efficiency switch for motors, high-power LEDs, and heaters with virtually zero gate current.",
    howItWorks:
      "Applying voltage above Vgs(th) to the Gate (G) creates a very low-resistance channel (Rds(on)) between Drain (D) and Source (S).",
    pinGuide: [
      { pin: "Gate (G)", cue: "Left pin on standard TO-220 front view — add a 10kΩ pull-down to GND so the load stays OFF during MCU boot." },
      { pin: "Drain (D)", cue: "Center pin (and metal tab on TO-220) — connects to the negative side of your load." },
      { pin: "Source (S)", cue: "Right pin — connects to common GND for N-Channel low-side switching." },
    ],
    tips: [
      "For 3.3V MCUs (ESP32 / Pico), pick a true Logic-Level MOSFET (Vgs(th) ≤ 2V like IRLZ44N or AO3400) — standard IRF540N won't fully turn on at 3.3V!",
      "Add a 100Ω–220Ω series gate resistor and a 10kΩ Gate→GND pull-down resistor for clean switching.",
    ],
    properties: [
      {
        key: "channel",
        label: "Channel",
        type: "select",
        options: [
          { value: "N-Channel", label: "N-Channel (Low-Side)" },
          { value: "P-Channel", label: "P-Channel (High-Side)" },
        ],
        defaultValue: "N-Channel",
      },
      { key: "partNumber", label: "Part Number", type: "text", defaultValue: "IRLZ44N", placeholder: "e.g. IRLZ44N, 2N7000, AO3400" },
      { key: "vgsThresholdV", label: "Gate Threshold Vgs(th)", unit: "V", type: "number", min: 0.5, max: 10, step: 0.1, defaultValue: 2.0 },
      { key: "maxIdA", label: "Max Drain Current (Id)", unit: "A", type: "number", min: 0.1, max: 100, step: 1, defaultValue: 47 },
      { key: "rdsOnMohm", label: "On-Resistance Rds(on)", unit: "mΩ", type: "number", min: 1, max: 10000, step: 1, defaultValue: 22 },
    ],
  },
  {
    kind: "button",
    title: "Tactile Push Button / Switch",
    designator: "SW",
    category: "electromechanical",
    summary:
      "Momentary mechanical switch that bridges its two terminals while pressed.",
    howItWorks:
      "Best wired between an MCU GPIO and GND using the MCU's internal pull-up resistor (INPUT_PULLUP): reads HIGH when unpressed and LOW when pressed.",
    pinGuide: [
      { pin: "Terminal 1 & Terminal 2", cue: "Non-polarized. On 4-leg tactile buttons, legs on the same long side are internally paired; wire diagonally opposite legs to be 100% safe." },
    ],
    tips: [
      "Always use either internal INPUT_PULLUP or an external 10kΩ pull-up/pull-down resistor — never leave an input pin floating!",
      "Debounce button reads in firmware (15–50 ms) to avoid counting mechanical contact bounce as multiple presses.",
    ],
    properties: [
      {
        key: "switchAction",
        label: "Switch Action",
        type: "select",
        options: [
          { value: "momentary-no", label: "Momentary NO (Normally Open)" },
          { value: "momentary-nc", label: "Momentary NC (Normally Closed)" },
          { value: "latching", label: "Latching Toggle (SPST)" },
        ],
        defaultValue: "momentary-no",
      },
      { key: "maxCurrentMa", label: "Contact Rating", unit: "mA", type: "number", min: 10, max: 5000, step: 10, defaultValue: 50 },
    ],
  },
  {
    kind: "buzzer",
    title: "Piezo / Magnetic Buzzer",
    designator: "BZ",
    category: "electromechanical",
    summary:
      "Compact audio transducer for beeps, alarms, and simple tones.",
    howItWorks:
      "Active buzzers contain an internal oscillator (just apply DC voltage to beep). Passive buzzers require a square-wave PWM tone signal to play different musical pitches.",
    pinGuide: [
      { pin: "Positive (+)", cue: "Longer leg · marked with a (+) emblem on top of the black cylinder." },
      { pin: "Negative (−)", cue: "Shorter leg — connects to GND (or transistor Collector)." },
    ],
    tips: [
      "Check if your buzzer draws >20 mA (magnetic types often draw 30 mA) — drive it via an NPN transistor instead of straight off an ESP32 pin.",
    ],
    properties: [
      {
        key: "buzzerType",
        label: "Type",
        type: "select",
        options: [
          { value: "active", label: "Active (DC Beep)" },
          { value: "passive", label: "Passive (PWM Tones)" },
        ],
        defaultValue: "active",
      },
      { key: "operatingVoltageV", label: "Operating Voltage", unit: "V", type: "number", min: 1.5, max: 24, step: 0.5, defaultValue: 5 },
      { key: "currentMa", label: "Operating Current", unit: "mA", type: "number", min: 1, max: 200, step: 5, defaultValue: 30 },
    ],
  },
  {
    kind: "battery",
    title: "DC Battery Source",
    designator: "BAT",
    category: "power",
    summary:
      "Portable DC power source. Always verify battery voltage stays within your board's VIN or regulator limits.",
    howItWorks:
      "Supplies DC voltage between Positive (+) and Negative (− / GND). Alkaline 9V batteries work well for low-current VIN inputs; LiPo/18650 (3.7V nominal, 4.2V full) power portable 3.3V projects via an LDO or boost converter.",
    pinGuide: [
      { pin: "Positive (+)", cue: "Red wire / smaller snap stud on 9V / button-top end on 18650." },
      { pin: "Negative (−)", cue: "Black wire / larger hexagonal snap on 9V / flat end on 18650." },
    ],
    tips: [
      "Never feed a 9V battery directly into a 5V or 3.3V pin — use VIN or a dedicated voltage regulator!",
      "Always use a protection board (BMS / TP4056) when working with bare 18650 / LiPo cells.",
    ],
    properties: [
      { key: "nominalVoltageV", label: "Nominal Voltage", unit: "V", type: "number", min: 1.2, max: 48, step: 0.1, defaultValue: 9 },
      {
        key: "chemistry",
        label: "Chemistry",
        type: "select",
        options: [
          { value: "alkaline", label: "Alkaline (9V / AA)" },
          { value: "lipo", label: "Li-Ion / LiPo (3.7V nominal)" },
          { value: "lifepo4", label: "LiFePO4 (3.2V nominal)" },
          { value: "nimh", label: "NiMH Rechargeable (1.2V/cell)" },
        ],
        defaultValue: "alkaline",
      },
      { key: "capacityMah", label: "Capacity", unit: "mAh", type: "number", min: 50, max: 20000, step: 50, defaultValue: 550 },
    ],
  },
  {
    kind: "psu",
    title: "Regulated DC Power Supply (PSU)",
    designator: "PSU",
    category: "power",
    summary:
      "Regulated DC supply. The bench PSU combines USB, barrel and binding-post outputs with independent channel controls.",
    howItWorks:
      "The bench PSU provides fixed 5V USB and adjustable barrel and binding-post channels. Each channel has an enable switch and current limit; an overload trips that output independently. All outputs share ground.",
    pinGuide: [
      { pin: "V+ Output", cue: "Positive regulated output rail." },
      { pin: "GND", cue: "Must be tied to your microcontroller's GND for shared logic reference." },
    ],
    tips: [
      "Always tie the external PSU's GND to your MCU's GND when controlling servos, LEDs, or MOSFETs.",
    ],
    properties: [
      { key: "outputVoltageV", label: "Output Voltage", unit: "V", type: "number", min: 1.8, max: 48, step: 0.1, defaultValue: 5 },
      { key: "maxCurrentA", label: "Max Output Current", unit: "A", type: "number", min: 0.1, max: 30, step: 0.5, defaultValue: 2 },
    ],
  },
  {
    kind: "regulator",
    title: "Linear Voltage Regulator (LDO / 78xx)",
    designator: "U / VR",
    category: "power",
    summary:
      "Steps a higher unregulated input voltage down to a clean, steady output rail (such as 3.3V or 5V).",
    howItWorks:
      "Burns off excess voltage (Vin − Vout) as heat. Needs input & output decoupling capacitors (typically 10µF) close to the pins to stay stable.",
    pinGuide: [
      { pin: "VIN (IN)", cue: "Unregulated DC input — must be at least (Vout + Dropout Voltage)." },
      { pin: "GND", cue: "Common ground reference." },
      { pin: "VOUT (OUT)", cue: "Clean regulated output rail (e.g. 3.3V or 5V)." },
    ],
    formula: {
      label: "Heat Dissipation",
      expression: "P_heat = (Vin − Vout) × I_load",
      note: "Dropping 12V to 3.3V at 500 mA wastes 4.35W as heat — use a buck converter for large voltage drops!",
    },
    tips: [
      "Add 10µF capacitors on both IN→GND and OUT→GND to prevent oscillation.",
    ],
    properties: [
      { key: "partNumber", label: "Regulator IC", type: "text", defaultValue: "AMS1117-3.3", placeholder: "e.g. AMS1117-3.3, LM7805" },
      { key: "outputVoltageV", label: "Output Voltage (Vout)", unit: "V", type: "number", min: 1.2, max: 24, step: 0.1, defaultValue: 3.3 },
      { key: "maxCurrentMa", label: "Max Output Current", unit: "mA", type: "number", min: 50, max: 3000, step: 50, defaultValue: 800 },
      { key: "dropoutV", label: "Dropout Voltage", unit: "V", type: "number", min: 0.1, max: 3.0, step: 0.1, defaultValue: 1.1 },
    ],
  },
  {
    kind: "servo",
    title: "Hobby Servo Motor (PWM Positional)",
    designator: "SRV",
    category: "electromechanical",
    summary:
      "Geared DC motor with built-in position feedback controlled by a 50 Hz PWM signal (1 ms – 2 ms pulse width).",
    howItWorks:
      "Reads PWM pulse width on its signal wire (Orange/Yellow) to hold an exact angle (typically 0°–180°). Draws high current spikes when starting or stalled.",
    pinGuide: [
      { pin: "SIG (Orange / Yellow)", cue: "Connect to any PWM-capable MCU pin (3.3V logic usually works)." },
      { pin: "VCC (Red)", cue: "4.8V–6V power supply (power larger or multiple servos from an external 5V PSU, not MCU 3.3V!)." },
      { pin: "GND (Brown / Black)", cue: "Connect to common GND shared with both PSU and MCU." },
    ],
    tips: [
      "Never power a servo from an ESP32/Arduino 3.3V regulator pin — stall spikes will brown-out and reboot your MCU.",
    ],
    properties: [
      { key: "model", label: "Servo Model", type: "text", defaultValue: "SG90", placeholder: "e.g. SG90, MG996R" },
      { key: "operatingVoltageV", label: "Operating Voltage", unit: "V", type: "number", min: 3.3, max: 12, step: 0.1, defaultValue: 5 },
      { key: "stallCurrentMa", label: "Stall Current", unit: "mA", type: "number", min: 100, max: 5000, step: 50, defaultValue: 650 },
      { key: "rotationDeg", label: "Rotation Range", unit: "°", type: "number", min: 90, max: 360, step: 30, defaultValue: 180 },
    ],
  },
];

const GUIDE_BY_KIND = new Map<string, ComponentGuide>(
  BUILTIN_COMPONENT_GUIDES.map((g) => [g.kind, g]),
);

export function getComponentGuide(kind: BoardKind | string): ComponentGuide | null {
  return GUIDE_BY_KIND.get(kind) ?? null;
}

/**
 * Resolves effective typed electrical properties for a board by merging defaults,
 * inferred values from legacy `board.value` / `board.voltage`, and explicit `board.props`.
 */
export function resolveComponentProps(
  board: Pick<NormalizedBoard, "kind" | "value" | "voltage" | "props">,
): ComponentPropsMap {
  const guide = getComponentGuide(board.kind);
  const out: ComponentPropsMap = {};
  if (guide) {
    for (const def of guide.properties) {
      out[def.key] = def.defaultValue;
    }
  }

  // Backwards-compatible hydration from legacy string `value` / `voltage`
  if (board.kind === "resistor" || board.kind === "potentiometer") {
    const ohms = parseOhmsString(board.value);
    if (ohms !== null) out.resistanceOhms = ohms;
  } else if (board.kind === "capacitor") {
    const uf = parseCapacitanceUf(board.value);
    if (uf !== null) out.capacitanceUf = uf;
  } else if (board.kind === "led") {
    out.forwardVoltageV = inferLedForwardVoltage(board.value);
  } else if (board.kind === "battery") {
    const v = board.voltage?.min ?? parseFloat(board.value ?? "");
    if (Number.isFinite(v) && v > 0) out.nominalVoltageV = v;
    if (/lipo|18650|li-?ion/i.test(board.value ?? "")) out.chemistry = "lipo";
  } else if (board.kind === "psu") {
    const v = board.voltage?.min ?? parseFloat(board.value ?? "");
    if (Number.isFinite(v) && v > 0) out.outputVoltageV = v;
  } else if (board.kind === "regulator") {
    const v = board.voltage?.min ?? parseFloat(board.value ?? "");
    if (Number.isFinite(v) && v > 0) out.outputVoltageV = v;
    if (board.value) out.partNumber = board.value;
  } else if (board.kind === "diode" || board.kind === "transistor" || board.kind === "mosfet") {
    if (board.value) out.partNumber = board.value;
  } else if (board.kind === "servo") {
    if (board.value) out.model = board.value;
  }

  if (board.props) {
    for (const [k, v] of Object.entries(board.props)) {
      if (v !== undefined && v !== null) out[k] = v;
    }
  }
  return out;
}

/**
 * Formats a concise human-readable `value` summary string from typed electrical props
 * so canvas glyphs, resistor color bands, BOM rows, and compact JSON stay cleanly in sync.
 */
export function formatValueFromProps(
  kind: BoardKind | string,
  props: ComponentPropsMap,
  fallbackValue = "",
): string {
  if (kind === "resistor" || kind === "potentiometer") {
    const ohms = Number(props.resistanceOhms);
    if (Number.isFinite(ohms) && ohms > 0) return formatOhms(ohms);
  } else if (kind === "capacitor") {
    const uf = Number(props.capacitanceUf);
    if (Number.isFinite(uf) && uf > 0) return formatCapacitance(uf);
  } else if (kind === "diode" || kind === "transistor" || kind === "mosfet" || kind === "regulator") {
    if (typeof props.partNumber === "string" && props.partNumber.trim()) {
      return props.partNumber.trim();
    }
  } else if (kind === "battery") {
    const v = Number(props.nominalVoltageV);
    if (Number.isFinite(v) && v > 0) return `${v}V`;
  } else if (kind === "psu") {
    if (props.benchPsu === true) return "3 outputs";
    const v = Number(props.outputVoltageV);
    const a = Number(props.maxCurrentA);
    if (Number.isFinite(v) && v > 0) {
      return Number.isFinite(a) && a > 0 ? `${v}V ${a}A` : `${v}V`;
    }
  } else if (kind === "servo") {
    if (typeof props.model === "string" && props.model.trim()) return props.model.trim();
  }
  return fallbackValue;
}
