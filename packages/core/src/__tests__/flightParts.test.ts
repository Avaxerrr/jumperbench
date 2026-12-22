import { describe, expect, it } from "vitest";
import {
  boardToLibrarySpec, buildContinuityGraph, checkStockChanges, computeDiagram, DEFAULT_SIMULATION_INPUT,
  defaultLayout, getBoardDatabaseEntry, getComponentGuide, getPartPowerSupport, normalizeWiringSpec,
  placeParts, renderDiagramSvg, resolveComponentProps, searchComponentTemplates, simulateDiagram,
} from "../index.js";
import { getPartCapabilities, getPartPowerSources } from "../parts/registry.js";

const speedFc = "speedybee/f405-v4", speedEsc = "speedybee/bls-55a";
const blitzFc = "iflight/blitz-f7-v1-2", blitzEsc = "iflight/blitz-e55s";
const manufacturers = [speedFc, speedEsc, blitzFc, blitzEsc];
const ids = [...manufacturers, "fc-quad", "esc-single", "esc-4in1"];
const part = (catalogId: string) => normalizeWiringSpec({ title: "Bench", boards: [{ id: "part", catalogId }] }).boards[0]!;

describe("flight stack catalog", () => {
  it.each(ids)("discovers %s and preserves terminals without claiming power or firmware support", catalogId => {
    const b = part(catalogId);
    expect(searchComponentTemplates("drone FPV").some(t => t.templateId === catalogId)).toBe(true);
    expect(getPartPowerSupport(b)).toMatchObject({ status: "reference", complete: false });
    expect(getPartPowerSources(b)).toEqual([]);
    expect(getPartCapabilities(b)).toMatchObject({ simulation: "reference", firmwareExport: false, hardwareAdapter: null });
    const again = normalizeWiringSpec({ title: "Reopen", boards: [{ ...boardToLibrarySpec(b), id: "part" }] });
    expect(again.boards[0]!.pins).toEqual(b.pins);
    checkStockChanges(undefined, again);
    const scene = computeDiagram(again);
    for (const theme of ["dark", "light"] as const) {
      const svg = renderDiagramSvg(scene, { theme });
      expect(svg).not.toMatch(/NaN|Infinity/);
      expect(svg).toContain(b.kind === "esc" ? "data-esc" : "PINOUT OVERVIEW");
    }
    if (manufacturers.includes(catalogId)) {
      const entry = getBoardDatabaseEntry(catalogId)!;
      expect(entry.datasheetUrl).toMatch(/^https:.*\.pdf$/);
      expect(entry.profile.pins.map(p => p.keys[0]).sort()).toEqual(b.pins.map(p => p.id).sort());
      expect(getComponentGuide(b)?.properties).toEqual([]);
    } else {
      expect(getComponentGuide(b)?.properties.length).toBeGreaterThan(0);
    }
  });

  it("uses the terminal order from each manufacturer's own drawing", () => {
    const stack = (id: string) => part(id).pinsBySide.left.map(p => p.id);
    expect(stack(speedFc)).toEqual(["GND", "BAT", "M1", "M2", "M3", "M4", "CUR", "TEL"]);
    expect(stack(speedEsc)).toEqual(["NC", "CUR", "S4", "S3", "S2", "S1", "VBAT", "GND"]);
    expect(stack(blitzFc)).toEqual(["R6", "CUR", "M4", "M3", "M2", "M1", "BAT", "BAT_2", "GND", "GND_2"]);
    expect(stack(blitzEsc)).toEqual(["GND", "GND_2", "VBAT", "VBAT_2", "S1", "S2", "S3", "S4", "CUR", "LED"]);
    expect(part(speedEsc).pins.find(p => p.id === "NC")?.unused).toBe(true);
    expect(part(blitzEsc).pins.find(p => p.id === "LED")).toMatchObject({ unused: true, note: expect.stringContaining("conflict") });
    const profile = getBoardDatabaseEntry(blitzEsc)!.profile;
    expect(profile.gpioMaxCurrent).toBe("No GPIO outputs modeled.");
    expect(profile.notes.join(" ")).toMatch(/55 A.*45 A/);
  });

  it.each([[speedFc, speedEsc], [blitzFc, blitzEsc]] as const)("maintains phase, signal and supply isolation on %s and %s", (fc, esc) => {
    const positions = [1, 2, 3, 4];
    const d = normalizeWiringSpec({ title: "Quad wiring",
      boards: [{ id: "fc", catalogId: fc }, { id: "esc", catalogId: esc, rotation: 90 },
        ...positions.map(n => ({ id: "motor" + n, catalogId: "motor-brushless" }))],
      wires: [
        { from: "esc.VBAT", to: "fc.BAT" }, { from: "esc.GND", to: "fc.GND" },
        { from: "esc.CUR", to: "fc.CUR" },
        ...positions.flatMap(n => [{ from: "fc.M" + n, to: "esc.S" + n },
          ...["U", "V", "W"].map(phase => ({ from: "esc." + phase + n, to: "motor" + n + "." + phase }))]),
      ],
    });
    checkStockChanges(undefined, d);
    expect(computeDiagram(d).wires).toHaveLength(19);
    const net = (ref: string) => buildContinuityGraph(d, DEFAULT_SIMULATION_INPUT).walk([ref]).refs;
    expect(net("esc.BAT_POS").has("fc.BAT")).toBe(true);
    expect(net("esc.BAT_NEG").has("fc.GND")).toBe(true);
    expect(net("esc.BAT_POS").has("fc.GND")).toBe(false);
    expect(net("fc.5V").has("fc.BAT")).toBe(false);
    if (fc === blitzFc) {
      expect(net("esc.VBAT_2").has("fc.BAT_2")).toBe(true);
      expect(net("esc.GND_2").has("fc.GND_2")).toBe(true);
    }
    for (const n of positions) {
      expect(net("fc.M" + n)).toEqual(new Set(["fc.M" + n, "esc.S" + n]));
      for (const phase of ["U","V","W"]) {
        expect(net("esc." + phase + n)).toEqual(new Set(["esc." + phase + n, "motor" + n + "." + phase]));
      }
    }
    expect(simulateDiagram(d, DEFAULT_SIMULATION_INPUT).shortCircuit).toBe(false);
  });

  it("keeps generic ESC settings and phase pins distinct from manufacturer profiles", () => {
    const d = normalizeWiringSpec({ title: "Single", boards: [{ id: "esc", catalogId: "esc-single",
      props: { protocol: "PWM", ratedCurrent: "20 A" } }] });
    expect(resolveComponentProps(d.boards[0]!)).toMatchObject({ protocol: "PWM", ratedCurrent: "20 A" });
    expect(d.boards[0]!.pins.map(p => p.id)).toEqual(["BAT_POS","BAT_NEG","SIG","GND","U","V","W"]);
    expect(buildContinuityGraph(d, DEFAULT_SIMULATION_INPUT).walk(["esc.BAT_NEG"]).refs).toEqual(new Set(["esc.BAT_NEG", "esc.GND"]));
    expect(part("esc-4in1").pinsBySide.right).toHaveLength(12);
  });

  it("keeps dimensions and provenance independent from the presence of a wiring diagram", () => {
    const d = normalizeWiringSpec({ title: "Envelopes", boards: manufacturers.map((catalogId, n) => ({ id: "p" + n, catalogId })) });
    const bodies = placeParts(computeDiagram(d), defaultLayout(d.title));
    expect(bodies.find(p => p.id === "p0")).toMatchObject({ width: 39.4, depth: 41.6, height: 7.8, accuracy: "manufacturer" });
    expect(bodies.find(p => p.id === "p1")).toMatchObject({ width: 44, depth: 45.6, height: 8, accuracy: "manufacturer" });
    expect(bodies.find(p => p.id === "p2")).toMatchObject({ accuracy: "estimated" });
    expect(bodies.find(p => p.id === "p3")).toMatchObject({ accuracy: "estimated" });
  });
});
