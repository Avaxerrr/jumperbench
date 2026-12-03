import { useCallback, useEffect, useState } from "preact/hooks";
import type { Point, WiringSpecInput } from "@jumperbench/core";
import { normalizeWiringSpec } from "@jumperbench/core";

const MAX_HISTORY = 40;

interface UseCircuitHistoryOptions {
  onCommitted: (params: {
    nextSpec: WiringSpecInput;
    tabs: string[];
    positions?: Record<string, Point>;
    toastMsg?: string;
  }) => void;
  onUndoRedo: (nextSpec: WiringSpecInput, toastMsg: string) => void;
  onError: (msg: string) => void;
}

export function useCircuitHistory({
  onCommitted,
  onUndoRedo,
  onError,
}: UseCircuitHistoryOptions) {
  const [spec, setSpec] = useState<WiringSpecInput | null>(null);
  const [past, setPast] = useState<WiringSpecInput[]>([]);
  const [future, setFuture] = useState<WiringSpecInput[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);

  const resetHistory = useCallback((nextSpec: WiringSpecInput, err: string | null = null) => {
    setSpec(nextSpec);
    setPast([]);
    setFuture([]);
    setParseError(err);
  }, []);

  const commitSpec = useCallback(
    (
      updater: (curr: WiringSpecInput) => WiringSpecInput,
      options?: { positions?: Record<string, Point>; toastMsg?: string },
    ) => {
      if (!spec) return;
      const next = updater(spec);
      if (next === spec) return;
      try {
        const normalized = normalizeWiringSpec(next);
        setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), spec]);
        setFuture([]);
        setSpec(next);
        setParseError(null);
        onCommitted({
          nextSpec: next,
          tabs: normalized.tabs,
          positions: options?.positions,
          toastMsg: options?.toastMsg,
        });
      } catch (err) {
        onError(err instanceof Error ? err.message : "Could not apply edit");
      }
    },
    [onCommitted, onError, spec],
  );

  const undo = useCallback(() => {
    if (!spec || past.length === 0) return;
    const previous = past[past.length - 1]!;
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [spec, ...f.slice(0, MAX_HISTORY - 1)]);
    setSpec(previous);
    onUndoRedo(previous, "Undid last change");
  }, [onUndoRedo, past, spec]);

  const redo = useCallback(() => {
    if (!spec || future.length === 0) return;
    const next = future[0]!;
    setFuture((f) => f.slice(1));
    setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), spec]);
    setSpec(next);
    onUndoRedo(next, "Redid change");
  }, [future, onUndoRedo, spec]);

  // Global Ctrl+Z / Ctrl+Y keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [redo, undo]);

  return {
    spec,
    parseError,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    resetHistory,
    commitSpec,
    undo,
    redo,
  };
}
