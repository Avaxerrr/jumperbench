import { describe, expect, it } from "vitest";
import { computeDiagram, getBoardConnections, normalizeWiringSpec } from "../index.js";

const diagram = normalizeWiringSpec({ title: "Disconnect scopes", boards: [
  { id: "a", kind: "module", pins: { left: ["P", "Q"] } },
  { id: "b", kind: "module", pins: { left: ["P", "Q"] } },
  { id: "outside", kind: "module", pins: { left: ["P", "Q"] } },
], wires: [
  { id: "internal", from: "a.P", to: "b.P" },
  { id: "outgoing", from: "a.Q", to: "outside.P" },
  { id: "incoming", from: "outside.Q", to: "b.Q" },
  { id: "same-board", from: "a.P", to: "a.Q" },
  { id: "unrelated", from: "outside.P", to: "outside.Q" },
] });

describe("connection scopes for bulk disconnect", () => {
  it("includes internal, incoming, outgoing and same-board wires once for all connections", () => {
    const computed = computeDiagram(diagram);
    const withDuplicates = { wires: [...computed.wires, computed.wires[0]!, computed.wires[3]!] };
    expect(getBoardConnections(withDuplicates, new Set(["a", "b"]), "all").map(item => item.wire.id))
      .toEqual(["internal", "outgoing", "incoming", "same-board"]);
    expect(withDuplicates.wires).toHaveLength(7);
    expect(diagram.wires).toHaveLength(5);
  });

  it("external scope preserves internal group and same-board wiring in either direction", () => {
    const computed = computeDiagram(diagram);
    expect(getBoardConnections(computed, new Set(["a", "b"]), "external").map(item => item.wire.id))
      .toEqual(["outgoing", "incoming"]);
    expect(getBoardConnections(computed, new Set(["a"]), "external").map(item => item.wire.id))
      .toEqual(["internal", "outgoing"]);
  });

  it("does not infer unrelated or missing components as members", () => {
    const computed = computeDiagram(diagram);
    for (const scope of ["all", "external"] as const) {
      expect(getBoardConnections(computed, new Set(), scope)).toEqual([]);
      expect(getBoardConnections(computed, new Set(["missing"]), scope)).toEqual([]);
    }
    expect(getBoardConnections(computed, new Set(["a", "b", "outside"]), "external")).toEqual([]);
  });
});
