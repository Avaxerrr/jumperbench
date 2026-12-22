import { describe, expect, it } from "vitest";
import {
  computeDiagram, DEFAULT_SIMULATION_INPUT, getAllComponentTemplates,
  getBoardConnectors, lookupPinProfile, normalizeWiringSpec, registerBoardDatabaseEntry,
  resolveBoardPin, simulateDiagram, traceElectricalNet,
} from "../index.js";
import { buildContinuityGraph, buildFirmwareGraph, buildPowerGraph } from "../parts/connectivity.js";
import { board as uno } from "../parts/boards/arduino--uno-r3.js";
import { board as c61 } from "../parts/boards/espressif--esp32-c61-devkitc-1-v2-0-n8r2.js";

const preset = (id: string) => {
  const match = getAllComponentTemplates().find(t => t.templateId === id);
  if (!match) throw new Error(`Missing construction preset ${id}`);
  return match.spec;
};

describe("independent construction behavior audit", () => {
  it("includes C61 MTMS and MTDI edge-selection straps as well as boot/JTAG straps", () => {
    // Chip datasheet v1.1 Table3-1 includes MTMS/MTDI, even though the carrier
    // guide footnote mentions only7/8/9. Carrier J1.13=MTMS/GPIO3, J1.3=MTDI/GPIO4.
    // https://documentation.espressif.com/esp32-c61_datasheet_en.pdf p28
    const b = normalizeWiringSpec({ title: "C61 straps", boards: [{ id: "c", template: c61.id }] }).boards[0]!;
    for (const id of ["GPIO3", "GPIO4", "GPIO7", "GPIO8", "GPIO9"]) {
      expect(lookupPinProfile(b, resolveBoardPin(b, id)!)?.strapping, id).toBe(true);
    }
  });
  it.each(["breadboard-400", "breadboard-830-split"])("keeps %s copper strips in a trace that excludes component pass-through", id => {
    const d = normalizeWiringSpec({ title: "Copper is one net", boards: [{ id: "bb", ...preset(id) }] });
    const trace = traceElectricalNet(d, "bb.A1", { throughPassives: false });
    expect([...trace.pinRefs].sort()).toEqual(["bb.A1", "bb.B1", "bb.C1", "bb.D1", "bb.E1"]);
    expect(trace.pinRefs.has("bb.F1")).toBe(false);
    expect(trace.pinRefs.has("bb.A2")).toBe(false);
    const rail = traceElectricalNet(d, "bb.LP1", { throughPassives: false });
    expect(rail.pinRefs.has("bb.LP25")).toBe(true);
    expect(rail.pinRefs.has("bb.LN1")).toBe(false);
    if (id === "breadboard-830-split") expect(rail.pinRefs.has("bb.LP26")).toBe(false);
  });

  it("keeps physical USB connector metadata and wire anchors with a terminal positions policy", () => {
    const id = "construction-audit/positioned-uno";
    registerBoardDatabaseEntry({ ...uno, id,
      definition: { ...uno.definition, terminals: { fixed: true, hideLabels: true,
        positions: (board, size) => Object.fromEntries(board.pins.map((p, i) => [p.id, {
          x: 35, y: Math.min(size.height - 25, size.headerHeight + 30 + i * 5), dx: -1, dy: 0,
        }])),
      } },
      profile: { ...uno.profile, id },
    });
    const d = normalizeWiringSpec({ title: "Positioned socket policy", boards: [
      { id: "m", template: id }, { id: "source", kind: "psu" },
    ], wires: [{ from: "source.VCC", to: "m.USB" }] });
    const c = computeDiagram(d), b = c.boards.find(b => b.board.id === "m")!;
    const socket = getBoardConnectors(b).find(p => p.pinId === "USB")!;
    const endpoint = c.pinPositions.get("m.USB")!;
    expect(socket).toBeDefined();
    expect(endpoint.connector).toEqual(socket);
    expect([endpoint.x, endpoint.y]).toEqual([socket.x, socket.y]);
    const wire = c.wires.find(w => w.wire.toRef === "m.USB" || w.wire.fromRef === "m.USB")!;
    expect(wire.points.some(p => p.x === socket.x && p.y === socket.y)).toBe(true);
  });

  it("reports low-voltage winding energization without a false OFF or mechanical claim", () => {
    const d = normalizeWiringSpec({ title: "DC winding below arbitrary speed threshold", boards: [
      { id: "source", kind: "battery", voltage: "1V" }, { id: "m", ...preset("motor-dc") },
    ], wires: [{ from: "source.POS", to: "m.A" }, { from: "m.B", to: "source.NEG" }] });
    const sim = simulateDiagram(d, DEFAULT_SIMULATION_INPUT);
    expect(sim.totalCurrentMa).toBeGreaterThan(40);
    expect(sim.boardStates.m?.detail).toMatch(/DC winding/);
    expect(sim.boardStates.m?.detail).not.toMatch(/SPIN|RPM|torque|OFF/);
  });

  it("makes the documented editable winding resistance affect actual current", () => {
    const currents = [20, 200].map(windingOhms => {
      const d = normalizeWiringSpec({ title: "Winding resistance", boards: [
        { id: "source", kind: "battery", voltage: "3.3V" }, { id: "m", kind: "motor", props: { windingOhms } },
      ], wires: [{ from: "source.POS", to: "m.A" }, { from: "m.B", to: "source.NEG" }] });
      return simulateDiagram(d, DEFAULT_SIMULATION_INPUT).totalCurrentMa;
    });
    expect(currents[0]! / currents[1]!).toBeGreaterThan(8.5);
    expect(currents[0]! / currents[1]!).toBeLessThan(11);
  });

  it.each(["1", "2", "3", "A", "4", "5", "6", "B", "7", "8", "9", "C", "*", "0", "#", "D"])("closes exactly the intended keypad contact for held key %s", key => {
    const order = ["1", "2", "3", "A", "4", "5", "6", "B", "7", "8", "9", "C", "*", "0", "#", "D"];
    const index = order.indexOf(key), row = `R${Math.floor(index / 4) + 1}`, col = `C${index % 4 + 1}`;
    const d = normalizeWiringSpec({ title: "Held key", boards: [{ id: "k", ...preset("keypad-4x4"), props: { pressedKey: key } }] });
    const graph = buildContinuityGraph(d, DEFAULT_SIMULATION_INPUT);
    expect([...graph.walk([`k.${row}`]).refs].sort()).toEqual([`k.${col}`, `k.${row}`].sort());
    expect([...traceElectricalNet(d, `k.${col}`).pinRefs].sort()).toEqual([`k.${col}`, `k.${row}`].sort());
    for (const p of d.boards[0]!.pins.filter(p => ![row, col].includes(p.id))) expect(graph.walk([p.ref]).refs.size).toBe(1);
  });

  it.each(["00", "01", "11", "10"])("keeps encoder phase %s and its pushbutton independent", phase => {
    const d = normalizeWiringSpec({ title: "Held encoder contacts", boards: [{ id: "e", ...preset("encoder-quadrature-push"), props: { phase } }] });
    for (const pressed of [false, true]) {
      const input = { ...DEFAULT_SIMULATION_INPUT, switchClosed: { e: pressed } }, graph = buildContinuityGraph(d, input);
      expect(graph.walk(["e.COM"]).refs.has("e.A")).toBe(phase[0] === "1");
      expect(graph.walk(["e.COM"]).refs.has("e.B")).toBe(phase[1] === "1");
      expect(graph.walk(["e.SW1"]).refs.has("e.SW2")).toBe(pressed);
      expect(graph.walk(["e.COM"]).refs.has("e.SW1")).toBe(false);
    }
  });

  it.each([true, false])("keeps connector contact pairs independent with connected=%s across graphs", mated => {
    const d = normalizeWiringSpec({ title: "Logical connector pair", boards: [{ id: "j", ...preset("header-2x20"), props: { mated: mated ? "yes" : "no" } }] });
    const graphs = [buildContinuityGraph(d, DEFAULT_SIMULATION_INPUT), buildPowerGraph(d, DEFAULT_SIMULATION_INPUT), buildFirmwareGraph(d)];
    expect(d.boards[0]!.pins).toHaveLength(80);
    for (const graph of graphs) {
      expect(graph.walk(["j.A1"]).refs.has("j.B1")).toBe(mated);
      expect(graph.walk(["j.A1"]).refs.has("j.A2")).toBe(false);
      expect(graph.walk(["j.A40"]).refs.has("j.B40")).toBe(mated);
    }
    expect(traceElectricalNet(d, "j.A1", { throughPassives: false }).pinRefs.has("j.B1")).toBe(mated);
  });

  it.each(["rgb-led", "rgb-led-4pin"].flatMap(kind => ["cathode", "anode"].map(common => ({ kind, common }))))("conducts the selected $kind junction for common $common without energizing the others", ({ kind, common }) => {
    const d = normalizeWiringSpec({ title: "One RGB channel", boards: [
      { id: "s", kind: "battery", voltage: "5V" }, { id: "led", ...preset(`${kind}-common-${common}`) },
      { id: "r", kind: "resistor", props: { resistanceOhms: 330 } },
    ], wires: common === "cathode" ? [
      { from: "s.POS", to: "r.A" }, { from: "r.B", to: "led.R" }, { from: "led.COM", to: "s.NEG" },
    ] : [
      { from: "s.POS", to: "led.COM" }, { from: "led.R", to: "r.A" }, { from: "r.B", to: "s.NEG" },
    ] });
    const sim = simulateDiagram(d, DEFAULT_SIMULATION_INPUT);
    expect(sim.boardStates.led?.currentMa).toBeGreaterThan(7);
    expect(sim.boardStates.led?.currentMa).toBeLessThan(10);
    expect(sim.totalCurrentMa).toBeLessThan(10);
  });

  it("keeps a passive piezo open at DC without an active-buzzer readout", () => {
    const d = normalizeWiringSpec({ title: "DC piezo", boards: [
      { id: "s", kind: "battery", voltage: "5V" }, { id: "p", ...preset("piezo-passive") },
    ], wires: [{ from: "s.POS", to: "p.A" }, { from: "p.B", to: "s.NEG" }] });
    const sim = simulateDiagram(d, DEFAULT_SIMULATION_INPUT);
    expect(sim.totalCurrentMa).toBeLessThan(0.01);
    expect(sim.boardStates.p?.active).toBe(false);
    expect(sim.boardStates.p?.detail).not.toMatch(/BEEP/);
    expect(buildContinuityGraph(d, DEFAULT_SIMULATION_INPUT).walk(["p.A"]).refs.has("p.B")).toBe(false);
  });

  it.each(["closed", "open"])("keeps manual fuse state %s consistent in power topology and DC", contactState => {
    const d = normalizeWiringSpec({ title: "Fuse continuity", boards: [
      { id: "s", kind: "battery", voltage: "5V" }, { id: "f", ...preset("fuse-resettable"), props: { contactState } },
      { id: "r", kind: "resistor", props: { resistanceOhms: 1000 } },
    ], wires: [{ from: "s.POS", to: "f.A" }, { from: "f.B", to: "r.A" }, { from: "r.B", to: "s.NEG" }] });
    const sim = simulateDiagram(d, DEFAULT_SIMULATION_INPUT), closed = contactState === "closed";
    expect(buildPowerGraph(d, DEFAULT_SIMULATION_INPUT).walk(["f.A"]).refs.has("f.B")).toBe(closed);
    if (closed) expect(sim.totalCurrentMa).toBeGreaterThan(4.5);
    else expect(sim.totalCurrentMa).toBeLessThan(0.01);
  });

  it("sets independent joystick divider positions and keeps the push contact separate", () => {
    const d = normalizeWiringSpec({ title: "Joystick static dividers", boards: [
      { id: "s", kind: "battery", voltage: "3.3V" }, { id: "j", ...preset("joystick-dual-10k"), props: { xPct: 25, yPct: 75 } },
    ], wires: [{ from: "s.POS", to: "j.VCC" }, { from: "s.NEG", to: "j.GND" }] });
    const sim = simulateDiagram(d, DEFAULT_SIMULATION_INPUT);
    expect(sim.pinVoltages["j.X"]).toBeCloseTo(0.825, 2);
    expect(sim.pinVoltages["j.Y"]).toBeCloseTo(2.475, 2);
    expect(buildContinuityGraph(d, DEFAULT_SIMULATION_INPUT).walk(["j.SW"]).refs.has("j.GND")).toBe(false);
    const pressed = { ...DEFAULT_SIMULATION_INPUT, switchClosed: { j: true } };
    expect(buildContinuityGraph(d, pressed).walk(["j.SW"]).refs.has("j.GND")).toBe(true);
  });

  it("computes the declared Wheatstone imbalance without inventing a weight measurement", () => {
    const d = normalizeWiringSpec({ title: "Bridge imbalance", boards: [
      { id: "s", kind: "battery", voltage: "5V" }, { id: "lc", ...preset("load-cell-bridge-350"), props: { imbalancePct: 0.1 } },
    ], wires: [{ from: "s.POS", to: "lc.E_PLUS" }, { from: "s.NEG", to: "lc.E_MINUS" }] });
    const sim = simulateDiagram(d, DEFAULT_SIMULATION_INPUT), excitation = sim.pinVoltages["lc.E_PLUS"]! - sim.pinVoltages["lc.E_MINUS"]!;
    expect(sim.pinVoltages["lc.S_PLUS"]!).toBeCloseTo(excitation * 0.5005, 2);
    expect(sim.pinVoltages["lc.S_MINUS"]!).toBeCloseTo(excitation * 0.4995, 2);
    expect(sim.boardStates.lc?.detail).toMatch(/Bridge/);
    expect(sim.boardStates.lc?.detail).not.toMatch(/grams|kg|weight/i);
  });

  it.each([10, 100])("uses an inductor's %sohm declared DC resistance without an automatic short", windingOhms => {
    const d = normalizeWiringSpec({ title: "Inductor DCR", boards: [
      { id: "s", kind: "battery", voltage: "1V" },
      { id: "l", ...preset("inductor-dc-reference"), props: { windingOhms } },
    ], wires: [{ from: "s.POS", to: "l.A" }, { from: "s.NEG", to: "l.B" }] });
    const sim = simulateDiagram(d, DEFAULT_SIMULATION_INPUT), drop = sim.pinVoltages["l.A"]! - sim.pinVoltages["l.B"]!;
    expect(sim.totalCurrentMa).toBeCloseTo(drop / windingOhms * 1000, 1);
    const bare = normalizeWiringSpec({ title: "DCR continuity", boards: [{ id: "l", ...preset("inductor-dc-reference"), props: { windingOhms } }] });
    expect(buildContinuityGraph(bare, DEFAULT_SIMULATION_INPUT).walk(["l.A"]).refs.has("l.B")).toBe(windingOhms < 50);
  });
});
