import { describe, expect, it } from "vitest";
import {
  addWireToSpec, addWiresToSpec, evaluateProposedWire, normalizeWiringSpec,
  removeBoardFromSpec, removePinFromSpec, removeWireFromSpec, removeWiresFromSpec,
  updateWireInSpec, type WiringSpecInput,
} from "../index.js";

function fixture(): WiringSpecInput {
  return {
    title: "Wire identity",
    boards: [
      { id: "esp", catalogId: "mcu-esp32-s3", uartRoles: { GPIO17: "uart_rx" } },
      { id: "gps", pins: { left: ["TX", "RX", "PPS", "GND"] } },
    ],
    wires: [
      { id: "w2", from: "esp:io17", to: "gps.TX" },
      { from: "esp.GPIO18", to: "gps.RX" },
      { id: "w2_2", from: "gps.PPS", to: "esp.GPIO15" },
    ],
  };
}

const connections = (spec: WiringSpecInput) =>
  normalizeWiringSpec(spec).wires.map(w => [w.id, w.fromRef, w.toRef]);

describe("wire edits by viewer identity", () => {
  it.each(["w2", "w2_2", "w2_2_3"])("deletes only the selected wire %s", id => {
    const spec = fixture();
    const original = connections(spec);
    const expected = original.filter(([wireId]) => wireId !== id);
    expect(expected).toHaveLength(2);
    expect(connections(removeWireFromSpec(spec, id))).toEqual(expected);
    expect(connections(removeWiresFromSpec(spec, [id, "unknown"]))).toEqual(expected);
    expect(spec).toEqual(fixture());
  });

  it("handles collisions even when the generated suffix already exists", () => {
    const spec = fixture();
    const ids = ["x_3", "x", "x"];
    spec.wires!.forEach((wire, index) => { wire.id = ids[index]; });
    const original = connections(spec);
    expect(original.map(([id]) => id)).toEqual(["x_3", "x", "x_4"]);
    const remaining = removeWiresFromSpec(spec, ["x", "x_3"]);
    expect(connections(remaining)).toEqual(original.slice(2));
    expect(updateWireInSpec(remaining, "x_4", { note: "PPS" }).wires![0]?.note).toBe("PPS");
  });

  it("keeps generated IDs stable after board or index deletion", () => {
    const spec = fixture();
    spec.boards.push({ id: "extra", pins: { right: ["P"] } });
    spec.wires = [
      { from: "extra.P", to: "gps.GND" },
      { from: "esp.GPIO17", to: "gps.TX" },
      { from: "esp.GPIO18", to: "gps.RX" },
    ];
    const expected = connections(spec).slice(1);
    expect(connections(removeBoardFromSpec(spec, "extra"))).toEqual(expected);
    expect(connections(removeWireFromSpec(spec, 0))).toEqual(expected);
  });

  it("removes every wire attached through aliases without losing unrelated terminals", () => {
    const spec = fixture();
    spec.wires!.push({ from: "gps.GND", to: "esp.U1TXD" });
    const edited = removePinFromSpec(spec, "esp", "GPIO17");
    expect(edited.boards[0]?.uartRoles).toBeUndefined();
    expect(connections(edited)).toEqual(connections(spec).slice(1, 3));
    expect(normalizeWiringSpec(edited).pinMap.has("esp.GPIO17")).toBe(false);
  });

  it("resolves aliases in both previews and edits, including duplicates within a batch", () => {
    const spec = fixture();
    const diagram = normalizeWiringSpec(spec);
    for (const [from, to, rule] of [
      ["gps.tx", "esp.GPIO17", "duplicate-wire"],
      ["esp.io17", "esp:U1TXD", "self-pin"],
    ] as const) {
      expect(evaluateProposedWire(diagram, from, to)).toMatchObject({ status: "block", ruleId: rule });
      expect(addWireToSpec(spec, { from, to }).added).toBe(false);
    }
    expect(evaluateProposedWire(diagram, "esp.G", "esp:VBUS")).toMatchObject({ status: "block" });
    const batch = addWiresToSpec(spec, [
      { from: "gps.TX", to: "esp.IO17" },
      { id: "w2_2_3", from: "esp.G", to: "gps.GND" },
      { from: "gps:GND", to: "esp.GND" },
    ]);
    expect(batch.addedIds).toHaveLength(1);
    expect(batch.spec.wires!.at(-1)).toMatchObject({ from: "esp.G", to: "gps.GND" });
    expect(connections(batch.spec).at(-1)).toEqual([batch.addedIds[0], "esp.GND", "gps.GND"]);
    expect(connections(batch.spec)).toHaveLength(4);
  });
});
