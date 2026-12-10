import type { NormalizedBoard } from "./schema.js";

type Supply = Pick<NormalizedBoard, "kind" | "props"> & { powerProfile?: unknown };
export type PsuChannelId = "usb" | "barrel" | "dc";
export const PSU_CHANNELS = [
  { id: "usb", pinId: "USB", label: "USB", voltage: 5, current: 0.5 },
  { id: "barrel", pinId: "DC_OUT", label: "Barrel · center positive", voltage: 9, current: 1 },
  { id: "dc", pinId: "V5", label: "Binding posts", voltage: 5, current: 2 },
] as const;

export function isBenchPsu(board: Supply): boolean {
  return !board.powerProfile && board.kind === "psu" && board.props?.benchPsu === true;
}

export function getPsuChannel(board: Supply, pinId: string) {
  if (!isBenchPsu(board)) return null;
  const definition = PSU_CHANNELS.find((c) => c.pinId === pinId);
  if (!definition) return null;
  const props = board.props ?? {};
  const number = (key: string, fallback: number, min: number, max: number) => {
    const n = Number(props[key] ?? fallback);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  };
  return {
    ...definition,
    enabled: props.masterEnabled !== false && props[`${definition.id}Enabled`] !== false,
    // Standard USB is always 5V. Higher USB voltages require a negotiated PD model.
    voltageV: definition.id === "usb" ? 5 : number(`${definition.id}VoltageV`, definition.voltage, 0, 30),
    maxCurrentA: number(`${definition.id}CurrentA`, definition.current, 0.01, 10),
  };
}
