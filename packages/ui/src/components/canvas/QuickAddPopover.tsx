import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { BoardSpec, Point, SavedLibraryItem } from "@jumperbench/core";
import {
  getAllComponentTemplates,
  configureCatalogPart,
  groupCatalogTemplates,
  getCatalogVariantLabel,
  getPartCategoryLabel,
  getPartSearchText,
  matchesPartSearch,
  resolvePartCategory,
} from "@jumperbench/core";
import {
  IconMaximize,
  IconPlus,
  IconRotateCcw,
  PartKindIcon,
} from "../Icons.js";
import { configuredQuickPart, quickPreferences, saveQuickPreferences } from "../../state/quickParts.js";
import { shortcutLabel } from "../../state/shortcuts.js";
import { useDialogKeyboard } from "../useDialogKeyboard.js";

interface QuickAddItem {
  key: string;
  label: string;
  sublabel: string;
  kind: string;
  searchText: string;
  category?: string;
  isLibrary?: boolean;
  template?: ReturnType<typeof getAllComponentTemplates>[number];
  spec: Omit<BoardSpec, "id">;
}

interface QuickAddPopoverProps {
  screenX: number;
  screenY: number;
  worldPos: Point;
  userLibrary: SavedLibraryItem[];
  hasCustomLayout: boolean;
  onQuickAddPartAt: (board: Omit<BoardSpec, "id">, worldPos: Point) => void;
  onOpenAddPartAt: (worldPos: Point) => void;
  onFitToCircuit: () => void;
  onResetLayout: () => void;
  onClose: () => void;
}

const DEFAULT_QUICK_COMPONENT_IDS = new Set([
  "bench-psu",
  "resistor-220",
  "led-red",
  "button-tactile",
  "potentiometer-10k",
]);

const DEFAULT_QUICK_BOARD_IDS = new Set([
  "espressif/esp32-s3-devkitc-1-n16r8",
  "arduino/uno-r3",
]);

