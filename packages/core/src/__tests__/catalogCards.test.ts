import { describe, expect, it } from "vitest";
import {
  boardToLibrarySpec, changeCatalogVariant, checkStockChanges, computeDiagram, configureCatalogPart, defaultLayout, getAllComponentTemplates,
  getCatalogOptions, getCatalogVariantLabel, groupCatalogTemplates, normalizeWiringSpec, placeParts,
  resolveComponentProps, searchComponentTemplates, swapComponentPolarityInSpec, updateBoardInSpec, type BoardSpec,
} from "../index.js";

const all = getAllComponentTemplates();
const byId = (id: string) => all.find(t => t.templateId === id)!;
const single = (part: Omit<BoardSpec, "id">) => ({ title: "Bench", boards: [{ id: "p", ...part }] });
const preview = (part: Omit<BoardSpec, "id">) =>
  placeParts(computeDiagram(normalizeWiringSpec(single(part))), defaultLayout("Bench"))[0]!;

describe("preset families", () => {
  it("covers every stable template exactly once without losing electrical identities", () => {
    const cards = groupCatalogTemplates(all);
    expect(cards).toHaveLength(all.length - 35);
    expect(cards.filter(c => c.family)).toHaveLength(14);
    expect(cards.flatMap(c => c.variants.map(v => v.templateId)).sort()).toEqual(all.map(t => t.templateId).sort());
    for (const c of cards.filter(c => c.family)) {
      expect(new Set(c.variants.map(getCatalogVariantLabel)).size).toBe(c.variants.length);
      for (const t of c.variants) {
        const before = structuredClone(t);
        const compact = normalizeWiringSpec(single({ catalogId: t.templateId })).boards[0]!;
        const configured = normalizeWiringSpec(single(configureCatalogPart(t)));
        const actual = configured.boards[0]!;
        checkStockChanges(undefined, configured);
        expect(actual.pins).toEqual(compact.pins);
        expect(actual.powerProfile).toEqual(compact.powerProfile);
        expect(resolveComponentProps(actual)).toEqual(resolveComponentProps(compact));
        const other = c.variants.find(v => v !== t)!;
        const saved = single(boardToLibrarySpec(actual));
        const changed = changeCatalogVariant(saved, "p", other.templateId);
        expect(changed.boards[0]?.catalogId).toBe(other.templateId);
        expect(t).toEqual(before);
      }
    }
  });

  it.each([
    ["10k resistor", "resistor-10k"], ["blue LED", "led-blue"], ["EMAX 2207 1900KV", "emax/eco-ii-2207-1900kv"],
    ["LiPo 6S", "battery-lipo-6s"], ["LM7812", "ti/lm7812-to220"],
  ])("selects the matching variant for %s", (query, catalogId) => {
    const cards = groupCatalogTemplates(searchComponentTemplates(query));
    expect(cards[0]?.template.templateId).toBe(catalogId);
    expect(cards[0]?.variants.length).toBeGreaterThan(1);
  });

  it("hydrates customized properties, color and package estimates", () => {
    const led = configureCatalogPart(byId("led-red"), { color: "Blue", diameterMm: 3 });
    expect(led).toMatchObject({ value: "Blue", props: { color: "Blue", forwardVoltageV: 3.2 } });
    expect(preview(led)).toMatchObject({ width: 3, depth: 3, height: 5 });
    const custom = configureCatalogPart(byId("led-red"), { color: "#deeeee", diameterMm: 10, forwardVoltageV: 2.8 });
    expect(preview(custom)).toMatchObject({ width: 10, value: "#DEEEEE" });
    expect(custom.props?.forwardVoltageV).toBe(2.8);
    const resistor = configureCatalogPart(byId("resistor-330"), { resistanceOhms: 6800, powerWatts: "1" });
    expect(resistor).toMatchObject({ name: "Resistor", value: "6.8kΩ" });
    expect(preview(resistor)).toMatchObject({ width: 11 });
    const film = configureCatalogPart(byId("capacitor-100uf"), { capacitanceUf: 0.22, capType: "film" });
    expect(film).toMatchObject({ value: "220nF", polarized: false });
    expect(preview(film).model).toBe("box");
    const battery = configureCatalogPart(byId("battery-lipo-4s"), { capacityMah: 2200 });
    expect(battery).toMatchObject({ voltage: "14.8V", props: { capacityMah: 2200 } });
    expect(preview(battery)).toMatchObject({ height: 24 });
    const pack = changeCatalogVariant(single(battery), "p", "battery-lipo-6s");
    expect(pack.boards[0]).toMatchObject({ voltage: "22.2V", props: { capacityMah: 2200 } });
    expect(getCatalogOptions({ ...byId("resistor-330"), spec: resistor })[0]?.value).toBe(6800);
    expect(() => configureCatalogPart(byId("resistor-330"), { resistanceOhms: -1 })).toThrow(/Resistance/);
    expect(() => configureCatalogPart(byId("led-red"), { diameterMm: 999 })).toThrow(/Diameter/);
  });

  it("applies the new winding's ratings, preserves owner naming and rotation, and rejects unrelated presets", () => {
    const spec = single({ ...configureCatalogPart(byId("emax/eco-ii-2207-1700kv")), name: "Front left", rotation: 90 });
    const updated = changeCatalogVariant(spec, "p", "emax/eco-ii-2207-2400kv");
    expect(updated.boards[0]).toMatchObject({ name: "Front left", rotation: 90, props: { kv: 2400, peakA: 43, supply: "3–4S" } });
    expect(updated.boards[0]?.powerProfile).toEqual(byId("emax/eco-ii-2207-2400kv").spec.powerProfile);
    expect(spec.boards[0]?.props?.kv).toBe(1700);
    expect(() => changeCatalogVariant(spec, "p", "led-blue")).toThrow(/same catalog family/);
  });

  it("keeps endpoints or rejects the entire change when a wired pin disappears", () => {
    const spec = { ...single({ catalogId: "barrel-jack-5521-switched" }), wires: [{ from: "p.NC", to: "p.CENTER" }] };
    expect(() => changeCatalogVariant(spec, "p", "barrel-jack-5521")).toThrow(/NC/);
    expect(changeCatalogVariant(spec, "p", "barrel-jack-5525-switched").wires).toEqual(spec.wires);
  });

  it("retains polarity, rotation and explicit properties through preset and value edits", () => {
    const selected = single({ ...configureCatalogPart(byId("led-green")), rotation: 270, name: "D1" });
    const swapped = swapComponentPolarityInSpec(selected, "p");
    const updated = changeCatalogVariant(swapped, "p", "led-blue");
    const next = updateBoardInSpec(updated, "p", { value: "#AB1234", props: { forwardVoltageV: 2.4 } });
    const b = normalizeWiringSpec(next).boards[0]!;
    expect(b.pins.map(p => p.id)).toEqual(["K", "A"]);
    expect(b).toMatchObject({ rotation: 270, name: "D1", value: "#AB1234",
      props: { color: "#AB1234", forwardVoltageV: 2.4 } });
    const r = single(configureCatalogPart(byId("resistor-220"), { powerWatts: 1 }));
    const changed = updateBoardInSpec(r, "p", { value: "4.7kΩ" });
    expect(changed.boards[0]?.props).toMatchObject({ resistanceOhms: 4700, powerWatts: "1" });
  });

  it("syncs property edits even on compact catalogId-only boards", () => {
    const edited = (catalogId: string, props: Record<string, string | number>) =>
      updateBoardInSpec(single({ catalogId }), "p", { props }).boards[0];
    expect(edited("led-red", { color: "Blue" })).toMatchObject({ value: "Blue", props: { forwardVoltageV: 3.2 } });
    expect(edited("resistor-220", { resistanceOhms: 12000 })).toMatchObject({ value: "12kΩ" });
    expect(edited("capacitor-100uf", { capType: "ceramic" })).toMatchObject({ polarized: false });
  });
});
