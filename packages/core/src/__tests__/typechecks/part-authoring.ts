/** Compile-only extension API contracts. Included by the normal core typecheck. */
import type { BoardDatabaseEntry, PartPackage } from "../../index.js";
import { moduleExample } from "../../parts/examples/module.example.js";

const board: BoardDatabaseEntry = {
  ...moduleExample.boards![0]!, id: "typecheck/part",
  definition: {
    controller: true,
    measure: () => ({ width: 360, height: 210 }), minHeight: () => 100, pinPitch: 28,
    power: { loads: () => [{ pinId: "A", typicalMa: 10, peakMa: 20 }], sources: () => [{ pinId: "A", railId: "independent", voltageV: 5, maxCurrentMa: 500 }],
      connections: (_board, input) => input.switchClosed.part ? [["A", "B"]] : [],
      returnPin: () => "RETURN" },
    firmwarePassThrough: () => [["A_IN", "A_OUT"], ["B_IN", "B_OUT"]], firmwareTarget: true,
  },
};
const packageContract: PartPackage = { boards: [board] };
void packageContract;

const invalidBoard: BoardDatabaseEntry = { ...board, definition: {
  // @ts-expect-error Unknown hooks must not silently enter the extension API.
  imaginaryHook: true,
} };
const invalidRail: NonNullable<BoardDatabaseEntry["definition"]> = { power: {
  // @ts-expect-error Rail identity is a stable string, never a display index.
  sources: () => [{ pinId: "A", railId: 1, voltageV: 5, maxCurrentMa: 500 }],
} };
void invalidBoard;
void invalidRail;