export function QuickAddPopover({
  screenX,
  screenY,
  worldPos,
  userLibrary,
  hasCustomLayout,
  onQuickAddPartAt,
  onOpenAddPartAt,
  onFitToCircuit,
  onResetLayout,
  onClose,
}: QuickAddPopoverProps) {
  const [prefs, setPrefs] = useState(quickPreferences);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dialog = useDialogKeyboard(onClose, ".jb-quickadd-input");

  const allItems = useMemo<QuickAddItem[]>(() => {
    const templates = getAllComponentTemplates();
    const items: QuickAddItem[] = [];

    for (const lib of userLibrary) {
      items.push({
        key: `lib:${lib.id}`,
        label: lib.label,
        sublabel: "My Library",
        kind: lib.spec.kind ?? "custom",
        searchText: `${lib.label} ${lib.description ?? ""} ${lib.spec.name ?? ""} ${lib.spec.value ?? ""} ${lib.spec.kind ?? ""} library`.toLowerCase(),
        isLibrary: true,
        spec: lib.spec,
      });
    }

    for (const key of new Set([...prefs.favorites, ...prefs.recent])) {
      const choice = configuredQuickPart(key, templates);
      if (!choice) continue;
      const { spec, template, summary } = choice;
      const card = groupCatalogTemplates([template])[0]!;
      const label = [card.label, spec.value].filter(Boolean).join(" · ");
      items.push({
        key, label, sublabel: summary, kind: spec.kind ?? "custom",
        searchText: [label, summary].join(" ").toLowerCase(), category: template.category, spec,
      });
    }

    for (const tpl of templates) {
      const category = getPartCategoryLabel(resolvePartCategory(tpl.category, tpl.spec.kind));
      items.push({
        key: `cmp:${tpl.templateId}`, template: tpl,
        label: tpl.label, sublabel: category, kind: tpl.spec.kind ?? "custom",
        searchText: getPartSearchText(tpl), category: tpl.category, spec: { ...tpl.spec, catalogId: tpl.templateId },
      });
    }

    return items;
  }, [userLibrary, prefs]);

  const displayedItems = useMemo<QuickAddItem[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const quickComponents = allItems.filter(
        (i) => i.key.startsWith("cmp:") && DEFAULT_QUICK_COMPONENT_IDS.has(i.key.slice(4)),
      );
      const quickBoards = allItems.filter(
        (i) => !i.isLibrary && DEFAULT_QUICK_BOARD_IDS.has(i.spec.template ?? ""),
      );
      const quickLib = allItems.filter((i) => i.isLibrary).slice(0, 2);
      const byId = new Map(allItems.map(item => [item.key, item]));
      const keys = new Set([...prefs.favorites, ...prefs.recent, ...[...quickLib, ...quickComponents, ...quickBoards].map(i => i.key)]);
      return [...keys].flatMap(key => byId.get(key) ?? []);
    }

    const tokens = q.split(/\s+/).filter(Boolean);
    const matches = allItems.filter((item) =>
      matchesPartSearch(item.searchText, tokens, item.category),
    );
    // The best matching preset remains one keystroke away, even in a grouped family.
    const cards = groupCatalogTemplates(matches.flatMap(item => item.template ?? []));
    const best = new Map(cards.map(card => [card.template.templateId, card]));
    const rows = matches.flatMap(item => {
      if (!item.template) return [item];
      const card = best.get(item.template.templateId);
      if (!card) return [];
      const label = card.family ? card.label + " · " + getCatalogVariantLabel(item.template) : item.label;
      return [{ ...item, label }];
    });
    // Prioritize prefix matches on label
    rows.sort((a, b) => {
      const aStarts = a.label.toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = b.label.toLowerCase().startsWith(q) ? 0 : 1;
      return aStarts - bStarts;
    });
    return rows.slice(0, 10);
  }, [allItems, query, prefs]);

  const section = (item: QuickAddItem) => prefs.favorites.includes(item.key) ? "Favorites"
    : prefs.recent.includes(item.key) ? "Recently used" : "Quick Drop";

  useEffect(() => {
    dialog.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [activeIndex]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const selectItem = (item: QuickAddItem) => {
    onClose();
    onQuickAddPartAt(item.template ? configureCatalogPart(item.template) : item.spec, worldPos);
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.isComposing || (e.repeat && e.key === "Enter")) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (displayedItems.length > 0) {
        setActiveIndex((i) => (i + 1) % displayedItems.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (displayedItems.length > 0) {
        setActiveIndex((i) => (i - 1 + displayedItems.length) % displayedItems.length);
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = displayedItems[activeIndex];
      if (target) {
        selectItem(target);
      } else {
        onClose();
        onOpenAddPartAt(worldPos);
      }
    }
  };

  const clampedLeft = Math.min(screenX, Math.max(12, window.innerWidth - 296));
  const clampedTop = Math.min(screenY, Math.max(12, window.innerHeight - 390));

  return (
    <div
      class="jb-quickadd-popover"
      ref={dialog}
      tabIndex={-1}
      style={{ left: `${clampedLeft}px`, top: `${clampedTop}px` }}
      role="dialog"
      aria-label="Quick Add Part or Board"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div class="jb-quickadd-search-wrap">
        <input
          ref={inputRef}
          type="text"
          class="jb-quickadd-input"
          placeholder="Search parts, MCUs, sensors..."
          value={query}
          onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
          onKeyDown={handleKeyDown}
        />
        <span class="jb-quickadd-kbd">↵</span>
      </div>

      <div class="jb-quickadd-section-label">
        {query.trim()
          ? `Matches (${displayedItems.length})`
          : "Quick components"}
        {!query.trim() && prefs.recent.length > 0 &&
          <button type="button" class="jb-clear-recent" onClick={() => {
            setPrefs(saveQuickPreferences({ ...prefs, recent: [] }));
            setActiveIndex(0);
          }}>Clear recent</button>}
      </div>

      <div class="jb-quickadd-list" role="listbox">
        {displayedItems.length === 0 ? (
          <div class="jb-quickadd-empty">
            No parts match "{query.trim()}". Press Enter to open full catalog.
          </div>
        ) : (
          displayedItems.map((item, idx) => {
            const pinned = prefs.favorites.includes(item.key);
            const action = (pinned ? "Unpin " : "Pin ") + item.label;
            return <div key={item.key}>
              {!query.trim() && (!idx || section(displayedItems[idx - 1]!) !== section(item)) &&
                <div class="jb-quickadd-section-label">{section(item)}</div>}
              <div class="jb-quickadd-choice">
                <button
                  type="button"
                  role="option"
                  title={item.label + " · " + item.sublabel}
                  aria-selected={idx === activeIndex}
                  class={`jb-quickadd-row ${idx === activeIndex ? "jb-quickadd-row-active" : ""}`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => selectItem(item)}
                >
                  <span class="jb-quickadd-row-main">
                    <PartKindIcon kind={item.kind} part={item.spec} />
                    <span class="jb-quickadd-row-title">{item.label}</span>
                  </span>
                  <span class="jb-quickadd-row-sub">{item.sublabel}</span>
                </button>
                <button type="button" class="jb-pin-part" aria-pressed={pinned} aria-label={action} title={action}
                  onClick={() => {
                    const favorites = pinned ? prefs.favorites.filter(key => key !== item.key) : [item.key, ...prefs.favorites];
                    setPrefs(saveQuickPreferences({ ...prefs, favorites }));
                    setActiveIndex(0);
                    inputRef.current?.focus();
                  }}>{pinned ? "★" : "☆"}</button>
              </div>
            </div>;
          })
        )}
      </div>

      <div class="jb-quickadd-footer">
        <button
          type="button"
          class="jb-quickadd-footer-btn jb-quickadd-footer-accent"
          onClick={() => {
            onClose();
            onOpenAddPartAt(worldPos);
          }}
        >
          <IconPlus size={13} />
          <span>Full Catalog / Custom...</span>
        </button>

        <div class="jb-quickadd-footer-actions">
          <button
            type="button"
            class="jb-quickadd-icon-btn"
            onClick={() => {
              onClose();
              onFitToCircuit();
            }}
            title={`Fit circuit to view (${shortcutLabel("fit")})`}
          >
            <IconMaximize size={13} />
          </button>
          {hasCustomLayout && (
            <button
              type="button"
              class="jb-quickadd-icon-btn"
              onClick={() => {
                onClose();
                onResetLayout();
              }}
              title="Reset Auto-Layout"
            >
              <IconRotateCcw size={13} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
