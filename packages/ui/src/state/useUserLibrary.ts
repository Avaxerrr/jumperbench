import { useCallback, useState } from "preact/hooks";
import type { BoardSpec, NormalizedBoard, SavedLibraryItem } from "@jumperbench/core";
import { boardToLibrarySpec, normalizeWiringSpec, SavedLibraryItemSchema } from "@jumperbench/core";
import type { JumperBenchBridge } from "../bridge/types.js";

function makeSlugId(name: string): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 32) || "custom-board";
  return `${base}-${Date.now().toString(36).slice(-4)}`;
}

export function useUserLibrary(
  bridge: JumperBenchBridge,
  showToast: (msg: string) => void,
) {
  const [items, setItems] = useState<SavedLibraryItem[]>(() =>
    bridge.loadLocalLibrary(),
  );

  const hydrateLibrary = useCallback(
    (incoming?: SavedLibraryItem[]) => {
      const local = bridge.loadLocalLibrary();
      if (!incoming || incoming.length === 0) {
        if (local.length > 0) setItems(local);
        return;
      }
      // Merge server + local by id, preferring newest savedAt
      const map = new Map<string, SavedLibraryItem>();
      for (const item of local) map.set(item.id, item);
      for (const item of incoming) {
        const existing = map.get(item.id);
        if (!existing || item.savedAt >= existing.savedAt) {
          map.set(item.id, item);
        }
      }
      const merged = Array.from(map.values()).sort((a, b) =>
        b.savedAt.localeCompare(a.savedAt),
      );
      setItems(merged);
    },
    [bridge],
  );

  const saveBoardSpecToLibrary = useCallback(
    (boardSpec: Omit<BoardSpec, "id">, labelOverride?: string) => {
      const label = (labelOverride ?? boardSpec.name ?? "Custom Board").trim();
      const pinCount =
        (boardSpec.pins?.left?.length ?? 0) +
        (boardSpec.pins?.right?.length ?? 0) +
        (boardSpec.pins?.top?.length ?? 0) +
        (boardSpec.pins?.bottom?.length ?? 0);
      const description = [
        boardSpec.subtitle,
        boardSpec.voltage ?? boardSpec.value,
        pinCount > 0 ? `${pinCount} pins` : undefined,
      ]
        .filter(Boolean)
        .join(" · ");

      const entry: SavedLibraryItem = {
        id: makeSlugId(label),
        label,
        description: description || boardSpec.kind || "Custom board",
        savedAt: new Date().toISOString(),
        spec: boardSpec,
      };

      setItems((prev) => {
        // Replace existing item with identical label (case-insensitive) to avoid clutter
        const filtered = prev.filter(
          (x) => x.label.toLowerCase() !== label.toLowerCase(),
        );
        const next = [entry, ...filtered];
        void bridge.saveUserLibrary(next);
        return next;
      });
      showToast(`Saved "${label}" to My Library`);
      return entry;
    },
    [bridge, showToast],
  );

  const saveNormalizedBoardToLibrary = useCallback(
    (board: NormalizedBoard) => {
      saveBoardSpecToLibrary(boardToLibrarySpec(board), board.name);
    },
    [saveBoardSpecToLibrary],
  );

  const deleteLibraryItem = useCallback(
    (id: string) => {
      setItems((prev) => {
        const target = prev.find((x) => x.id === id);
        const next = prev.filter((x) => x.id !== id);
        void bridge.saveUserLibrary(next);
        if (target) showToast(`Removed "${target.label}" from My Library`);
        return next;
      });
    },
    [bridge, showToast],
  );

  const importLibraryJson = useCallback(
    (rawJson: string): boolean => {
      try {
        const parsed = JSON.parse(rawJson);
        const arr: unknown[] = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.items)
            ? parsed.items
            : [];
        if (arr.length === 0) {
          showToast("No valid library boards found in file");
          return false;
        }
        const valid: SavedLibraryItem[] = [];
        for (const item of arr) {
          const raw = item && typeof item === "object" ? item as Record<string, unknown> : {};
          const label = typeof raw.label === "string" ? raw.label : "";
          const result = SavedLibraryItemSchema.safeParse({ ...raw,
            id: typeof raw.id === "string" && raw.id ? raw.id : makeSlugId(label),
            savedAt: typeof raw.savedAt === "string" && raw.savedAt ? raw.savedAt : new Date().toISOString(),
          });
          if (!result.success) {
            showToast(`Invalid library board ${label || valid.length + 1}: ${result.error.issues[0]?.message ?? "invalid data"}`);
            return false;
          }
          // Validation must not turn omitted fields into instance overrides of a
          // manufacturer template (for example, default module vs the MCU kind).
          const librarySpec: Omit<BoardSpec, "id"> = { ...result.data.spec };
          const rawSpec = raw.spec as Record<string, unknown>;
          for (const key of ["kind", "visual", "position"] as const) {
            if (!Object.prototype.hasOwnProperty.call(rawSpec, key)) delete librarySpec[key];
          }
          try {
            normalizeWiringSpec({ title: "Library validation", boards: [{ ...librarySpec, id: "library-board" }] });
          } catch (error) {
            showToast(`Invalid library board ${label}: ${error instanceof Error ? error.message : "invalid terminal mapping"}`);
            return false;
          }
          valid.push({ ...result.data, spec: librarySpec });
        }
        setItems((prev) => {
          const map = new Map<string, SavedLibraryItem>();
          for (const item of prev) map.set(item.id, item);
          for (const item of valid) {
            map.set(item.id || makeSlugId(item.label), {
              ...item,
              id: item.id || makeSlugId(item.label),
              savedAt: item.savedAt || new Date().toISOString(),
            });
          }
          const next = Array.from(map.values());
          void bridge.saveUserLibrary(next);
          return next;
        });
        showToast(`Imported ${valid.length} board(s) into My Library`);
        return true;
      } catch {
        showToast("Invalid library JSON file");
        return false;
      }
    },
    [bridge, showToast],
  );

  return {
    userLibrary: items,
    hydrateLibrary,
    saveBoardSpecToLibrary,
    saveNormalizedBoardToLibrary,
    deleteLibraryItem,
    importLibraryJson,
  };
}
