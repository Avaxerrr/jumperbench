import { useCallback, useMemo, useState } from "preact/hooks";
import type {
  ComputedDiagram,
  MultimeterReading,
  SimulationInputState,
  SimulationResult,
} from "@jumperbench/core";
import {
  DEFAULT_SIMULATION_INPUT,
  isMcuUsbPowered,
  measureMultimeter,
  simulateDiagram,
  traceElectricalNet,
} from "@jumperbench/core";

export type BenchLens = "workbench" | "build" | "trace" | "simulate";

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
  const [simInput, setSimInput] = useState<SimulationInputState>(
    DEFAULT_SIMULATION_INPUT,
  );
  const [probeMode, setProbeMode] = useState<boolean>(false);
  const [probeRedPin, setProbeRedPin] = useState<string | null>(null);
  const [probeBlackPin, setProbeBlackPin] = useState<string | null>(null);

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
      } else if (nextLens === "simulate") {
        onResetTabToAll();
        setTracedPinRef(null);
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

  const simulation: SimulationResult | null = useMemo(() => {
    if (lens !== "simulate" || !computed) return null;
    return simulateDiagram(computed.diagram, simInput);
  }, [computed, lens, simInput]);

  const toggleSimPower = useCallback(() => {
    setSimInput((prev) => ({ ...prev, powered: !prev.powered }));
  }, []);

  const toggleSimSwitch = useCallback((boardId: string) => {
    setSimInput((prev) => ({
      ...prev,
      switchClosed: {
        ...prev.switchClosed,
        [boardId]: !prev.switchClosed[boardId],
      },
    }));
  }, []);

  const setSimPotPosition = useCallback((boardId: string, pos: number) => {
    const clamped = Math.max(0, Math.min(1, pos));
    setSimInput((prev) => ({
      ...prev,
      potPosition: {
        ...prev.potPosition,
        [boardId]: clamped,
      },
    }));
  }, []);

  const cycleSimGpio = useCallback((pinRef: string) => {
    setSimInput((prev) => {
      const curr = prev.gpioDrive[pinRef];
      const nextDrive = { ...prev.gpioDrive };
      if (!curr) nextDrive[pinRef] = "high";
      else if (curr === "high") nextDrive[pinRef] = "low";
      else delete nextDrive[pinRef];
      return { ...prev, gpioDrive: nextDrive };
    });
  }, []);

  const toggleSimMcuUsb = useCallback(
    (boardId: string) => {
      if (!computed) return;
      const board = computed.diagram.boardMap.get(boardId);
      if (!board) return;
      setSimInput((prev) => {
        const curr = isMcuUsbPowered(computed.diagram, board, prev);
        return {
          ...prev,
          mcuUsbPower: {
            ...(prev.mcuUsbPower ?? {}),
            [boardId]: !curr,
          },
        };
      });
    },
    [computed],
  );

  const toggleProbeMode = useCallback(() => {
    setProbeMode((prev) => {
      if (prev) {
        setProbeRedPin(null);
        setProbeBlackPin(null);
      }
      return !prev;
    });
  }, []);

  const placeSimProbePin = useCallback((pinRef: string) => {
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
  }, [probeBlackPin, probeRedPin]);

  const clearSimProbes = useCallback(() => {
    setProbeRedPin(null);
    setProbeBlackPin(null);
  }, []);

  const multimeterReading: MultimeterReading | null = useMemo(() => {
    if (lens !== "simulate" || !computed || !simulation || !probeRedPin || !probeBlackPin) {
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
    setSimInput((prev) => ({
      ...DEFAULT_SIMULATION_INPUT,
      powered: prev.powered,
    }));
    setProbeRedPin(null);
    setProbeBlackPin(null);
  }, []);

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
    simInput,
    simulation,
    probeMode,
    probeRedPin,
    probeBlackPin,
    multimeterReading,
    toggleSimPower,
    toggleSimSwitch,
    setSimPotPosition,
    cycleSimGpio,
    toggleSimMcuUsb,
    toggleProbeMode,
    placeSimProbePin,
    clearSimProbes,
    resetSimControls,
  };
}
