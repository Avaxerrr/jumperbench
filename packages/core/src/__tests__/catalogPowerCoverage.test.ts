import { describe, expect, it } from "vitest";
import { boardToLibrarySpec, DEFAULT_SIMULATION_INPUT, getAllComponentTemplates, getPartPowerSupport, normalizeWiringSpec, searchComponentTemplates, simulateDiagram } from "../index.js";

describe("catalog power support is explicit without inventing hardware data", () => {
  it("classifies every entry and preserves its pins, profile and evidence through library serialization", () => {
    const catalog = getAllComponentTemplates();
    expect(catalog.length).toBeGreaterThanOrEqual(187);
    for (const entry of catalog) {
      const d = normalizeWiringSpec({ title: "Power coverage audit", boards: [{ ...entry.spec, id: "part" }] });
      const board = d.boards[0]!, support = getPartPowerSupport(board);
      expect(getPartPowerSupport(entry.spec), entry.templateId).toMatchObject({ status: support.status, complete: support.complete, label: support.label });
      expect(["modeled", "estimated", "reference", "unknown"], entry.templateId).toContain(support.status);
      expect(support.label.length, entry.templateId).toBeGreaterThan(0);
      expect(support.detail.length, entry.templateId).toBeGreaterThan(20);
      expect(typeof support.complete, entry.templateId).toBe("boolean");
      expect(support.sources.every(source => typeof source === "string" && source.length > 0), entry.templateId).toBe(true);
      if (board.powerProfile?.evidence?.basis === "measured") expect(board.powerProfile.evidence.source?.trim().length, entry.templateId).toBeGreaterThan(0);
      const restored = normalizeWiringSpec({ title: "Restored", boards: [{ id: "restored", ...boardToLibrarySpec(board) }] }).boards[0]!;
      expect(restored.pins.map(p => [p.id, p.role, p.side, p.row]), entry.templateId).toEqual(board.pins.map(p => [p.id, p.role, p.side, p.row]));
      expect(restored.powerProfile, entry.templateId).toEqual(board.powerProfile);
    }
  });

  it("finds both manufacturer buck boards and the configured starter through step-down terminology", () => {
    for (const query of ["buck", "step-down", "step down", "stepdown"]) {
      const ids = searchComponentTemplates(query).map(entry => entry.templateId);
      expect(ids).toContain("pololu/d24v5f5-2843");
      expect(ids).toContain("pololu/d36v6alv-adjustable-buck-3798");
      expect(ids).toContain("converter-buck-configured");
    }
  });

  it("keeps mixed known/unknown GNSS rails partial and refuses to allocate the IMU's combined current arbitrarily", () => {
    for (const template of ["ublox/max-m10s-00b-01", "ublox/max-f10s-00b-00"]) {
      const board = normalizeWiringSpec({ title: "GNSS", boards: [{ id: "gnss", template }] }).boards[0]!;
      expect(getPartPowerSupport(board)).toMatchObject({ label: "Partial DC model", status: "estimated", complete: false });
      if (board.powerProfile?.kind !== "load") throw new Error("Expected per-port load scenario");
      expect(board.powerProfile.modes[0]!.loads.find(load => load.pinId === "V_BCKP")?.model.type).toBe("unknown");
      expect(board.powerProfile.evidence?.conditions).toContain("not a startup/worst-case current rating");
    }
    const imu = normalizeWiringSpec({ title: "IMU", boards: [{ id: "imu", template: "tdk/icm-42688-p-lga14" }] }).boards[0]!;
    expect(getPartPowerSupport(imu)).toMatchObject({ status: "unknown", complete: false });
    expect(imu.powerProfile?.evidence?.conditions).toContain("neither separate VDD/VDDIO allocation");
  });

  it("preserves explicit inheritance/reset/suppression semantics in support inspection", () => {
    expect(getPartPowerSupport({ catalogId: "pololu/d24v5f5-2843" })).toMatchObject({ status: "estimated", complete: true });
    expect(getPartPowerSupport({ template: "pololu/d24v5f5-2843", powerProfile: undefined })).toMatchObject({ status: "estimated", complete: true });
    expect(getPartPowerSupport({ template: "pololu/d24v5f5-2843", powerProfile: null })).toMatchObject({ status: "reference", complete: false });
    expect(getPartPowerSupport({ kind: "custom-no-model" })).toMatchObject({ status: "unknown", complete: false });
    const pi=normalizeWiringSpec({title:'Published bare-board average scenario',boards:[{id:'pi',template:'raspberrypi/zero-2-w'}]}).boards[0]!;
    expect(getPartPowerSupport(pi)).toMatchObject({ status: "estimated", complete: true });
    if(pi.powerProfile?.kind!=='system')throw new Error('Expected authored SBC supply model');
    expect(getPartPowerSupport({...pi,powerProfile:{...pi.powerProfile,selectedMode:'uncharacterized-workload'}})).toMatchObject({complete:false,status:'estimated'});
  });

  it("keeps generic converter/battery starters explicitly configured instead of assigning product ratings", () => {
    for (const catalogId of ["converter-buck-configured", "converter-boost-configured", "battery-soc-configured"]) {
      const board = normalizeWiringSpec({ title: "Configured fixture", boards: [{ id: "part", catalogId }] }).boards[0]!;
      expect(board.powerProfile?.evidence?.basis).toBe("configured");
      expect(board.powerProfile?.evidence?.conditions).toMatch(/Synthetic/i);
      expect(getPartPowerSupport(board)).toMatchObject({ status: "estimated", complete: true });
    }
  });
});

