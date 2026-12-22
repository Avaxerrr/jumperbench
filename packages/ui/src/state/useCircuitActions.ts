import { useCallback } from "preact/hooks";
import type { BoardKind, BoardSizeMode, BoardSpec, BoardVisual, CanvasGroup, ComputedDiagram, PinRole, PinSide, Point, PowerProfileInput, WireElectricalInput, WiringSpecInput } from "@jumperbench/core";
import { setCanvasGroupInSpec, removeCanvasGroupFromSpec } from "@jumperbench/core";
import { addBoardToSpec, addPinToBoardInSpec, addWireToSpec, evaluateProposedWire, canSwapComponentPolarity, canFlipBoardPins, swapComponentPolarityInSpec, flipBoardPinsInSpec, removeBoardFromSpec, removeBoardsFromSpec, removePinFromSpec, removeWireFromSpec, removeWiresFromSpec, reorderPinInSpec, updateBenchMeta, updateBoardInSpec, updatePinInSpec, updateWireInSpec } from "@jumperbench/core";

type Setter<T> = (value: T | ((current: T) => T)) => void;
export type CommitCircuit = (update: (spec: WiringSpecInput) => WiringSpecInput, options?: { positions?: Record<string, Point>; toastMsg?: string }) => void;
interface Options {
  spec: WiringSpecInput | null; computed: ComputedDiagram | null; boardPositions: Record<string, Point>;
  commitSpec: CommitCircuit; allowUnsafeWiring: boolean; showToast: (message: string) => void;
  setEditingBoardId: Setter<string | null>; setSelectedWireId: Setter<string | null>; setColorPickerWireId: Setter<string | null>;
  setEditingPinRef: Setter<{ boardId: string; pinId: string } | null>;
}
export function useCircuitActions({spec, computed, boardPositions, commitSpec, allowUnsafeWiring, showToast, setEditingBoardId, setSelectedWireId, setColorPickerWireId, setEditingPinRef}: Options) {
  // Bench editing actions
  const editBenchTitle = useCallback(
    (title: string, description?: string) => {
      commitSpec((s) => updateBenchMeta(s, { title, description }), {
        toastMsg: "Updated bench title",
      });
    },
    [commitSpec],
  );

  const addPart = useCallback(
    (board: Omit<BoardSpec, "id"> & { id?: string }, preferredPos?: Point) => {
      if (!spec) return;
      const { spec: nextSpec, boardId } = addBoardToSpec(spec, board);
      const nextPositions = { ...boardPositions };
      // Keep auto-arranged parts where the user saw them. Re-running layout
      // with the new part could move an existing board into its drop position.
      for (const { board: existing, rect } of computed?.boards ?? []) {
        nextPositions[existing.id] ??= { x: rect.x, y: rect.y };
      }
      if (preferredPos) {
        nextPositions[boardId] = {
          x: Math.round(preferredPos.x / 10) * 10,
          y: Math.round(preferredPos.y / 10) * 10,
        };
      } else if (computed && computed.boards.length > 0) {
        let maxX = 80;
        let minY = 80;
        for (const pb of computed.boards) {
          maxX = Math.max(maxX, pb.rect.x + pb.rect.width);
          minY = Math.min(minY, pb.rect.y);
        }
        nextPositions[boardId] = {
          x: Math.round((maxX + 90) / 10) * 10,
          y: Math.round(minY / 10) * 10,
        };
      }
      commitSpec(() => nextSpec, {
        positions: nextPositions,
        toastMsg: `Added "${board.name ?? board.kind ?? "Part"}"`,
      });
      return boardId;
    },
    [boardPositions, commitSpec, computed, spec],
  );

  const editBoard = useCallback(
    (
      boardId: string,
      patch: {
        iconId?: string | null;
        name?: string;
        subtitle?: string;
        kind?: BoardKind;
        visual?: BoardVisual;
        sizeMode?: BoardSizeMode;
        width?: number;
        height?: number;
        voltage?: string;
        value?: string;
        props?: Record<string, string | number | boolean>;
        polarized?: boolean;
        color?: string;
        powerProfile?: PowerProfileInput | null;
      behaviorProgram?: import("@jumperbench/core").BehaviorProgramInput | null;
      },
      options?: { silent?: boolean },
    ) => {
      commitSpec((s) => updateBoardInSpec(s, boardId, patch), {
        toastMsg: options?.silent ? undefined : "Updated part",
      });
    },
    [commitSpec],
  );

  const deleteBoard = useCallback(
    (boardId: string) => {
      const nextPositions = { ...boardPositions };
      delete nextPositions[boardId];
      setEditingBoardId(null);
      setSelectedWireId(null);
      commitSpec((s) => removeBoardFromSpec(s, boardId), {
        positions: nextPositions,
        toastMsg: "Removed part and attached wires",
      });
    },
    [boardPositions, commitSpec, setEditingBoardId, setSelectedWireId],
  );

  const deleteBoards = useCallback(
    (boardIds: readonly string[]) => {
      if (!spec || boardIds.length === 0) return;
      const nextPositions = { ...boardPositions };
      for (const id of boardIds) delete nextPositions[id];
      setEditingBoardId(null);
      setSelectedWireId(null);
      commitSpec((s) => removeBoardsFromSpec(s, boardIds), {
        positions: nextPositions,
        toastMsg:
          boardIds.length === 1
            ? "Removed 1 part"
            : `Removed ${boardIds.length} parts (Ctrl+Z to undo)`,
      });
    },
    [boardPositions, commitSpec, spec, setEditingBoardId, setSelectedWireId],
  );

  const flipBoard = useCallback(
    (boardId: string) => {
      const board = computed?.diagram.boardMap.get(boardId);
      const polarity = board && canSwapComponentPolarity(board);
      if (!board || (!polarity && !canFlipBoardPins(board))) return;
      commitSpec((s) => polarity ? swapComponentPolarityInSpec(s, boardId) : flipBoardPinsInSpec(s, boardId), {
        toastMsg: polarity ? "Swapped polarity orientation" : "Flipped left & right pins",
      });
    },
    [commitSpec, computed],
  );

  const addPin = useCallback(
    (
      boardId: string,
      side: PinSide,
      pin: { label: string; role?: PinRole; voltage?: string; row?: string; unused?: boolean; note?: string },
    ) => {
      commitSpec((s) => addPinToBoardInSpec(s, boardId, side, pin), {
        toastMsg: `Added pin "${pin.label}"`,
      });
    },
    [commitSpec],
  );

  const editPin = useCallback(
    (
      boardId: string,
      pinId: string,
      patch: {
        label?: string;
        role?: PinRole;
        voltage?: string;
        row?: string;
        unused?: boolean;
        note?: string;
        side?: PinSide;
      },
    ) => {
      commitSpec((s) => updatePinInSpec(s, boardId, pinId, patch), {
        toastMsg: "Updated pin",
      });
    },
    [commitSpec],
  );

  const deletePin = useCallback(
    (boardId: string, pinId: string) => {
      setEditingPinRef(null);
      commitSpec((s) => removePinFromSpec(s, boardId, pinId), {
        toastMsg: "Removed pin",
      });
    },
    [commitSpec, setEditingPinRef],
  );

  const reorderPin = useCallback(
    (boardId: string, pinId: string, targetSide: PinSide, targetIndex?: number) => {
      commitSpec((s) => reorderPinInSpec(s, boardId, pinId, targetSide, targetIndex), {
        toastMsg: `Moved pin to ${targetSide} edge`,
      });
    },
    [commitSpec],
  );

  const connectPins = useCallback(
    (fromRef: string, toRef: string): boolean => {
      if (!spec || !computed) return false;
      const verdict = evaluateProposedWire(computed.diagram, fromRef, toRef);
      if (verdict.status === "block") {
        const isStructural =
          verdict.ruleId === "self-pin" || verdict.ruleId === "duplicate-wire";
        if (isStructural || !allowUnsafeWiring) {
          showToast(
            verdict.title
              ? `Blocked: ${verdict.title}${verdict.message ? ` — ${verdict.message}` : ""}`
              : "Connection blocked by safety guardrails",
          );
          return false;
        }
      }
      const result = addWireToSpec(spec, { from: fromRef, to: toRef });
      if (!result.added) {
        showToast(
          fromRef === toRef
            ? "Pick a different pin to connect"
            : "Wire already exists between those pins",
        );
        return false;
      }
      commitSpec(() => result.spec, {
        toastMsg:
          verdict.status === "warn" || verdict.status === "block"
            ? `Connected with warning: ${verdict.title}`
            : `Connected ${fromRef} → ${toRef}`,
      });
      return true;
    },
    [allowUnsafeWiring, commitSpec, computed, showToast, spec],
  );

  const breakWire = useCallback(
    (wireId: string) => {
      setSelectedWireId((curr) => (curr === wireId ? null : curr));
      setColorPickerWireId((curr) => (curr === wireId ? null : curr));
      commitSpec((s) => removeWireFromSpec(s, wireId), {
        toastMsg: "Disconnected wire (Ctrl+Z to undo)",
      });
    },
    [commitSpec, setSelectedWireId, setColorPickerWireId],
  );

  const breakWires = useCallback(
    (wireIds: readonly string[]) => {
      if (wireIds.length === 0) return;
      const drop = new Set(wireIds);
      setSelectedWireId((curr) => (curr && drop.has(curr) ? null : curr));
      setColorPickerWireId((curr) => (curr && drop.has(curr) ? null : curr));
      commitSpec((s) => removeWiresFromSpec(s, wireIds), {
        toastMsg:
          wireIds.length === 1
            ? "Sliced 1 wire (Ctrl+Z to undo)"
            : `Sliced ${wireIds.length} wires (Ctrl+Z to undo)`,
      });
    },
    [commitSpec, setSelectedWireId, setColorPickerWireId],
  );

  const editWireNote = useCallback(
    (wireId: string, note: string) => {
      commitSpec((s) => updateWireInSpec(s, wireId, { note }));
    },
    [commitSpec],
  );
  const editWireElectrical = useCallback((wireId: string, electrical: WireElectricalInput | null) => {
    commitSpec(s => updateWireInSpec(s, wireId, { electrical }), { toastMsg: "Wire electrical model updated" });
  }, [commitSpec]);


  const saveCanvasGroup = useCallback((group: CanvasGroup) => {
    commitSpec(s => setCanvasGroupInSpec(s, group), { toastMsg: `Saved group "${group.name}"` });
  }, [commitSpec]);
  const removeCanvasGroup = useCallback((id: string) => {
    commitSpec(s => removeCanvasGroupFromSpec(s, id), { toastMsg: "Ungrouped components" });
  }, [commitSpec]);
  return { editBenchTitle, addPart, editBoard, deleteBoard, deleteBoards, flipBoard, addPin, editPin, deletePin, reorderPin, connectPins, breakWire, breakWires, editWireNote, editWireElectrical, saveCanvasGroup, removeCanvasGroup };
}
