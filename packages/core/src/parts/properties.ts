/** Compatibility facade for component guides and property handling. */
export * from "./propertyUtils.js";
import type { BoardKind, NormalizedBoard } from "../schema.js";
import type { ComponentPropsMap } from "./propertyUtils.js";
import type { PropertySource } from "./types.js";
import { getComponentDefinition, getPartDefinition } from "./registry.js";
export function getComponentGuide(part: BoardKind | Pick<NormalizedBoard, "kind" | "template">) { return (typeof part === "string" ? getComponentDefinition(part) : getPartDefinition(part))?.guide ?? null; }
export function resolveComponentProps(board: PropertySource): ComponentPropsMap {
    const def = getPartDefinition(board);
    const defaults = Object.fromEntries((def?.guide?.properties ?? []).map(p => [p.key, p.defaultValue]));
    return { ...defaults, ...def?.hydrateProps?.(board), ...Object.fromEntries(Object.entries(board.props ?? {}).filter(([, v]) => v !== undefined && v !== null)) };
}
export function formatValueFromProps(part: BoardKind | Pick<NormalizedBoard, "kind" | "template">, props: ComponentPropsMap, fallbackValue = ""): string {
    return (typeof part === "string" ? getComponentDefinition(part) : getPartDefinition(part))?.formatValue?.(props, fallbackValue) ?? fallbackValue;
}
export function getComponentPropertyPatch(part: BoardKind | Pick<NormalizedBoard, "kind" | "template">, props: ComponentPropsMap) {
    return (typeof part === "string" ? getComponentDefinition(part) : getPartDefinition(part))?.propertyPatch?.(props) ?? {};
}
