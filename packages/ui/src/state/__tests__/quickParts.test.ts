// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { quickPreferences, rememberPart, saveQuickPreferences } from "../quickParts.js";

it("keeps eight distinct recent choices and persists only identifiers with independent favorites", () => {
  saveQuickPreferences({ favorites: ["cmp:9"], recent: [] });
  for (let i = 0; i < 10; i++) rememberPart({ catalogId: String(i) }, []);
  rememberPart({ catalogId: "5" }, []);
  const spec = { name: "Private component", catalogId: "9" };
  rememberPart(spec, [{ spec, label: "Saved", id: "user1", savedAt: "2026-01-01T00:00:00Z" }]);
  expect(quickPreferences()).toEqual({
    recent: ["lib:user1", "cmp:5", "cmp:9", "cmp:8", "cmp:7", "cmp:6", "cmp:4", "cmp:3"],
    favorites: ["cmp:9"],
  });
  expect(localStorage.getItem("jumperbench.quickParts.v1")).not.toContain(spec.name);
  saveQuickPreferences({ ...quickPreferences(), recent: [] });
  expect(quickPreferences()).toEqual({ favorites: ["cmp:9"], recent: [] });
});
