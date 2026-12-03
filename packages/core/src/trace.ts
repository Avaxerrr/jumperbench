import type { NormalizedDiagram } from "./schema.js";

export interface NetTraceResult {
  startPinRef: string;
  wireIds: Set<string>;
  pinRefs: Set<string>;
  boardIds: Set<string>;
  throughPassives: boolean;
}

const PASSIVE_BRIDGE_KINDS = new Set(["resistor", "led", "diode", "button"]);

/**
 * Traces electrical continuity from a starting pin across connected wires,
 * shared breadboard rail roles, and optionally through 2-pin series components
 * (e.g. Arduino D9 -> 220Ω Resistor -> Red LED -> GND).
 */
export function traceElectricalNet(
  diagram: NormalizedDiagram,
  startPinRef: string,
  options: { throughPassives?: boolean } = {},
): NetTraceResult {
  const throughPassives = options.throughPassives ?? true;
  const visitedPins = new Set<string>();
  const wireIds = new Set<string>();
  const boardIds = new Set<string>();

  if (!diagram.pinMap.has(startPinRef)) {
    return { startPinRef, wireIds, pinRefs: visitedPins, boardIds, throughPassives };
  }

  // Adjacency list of wires attached to each pin
  const wiresByPin = new Map<string, typeof diagram.wires>();
  for (const w of diagram.wires) {
    const a = wiresByPin.get(w.fromRef) ?? [];
    a.push(w);
    wiresByPin.set(w.fromRef, a);

    const b = wiresByPin.get(w.toRef) ?? [];
    b.push(w);
    wiresByPin.set(w.toRef, b);
  }

  const queue: string[] = [startPinRef];
  visitedPins.add(startPinRef);

  while (queue.length > 0) {
    const currRef = queue.shift()!;
    const currPin = diagram.pinMap.get(currRef);
    if (!currPin) continue;
    boardIds.add(currPin.boardId);

    // 1. Traverse all wires attached directly to this pin
    for (const w of wiresByPin.get(currRef) ?? []) {
      wireIds.add(w.id);
      const nextRef = w.fromRef === currRef ? w.toRef : w.fromRef;
      if (!visitedPins.has(nextRef)) {
        visitedPins.add(nextRef);
        queue.push(nextRef);
      }
    }

    const board = diagram.boardMap.get(currPin.boardId);
    if (!board) continue;

    // 2. Inside a breadboard power rail, all pins with the exact same power/GND role are electrically bridged
    if (board.kind === "rail") {
      for (const sibling of board.pins) {
        if (sibling.ref !== currRef && sibling.role === currPin.role && !visitedPins.has(sibling.ref)) {
          visitedPins.add(sibling.ref);
          queue.push(sibling.ref);
        }
      }
    }

    // 3. Optionally bridge across 2-pin series passive parts (resistor, LED, diode, button)
    if (throughPassives && PASSIVE_BRIDGE_KINDS.has(board.kind) && board.pins.length === 2) {
      for (const sibling of board.pins) {
        if (sibling.ref !== currRef && !visitedPins.has(sibling.ref)) {
          visitedPins.add(sibling.ref);
          queue.push(sibling.ref);
        }
      }
    }
  }

  return {
    startPinRef,
    wireIds,
    pinRefs: visitedPins,
    boardIds,
    throughPassives,
  };
}
