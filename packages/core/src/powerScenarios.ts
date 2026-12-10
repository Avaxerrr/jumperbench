import { z } from "zod";
import { boardToLibrarySpec, normalizeWiringSpec, type WiringSpecInput } from "./schema.js";
import { simulateDiagram, type SimulationInputState, type SimulationResult } from "./simulate.js";
import { advanceBatterySoc, thermalTemperatureC, type ThermalModel } from "./powerPhysics.js";
import { getUnmodeledPoweredLoads } from "./powerCoverage.js";
import { hasPartControl, isPartGpioPin } from "./parts/registry.js";

const finite = z.number().finite();
const seconds = finite.nonnegative().max(31 * 86400);
export const PowerTimelineOptionsSchema = z.object({
  durationSeconds: seconds, stepSeconds: finite.positive().max(86400),
  events: z.array(z.object({ timeSeconds: seconds,
    selectedModes: z.record(z.string(), z.string().min(1)).optional(),
    switchClosed: z.record(z.string(), z.boolean()).optional(),
    gpioDrive: z.record(z.string(), z.enum(["high", "low"])).optional(), powered: z.boolean().optional(),
  }).strict()).max(256).default([]),
}).strict().superRefine((options, ctx) => {
  if (options.durationSeconds / options.stepSeconds > 1999) ctx.addIssue({ code: "custom", message: "Timeline is limited to 2000 samples; increase the time step." });
  options.events.forEach((event, index) => { if (event.timeSeconds > options.durationSeconds) ctx.addIssue({ code: "custom", path: ["events", index], message: "Event must fall within the timeline." }); });
});
export type PowerTimelineOptions = z.input<typeof PowerTimelineOptionsSchema>;
export interface PowerTimelineSample { timeSeconds: number; inputPowerMw: number; batterySoc: Record<string, number>; temperaturesC: Record<string, number>; valid: boolean; issues: string[] }
export interface PowerTimelineResult { samples: PowerTimelineSample[]; energyWh: number; complete: boolean; issues: string[] }

/** Event-driven sequence of DC operating points with coulomb counting and one-RC
 * heat flow. It does not solve switching waveforms or transient circuit stability. */
