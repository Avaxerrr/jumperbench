import { CANVAS_GROUP_HEADER, getCanvasGroupBounds, type CanvasGroup, type ComputedDiagram, type Point } from "@jumperbench/core";

interface Props {
  computed: ComputedDiagram; dragOffsets: Record<string, Point> | null; editable: boolean;
  layer?: "all" | "background" | "header"; background?: string;
  selectedGroupId?: string | null;
  onStartDrag: (group: CanvasGroup, event: PointerEvent) => void;
  onSelect: (group: CanvasGroup) => void; onEdit: (group: CanvasGroup) => void;
  onContextGroup?: (group: CanvasGroup, event: MouseEvent) => void;
}
export function CanvasGroupLayer({ computed, dragOffsets, editable, onStartDrag, onSelect, onEdit, onContextGroup, layer = "all", background = "var(--jb-surface)", selectedGroupId }: Props) {
  return <g data-canvas-groups="true">{(computed.diagram.canvasGroups ?? []).map(group => {
    const rect = getCanvasGroupBounds(group, computed.boards, dragOffsets);
    if (!rect) return null;
    const color = group.color ?? "#3B82F6";
    const maxLabel = Math.max(5, Math.floor((rect.width - (editable ? 105 : 50)) / 7));
    return <g key={group.id} data-canvas-group-id={layer !== "header" ? group.id : undefined} data-canvas-group-header-id={layer === "header" ? group.id : undefined}>
      {layer !== "header" && <rect {...rect} rx="12" fill={color} fill-opacity="0.045" stroke={color} stroke-opacity="0.65" stroke-width="1.5" pointer-events="none" />}
      {layer !== "background" && <><g role="button" tabIndex={0} aria-label={`Select group ${group.name}`} aria-pressed={selectedGroupId === group.id} style={{ cursor: editable ? "grab" : "pointer" }}
        onPointerDown={event => { if (event.button === 0) onStartDrag(group, event); }}
        onClick={event => { event.stopPropagation(); onSelect(group); }}
        onContextMenu={event => { event.preventDefault(); event.stopPropagation(); onContextGroup?.(group, event); }}
        onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); onSelect(group); } }}>
        <rect x={rect.x} y={rect.y} width={rect.width} height={CANVAS_GROUP_HEADER} rx="8" fill={background} />
        <rect x={rect.x} y={rect.y} width={rect.width} height={CANVAS_GROUP_HEADER} rx="8" fill={color} fill-opacity="0.2" />
        <text x={rect.x + 12} y={rect.y + 20} fill="var(--jb-text)" font-size="13" font-weight="650" pointer-events="none">{group.name.length > maxLabel ? group.name.slice(0, maxLabel - 1) + "…" : group.name} · {group.boardIds.length}</text>
      </g>
      {editable && <g role="button" tabIndex={0} aria-label={`Edit group ${group.name}`} style={{ cursor: "pointer" }}
        onPointerDown={event => event.stopPropagation()}
        onClick={event => { event.stopPropagation(); onEdit(group); }}
        onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); onEdit(group); } }}>
        <rect x={rect.x + rect.width - 46} y={rect.y + 3} width="42" height="24" rx="5" fill={color} fill-opacity="0.3" />
        <text x={rect.x + rect.width - 38} y={rect.y + 19} fill="var(--jb-text)" font-size="11" pointer-events="none">Edit</text>
      </g>}
      </>}
    </g>;
  })}</g>;
}
