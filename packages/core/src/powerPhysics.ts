import { z } from "zod";

const finite = z.number().finite();
const positive = finite.positive();
/** Per-conductor DC resistance. Geometry and explicit resistance are alternative inputs. */
export const WireElectricalSchema = z.object({
  resistanceOhms: finite.min(1e-4).max(1e9).optional(),
  lengthM: positive.max(100000).optional(),
  crossSectionMm2: positive.max(10000).optional(),
  awg: finite.int().min(0).max(50).optional(),
  temperatureC: finite.min(-50).max(150).default(20),
  contactResistanceOhms: finite.nonnegative().max(10000).default(0),
}).strict().superRefine((wire, ctx) => {
  const geometry = wire.lengthM !== undefined || wire.crossSectionMm2 !== undefined || wire.awg !== undefined;
  if (wire.resistanceOhms !== undefined && geometry) ctx.addIssue({ code: "custom", message: "Specify resistance or copper geometry, not both." });
  if (wire.resistanceOhms === undefined && (!wire.lengthM || (wire.crossSectionMm2 === undefined) === (wire.awg === undefined)))
    ctx.addIssue({ code: "custom", message: "Copper geometry requires length and exactly one of cross-section or AWG." });
  if (wire.resistanceOhms === undefined && wire.lengthM && (wire.crossSectionMm2 !== undefined || wire.awg !== undefined)) {
    const diameter = 0.127 * 92 ** ((36 - (wire.awg ?? 36)) / 39);
    const area = wire.crossSectionMm2 ?? Math.PI * diameter ** 2 / 4;
    const resistance = 0.017241 * wire.lengthM / area * (1 + 0.00393 * (wire.temperatureC - 20)) + wire.contactResistanceOhms;
    if (resistance < 1e-4 || resistance > 1e9) ctx.addIssue({ code: "custom", message: "Derived wire resistance is outside the supported 0.0001–1e9 ohm domain; it is not silently clamped." });
  }
});
export type WireElectrical = z.output<typeof WireElectricalSchema>;
export type WireElectricalInput = z.input<typeof WireElectricalSchema>;

export function wireResistanceOhms(wire: { electrical?: WireElectricalInput }): number {
  if (!wire.electrical) return 0.1; // Existing circuits retain their explicit historical approximation.
  const model = WireElectricalSchema.parse(wire.electrical);
  if (model.resistanceOhms !== undefined) return model.resistanceOhms + model.contactResistanceOhms;
  const diameterMm = model.awg === undefined ? undefined : 0.127 * 92 ** ((36 - model.awg) / 39);
  const area = model.crossSectionMm2 ?? Math.PI * diameterMm! ** 2 / 4;
  // IACS annealed copper, 20°C. A linear temperature approximation, not ampacity.
  return 0.017241 * model.lengthM! / area * (1 + 0.00393 * (model.temperatureC - 20)) + model.contactResistanceOhms;
}

export const StartupLoadSchema = z.object({ durationMs: finite.min(1e-6).max(1e9), currentMultiplier: finite.min(1).max(1e6) }).strict();
export type StartupLoad = z.output<typeof StartupLoadSchema>;
export function startupMultiplier(model: StartupLoad | undefined, timeMs?: number): number {
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(timeMs ?? 0), model?.durationMs ?? 0) * 8;
  return model && timeMs !== undefined && timeMs >= 0 && timeMs < model.durationMs - tolerance ? model.currentMultiplier : 1;
}