describe("manufacturer converter entries solve a source-to-load DC operating point", () => {
  const cases = [
    { template: "pololu/d24v5f5-2843", vin: 12, feed: "VIN", ret: "GND", out: "VOUT" },
    { template: "pololu/d36v6alv-adjustable-buck-3798", vin: 12, feed: "VIN", ret: "GND", out: "VOUT" },
    { template: "adafruit/powerboost-1000-basic-2030", vin: 3.7, feed: "BAT_JST", ret: "GND_JST", out: "VOUT_TERM" },
    { template: "ti/lm1117mp-3v3-sot223", vin: 5, feed: "IN", ret: "GND", out: "OUT_TAB" },
  ];
  it.each(cases)("conserves declared input/output power for $template, including duplicate package contacts", row => {
    const d = normalizeWiringSpec({ title: "Stock converter energy reference", boards: [
      { id: "s", kind: "psu", voltage: `${row.vin}V`, props: { outputVoltageV: row.vin, internalResistanceOhms: .05 }, pins: { right: ["VCC", "GND"] } },
      { id: "c", template: row.template },
      { id: "load", kind: "module", pins: { left: ["VCC", "GND"] }, powerProfile: { version: 1, kind: "load", selectedMode: "test", modes: [{ id: "test", loads: [{ id: "main", pinId: "VCC", returnPinId: "GND", nominalVoltageV: 5, minVoltageV: 1, maxVoltageV: 6, model: { type: "constant-current", typicalMa: 50, peakMa: 50 } }] }] } },
    ], wires: [{ id: "feed", from: "s.VCC", to: `c.${row.feed}` }, { from: "s.GND", to: `c.${row.ret}` }, { id: "out", from: `c.${row.out}`, to: "load.VCC" }, { from: "load.GND", to: `c.${row.ret}` }] });
    const c = d.boardMap.get("c")!, p = c.powerProfile;
    if (p?.kind !== "converter") throw new Error("Expected stock converter profile");
    expect(p.evidence?.basis).toBe("estimate");
    const s = simulateDiagram(d, { ...DEFAULT_SIMULATION_INPUT, powered: true, requireExplicitPowerSource: true });
    expect(s.converged).toBe(true);
    expect(s.profileValidity?.valid).toBe(true);
    expect(s.shortCircuit).toBe(false);
    expect(s.wireStates.out!.currentMa).toBeCloseTo(50, 1);
    expect(s.sourcePower).toHaveLength(1);
    const vin = s.pinVoltages[`c.${p.input.pinId}`]! - s.pinVoltages[`c.${p.input.returnPinId}`]!;
    const vout = s.pinVoltages[`c.${p.output.pinId}`]! - s.pinVoltages[`c.${p.output.returnPinId}`]!;
    const expected = p.topology === "linear" ? vin * (50 + p.quiescentMa) : vout * 50 / p.efficiency + vin * p.quiescentMa;
    expect(Math.abs(vin * s.wireStates.feed!.currentMa - expected)).toBeLessThan(2);
  });
});
