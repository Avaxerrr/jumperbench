import { describe, expect, it } from "vitest";
import {
  boardToLibrarySpec, computeDiagram, getBoardSilhouetteStyle, normalizeWiringSpec,
  renderBoardSilhouetteMarkup, resolveBoardSilhouette,
} from "../index.js";
import { getPcbPalette } from "../silhouettes/pcbPalette.js";

const make = (color: string, visual = "controller-header") => normalizeWiringSpec({
  title: "Board appearance", boards: [{ id: "m", kind: "mcu", visual, color }],
});

const luminance = (hex: string) => {
  const channels = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return channels.reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
};
const contrast = (a: string, b: string) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);

describe("source-colored board and package overviews", () => {
  it.each(["#F5F5F5", "#23252B", "#166534", "#1E40AF", "#C81E1E", "#808080"])("renders %s consistently in both themes with readable body and header labels", color => {
    const d = make(color), b = d.boards[0]!, pb = computeDiagram(d).boards[0]!;
    const p = getPcbPalette(b);
    expect(contrast(p.body, p.text)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.header, p.text)).toBeGreaterThanOrEqual(4.5);
    for (const theme of ["light", "dark"] as const) {
      const svg = renderBoardSilhouetteMarkup(pb, theme);
      expect(svg).toContain(`fill="${color}"`);
      expect(getBoardSilhouetteStyle(b, theme).pinLabelColor).toBe(p.text);
      expect(svg).not.toContain('fill="#0B5330"');
    }
  });

  it.each(["xiao-overview", "sbc-header", "sbc-dual-header", "sbc-beaglebone", "esp32-devkitc", "esp32-c6-devkitc", "esp32-p4-function", "esp32-c3-supermini", "seeed-xiao", "esp32-s3", "esp32-devkit", "arduino-nano", "arduino-uno", "rpi-pico", "breakout", "display", "generic", "module-overview"])("%s honors an explicit mask color instead of a hardcoded family color", visual => {
    const pb = computeDiagram(make("#C81E1E", visual)).boards[0]!;
    for (const theme of ["light", "dark"] as const) expect(renderBoardSilhouetteMarkup(pb, theme)).toContain('fill="#C81E1E"');
  });

  it("treats invalid color markup as data rather than executable SVG", () => {
    const bad = '#fff" onload="alert(1)';
    const pb = computeDiagram(make(bad)).boards[0]!;
    expect(renderBoardSilhouetteMarkup(pb, "light")).not.toContain(bad);
    expect(renderBoardSilhouetteMarkup(pb, "light")).not.toContain("onload");
  });

  it("uses a neutral default instead of asserting an unknown green PCB", () => {
    expect(getPcbPalette({}).body).toBe("#334155");
    expect(getPcbPalette({ color: "#fff" }).text).toBe("#000000");
  });

  it.each(["A4988 Stepper Motor Driver", "DRV8833 H-bridge", "TB6612 Motor Driver"])("does not misidentify %s as an L298N board", name => {
    const d = normalizeWiringSpec({ title: "Exact driver identity", boards: [{ id: "driver", name, kind: "module" }] });
    expect(resolveBoardSilhouette(d.boards[0]!)).not.toBe("motor-l298n");
    expect(renderBoardSilhouetteMarkup(computeDiagram(d).boards[0]!, "dark")).not.toContain("L298N");
  });

  it("retains the actual L298N-specific drawing for its own named module", () => {
    const d = normalizeWiringSpec({ title: "L298N", boards: [{ id: "driver", name: "L298N Motor Driver", kind: "module" }] });
    expect(resolveBoardSilhouette(d.boards[0]!)).toBe("motor-l298n");
  });

  it("draws a source-colored carrier reference without invented heatsinks or mounting holes", () => {
    const d = make("#15803D", "module-overview"), svg = renderBoardSilhouetteMarkup(computeDiagram(d).boards[0]!, "dark");
    expect(svg).toContain('fill="#15803D"');
    expect(svg).toContain("NOT TO SCALE");
    expect(svg).not.toMatch(/<circle|L298N|qfn|jb-pcb-sheen/);
  });

  it.each(["ic-package", "package-reference"])("%s draws a package reference without a fabricated carrier or mounting holes", visual => {
    const d = make("#27272A", visual), pb = computeDiagram(d).boards[0]!;
    expect(resolveBoardSilhouette(pb.board)).toBe(visual);
    const svg = renderBoardSilhouetteMarkup(pb, "dark");
    expect(svg).toContain('data-package-overview="true"');
    expect(svg).toContain("NOT TO SCALE");
    expect(svg).not.toMatch(/<circle|jb-pcb-sheen|jb-board-connector|BOOTSEL/);
  });

  it("preserves contact identities, electrical metadata and wire endpoints across appearance changes", () => {
    const spec = { title: "Same wiring", boards: [{ id: "m", template: "raspberrypi/pico-2" }, { id: "r", kind: "resistor" }], wires: [{ from: "m.GP0", to: "r.A" }] };
    const original = normalizeWiringSpec(spec), changed = normalizeWiringSpec({ ...spec, boards: [{ ...spec.boards[0]!, color: "#F5F5F5" }, spec.boards[1]!] });
    expect(changed.boards[0]!.pins).toEqual(original.boards[0]!.pins);
    expect(changed.boards[0]!.voltage).toEqual(original.boards[0]!.voltage);
    expect(computeDiagram(changed).wires[0]!.points).toEqual(computeDiagram(original).wires[0]!.points);
    const saved = boardToLibrarySpec(changed.boards[0]!);
    const restored = normalizeWiringSpec({ title: "Restored", boards: [{ ...saved, id: "m" }] });
    expect(restored.boards[0]!.color).toBe("#F5F5F5");
  });
});
