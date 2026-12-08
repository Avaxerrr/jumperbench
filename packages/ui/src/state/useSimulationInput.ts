import { useCallback, useState } from "preact/hooks";
import type { ComputedDiagram, GpioDriveMode, SimulationInputState } from "@jumperbench/core";
import { DEFAULT_SIMULATION_INPUT, isMcuUsbPowered } from "@jumperbench/core";
export function useSimulationInput(computed: ComputedDiagram | null) {
  const [simInput, setSimInput] = useState<SimulationInputState>(() => ({
    ...DEFAULT_SIMULATION_INPUT,
    powered: false,
    requireExplicitPowerSource: true,
  }));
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

  const setSimGpioDrive = useCallback((pinRef: string, drive: GpioDriveMode | null) => {
    setSimInput((prev) => {
      const nextDrive = { ...prev.gpioDrive };
      if (!drive) delete nextDrive[pinRef];
      else nextDrive[pinRef] = drive;
      return { ...prev, gpioDrive: nextDrive };
    });
  }, []);

  const toggleSimMcuUsb = useCallback(
    (boardId: string) => {
      if (!computed) return;
      const board = computed.diagram.boardMap.get(boardId);
      if (!board) return;
      setSimInput((prev) => {
        const curr = prev.mcuUsbPower?.[boardId] ?? isMcuUsbPowered(computed.diagram, board, prev);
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


  const resetSimulationInput = useCallback(() => setSimInput(previous => ({ ...DEFAULT_SIMULATION_INPUT, powered: previous.powered, requireExplicitPowerSource: true })), []);
  return { simInput, toggleSimPower, toggleSimSwitch, setSimPotPosition, cycleSimGpio, setSimGpioDrive, toggleSimMcuUsb, resetSimulationInput };
}
