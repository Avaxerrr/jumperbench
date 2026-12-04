import type { DraftStorage, Pending } from "./sharedSync.js";

/** Separate writers cannot erase each other's unconfirmed work. Adopt at most one recovery
 * record per diagram, and only remove it if it has not changed since it was read. */
export function createDraftStorage(storage: Storage, writerId: string): DraftStorage {
  const recovered = new Map<string, { key: string; raw: string } | null>();
  const written = new Map<string, Pending>();
  const prefix = "jumperbench_pending_v1:";
  const ownKey = (id: string) => `${prefix}${encodeURIComponent(id)}:${writerId}`;
  return {
    get(id) {
      if (recovered.has(id)) return null;
      const candidates: Array<{ key: string; raw: string; time: number }> = [];
      for (let index = 0; index < storage.length; index++) {
        const key = storage.key(index);
        if (!key || !(key.startsWith(`${prefix}${encodeURIComponent(id)}:`) || key === `${prefix}${id}`)) continue;
        const raw = storage.getItem(key);
        if (!raw) continue;
        try {
          const value = JSON.parse(raw) as Pending & { storedAt?: number };
          if (value.state && typeof value.expectedRevision === "number") candidates.push({ key, raw, time: value.storedAt ?? 0 });
        } catch { /* Leave unreadable recovery records untouched. */ }
      }
      candidates.sort((a, b) => b.time - a.time);
      const latest = candidates[0];
      recovered.set(id, latest ?? null);
      return latest ? JSON.parse(latest.raw) as Pending : null;
    },
    set(id, pending) {
      if (pending) {
        storage.setItem(ownKey(id), JSON.stringify({ ...pending, storedAt: Date.now() }));
        written.set(id, structuredClone(pending));
      }
      else {
        storage.removeItem(ownKey(id));
        const adopted = recovered.get(id);
        const adoptedState = adopted ? (JSON.parse(adopted.raw) as Pending).state : undefined;
        // Acknowledging a different draft must not erase the other view's original work.
        const confirmsAdopted = !written.has(id) || JSON.stringify(written.get(id)?.state) === JSON.stringify(adoptedState);
        if (adopted && confirmsAdopted && storage.getItem(adopted.key) === adopted.raw) storage.removeItem(adopted.key);
        recovered.set(id, null);
        written.delete(id);
      }
    },
  };
}
