import { pin } from "../../database/types.js";

export const batteryPads = [
  pin("BAT_POS", "BAT+", { role: "power_vin", note: "Main battery positive" }),
  pin("BAT_NEG", "BAT−", { role: "gnd", note: "Main battery negative" }),
];
export const command = (n: number, label = "S" + n) =>
  pin("S" + n, label, { role: "pwm", note: "Motor " + n + " command from flight controller" });

/** U/V/W are local wire names. The manufacturers group pads by motor number. */
export function phases(n?: number) {
  return ["U", "V", "W"].map(phase => pin(phase + (n ?? ""), n ? "M" + n + " " + phase : phase, {
    role: "other", note: "Motor phase. Local phase letter for tracing, no polarity or rotation implied.",
  }));
}
export const quadPhases = [1, 2, 3, 4].flatMap(phases);