function* powerTimelineSteps(spec: WiringSpecInput, initialInput: SimulationInputState, rawOptions: PowerTimelineOptions): Generator<PowerTimelineSample, PowerTimelineResult> {
  const options = PowerTimelineOptionsSchema.parse(rawOptions);
  const original = normalizeWiringSpec(spec);
  let working: WiringSpecInput = { ...structuredClone(spec), boards: original.boards.map(board => ({ ...boardToLibrarySpec(board), id: board.id })) };
  const events = options.events.map((event, index) => ({ ...event, index })).sort((a, b) => a.timeSeconds - b.timeSeconds || a.index - b.index);
  for (const event of events) for (const [id, mode] of Object.entries(event.selectedModes ?? {})) {
    const profile = original.boardMap.get(id)?.powerProfile;
    if (!profile || (profile.kind !== "load" && profile.kind !== "system") || !profile.modes.some(m => m.id === mode)) throw new Error(`Unknown operating mode ${id}.${mode}.`);
  }
  for (const event of events) {
    for (const id of Object.keys(event.switchClosed ?? {})) {
      const board = original.boardMap.get(id); if (!board || !hasPartControl(board, "switch")) throw new Error(`Unknown switch control ${id}.`);
    }
    for (const ref of Object.keys(event.gpioDrive ?? {})) {
      const pin = original.pinMap.get(ref), board = pin && original.boardMap.get(pin.boardId);
      if (!pin || !board || !isPartGpioPin(board, pin)) throw new Error(`Unknown or unsupported GPIO output ${ref}.`);
    }
  }
  const times = new Set<number>([0, options.durationSeconds, ...events.map(e => e.timeSeconds)]);
  const startupBoundaries = new Map<number, Array<{powerOn:number;elapsedMs:number}>>();
  for (let n = 1; n * options.stepSeconds < options.durationSeconds; n++) times.add(n * options.stepSeconds);
  const powerOns = [0, ...events.filter(e => e.powered === true).map(e => e.timeSeconds)];
  for (const board of original.boards) {
    const profile = board.powerProfile;
    if (profile?.kind === "load" || profile?.kind === "system") for (const mode of profile.modes) for (const load of mode.loads) if (load.startup) {
      for (const powerOn of powerOns) { const end = powerOn + load.startup.durationMs / 1000; if (end <= options.durationSeconds) {
        times.add(end); startupBoundaries.set(end,[...(startupBoundaries.get(end)??[]),{powerOn,elapsedMs:load.startup.durationMs}]);
      } }
    }
  }
  const ordered = [...times].sort((a, b) => a - b);
  if (ordered.length > 2000) throw new Error("Timeline including event/startup boundaries exceeds 2000 samples.");
  let input = structuredClone(initialInput);
  const batterySoc: Record<string, number> = { ...initialInput.batterySoc };
  const temperaturesC: Record<string, number> = { ...initialInput.temperaturesC };
  const thermalModels = new Map<string, { boardId: string; stageId?: string; model: ThermalModel }>();
  for (const board of original.boards) {
    const p = board.powerProfile;
    if (p?.kind === "battery") batterySoc[board.id] ??= p.model.initialSoc;
    if (p?.kind === "converter" && p.characteristics?.thermal) thermalModels.set(board.id, { boardId: board.id, model: p.characteristics.thermal });
    if (p?.kind === "system") for (const stage of p.converters) if (stage.characteristics?.thermal) thermalModels.set(`${board.id}:${stage.id}`, { boardId: board.id, stageId: stage.id, model: stage.characteristics.thermal });
  }
  for (const [key, entry] of thermalModels) if (entry.model.heatCapacityJPerC !== undefined) temperaturesC[key] ??= entry.model.ambientC;
  const issues = new Set<string>(), samples: PowerTimelineSample[] = [];
  let previous: SimulationResult | undefined, previousTime = 0, eventIndex = 0, powerOnTime = 0, energyWh = 0;
  for (let timeIndex = 0; timeIndex < ordered.length; timeIndex++) {
    let time = ordered[timeIndex]!;
    // Stop at a configured discharge boundary instead of consuming a whole coarse
    // interval after the pack would already have disconnected.
    if (previous) {
      let untilCutoff = time - previousTime;
      for (const board of original.boards) if (board.powerProfile?.kind === "battery") {
        const model = board.powerProfile.model;
        const current = previous.sourcePower?.filter(source => source.boardId === board.id).reduce((sum, source) => sum + source.currentMa, 0) ?? 0;
        if (current > 0 && batterySoc[board.id]! > model.minSoc) {
          const seconds = (batterySoc[board.id]! - model.minSoc) * model.capacityMah * 3600 * model.dischargeEfficiency / current;
          if (seconds > 1e-8) untilCutoff = Math.min(untilCutoff, seconds);
        }
      }
      if (untilCutoff < time - previousTime - 1e-8) {
        if (ordered.length >= 2000) throw new Error("Adaptive battery cutoff exceeds the 2000-sample limit.");
        time = previousTime + untilCutoff; ordered.splice(timeIndex, 0, time);
      }
    }
    const dt = time - previousTime;
    if (previous && dt > 0) {
      energyWh += Math.max(0, previous.totalInputPowerMw ?? 0) / 1000 * dt / 3600;
      for (const board of original.boards) if (board.powerProfile?.kind === "battery") {
        const current = previous.sourcePower?.filter(source => source.boardId === board.id).reduce((sum, source) => sum + source.currentMa, 0) ?? 0;
        const next = advanceBatterySoc(board.powerProfile.model, batterySoc[board.id]!, current, dt);
        batterySoc[board.id] = next.soc; for (const issue of next.issues) issues.add(`${board.name}: ${issue}`);
      }
      for (const [key, entry] of thermalModels) if (entry.model.heatCapacityJPerC !== undefined) {
        const state = previous.boardStates[entry.boardId];
        const loss = entry.stageId ? state?.powerStages?.[entry.stageId]?.powerLossMw : state?.powerLossMw;
        temperaturesC[key] = thermalTemperatureC(entry.model, loss ?? 0, temperaturesC[key], dt);
      }
    }
    while (events[eventIndex]?.timeSeconds === time) {
      const event = events[eventIndex++]!;
      if (event.powered !== undefined) { if (event.powered && !input.powered) powerOnTime = time; input.powered = event.powered; }
      input.switchClosed = { ...input.switchClosed, ...event.switchClosed }; input.gpioDrive = { ...input.gpioDrive, ...event.gpioDrive };
      if (event.selectedModes) working = { ...working, boards: working.boards.map(board => {
        const mode = event.selectedModes?.[board.id], p = board.powerProfile;
        return mode && p && (p.kind === "load" || p.kind === "system") ? { ...board, powerProfile: { ...p, selectedMode: mode } } : board;
      }) };
    }
    const diagram = normalizeWiringSpec(working);
    const elapsedMs = startupBoundaries.get(time)?.find(boundary=>boundary.powerOn===powerOnTime)?.elapsedMs ?? (time - powerOnTime) * 1000;
    const pointInput = { ...input, timeMs: elapsedMs, batterySoc: { ...batterySoc }, temperaturesC: { ...temperaturesC } };
    const point = simulateDiagram(diagram, pointInput);
    const coverageIssues = getUnmodeledPoweredLoads(diagram, pointInput).map(item=>item.reason);
    const pointIssues = [...point.alerts.map(alert => alert.message), ...coverageIssues];
    for (const issue of pointIssues) issues.add(issue);
    const valid = !coverageIssues.length && point.converged !== false && point.powerValidity?.valid !== false && point.profileValidity?.valid !== false && !point.shortCircuit;
    samples.push({ timeSeconds: time, inputPowerMw: point.totalInputPowerMw ?? 0, batterySoc: { ...batterySoc }, temperaturesC: { ...temperaturesC }, valid, issues: pointIssues });
    previous = point; previousTime = time;
    yield samples.at(-1)!;
  }
  return { samples, energyWh, complete: samples.every(sample => sample.valid) && !issues.size, issues: [...issues] };
}

