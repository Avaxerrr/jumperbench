import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { DEFAULT_SIMULATION_INPUT, runPowerTimeline, type WiringSpecInput } from "../index.js";

const spec: WiringSpecInput = JSON.parse(readFileSync(new URL("../../../../examples/behavior-controller-bench.json", import.meta.url), "utf8"));
it("runs the published ADC controller against actual divider voltages and conserves coarse/fine event energy", () => {
  const input = { ...DEFAULT_SIMULATION_INPUT, powered: true, requireExplicitPowerSource: true, potPosition: { threshold: .25 } };
  const before = JSON.stringify({ spec, input });
  const events = [{ timeSeconds: .1, potPosition: { threshold: .75 } }, { timeSeconds: .2, potPosition: { threshold: .25 } }];
  const coarse = runPowerTimeline(spec, input, { durationSeconds: .3, stepSeconds: .3, events });
  const fine = runPowerTimeline(spec, input, { durationSeconds: .3, stepSeconds: .01, events });
  expect(coarse.complete, coarse.issues.join("; ")).toBe(true); expect(fine.complete, fine.issues.join("; ")).toBe(true);
  const at = (time: number) => coarse.samples.find(sample => Math.abs(sample.timeSeconds-time)<1e-9)!;
  expect(at(0).programStates!.control!.registers.level).toBeCloseTo(.825, 2);
  expect(at(.1).programStates!.control!.registers.level).toBeCloseTo(2.475, 2);
  expect(at(.2).programStates!.control!.registers.level).toBeCloseTo(.825, 2);
  expect(at(.1).inputPowerMw).toBeGreaterThan(at(0).inputPowerMw*5);
  expect(coarse.energyWh/fine.energyWh).toBeCloseTo(1, 4);
  expect(JSON.stringify({ spec, input })).toBe(before);
});
it("rejects unknown knobs and out-of-range stimuli before starting a scenario", () => {
  expect(() => runPowerTimeline(spec, DEFAULT_SIMULATION_INPUT, { durationSeconds: 1, stepSeconds: 1, events: [{ timeSeconds: 0, potPosition: { missing: .5 } }] })).toThrow(/Unknown potentiometer/);
  expect(() => runPowerTimeline(spec, DEFAULT_SIMULATION_INPUT, { durationSeconds: 1, stepSeconds: 1, events: [{ timeSeconds: 0, potPosition: { threshold: 1.1 } }] })).toThrow();
});