export const ThermalModelSchema = z.object({
  ambientC: finite.min(-100).max(200), thermalResistanceCPerW: positive.max(1e6),
  maxTemperatureC: finite.min(-50).max(1000), heatCapacityJPerC: positive.max(1e9).optional(),
}).strict().superRefine((m, ctx) => {
  if (m.maxTemperatureC <= m.ambientC) ctx.addIssue({ code: "custom", message: "Maximum temperature must exceed ambient." });
});
export type ThermalModel = z.output<typeof ThermalModelSchema>;
export function thermalTemperatureC(model: ThermalModel, lossMw: number, previousTemperatureC?: number, seconds?: number): number {
  const steady = model.ambientC + Math.max(0, lossMw) / 1000 * model.thermalResistanceCPerW;
  if (previousTemperatureC === undefined || seconds === undefined || model.heatCapacityJPerC === undefined) return steady;
  if (!Number.isFinite(seconds) || seconds < 0) throw new Error("Thermal time step must be finite and nonnegative.");
  if (seconds === 0) return previousTemperatureC;
  return steady + (previousTemperatureC - steady) * Math.exp(-seconds / (model.thermalResistanceCPerW * model.heatCapacityJPerC));
}

export const BuckRippleModelSchema = z.object({
  inductanceUh: positive.max(1e9), outputCapacitanceUf: positive.max(1e9),
  esrOhms: finite.nonnegative().max(10000), switchingFrequencyKhz: positive.max(1e6),
}).strict();
export type BuckRippleModel = z.output<typeof BuckRippleModelSchema>;
/** Ideal continuous-conduction buck estimate; not a switching/control-loop simulation. */
export function estimateBuckRipple(model: BuckRippleModel, vin: number, vout: number, ioutMa: number): {
  valid: boolean; inductorRippleMa?: number; outputRippleMv?: number; reason?: string;
} {
  if (![vin, vout, ioutMa].every(Number.isFinite) || vin <= vout || vout <= 0 || ioutMa < 0)
    return { valid: false, reason: "Buck ripple requires Vin > Vout > 0 and nonnegative output current." };
  const frequency = model.switchingFrequencyKhz * 1000;
  const deltaI = vout * (1 - vout / vin) / (frequency * model.inductanceUh * 1e-6);
  const rippleMv = deltaI * (1 / (8 * frequency * model.outputCapacitanceUf * 1e-6) + model.esrOhms) * 1000;
  if (!Number.isFinite(deltaI) || !Number.isFinite(rippleMv)) return {valid:false,reason:"Ripple parameters are outside the supported numerical domain."};
  if (ioutMa / 1000 < deltaI / 2) return { valid: false, reason: "Operating point is outside the continuous-conduction ripple approximation." };
  return { valid: true, inductorRippleMa: deltaI * 1000,
    outputRippleMv: rippleMv };
}

export const ConverterCharacteristicsSchema = z.object({
  efficiencyCurve: z.array(z.object({ outputCurrentMa: finite.nonnegative().max(1e12), efficiency: finite.min(1e-6).max(1) }).strict()).min(2).max(128).optional(),
  thermal: ThermalModelSchema.optional(), ripple: BuckRippleModelSchema.optional(),
}).strict().superRefine((model, ctx) => {
  model.efficiencyCurve?.forEach((point, i, points) => {
    if (i && point.outputCurrentMa <= points[i - 1]!.outputCurrentMa) ctx.addIssue({ code: "custom", path: ["efficiencyCurve", i], message: "Efficiency current points must be strictly increasing." });
  });
});
export type ConverterCharacteristics = z.output<typeof ConverterCharacteristicsSchema>;
export function converterEfficiencyAtCurrent(characteristics: ConverterCharacteristics | undefined, currentMa: number, fallback: number): { efficiency: number; withinRange: boolean } {
  const points = characteristics?.efficiencyCurve;
  if (!points?.length) return { efficiency: fallback, withinRange: true };
  if (currentMa < points[0]!.outputCurrentMa) return { efficiency: points[0]!.efficiency, withinRange: false };
  if (currentMa > points.at(-1)!.outputCurrentMa) return { efficiency: points.at(-1)!.efficiency, withinRange: false };
  for (let i = 1; i < points.length; i++) if (currentMa <= points[i]!.outputCurrentMa) {
    const a = points[i - 1]!, b = points[i]!;
    return { efficiency: a.efficiency + (b.efficiency - a.efficiency) * (currentMa - a.outputCurrentMa) / (b.outputCurrentMa - a.outputCurrentMa), withinRange: true };
  }
  return { efficiency: points.at(-1)!.efficiency, withinRange: true };
}
export function converterInputCurrentMa(vin: number, vout: number, ioutMa: number, efficiency: number, iqMa: number, topology: "switching" | "linear" = "switching"): number {
  if (vin <= 0 || ![vin, vout, ioutMa, efficiency, iqMa].every(Number.isFinite)) return 0;
  if (efficiency <= 0 || efficiency > 1 || iqMa < 0) throw new Error("Invalid converter efficiency or quiescent current.");
  const current = topology === "linear" ? Math.max(0, ioutMa) + iqMa : Math.max(0, vout * ioutMa) / efficiency / vin + iqMa;
  if (!Number.isFinite(current)) throw new Error("Converter demand exceeds the supported numerical domain.");
  return current;
}