export function runPowerTimeline(spec: WiringSpecInput, input: SimulationInputState, options: PowerTimelineOptions): PowerTimelineResult {
  const steps = powerTimelineSteps(spec, input, options);
  let next = steps.next(); while (!next.done) next = steps.next(); return next.value;
}
/** Same numerical path, yielding after each operating point so the UI can cancel. */
export async function runPowerTimelineAsync(spec: WiringSpecInput, input: SimulationInputState, options: PowerTimelineOptions,
  control: { signal?: { readonly aborted: boolean }; onProgress?: (completed: number, sample: PowerTimelineSample) => void } = {}): Promise<PowerTimelineResult> {
  const steps = powerTimelineSteps(spec, input, options); let completed = 0;
  while (true) {
    if (control.signal?.aborted) { const error = new Error("Power timeline cancelled."); error.name = "AbortError"; throw error; }
    const next = steps.next(); if (next.done) return next.value;
    control.onProgress?.(++completed, next.value);
    await new Promise<void>(resolve => setTimeout(resolve, 0));
  }
}

export const PowerMeasurementSchema = z.object({
  sourcePinRef: z.string().trim().min(1).max(512), voltageV: finite.min(-1e6).max(1e6), currentMa: finite.min(-1e12).max(1e12), powerMw: finite.min(-1e18).max(1e18).optional(),
  basis: z.enum(["measured", "synthetic"]), conditions: z.string().trim().min(1).max(4096), equipment: z.string().trim().min(1).max(1024),
  measuredAt: z.string().datetime().optional(),
}).strict();
export const PowerMeasurementsSchema = z.array(PowerMeasurementSchema).min(1).max(10000);
export type PowerMeasurement = z.input<typeof PowerMeasurementSchema>;
export const PowerMeasurementTolerancesSchema = z.object({
  voltagePct: finite.nonnegative().max(100).default(5), currentPct: finite.nonnegative().max(100).default(10), powerPct: finite.nonnegative().max(100).default(10),
  voltageAbsV: finite.nonnegative().default(.02), currentAbsMa: finite.nonnegative().default(.1), powerAbsMw: finite.nonnegative().default(.1),
}).strict();
export interface PowerMeasurementComparison { sourcePinRef: string; predicted: {voltageV:number;currentMa:number;powerMw:number}|null;
  measured:{voltageV:number;currentMa:number;powerMw:number}; passed:boolean; errors:{voltageV:number;currentMa:number;powerMw:number}; reasons:string[] }
