import type { ComponentDefinition, ComponentTemplate } from "./types.js";
import type { BoardDatabaseEntry } from "../database/types.js";
import type { BoardSilhouetteDefinition } from "../silhouettes/registry.js";
import { getComponentDefinition, getAllComponentTemplates, registerComponent, registerComponentTemplate } from "./registry.js";
import { getBoardDatabaseEntry, registerBoardDatabaseEntry } from "../boardDatabase.js";
import { getBoardSilhouette, registerBoardSilhouette } from "../silhouettes/registry.js";
export interface PartPackage {
    components?: readonly ComponentDefinition[];
    templates?: readonly ComponentTemplate[];
    boards?: readonly BoardDatabaseEntry[];
    silhouettes?: readonly BoardSilhouetteDefinition[];
}
/** Register a family, variants, board records and optional artwork together at startup. */
export function registerPartPackage(parts: PartPackage): void {
    // Preflight all IDs before mutating any registry.
    const kinds = new Set<string>(), templates = new Set(getAllComponentTemplates().map(t => t.templateId));
    const boards = new Set<string>(), silhouettes = new Set<string>();
    for (const def of parts.components ?? []) {
        if (!def.kind.trim() || !def.label.trim() || kinds.has(def.kind) || getComponentDefinition(def.kind))
            throw new Error(`Duplicate or empty component kind: ${def.kind}`);
        kinds.add(def.kind);
    }
    for (const item of [...(parts.templates ?? []), ...(parts.components ?? []).flatMap(def => def.templates ?? [])]) {
        if (!item.templateId.trim() || templates.has(item.templateId))
            throw new Error(`Duplicate or empty template ID: ${item.templateId}`);
        templates.add(item.templateId);
    }
    for (const board of parts.boards ?? []) {
        const id = board.id.toLowerCase();
        if (!id.trim() || boards.has(id) || getBoardDatabaseEntry(id))
            throw new Error(`Duplicate or empty board ID: ${board.id}`);
        // A generated catalog ID is unnecessary when an explicit template refers to this board.
        const represented = [...(parts.templates ?? []), ...(parts.components ?? []).flatMap(def => def.templates ?? [])].some(t => t.spec.template === board.id);
        if (!represented && templates.has(board.id))
            throw new Error(`Catalog ID collides with board ID: ${board.id}`);
        boards.add(id);
    }
    for (const silhouette of parts.silhouettes ?? []) {
        if (!silhouette.id.trim() || silhouettes.has(silhouette.id) || getBoardSilhouette(silhouette.id))
            throw new Error(`Duplicate or empty silhouette ID: ${silhouette.id}`);
        silhouettes.add(silhouette.id);
    }
    for (const silhouette of parts.silhouettes ?? [])
        registerBoardSilhouette(silhouette);
    for (const component of parts.components ?? [])
        registerComponent(component);
    for (const template of parts.templates ?? [])
        registerComponentTemplate(template);
    for (const board of parts.boards ?? [])
        registerBoardDatabaseEntry(board);
}
