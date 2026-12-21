import { useSimulationInput } from "./useSimulationInput.js";
import { useCallback, useMemo, useRef, useState } from "preact/hooks";
import type { ComputedDiagram, MultimeterReading, SimulationResult } from "@jumperbench/core";
import { traceConnections, type TraceScope } from "./connectionTrace.js";
import { measureMultimeter, simulateDiagram } from "@jumperbench/core";
import { groupBuildWires } from "./buildSequence.js";

export type BenchLens = "workbench" | "build";

interface UseBenchLensesOptions {
  computed: ComputedDiagram | null;
  visibleWireIds: Set<string>;
  wiredKeys: Set<string>;
  setWireChecked: (stableKey: string, checked: boolean) => void;
  onClearSelection: () => void;
  onResetTabToAll: () => void;
  onEnterBuild?: () => void;
  showToast: (msg: string) => void;
}

export function useBenchLenses({
  computed,
  visibleWireIds,
  wiredKeys,
  setWireChecked,
  onClearSelection,
  onResetTabToAll,
  onEnterBuild,
  showToast,
}: UseBenchLensesOptions) {
  const [lens, setLensState] = useState<BenchLens>("workbench");
  const [buildStepKey, setBuildStepKey] = useState<string | null>(null);
  const latestWired = useRef(wiredKeys);
  latestWired.current = wiredKeys;

  // Workbench interactive tools: Power ON/OFF (live sim), Trace Net, and 2-Probe Multimeter
  const [traceMode, setTraceModeState] = useState<boolean>(false);
  const [tracedPinRef, setTracedPinRef] = useState<string | null>(null);
  const [traceScope, setTraceScope] = useState<TraceScope>("net");
  const [traceWireId, setTraceWireId] = useState<string | null>(null);
  const startTrace = (ref: string | null, scope: TraceScope = traceScope, wireId: string | null = null) => {
    setProbeModeState(false);
    setProbeRedPin(null);
    setProbeBlackPin(null);
    setTraceModeState(true);
    setTraceScope(scope);
    setTraceWireId(wireId);
    setTracedPinRef(ref);
  };
  const { simInput, toggleSimPower, toggleSimSwitch, setSimPotPosition, cycleSimGpio, setSimGpioDrive, toggleSimMcuUsb, resetSimulationInput } = useSimulationInput(computed);
  const [probeMode, setProbeModeState] = useState<boolean>(false);
  const [probeRedPin, setProbeRedPin] = useState<string | null>(null);
  const [probeBlackPin, setProbeBlackPin] = useState<string | null>(null);

  const allBuildGroups = useMemo(() => computed ? groupBuildWires(computed) : [], [computed]);
  const buildGroups = useMemo(() => allBuildGroups.map(group => ({ ...group,
    wires: group.wires.filter(w => visibleWireIds.has(w.wire.id)),
  })).filter(group => group.wires.length > 0), [allBuildGroups, visibleWireIds]);
  const buildOrderedWires = useMemo(() => buildGroups.flatMap(group => group.wires), [buildGroups]);
  const selectedIndex = buildOrderedWires.findIndex(w => w.wire.stableKey === buildStepKey);
  const firstUnwiredIndex = buildOrderedWires.findIndex(w => !wiredKeys.has(w.wire.stableKey));
  const buildStepIndex = selectedIndex >= 0 ? selectedIndex : Math.max(0, firstUnwiredIndex);
  const setBuildStepIndex = useCallback((next: number | ((previous: number) => number)) => {
    const requested = typeof next === "function" ? next(buildStepIndex) : next;
    const index = Math.max(0, Math.min(buildOrderedWires.length - 1, requested));
    setBuildStepKey(buildOrderedWires[index]?.wire.stableKey ?? null);
  }, [buildOrderedWires, buildStepIndex]);

  const setLens = useCallback(
    (nextLens: BenchLens) => {
      setLensState(nextLens);
      onClearSelection();
      if (nextLens === "build") {
        setTraceModeState(false);
        setTracedPinRef(null);
        setProbeModeState(false);
        setProbeRedPin(null);
        setProbeBlackPin(null);
        // Entering Build clears the filter, so select against the full sequence.
        const fullSequence = allBuildGroups.flatMap(group => group.wires);
        const firstTodo = fullSequence.find(w => !wiredKeys.has(w.wire.stableKey));
        setBuildStepKey(firstTodo?.wire.stableKey ?? fullSequence[0]?.wire.stableKey ?? null);
        onResetTabToAll();
        onEnterBuild?.();
      }
    },
    [allBuildGroups, onClearSelection, onEnterBuild, onResetTabToAll, wiredKeys],
  );

  const toggleTraceMode = useCallback(() => {
    setTraceScope("net");
    setTraceWireId(null);
    setTraceModeState((prev) => {
      const next = !prev;
      if (next) {
        setProbeModeState(false);
        setProbeRedPin(null);
        setProbeBlackPin(null);
      } else {
        setTracedPinRef(null);
      }
      return next;
    });
  }, []);

  const exitTraceMode = useCallback(() => {
    setTraceModeState(false);
    setTracedPinRef(null);
  }, []);

  const exitDiagnostics = useCallback(() => {
    setTraceModeState(false);
    setTracedPinRef(null);
    setProbeModeState(false);
    setProbeRedPin(null);
    setProbeBlackPin(null);
  }, []);

  const advanceAfterChecking = useCallback((index: number, completed: Set<string>) => {
    for (let offset = 1; offset <= buildOrderedWires.length; offset++) {
      const next = (index + offset) % buildOrderedWires.length;
      const wire = buildOrderedWires[next]!;
      if (!completed.has(wire.wire.stableKey)) { setBuildStepKey(wire.wire.stableKey); return; }
    }
    if (buildOrderedWires.length) showToast(computed?.wires.some(wire => !completed.has(wire.wire.stableKey))
      ? "Shown connections are checked. Return to All to continue the circuit."
      : "All wires built! Double-check power before plugging in USB.");
  }, [buildOrderedWires, computed, showToast]);

  const toggleBuildWireChecked = useCallback((key: string, checked?: boolean) => {
    const index = buildOrderedWires.findIndex(w => w.wire.stableKey === key);
    const nextChecked = checked ?? !latestWired.current.has(key);
    const completed = new Set(latestWired.current);
    if (nextChecked) completed.add(key); else completed.delete(key);
    latestWired.current = completed;
    setWireChecked(key, nextChecked);
    if (index < 0) return;
    if (!nextChecked) setBuildStepKey(key);
    else advanceAfterChecking(index, completed);
  }, [advanceAfterChecking, buildOrderedWires, setWireChecked]);

  const markCurrentBuildWireAndNext = useCallback(() => {
    const curr = buildOrderedWires[buildStepIndex];
    if (!curr) return;
    const completed = new Set(latestWired.current); completed.add(curr.wire.stableKey);
    latestWired.current = completed;
    setWireChecked(curr.wire.stableKey, true);
    advanceAfterChecking(buildStepIndex, completed);
  }, [advanceAfterChecking, buildOrderedWires, buildStepIndex, setWireChecked]);

  const activeTrace = useMemo(() => {
    if (lens !== "workbench" || !traceMode || !tracedPinRef || !computed) return null;
    if (!computed.diagram.pinMap.has(tracedPinRef)) return null;
    return traceConnections(computed.diagram, tracedPinRef, traceScope);
  }, [computed, lens, traceMode, traceScope, tracedPinRef]);

  const simActive = lens === "workbench" && (simInput.powered || probeMode);

  const simulation: SimulationResult | null = useMemo(() => {
    if (!simActive || !computed) return null;
    return simulateDiagram(computed.diagram, simInput);
  }, [computed, simActive, simInput]);

  const toggleProbeMode = useCallback(() => {
    setProbeModeState((prev) => {
      const next = !prev;
      if (next) {
        setTraceModeState(false);
        setTracedPinRef(null);
      } else {
        setProbeRedPin(null);
        setProbeBlackPin(null);
      }
      return next;
    });
  }, []);

  const placeSimProbePin = useCallback(
    (pinRef: string) => {
      if (!probeRedPin) {
        setProbeRedPin(pinRef);
      } else if (!probeBlackPin) {
        if (pinRef === probeRedPin) {
          setProbeRedPin(null);
        } else {
          setProbeBlackPin(pinRef);
        }
      } else {
        // Third click starts a fresh red probe measurement
        setProbeRedPin(pinRef);
        setProbeBlackPin(null);
      }
    },
    [probeBlackPin, probeRedPin],
  );

  const clearSimProbes = useCallback(() => {
    setProbeRedPin(null);
    setProbeBlackPin(null);
  }, []);

  const multimeterReading: MultimeterReading | null = useMemo(() => {
    if (lens !== "workbench" || !computed || !simulation || !probeRedPin || !probeBlackPin) {
      return null;
    }
    return measureMultimeter(
      computed.diagram,
      simulation,
      simInput,
      probeRedPin,
      probeBlackPin,
    );
  }, [computed, lens, probeBlackPin, probeRedPin, simInput, simulation]);

  const resetSimControls = useCallback(() => {
    resetSimulationInput();
    setProbeRedPin(null);
    setProbeBlackPin(null);
  }, [resetSimulationInput]);

  return {
    lens,
    setLens,
    buildOrderedWires,
    buildGroups,
    buildCurrentGroup: buildGroups.find(group => group.wires.includes(buildOrderedWires[buildStepIndex]!)) ?? null,
    buildCurrentBoard: buildGroups.find(group => group.wires.includes(buildOrderedWires[buildStepIndex]!))?.board ?? null,
    buildStepIndex,
    setBuildStepIndex,
    markCurrentBuildWireAndNext,
    toggleBuildWireChecked,
    traceMode,
    toggleTraceMode,
    exitTraceMode,
    exitDiagnostics,
    tracedPinRef,
    setTracedPinRef,
    traceScope, traceWireId, startTrace,
    activeTrace,
    simInput,
    simulation,
    simPowered: simInput.powered,
    probeMode,
    probeRedPin,
    probeBlackPin,
    multimeterReading,
    toggleSimPower,
    toggleSimSwitch,
    setSimPotPosition,
    cycleSimGpio,
    setSimGpioDrive,
    toggleSimMcuUsb,
    toggleProbeMode,
    placeSimProbePin,
    clearSimProbes,
    resetSimControls,
  };
}
