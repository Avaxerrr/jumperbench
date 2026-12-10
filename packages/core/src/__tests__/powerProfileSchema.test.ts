import { describe, expect, it } from "vitest";
import { moduleExample } from "../parts/examples/module.example.js";
import { boardToLibrarySpec, getPowerProfileLoads, normalizeWiringSpec, PowerProfileSchema,
  registerComponent, registerBoardDatabaseEntry, resolvePowerProfile, SavedLibraryItemSchema,
  updateBoardInSpec, validatePowerProfileForPins, WiringSpecSchema, getPartCapabilities, getPartBonds,
  getPartPowerSources, getPartCableReturn, resolvePartPowerSource, updatePinInSpec, reorderPinInSpec,
  removePinFromSpec, addBoardToSpec, updateBenchMeta, removeWiresFromSpec, type PowerProfileInput } from "../index.js";

const profile: PowerProfileInput = {
  version: 1, kind: "load", selectedMode: "idle", evidence: { basis: "configured", conditions: "5V input, room temperature" },
  modes: [{ id: "idle", loads: [{ id: "logic", pinId: "VCC", returnPinId: "GND", nominalVoltageV: 5, minVoltageV: 4.5, maxVoltageV: 5.5,
    model: { type: "constant-current", typicalMa: 20, peakMa: 40 } }] },
    { id: "active", loads: [{ id: "logic", pinId: "VCC", returnPinId: "GND", nominalVoltageV: 5, minVoltageV: 4.5, maxVoltageV: 5.5,
      model: { type: "constant-power", typicalMw: 500, peakMw: 700 } }] }],
};
const spec = () => ({ title: "Profile contract", boards: [{ id: "board", name: "Custom board", kind: "module", pins: { left: ["VCC", "GND"] }, powerProfile: structuredClone(profile) }], wires: [] });
const normalize = (raw: unknown) => normalizeWiringSpec(raw).boards[0]!;

