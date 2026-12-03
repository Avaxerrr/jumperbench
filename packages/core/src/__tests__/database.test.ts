import { describe, expect, it } from "vitest";
import {
  computeDiagram,
  getAllComponentTemplates,
  getBoardProfile,
  listBoardDatabaseEntries,
  normalizeWiringSpec,
  PART_CATEGORIES,
  renderDiagramSvg,
  simulateDiagram,
  DEFAULT_SIMULATION_INPUT,
} from "../index.js";

const VALID_CATEGORY_IDS = new Set<string>(PART_CATEGORIES.map((c) => c.id));

describe("Manufacturer Board Database & Catalog Integrity", () => {
  const entries = listBoardDatabaseEntries();
  const templates = getAllComponentTemplates();

  it("contains unique, non-empty manufacturer-scoped board IDs", () => {
    expect(entries.length).toBeGreaterThanOrEqual(15);
    const seen = new Set<string>();
    for (const entry of entries) {
      expect(entry.id).toMatch(/^[a-z0-9-]+\/[a-z0-9-]+$/);
      expect(seen.has(entry.id)).toBe(false);
      seen.add(entry.id);
      expect(entry.manufacturer.trim().length).toBeGreaterThan(0);
      expect(entry.model.trim().length).toBeGreaterThan(0);
      expect(entry.silkscreenModel.trim().length).toBeGreaterThan(0);
    }
  });

  it("hydrates, lays out, renders SVG, and simulates every board database entry cleanly", () => {
    for (const entry of entries) {
      const diagram = normalizeWiringSpec({
        title: `Test ${entry.id}`,
        boards: [
          {
            id: "dut",
            template: entry.id,
          },
        ],
        wires: [],
      });

      expect(diagram.boards).toHaveLength(1);
      const board = diagram.boards[0]!;
      expect(board.pins.length).toBeGreaterThan(0);

      // Every profile pin entry must match at least one real pin ID, label, or alias on the board
      const profile = getBoardProfile(board);
      expect(profile).not.toBeNull();
      if (profile) {
        const knownTokens = new Set<string>();
        for (const p of board.pins) {
          knownTokens.add(p.id.toUpperCase());
          knownTokens.add(p.label.toUpperCase());
          for (const a of p.aliases) knownTokens.add(a.toUpperCase());
        }
        for (const pinEntry of profile.pins) {
          const matched = pinEntry.keys.some((k) => knownTokens.has(k.toUpperCase()));
          expect(
            matched,
            `Board "${entry.id}" profile entry [${pinEntry.keys.join(", ")}] does not match any pin on the hydrated board`,
          ).toBe(true);
        }
      }

      // Must compute layout, render valid SVG (no NaN), and simulate cleanly
      const computed = computeDiagram(diagram);
      expect(computed.width).toBeGreaterThan(0);
      expect(computed.height).toBeGreaterThan(0);

      const svg = renderDiagramSvg(computed, { theme: "dark" });
      expect(svg).toContain("<svg");
      expect(svg).not.toContain("NaN");

      const sim = simulateDiagram(diagram, DEFAULT_SIMULATION_INPUT);
      expect(sim.shortCircuit).toBe(false);
      expect(Number.isFinite(sim.totalCurrentMa)).toBe(true);
    }
  });

  it("validates every built-in ComponentTemplate uses a canonical PartCategory and hydrates cleanly", () => {
    expect(templates.length).toBeGreaterThanOrEqual(30);
    const seenTemplateIds = new Set<string>();

    for (const tpl of templates) {
      expect(seenTemplateIds.has(tpl.templateId)).toBe(false);
      seenTemplateIds.add(tpl.templateId);

      // Every built-in template must strictly adhere to the 9-category PartCategory standard
      expect(
        VALID_CATEGORY_IDS.has(tpl.category),
        `Template "${tpl.templateId}" has non-canonical category "${tpl.category}"`,
      ).toBe(true);

      const diagram = normalizeWiringSpec({
        title: `Catalog ${tpl.templateId}`,
        boards: [{ id: "part1", ...tpl.spec }],
        wires: [],
      });
      const computed = computeDiagram(diagram);
      const svg = renderDiagramSvg(computed, { theme: "light" });
      expect(svg).not.toContain("NaN");
    }
  });
});