export const BatteryModelSchema = z.object({
  capacityMah: positive.max(1e12), initialSoc: finite.min(0).max(1).default(1),
  ocvCurve: z.array(z.object({ soc: finite.min(0).max(1), voltageV: positive.max(1e6) }).strict()).min(2).max(128),
  internalResistanceOhms: finite.min(0.001).max(1e6), minSoc: finite.min(0).max(1).default(0),
  maxDischargeMa: positive.max(1e12).optional(), maxChargeMa: positive.max(1e12).optional(),
  chargeEfficiency: positive.max(1).default(1), dischargeEfficiency: positive.max(1).default(1),
}).strict().superRefine((m, ctx) => {
  if (m.ocvCurve[0]?.soc !== 0 || m.ocvCurve.at(-1)?.soc !== 1) ctx.addIssue({ code: "custom", path: ["ocvCurve"], message: "OCV curve must cover SOC 0 through 1." });
  m.ocvCurve.forEach((p, i, points) => { if (i && (p.soc <= points[i - 1]!.soc || p.voltageV < points[i - 1]!.voltageV)) ctx.addIssue({ code: "custom", path: ["ocvCurve", i], message: "SOC must increase strictly and OCV must not decrease." }); });
});
export type BatteryModel = z.output<typeof BatteryModelSchema>;
export function batteryOpenCircuitVoltage(model: BatteryModel, soc: number): number {
  if (!Number.isFinite(soc) || soc < 0 || soc > 1) throw new Error("Battery SOC must be between 0 and 1.");
  const points = model.ocvCurve;
  for (let i = 1; i < points.length; i++) if (soc <= points[i]!.soc) {
    const a = points[i - 1]!, b = points[i]!;
    return a.voltageV + (b.voltageV - a.voltageV) * (soc - a.soc) / (b.soc - a.soc);
  }
  return points.at(-1)!.voltageV;
}
/** Positive current discharges; negative current charges only when a charge limit is declared. */
export function advanceBatterySoc(model: BatteryModel, soc: number, currentMa: number, seconds: number): { soc: number; issues: string[] } {
  if (![soc, currentMa, seconds].every(Number.isFinite) || soc < 0 || soc > 1 || seconds < 0) throw new Error("Invalid battery time-step state.");
  const issues: string[] = [];
  if (currentMa < 0 && model.maxChargeMa === undefined) return { soc, issues: ["Charging current is present but no charging-current model/limit was declared."] };
  if (model.maxDischargeMa !== undefined && currentMa > model.maxDischargeMa) issues.push("Battery discharge current exceeds the configured limit.");
  if (model.maxChargeMa !== undefined && -currentMa > model.maxChargeMa) issues.push("Battery charging current exceeds the configured limit.");
  const effectiveCurrent = currentMa >= 0 ? currentMa / model.dischargeEfficiency : currentMa * model.chargeEfficiency;
  const next = soc - effectiveCurrent * seconds / (model.capacityMah * 3600);
  if (next < model.minSoc) issues.push("Battery reached its configured SOC cutoff; behavior below cutoff is unsupported.");
  if (next > 1) issues.push("Battery reached full SOC; this model does not implement a charge controller or charge termination.");
  return { soc: Math.max(currentMa >= 0 ? Math.min(soc, model.minSoc) : 0, Math.min(1, next)), issues };
}
