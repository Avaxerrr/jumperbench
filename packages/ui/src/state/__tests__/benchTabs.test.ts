import { describe, expect, it, vi } from "vitest";
import {
  createBlankBenchTab,
  duplicateBenchTab,
  nextBlankBenchTitle,
  savePersistedWorkspace,
  loadPersistedWorkspace,
} from "../benchTabs.js";

describe("benchTabs workspace helpers", () => {
  it("restores negative board positions and the saved camera without recentering them", () => {
    const entries = new Map<string, string>();
    vi.stubGlobal("window", { localStorage: {
      setItem: (key: string, value: string) => entries.set(key, value),
      getItem: (key: string) => entries.get(key) ?? null,
    } });
    try {
      const tab = createBlankBenchTab([]);
      tab.boardPositions.psu = { x: -740, y: -320 };
      tab.viewport = { zoom: 0.2, pan: { x: 420, y: -150 } };
      savePersistedWorkspace(tab.id, [tab]);
      const restored = loadPersistedWorkspace()!;
      expect(restored.tabs[0]!.boardPositions).toEqual(tab.boardPositions);
      expect(restored.tabs[0]!.viewport).toEqual(tab.viewport);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("generates unique sequential blank bench titles", () => {
    expect(nextBlankBenchTitle([])).toBe("Bench 1");
    expect(nextBlankBenchTitle(["Bench 1", "ESP32 Demo"])).toBe("Bench 2");
    expect(nextBlankBenchTitle(["bench 1", "Bench 2"])).toBe("Bench 3");
  });

  it("creates independent blank tabs with 0 boards and empty desk state", () => {
    const tab = createBlankBenchTab(["ESP32 Demo"]);
    expect(tab.spec.title).toBe("Bench 1");
    expect(tab.spec.boards).toEqual([]);
    expect(tab.spec.wires).toEqual([]);
    expect(tab.wiredKeys).toEqual([]);
    expect(tab.colorOverrides).toEqual({});
    expect(tab.boardPositions).toEqual({});
    expect(tab.viewport).toBeNull();
    expect(tab.past).toEqual([]);
    expect(tab.future).toEqual([]);
  });

  it("deep-copies a tab on duplicate so mutations never leak across tabs", () => {
    const source = createBlankBenchTab([]);
    source.spec.title = "ESP32 Sensor Rig";
    source.spec.boards.push({
      id: "esp32",
      name: "ESP32",
      kind: "mcu",
      pins: { right: ["3V3", "GND"] },
    });
    source.wiredKeys.push("esp32.3V3<->imu.VCC");
    source.colorOverrides["esp32.3V3<->imu.VCC"] = "red";
    source.boardPositions["esp32"] = { x: 120, y: 80 };
    source.viewport = { zoom: 1.15, pan: { x: 40, y: -20 } };
    source.sourceDiagramId = "mcp-diagram-1";

    const copy = duplicateBenchTab(source, [source.spec.title]);
    expect(copy.id).not.toBe(source.id);
    expect(copy.spec.title).toBe("ESP32 Sensor Rig (Copy)");
    expect(copy.sourceDiagramId).toBeNull();
    expect(copy.originalSpec).toBeNull();
    expect(copy.wiredKeys).toEqual(source.wiredKeys);
    expect(copy.colorOverrides).toEqual(source.colorOverrides);
    expect(copy.boardPositions).toEqual(source.boardPositions);
    expect(copy.viewport).toEqual(source.viewport);

    // Mutate copy and ensure source is completely unaffected
    copy.spec.boards[0]!.name = "Modified ESP32";
    copy.wiredKeys.push("other");
    copy.colorOverrides["esp32.3V3<->imu.VCC"] = "blue";
    copy.boardPositions["esp32"]!.x = 500;
    copy.viewport!.zoom = 0.5;

    expect(source.spec.boards[0]!.name).toBe("ESP32");
    expect(source.wiredKeys).toEqual(["esp32.3V3<->imu.VCC"]);
    expect(source.colorOverrides["esp32.3V3<->imu.VCC"]).toBe("red");
    expect(source.boardPositions["esp32"]!.x).toBe(120);
    expect(source.viewport!.zoom).toBe(1.15);
  });
});
