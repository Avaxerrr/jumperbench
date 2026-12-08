import { getBoardDatabaseEntry } from "../boardDatabase.js";
import { getPartDefinition } from "./registry.js";
import { PART_CATEGORIES } from "./categories.js";
import { getStandardPartIcon, PART_ICONS } from "./iconCatalog.js";
import type { PartCategory, PartIcon, PartIconSource } from "./types.js";

/** Icon choices affect presentation only, never wiring, simulation or capabilities. */
export function getPartIcon(board: PartIconSource): PartIcon {
    const entry = getBoardDatabaseEntry(board.template);
    const kind = !board.kind || board.kind === "module" ? entry?.spec.kind ?? board.kind ?? "module" : board.kind;
    const source = { ...entry?.spec, ...board, kind,
        props: entry?.spec.props || board.props ? { ...entry?.spec.props, ...board.props } : undefined };
    const chosen = getStandardPartIcon(board.iconId ?? entry?.spec.iconId);
    if (chosen) return chosen;
    const definition = getPartDefinition({ kind, template: board.template });
    if (definition?.icon) return typeof definition.icon === "function" ? definition.icon(source) : definition.icon;
    return getPartCategoryIcon(definition?.category ?? "module");
}

export function getPartCategoryIcon(category: PartCategory): PartIcon {
    return PART_CATEGORIES.find(item => item.id === category)?.icon ?? PART_ICONS.module;
}
