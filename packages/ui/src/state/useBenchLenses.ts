import { useCallback, useMemo, useState } from "preact/hooks";
import type { ComputedDiagram } from "@jumperbench/core";
import { traceElectricalNet } from "@jumperbench/core";

export type BenchLens = "workbench" | "build" | "trace";

interface UseBenchLensesOptions {
  computed: ComputedDiagram | null;
  wiredKeys: Set<string>;
  toggleWireChecked: (stableKey: string) => void;
  onClearSelection: () => void;
  onResetTabToAll: () => void;
  showToast: (msg: string) => void;
}

export function useBenchLenses({
  computed,
  wiredKeys,
  toggleWireChecked,
  onClearSelection,
  onResetTabToAll,
  showToast,
}: UseBenchLensesOptions) {
  const [lens, setLensState] = useState<BenchLens>("workbench");
  const [buildStepIndex, setBuildStepIndex] = useState<number>(0);
  const [tracedPinRef, setTracedPinRef] = useState<string | null>(null);
  const [traceThroughPassives, setTraceThroughPassives] = useState<boolean>(true);

  // Ordered wires for Guided Build Mode: Power First wires first, then signals
  const buildOrderedWires = useMemo(() => {
    if (!computed) return [];
    const power = computed.wires.filter((w) => w.wire.isPower);
    const signal = computed.wires.filter((w) => !w.wire.isPower);
    return [...power, ...signal];
  }, [computed]);

  const setLens = useCallback(
    (nextLens: BenchLens) => {
      setLensState(nextLens);
      onClearSelection();
      if (nextLens === "build") {
        const firstTodo = buildOrderedWires.findIndex(
          (w) => !wiredKeys.has(w.wire.stableKey),
        );
        setBuildStepIndex(firstTodo >= 0 ? firstTodo : 0);
        onResetTabToAll();
      } else if (nextLens !== "trace") {
        setTracedPinRef(null);
      }
    },
    [buildOrderedWires, onClearSelection, onResetTabToAll, wiredKeys],
  );

  const markCurrentBuildWireAndNext = useCallback(() => {
    const curr = buildOrderedWires[buildStepIndex];
    if (!curr) return;
    if (!wiredKeys.has(curr.wire.stableKey)) {
      toggleWireChecked(curr.wire.stableKey);
    }
    if (buildStepIndex < buildOrderedWires.length - 1) {
      setBuildStepIndex((i) => Math.min(buildOrderedWires.length - 1, i + 1));
    } else {
      showToast("All wires built! Double-check power before plugging in USB.");
    }
  }, [buildOrderedWires, buildStepIndex, showToast, toggleWireChecked, wiredKeys]);

  const activeTrace = useMemo(() => {
    if (lens !== "trace" || !tracedPinRef || !computed) return null;
    return traceElectricalNet(computed.diagram, tracedPinRef, {
      throughPassives: traceThroughPassives,
    });
  }, [computed, lens, traceThroughPassives, tracedPinRef]);

  return {
    lens,
    setLens,
    buildOrderedWires,
    buildStepIndex,
    setBuildStepIndex,
    markCurrentBuildWireAndNext,
    tracedPinRef,
    setTracedPinRef,
    traceThroughPassives,
    setTraceThroughPassives,
    activeTrace,
  };
}