export interface PowerMeasurementComparisonResult { comparisons:PowerMeasurementComparison[]; passed:boolean; simulationValid:boolean; notes:string[] }
/** User-supplied measurements and synthetic references remain explicitly distinct. */
export function comparePowerMeasurements(spec: WiringSpecInput, input: SimulationInputState, rawMeasurements: PowerMeasurement[], rawTolerances: z.input<typeof PowerMeasurementTolerancesSchema> = {}): PowerMeasurementComparisonResult {
  const measurements = PowerMeasurementsSchema.parse(rawMeasurements), tolerance = PowerMeasurementTolerancesSchema.parse(rawTolerances);
  const diagram = normalizeWiringSpec(spec), coverageIssues = getUnmodeledPoweredLoads(diagram, input).map(item=>item.reason);
  const point = simulateDiagram(diagram, input);
  const simulationValid = !coverageIssues.length && point.powered && point.converged !== false && point.powerValidity?.valid !== false && point.profileValidity?.valid !== false && !point.shortCircuit;
  const comparisons = measurements.map((row): PowerMeasurementComparison => {
    const matches = point.sourcePower?.filter(source => source.pinRef === row.sourcePinRef) ?? [];
    const source = matches.length === 1 ? matches[0]! : undefined;
    const measured = {voltageV:row.voltageV,currentMa:row.currentMa,powerMw:row.powerMw ?? row.voltageV * row.currentMa};
    const predicted = source ? {voltageV:source.voltageV,currentMa:source.currentMa,powerMw:source.powerMw} : null;
    const errors = {voltageV:predicted ? predicted.voltageV-measured.voltageV:0,currentMa:predicted ? predicted.currentMa-measured.currentMa:0,powerMw:predicted ? predicted.powerMw-measured.powerMw:0};
    const reasons:string[]=[];
    if (!simulationValid) reasons.push("The operating point is invalid, incomplete or powered off.");
    if (!source) reasons.push("Measurement must identify exactly one modeled primary source terminal.");
    if (predicted) for (const [key,pct,absolute] of [["voltageV",tolerance.voltagePct,tolerance.voltageAbsV],["currentMa",tolerance.currentPct,tolerance.currentAbsMa],["powerMw",tolerance.powerPct,tolerance.powerAbsMw]] as const)
      if (!Number.isFinite(errors[key]) || Math.abs(errors[key]) > Math.max(absolute, Math.abs(measured[key])*(pct/100))) reasons.push(`${key} exceeds the configured comparison tolerance.`);
    return {sourcePinRef:row.sourcePinRef,predicted,measured,passed:!reasons.length,errors,reasons};
  });
  const notes = ["Comparison tolerances are user-configured acceptance criteria, not a certification.","A single operating point does not validate an entire voltage, load or temperature range."];
  notes.push(...coverageIssues);
  if (measurements.some(row=>row.basis==="synthetic")) notes.push("Contains synthetic reference data; these rows do not establish measured hardware accuracy.");
  return {comparisons,passed:comparisons.every(row=>row.passed),simulationValid,notes};
}
