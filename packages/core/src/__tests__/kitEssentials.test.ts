import { describe, expect, it } from "vitest";
import {
  computeDiagram, DEFAULT_SIMULATION_INPUT, defaultLayout, getCatalogReference, getPartDefinition,
  getPartPowerSupport, normalizeWiringSpec, placeParts, renderDiagramSvg, searchComponentTemplates,
  simulateDiagram, type BoardSpec,
} from "../index.js";
import { buildContinuityGraph } from "../parts/connectivity.js";

const input = { ...DEFAULT_SIMULATION_INPUT, powered: true, requireExplicitPowerSource: true };
const one = (catalogId: string, props?: BoardSpec["props"]) =>
  normalizeWiringSpec({ title: "Kit", boards: [{ id: "p", catalogId, props }] });
const body = (catalogId: string, props?: BoardSpec["props"]) =>
  placeParts(computeDiagram(one(catalogId, props)), defaultLayout(""))[0];

describe("DC input sockets and mechanical contacts", () => {
  it.each(["5521", "5525"].flatMap(size => ["", "-switched"].map(suffix => ({ size, suffix }))))(
    "disconnects both plug contacts and switches only the sleeve on $size$suffix", ({ size, suffix }) => {
      for (const plug of ["in", "out"]) {
        const d = normalizeWiringSpec({ title: "Plug", boards: [
          { id: "s", catalogId: "bench-psu", props: { barrelVoltageV: 5, dcVoltageV: 12 } },
          { id: "j", catalogId: "barrel-jack-" + size + suffix, props: { plug } },
          { id: "r", kind: "resistor", props: { resistanceOhms: 1000 } },
        ], wires: [
          { from: "s.DC_OUT", to: "j.DC_IN" }, { from: "j.CENTER", to: "r.A" }, { from: "r.B", to: "j.SLEEVE" },
        ] });
        const j = d.boards[1]!;
        expect(j.props?.innerMm).toBe(size === "5521" ? 2.1 : 2.5);
        expect(j.pins.some(p => p.id === "NC")).toBe(Boolean(suffix));
        const graph = buildContinuityGraph(d, input);
        expect(graph.walk(["j.SLEEVE"]).refs.has("j.NC")).toBe(Boolean(suffix) && plug === "out");
        expect(graph.walk(["j.DC_IN"]).refs.has("j.CENTER")).toBe(plug === "in");
        expect(simulateDiagram(d, input).boardStates.r?.currentMa).toBeCloseTo(plug === "in" ? 5 : 0, 1);
        expect(renderDiagramSvg(computeDiagram(d))).toContain('data-physical-package="dc-jack"');
      }
    });

  it.each([true, false])("keeps tactile pairs independent until pressed and toggles tilt with input %s", closed => {
    const state = { ...input, switchClosed: { p: closed } };
    const walk = buildContinuityGraph(one("button-tactile-4pin"), state);
    expect(walk.walk(["p.A1"]).refs.has("p.A2")).toBe(true);
    expect(walk.walk(["p.B1"]).refs.has("p.B2")).toBe(true);
    expect(walk.walk(["p.A2"]).refs.has("p.B2")).toBe(closed);
    expect(buildContinuityGraph(one("switch-tilt"), state).walk(["p.A"]).refs.has("p.B")).toBe(closed);
  });
});

describe("component packages and catalog provenance", () => {
  it("treats IC as a category rather than matching any word ending in ic", () => {
    expect(searchComponentTemplates("ic 555").map(t => t.templateId)).toEqual(["ti/ne555p-pdip8", "ti/tlc555cp-pdip8"]);
    expect(searchComponentTemplates("ICs").every(t => t.category === "ic")).toBe(true);
  });

  it("matches physical variants without moving electrical terminals", () => {
    expect(body("resistor-220", { powerWatts: 2 })).toMatchObject({ width: 15, height: 5 });
    expect(body("capacitor-100uf", { capType: "film", bodyWidthMm: 12, bodyDepthMm: 3, bodyHeightMm: 7 }))
      .toMatchObject({ model: "box", width: 12, depth: 3, height: 7 });
    expect(body("trimmer-10k")).toMatchObject({ model: "trimmer" });
    expect(body("potentiometer-10k")).toMatchObject({ model: "rotary" });
    expect(body("transistor-npn", { package: "TO-220" })).toMatchObject({ model: "to220" });
    for (const pinout of ["B-E-C", "B-C-E", "E-B-C", "E-C-B", "C-B-E", "C-E-B"]) {
      const b = one("transistor-npn", { pinout }).boards[0]!;
      expect(getPartDefinition(b)?.terminals?.order?.(b)).toEqual(pinout.split("-"));
    }
    expect(one("rgb-led-4pin-common-anode").boards[0]!.pinsBySide.bottom.map(p => p.id)).toEqual(["R", "COM", "G", "B"]);
  });

  it("exposes datasheets and differentiates optical references from modeled diode junctions", () => {
    for (const id of ["vishay/tept4400", "vishay/tsop38238", "vishay/tsal6200", "diode-1n4148"]) {
      const t = searchComponentTemplates(id).find(t => t.templateId === id)!;
      expect(getCatalogReference(t)).toMatchObject({ manufacturer: "Vishay", datasheetUrl: expect.stringMatching(/^https:\/\/www\.vishay\.com\//) });
      const b = one(id).boards[0]!;
      if (id === "vishay/tsop38238") expect(b.pins.map(p => p.id)).toEqual(["OUT", "GND", "VS"]);
      if (id === "vishay/tept4400") expect(b.pins.map(p => p.id)).toEqual(["C", "E"]);
      expect(getPartPowerSupport(b).status === "reference").toBe(b.kind === "optical-sensor");
    }
    expect(getCatalogReference(searchComponentTemplates("barrel-jack-5521")[0]!)).toBeUndefined();
  });
});
