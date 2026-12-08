import { useCallback, useLayoutEffect, useState } from "preact/hooks";
import type { CanvasGroup, ComputedDiagram, NormalizedBoard } from "@jumperbench/core";
import type { BenchLens } from "./useBenchLenses.js";

export interface ConnectionTarget { type: "board" | "group"; id: string; name: string; boardIds: readonly string[] }
type BoardSetter = (next: Set<string> | ((previous: Set<string>) => Set<string>)) => void;
interface Options {
  sheetId: string; lens: BenchLens; computed: ComputedDiagram | null; currentBoard: NormalizedBoard | null;
  selectedBoardIds: Set<string>; setSelectedBoardIds: BoardSetter;
}

/** A named frame is an explicit selection, never inferred from a manual multi-selection. */
export function useConnectionSelection({ sheetId, lens, computed, currentBoard, selectedBoardIds, setSelectedBoardIds }: Options) {
  const scope = `${sheetId}:${lens}`;
  const [groupSelection, setGroupSelection] = useState<{ scope: string; id: string } | null>(null);
  const [openTarget, setOpenTarget] = useState<{ scope: string; type: ConnectionTarget["type"]; id: string } | null>(null);
  const group = groupSelection?.scope === scope
    ? computed?.diagram.canvasGroups?.find(item => item.id === groupSelection.id) ?? null : null;
  const board = selectedBoardIds.size === 1 ? computed?.diagram.boardMap.get([...selectedBoardIds][0]!) ?? null : currentBoard;
  const target: ConnectionTarget | null = group
    ? { type: "group", id: group.id, name: group.name, boardIds: group.boardIds }
    : board ? { type: "board", id: board.id, name: board.name, boardIds: [board.id] } : null;
  const showAllConnections = lens === "build" && !!target && openTarget?.scope === scope
    && openTarget.type === target.type && openTarget.id === target.id;

  useLayoutEffect(() => { setGroupSelection(null); setOpenTarget(null); }, [scope]);
  useLayoutEffect(() => {
    if (groupSelection?.scope !== scope) return;
    if (!group) {
      setGroupSelection(null); setOpenTarget(null); setSelectedBoardIds(new Set());
    } else if (group.boardIds.length !== selectedBoardIds.size || group.boardIds.some(id => !selectedBoardIds.has(id))) {
      // Membership can change through undo, another client, or the frame editor.
      setSelectedBoardIds(new Set(group.boardIds));
    }
  }, [scope, groupSelection, group, selectedBoardIds, setSelectedBoardIds]);

  const selectBoards: BoardSetter = useCallback(next => {
    setGroupSelection(null); setOpenTarget(null); setSelectedBoardIds(next);
  }, [setSelectedBoardIds]);
  const selectGroup = useCallback((selected: CanvasGroup) => {
    setGroupSelection({ scope, id: selected.id });
    setSelectedBoardIds(new Set(selected.boardIds));
    setOpenTarget(previous => previous?.scope === scope && previous.type === "group" && previous.id === selected.id ? previous : null);
  }, [scope, setSelectedBoardIds]);
  const clear = useCallback(() => { setGroupSelection(null); setOpenTarget(null); setSelectedBoardIds(new Set()); }, [setSelectedBoardIds]);
  const toggle = () => setOpenTarget(showAllConnections || !target ? null : { scope, type: target.type, id: target.id });

  return { target, selectedGroupId: group?.id ?? null, selectBoards, maintainBoards: setSelectedBoardIds, selectGroup, clear, toggle, showAllConnections,
    boardIds: lens === "workbench" ? selectedBoardIds : new Set(showAllConnections ? target!.boardIds : []) };
}
