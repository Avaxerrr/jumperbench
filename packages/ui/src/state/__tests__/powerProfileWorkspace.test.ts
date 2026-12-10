// @vitest-environment happy-dom
import { afterEach, expect, it } from "vitest";
import { updateBoardInSpec, type PowerProfileInput } from "@jumperbench/core";
import { captureBenchHistory, createBlankBenchTab, duplicateBenchTab, loadPersistedWorkspace, savePersistedWorkspace } from "../benchTabs.js";

afterEach(() => localStorage.clear());
it("retains nested profile data through tab duplication, history and workspace reload", () => {
  const source = createBlankBenchTab([]);
  const powerProfile: PowerProfileInput = { version: 1, kind: "load", selectedMode: "idle", evidence: { basis: "configured", source: "Workspace fixture" },
    modes: [{ id: "idle", loads: [{ id: "logic", pinId: "VCC", returnPinId: "GND", nominalVoltageV: 5, minVoltageV: 4, maxVoltageV: 6,
      model: { type: "constant-current", typicalMa: 20, peakMa: 30 } }] }] };
  source.spec.boards.push({ id: "board", kind: "module", pins: { left: ["VCC", "GND"] }, powerProfile });
  const history = captureBenchHistory(source);
  const copy = duplicateBenchTab(source, [source.spec.title]);
  expect(copy.spec.boards[0]!.powerProfile).toEqual(powerProfile);
  const clonedProfile = copy.spec.boards[0]!.powerProfile!;
  if (clonedProfile.kind !== "load") throw Error("fixture");
  clonedProfile.modes[0]!.loads[0]!.model = { type: "constant-current", typicalMa: 100, peakMa: 200 };
  expect(source.spec.boards[0]!.powerProfile).toEqual(powerProfile);
  source.spec = updateBoardInSpec(source.spec, "board", { powerProfile: { version: 1, kind: "reference", reason: "Changed" } });
  expect(history.spec.boards[0]!.powerProfile).toEqual(powerProfile);
  source.spec = history.spec;
  savePersistedWorkspace(source.id, [source, copy]);
  const restored = loadPersistedWorkspace()!;
  expect(restored.tabs[0]!.spec.boards[0]!.powerProfile).toEqual(powerProfile);
  expect(restored.tabs[1]!.spec.boards[0]!.powerProfile).toEqual(clonedProfile);
});
