import { expect, it } from "vitest";
import { createDraftStorage } from "../draftStorage.js";
import type { Pending } from "../sharedSync.js";

it("keeps each view's local draft and does not delete another view's newer work", () => {
  const entries = new Map<string, string>();
  const storage: Storage = { get length() { return entries.size; }, key: (index) => [...entries.keys()][index] ?? null,
    getItem: (key) => entries.get(key) ?? null, setItem: (key, value) => { entries.set(key, value); },
    removeItem: (key) => { entries.delete(key); }, clear: () => entries.clear() };
  const first = createDraftStorage(storage, "first");
  const state: Pending = { expectedRevision: 1, state: { wiredKeys: [], colorOverrides: {}, specOverride: { id: "a", title: "A", boards: [] } } };
  first.set("a", state);
  const second = createDraftStorage(storage, "second");
  expect(second.get("a")).toMatchObject(state);
  second.set("a", state);
  first.set("a", { ...state, expectedRevision: 2 });
  second.set("a", null);
  expect(entries.size).toBe(1);
  expect([...entries.values()][0]).toContain('"expectedRevision":2');
  const reopened = createDraftStorage(storage, "reopened");
  expect(reopened.get("a")?.expectedRevision).toBe(2);
  reopened.set("a", null);
  expect(entries.size).toBe(0);
});
