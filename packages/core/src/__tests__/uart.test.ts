import { describe, expect, it } from "vitest";
import {
  boardToLibrarySpec, evaluateProposedWire, normalizeWiringSpec, removePinFromSpec,
  runSafetyChecks, updatePinInSpec, type WiringSpecInput,
} from "../index.js";

const template = "espressif/esp32-s3-devkitc-1-n16r8";
function fixture(from = "gnss.TX", to = "esp.GPIO17"): WiringSpecInput {
  return {
    title: "Receive-only UART",
    boards: [
      { id: "esp", template },
      { id: "gnss", kind: "sensor", voltage: "3.3V", pins: { left: [
        "VCC", "GND", "TX", { id: "RX", unused: ![from, to].includes("gnss.RX") },
      ] } },
    ],
    wires: [
      { from: "esp.3V3", to: "gnss.VCC" },
      { from: "esp.GND", to: "gnss.GND" },
      { id: "link", from, to },
    ],
  };
}

function check(spec: WiringSpecInput) {
  const diagram = normalizeWiringSpec(spec);
  const wire = diagram.wires.at(-1)!;
  const preview = evaluateProposedWire(
    normalizeWiringSpec({ ...spec, wires: spec.wires!.slice(0, -1) }),
    wire.fromRef, wire.toRef,
  );
  return { issues: runSafetyChecks(diagram), preview };
}

describe("UART direction checks", () => {
  it.each([
    ["gnss.TX", "esp.GPIO17", "GPIO17", "RX"],
    ["esp.IO17", "gnss.TX", "GPIO17", "RX"],
    ["gnss.RX", "esp.U1RXD", "GPIO18", "TX"],
    ["esp.GPIO18", "gnss.RX", "GPIO18", "TX"],
    ["gnss.TX", "esp.GPIO16", "GPIO16", "RX"],
  ])("distinguishes missing roles on %s to %s from direction conflicts", (from, to, id, role) => {
    const { issues, preview } = check(fixture(from, to));
    expect(issues).toEqual([expect.objectContaining({
      ruleId: "uart-unassigned", severity: "info", wireIds: ["link"],
    })]);
    expect(issues[0]!.message).toContain(`esp.${id}`);
    expect(issues[0]!.message).toContain(`UART ${role}`);
    expect(preview).toMatchObject({ status: "ok", ruleId: "uart-unassigned", message: issues[0]!.message });
  });

  it.each(["TX", "RX"])("still warns for two known %s pins", direction => {
    const { issues, preview } = check(fixture("esp." + direction, "gnss." + direction));
    expect(issues).toEqual([expect.objectContaining({
      id: "uart-same-link", ruleId: "uart-crossover", severity: "warning",
    })]);
    expect(preview).toMatchObject({ status: "warn", message: issues[0]!.message });
  });

  it.each(["GPIO17", "GPIO17 (UART1 RX)", "TX"])("uses the explicit role despite label %s", label => {
    const spec = fixture();
    spec.boards[0] = { id: "esp", kind: "mcu", pins: { right: [
      "3V3", "GND", { id: "GPIO17", label, role: "uart_rx" },
    ] } };
    expect(check(spec)).toEqual({ issues: [], preview: { status: "ok" } });
    const changed = updatePinInSpec(spec, "esp", "GPIO17", { role: "uart_tx", label: "RX" });
    expect(check(changed).issues[0]?.message).toContain("both TX");
  });

  it.each([{ template }, { catalogId: "mcu-esp32-s3" }])("keeps assignments local and reversible for %o", source => {
    const spec = fixture();
    spec.boards[0] = { id: "esp", ...source };
    spec.boards.push({ id: "other", ...source });
    const assigned = updatePinInSpec(spec, "esp", "GPIO17", { role: "uart_rx" });
    expect(assigned.boards[0]?.pins).toBeUndefined();
    expect(assigned.wires).toEqual(spec.wires);
    const reloaded = JSON.parse(JSON.stringify(assigned));
    expect(check(reloaded)).toEqual({ issues: [], preview: { status: "ok" } });
    const diagram = normalizeWiringSpec(reloaded);
    expect(diagram.pinMap.get("esp.GPIO17")).toMatchObject({ label: "17", role: "uart_rx" });
    expect(diagram.pinMap.get("other.GPIO17")?.role).toBe("gpio");
    const board = diagram.boardMap.get("esp")!;
    expect(board.pins.map(p => p.id)).toEqual(diagram.boardMap.get("other")!.pins.map(p => p.id));
    const copy = boardToLibrarySpec(board);
    expect(normalizeWiringSpec({ title: "Copy", boards: [{ ...copy, id: "c" }] }).pinMap.get("c.GPIO17")?.role).toBe("uart_rx");
    const renamed = updatePinInSpec(assigned, "esp", "GPIO17", { label: "TX" });
    expect(check(renamed).issues).toEqual([]);
    const tx = updatePinInSpec(renamed, "esp", "GPIO17", { role: "uart_tx" });
    expect(check(tx).issues[0]?.id).toBe("uart-same-link");
    const cleared = updatePinInSpec(tx, "esp", "GPIO17", { role: "gpio" });
    expect(check(cleared)).toEqual(check(spec));
    expect(normalizeWiringSpec(removePinFromSpec(tx, "esp", "GPIO17")).pinMap.has("esp.GPIO17")).toBe(false);
  });

  it("supports the reverse link and shorthand GPIO pins", () => {
    const spec = fixture("esp.GPIO17", "gnss.RX");
    spec.boards[0] = { id: "esp", pins: { left: ["3V3", "GND", "GPIO17"] }, uartRoles: { GPIO17: "uart_tx" } };
    expect(check(spec).issues).toEqual([]);
  });

  it.each(["GND", "3V3", "TX", "IO17", "missing"])("rejects non-GPIO or noncanonical assignment %s", id => {
    const spec = fixture();
    spec.boards[0]!.uartRoles = { [id]: "uart_rx" };
    expect(() => normalizeWiringSpec(spec)).toThrow("Invalid UART assignment");
  });

  it("preserves independent power, ground and logic-level warnings", () => {
    const spec = fixture();
    spec.boards[0]!.uartRoles = { GPIO17: "uart_rx" };
    spec.boards[1]!.voltage = "5V";
    spec.wires![1] = { from: "esp.5V", to: "gnss.GND" };
    const { issues, preview } = check(spec);
    expect(issues.map(i => i.ruleId)).toEqual(expect.arrayContaining([
      "direct-power-short", "missing-common-ground", "overvoltage-mismatch",
    ]));
    expect(preview.ruleId).toBe("overvoltage-mismatch");
  });
});