describe("serializable electrical power profile contract", () => {
  it("round-trips modes, provenance and selected model through spec and library serialization", () => {
    const parsed = WiringSpecSchema.parse(spec());
    const board = normalize(parsed);
    expect(resolvePowerProfile(board)).toEqual(profile);
    expect(getPowerProfileLoads(board)[0]?.model).toEqual({ type: "constant-current", typicalMa: 20, peakMa: 40 });
    const library = SavedLibraryItemSchema.parse({ id: "library", label: "Saved", savedAt: "2026-12-10", spec: boardToLibrarySpec(board) });
    expect(library.spec.powerProfile).toEqual(profile);
    const saved = JSON.parse(JSON.stringify(library.spec));
    expect(normalize({ title: "Restored", boards: [{ ...saved, id: "clone" }] }).powerProfile).toEqual(profile);
  });

  it("selects operating mode and deep-copies profile edits without changing the source", () => {
    const original = spec();
    const changed = updateBoardInSpec(original, "board", { powerProfile: { ...profile, selectedMode: "active" } });
    expect(getPowerProfileLoads(normalize(changed))[0]?.model.type).toBe("constant-power");
    expect((original.boards[0]!.powerProfile as { selectedMode: string }).selectedMode).toBe("idle");
  });

  it("does not invent profiles for old pinout-only boards", () => {
    const board = normalize({ title: "Legacy", boards: [{ id: "old", pins: { left: ["VCC", "GND"] } }] });
    expect(resolvePowerProfile(board)).toBeNull();
    expect(getPowerProfileLoads(board)).toEqual([]);
    expect(boardToLibrarySpec(board).powerProfile).toBeUndefined();
  });

  it("supports family and stock profiles, explicit suppression and restoration", () => {
    registerComponent({ kind: "profile-contract-family", label: "Profile family", defaultPins: { left: ["VCC", "GND"] }, power: { profile } });
    const raw = { title: "Inherited", boards: [{ id: "inherited", kind: "profile-contract-family" }] };
    expect(normalize(raw).powerProfile).toEqual(profile);
    const cleared = updateBoardInSpec(raw, "inherited", { powerProfile: null });
    expect(normalize(cleared).powerProfile).toBeNull();
    expect(boardToLibrarySpec(normalize(cleared)).powerProfile).toBeNull();
    const restored = updateBoardInSpec(cleared, "inherited", { powerProfile: undefined });
    expect(restored.boards[0]?.powerProfile).toBeUndefined();
    expect(normalize(restored).powerProfile).toEqual(profile);
    registerBoardDatabaseEntry({ ...moduleExample.boards![0]!, id: "profile-contract/stock", manufacturer: "Contract", model: "Profiled", spec: { kind: "module", name: "Stock", pins: { left: ["VCC", "GND"] }, powerProfile: profile } });
    expect(normalize({ title: "Stock", boards: [{ id: "stock", template: "profile-contract/stock" }] }).powerProfile).toEqual(profile);
  });

  it("rejects unknown versions, misspelled fields, invalid evidence and invalid selected modes", () => {
    for (const value of [{ ...profile, version: 2 }, { ...profile, typo: true }, { ...profile, evidence: { basis: "measured" } },
      { ...profile, evidence: { basis: "documented", source: " " } }, { ...profile, selectedMode: "missing" }]) expect(PowerProfileSchema.safeParse(value).success).toBe(false);
  });

  it("rejects duplicate modes/load IDs and self-return loops, while allowing parallel loads", () => {
    const p = structuredClone(profile); if (p.kind !== "load") throw Error("fixture");
    expect(PowerProfileSchema.safeParse({ ...p, modes: [p.modes[0], p.modes[0]] }).success).toBe(false);
    const mode = p.modes[0]!;
    expect(PowerProfileSchema.safeParse({ ...p, modes: [{ ...mode, loads: [mode.loads[0], { ...mode.loads[0], id: "second" }] }] }).success).toBe(true);
    expect(PowerProfileSchema.safeParse({ ...p, modes: [{ ...mode, loads: [mode.loads[0], mode.loads[0]] }] }).success).toBe(false);
    expect(PowerProfileSchema.safeParse({ ...p, modes: [{ ...mode, loads: [{ ...mode.loads[0], returnPinId: "VCC" }] }] }).success).toBe(false);
  });

  it("requires every mode to declare the same physical loads rather than omitting off rails", () => {
    const p = structuredClone(profile); if (p.kind !== "load") throw Error("fixture");
    const other = structuredClone(p.modes[0]!.loads[0]!); other.id = "secondary"; other.pinId = "AUX";
    const missing = { ...p, modes: [p.modes[0], { id: "other", loads: [other] }] };
    expect(PowerProfileSchema.safeParse(missing).success).toBe(false);
    const zero = structuredClone(p.modes[0]!); zero.id = "off"; zero.loads[0]!.model = { type: "constant-current", typicalMa: 0, peakMa: 0 };
    expect(PowerProfileSchema.safeParse({ ...p, modes: [p.modes[0], zero] }).success).toBe(true);
    zero.loads[0]!.returnPinId = "OTHER_RETURN";
    expect(PowerProfileSchema.safeParse({ ...p, modes: [p.modes[0], zero] }).success).toBe(false);
  });

  it("rejects invalid shared source impedance before a source-property edit can be committed", () => {
    for (const kind of ["psu", "battery"]) {
      const raw = { title: "Source impedance", boards: [{ id: "source", kind, props: { internalResistanceOhms: 0.5 } }] };
      for (const value of [-1, 0, .0001, 1e7, "", " ", "bad", "Infinity", true, false]) {
        const next = updateBoardInSpec(raw, "source", { props: { internalResistanceOhms: value } });
        expect(() => normalizeWiringSpec(next), `${kind}: ${String(value)}`).toThrow(/internalResistanceOhms/);
        expect(raw.boards[0]!.props.internalResistanceOhms).toBe(.5);
      }
      for (const value of [.001, 1e6, " 0.25 "]) expect(normalizeWiringSpec(updateBoardInSpec(raw, "source", { props: { internalResistanceOhms: value } })).boards[0]?.props?.internalResistanceOhms).toBe(value);
    }
  });

  it("preserves canonical profile ports through display renames, pin moves, cut and clone operations", () => {
    const raw = spec();
    const renamed = updatePinInSpec(raw, "board", "VCC", { label: "Battery input", side: "right" });
    const moved = reorderPinInSpec(renamed, "board", "GND", "bottom");
    expect(normalize(moved).powerProfile).toEqual(profile);
    expect(normalize(moved).pins.find(p => p.id === "VCC")?.label).toBe("Battery input");
    expect(() => normalizeWiringSpec(removePinFromSpec(moved, "board", "VCC"))).toThrow(/missing terminal VCC/);
    expect(normalize(moved).powerProfile).toEqual(profile);
    const copied = addBoardToSpec(updateBenchMeta(moved, { title: "Copy" }), { ...boardToLibrarySpec(normalize(moved)), id: "copy" });
    const afterCut = removeWiresFromSpec(copied.spec, []);
    expect(normalizeWiringSpec(afterCut).boards.map(b => b.powerProfile)).toEqual([profile, profile]);
    afterCut.boards[1]!.powerProfile = { version: 1, kind: "reference", reason: "Independent clone" };
    expect(raw.boards[0]!.powerProfile).toEqual(profile);
  });

  it("rejects missing and unused terminal references across every operating mode", () => {
    expect(validatePowerProfileForPins(profile, ["VCC"])).toContain("Mode idle return logic references missing terminal GND.");
    expect(validatePowerProfileForPins(profile, [{ id: "VCC", unused: true }, { id: "GND", unused: false }])[0]).toContain("unused terminal VCC");
    expect(() => normalize({ title: "Wrong", boards: [{ id: "wrong", powerProfile: profile, pins: { left: ["VIN", "GND"] } }] })).toThrow(/missing terminal VCC/);
  });

  it("rejects negative, nonfinite, inconsistent and zero-resistance models", () => {
    const p = structuredClone(profile); if (p.kind !== "load") throw Error("fixture");
    const mode = p.modes[0]!, load = mode.loads[0]!;
    const withLoad = (patch: object) => ({ ...p, modes: [{ ...mode, loads: [{ ...load, ...patch }] }] });
    for (const model of [{ type: "constant-current", typicalMa: -1, peakMa: 2 }, { type: "constant-current", typicalMa: 20, peakMa: 10 },
      { type: "constant-current", typicalMa: Infinity, peakMa: Infinity }, { type: "resistance", resistanceOhms: 0 }, { type: "resistance", resistanceOhms: 1e-5 },
      { type: "constant-power", typicalMw: NaN, peakMw: 10 }, { type: "constant-power", typicalMw: 10, peakMw: 5 }]) expect(PowerProfileSchema.safeParse(withLoad({ model })).success).toBe(false);
    expect(PowerProfileSchema.safeParse(withLoad({ minVoltageV: 6, maxVoltageV: 5 })).success).toBe(false);
    expect(PowerProfileSchema.safeParse(withLoad({ nominalVoltageV: 9 })).success).toBe(false);
  });

  it("validates converter input/output ranges and preserves isolated returns", () => {
    const converter: PowerProfileInput = { version: 1, kind: "converter", input: { pinId: "VIN", returnPinId: "GIN", minVoltageV: 9, maxVoltageV: 16 },
      output: { pinId: "VOUT", returnPinId: "GOUT", voltageV: 5, maxCurrentMa: 1000 }, efficiency: 0.9, quiescentMa: 2 };
    expect(validatePowerProfileForPins(converter, ["VIN", "GIN", "VOUT", "GOUT"])).toEqual([]);
    const parsed = PowerProfileSchema.parse(converter); expect(parsed.kind === "converter" && parsed.output.returnPinId).toBe("GOUT");
    for (const patch of [{ efficiency: 0 }, { efficiency: 1.1 }, { quiescentMa: -1 }, { outputResistanceOhms: 0.0001 }, { output: { ...converter.output, maxCurrentMa: 0 } }, { output: { ...converter.output, pinId: "VIN" } },
      { input: { ...converter.input, maxVoltageV: 1 } }]) expect(PowerProfileSchema.safeParse({ ...converter, ...patch }).success).toBe(false);
  });

  it("applies a converter profile to an unregistered custom kind with source and return metadata", () => {
    const powerProfile: PowerProfileInput = { version: 1, kind: "converter", label: "Measured converter fixture",
      evidence: { basis: "measured", source: "Bench report fixture-v1", conditions: "12V input, 5V/100mA output at25C" },
      input: { pinId: "P", returnPinId: "R", minVoltageV: 9, maxVoltageV: 16 },
      output: { pinId: "O", returnPinId: "S", voltageV: 5, maxCurrentMa: 1000 }, efficiency: .9 };
    const board = normalize({ title: "Unregistered converter", boards: [{ id: "converter", kind: "schema-contract-unregistered-converter",
      pins: { left: ["P", "R"], right: ["O", "S"] }, powerProfile }] });
    expect(board.powerProfile?.evidence).toEqual(powerProfile.evidence);
    expect(getPartPowerSources(board)).toEqual([expect.objectContaining({ pinId: "O", voltageV: 5, maxCurrentMa: 1000 })]);
    expect(resolvePartPowerSource(board, "O")?.voltageV).toBe(5);
    expect(resolvePartPowerSource(board, "P")).toBeNull();
    expect(getPartCableReturn(board, "O")?.id).toBe("S");
    expect(getPartCableReturn(board, "P")?.id).toBe("R");
    expect(getPartBonds(board)).toEqual([]);
    expect(getPartCapabilities(board).controls).toEqual({});
    expect(getPartCapabilities(board).simulation).not.toBe("unsupported");
  });

  it("uses aggregate family profiles without inheriting legacy GPIO or USB controls", () => {
    registerComponent({ kind: "profile-contract-opaque-controller", label: "Opaque controller", controller: true,
      controls: { gpio: true, usbPower: true }, defaultPins: { left: ["VCC", "GND"], right: ["GPIO4"] }, power: { profile, usb: true } });
    const board = normalize({ title: "Opaque", boards: [{ id: "opaque", kind: "profile-contract-opaque-controller" }] });
    expect(board.powerProfile).toEqual(profile);
    expect(getPartCapabilities(board).controls).toEqual({});
    expect(getPartPowerSources(board)).toEqual([]);
  });
});
