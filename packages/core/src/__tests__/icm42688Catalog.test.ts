import { describe, expect, it } from "vitest";
import {
  boardToLibrarySpec, canFlipBoardPins, computeDiagram, DEFAULT_SIMULATION_INPUT,
  evaluateProposedWire, extractFirmwarePinMap, getAllComponentTemplates,
  getBoardDatabaseEntry, getPartCapabilities, normalizeWiringSpec, renderDiagramSvg,
  resolveBoardPin, simulateDiagram, traceElectricalNet,
} from "../index.js";
import { board } from "../parts/boards/tdk--icm-42688-p-lga14.js";

const diagram = () => normalizeWiringSpec({ title: "ICM-42688-P", boards: [{ id: "imu", template: board.id }] });

describe("exact ICM-42688-P bare LGA-14 reference", () => {
  it("registers one discoverable exact part without an invented ICP alias", () => {
    expect(getBoardDatabaseEntry(board.id)?.sku).toBe("ICM-42688-P");
    expect(getAllComponentTemplates().filter(p => p.spec.template === board.id)).toHaveLength(1);
    expect(getBoardDatabaseEntry("tdk/icp")).toBeNull();
  });

  it("preserves all fourteen physical pads in manufacturer top-view order", () => {
    const b = diagram().boards[0]!;
    // Independent transcription of DS-000347 Table 10 / Figure 5.
    const sides = {
      left: [["AP_SDO", "1"], ["RESV_2", "2"], ["RESV_3", "3"], ["INT1", "4"]],
      bottom: [["VDDIO", "5"], ["GND", "6"], ["RESV_7", "7"]],
      right: [["RESV_11", "11"], ["RESV_10", "10"], ["INT2", "9"], ["VDD", "8"]],
      top: [["AP_SDA", "14"], ["AP_SCL", "13"], ["AP_CS", "12"]],
    };
    for (const [side, pins] of Object.entries(sides)) expect(b.pins.filter(p => p.side === side).map(p => [p.id, p.row])).toEqual(pins);
    expect(b.pins).toHaveLength(14);
    expect(new Set(b.pins.map(p => p.id)).size).toBe(14);
    expect(resolveBoardPin(b, "REGOUT")).toBeUndefined();
    expect(canFlipBoardPins(b)).toBe(false);
  });

  it("resolves shared protocol and sync functions to the same physical contact", () => {
    const b = diagram().boards[0]!;
    for (const [id, aliases] of Object.entries({ AP_SDO: ["AD0", "AP_AD0", "MISO"], AP_SDA: ["SDA", "AP_SDIO", "MOSI"], AP_SCL: ["SCL", "SCK"], AP_CS: ["nCS"], INT2: ["FSYNC", "CLKIN"] })) {
      for (const alias of aliases) expect(resolveBoardPin(b, alias)?.id).toBe(id);
    }
  });

  it("does not invent internal supply, reserved-pad or mode-strap bonds", () => {
    const d = diagram();
    for (const [a, b] of [["VDD", "VDDIO"], ["GND", "RESV_7"], ["GND", "RESV_2"], ["GND", "AP_SDO"], ["VDDIO", "AP_CS"]]) {
      expect(traceElectricalNet(d, `imu.${a}`).pinRefs.has(`imu.${b}`)).toBe(false);
    }
    expect(resolveBoardPin(d.boards[0]!, "RESV_7")?.note).toMatch(/MUST.*externally/);
    for (const n of [2, 3, 10, 11]) expect(resolveBoardPin(d.boards[0]!, `RESV_${n}`)?.note).toMatch(/unconnected.*GND/);
  });

  it.each(["VDD", "VDDIO", "AP_SDO", "AP_SDA", "AP_SCL", "AP_CS", "INT1", "INT2"])("rejects 5V at %s", pin => {
    const d = normalizeWiringSpec({ title: "Unsafe IMU voltage", boards: [
      { id: "imu", template: board.id }, { id: "source", kind: "battery", voltage: "5V" },
    ] });
    expect(evaluateProposedWire(d, "source.POS", `imu.${pin}`).status).toBe("block");
  });

  it("permits the selected 3.3V supplies and keeps address assumptions explicit", () => {
    const d = normalizeWiringSpec({ title: "IMU supply", boards: [
      { id: "imu", template: board.id }, { id: "source", kind: "battery", voltage: "3.3V" },
    ] });
    for (const pin of ["VDD", "VDDIO"]) expect(evaluateProposedWire(d, "source.POS", `imu.${pin}`).status).not.toBe("block");
    expect(board.electrical).toMatchObject({ defaultI2cAddress: "0x68", altI2cAddress: "0x69" });
    expect(board.electrical?.i2cAddrHint).toMatch(/assumes.*externally.*LOW/);
    expect(board.electrical?.peakMa).toBeUndefined();
    expect(board.electrical?.typicalMa).toBeUndefined();
  });

  it("does not produce synthetic motion readings, firmware or hardware support", () => {
    const d = diagram(), b = d.boards[0]!;
    expect(getPartCapabilities(b)).toMatchObject({ simulation: "profile-dc", hardwareAdapter: null, controls: {} });
    expect(b.powerProfile).toMatchObject({ kind: "load", evidence: { basis: "documented" } });
    if (b.powerProfile?.kind === "load") expect(b.powerProfile.modes.every(mode => mode.loads.every(load => load.model.type === "unknown"))).toBe(true);
    expect(extractFirmwarePinMap(d)).toEqual([]);
    expect(board.firmware).toBeUndefined();
    expect(board.hardware).toBeUndefined();
    const sim = simulateDiagram(d, { ...DEFAULT_SIMULATION_INPUT, gpioDrive: { "imu.INT1": "high" } });
    expect(sim.boardStates.imu?.active).toBe(false);
    expect(Math.abs(sim.pinVoltages["imu.INT1"] ?? 0)).toBeLessThan(0.01);
    expect(Number.isFinite(sim.totalCurrentMa)).toBe(true);
  });

  it("preserves pin identities through library persistence and both SVG themes", () => {
    const d = diagram(), b = d.boards[0]!;
    const restored = normalizeWiringSpec(JSON.parse(JSON.stringify({ title: "Restored IMU", boards: [{ id: "imu", ...boardToLibrarySpec(b) }] })));
    expect(restored.boards[0]!.pins).toEqual(b.pins);
    for (const theme of ["light", "dark"] as const) {
      const svg = renderDiagramSvg(computeDiagram(d), { theme });
      expect(svg).toContain("ICM-42688-P");
      expect(svg).not.toMatch(/NaN|Infinity/);
    }
  });
});
