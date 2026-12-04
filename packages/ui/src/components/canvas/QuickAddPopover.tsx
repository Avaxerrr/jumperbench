import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { BoardSpec, Point, SavedLibraryItem } from "@jumperbench/core";
import {
  getAllComponentTemplates,
  getPartCategoryLabel,
  listBoardDatabaseEntries,
  resolvePartCategory,
} from "@jumperbench/core";
import {
  IconBookmark,
  IconMaximize,
  IconPlus,
  IconRotateCcw,
  PartKindIcon,
} from "../Icons.js";

interface QuickAddItem {
  key: string;
  label: string;
  sublabel: string;
  kind: string;
  searchText: string;
  isLibrary?: boolean;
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
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const allItems = useMemo<QuickAddItem[]>(() => {
    const items: QuickAddItem[] = [];

    for (const lib of userLibrary) {
      items.push({
        key: `lib:${lib.id}`,
        label: lib.label,
        sublabel: "My Library",
        kind: lib.spec.kind ?? "custom",
        searchText: `${lib.label} ${lib.spec.name ?? ""} ${lib.spec.kind ?? ""} library`.toLowerCase(),
        isLibrary: true,
        spec: lib.spec,
      });
    }

    const seenTemplates = new Set<string>();
    for (const rec of listBoardDatabaseEntries()) {
      seenTemplates.add(rec.id);
      const boardName = rec.spec.name ?? rec.model;
      const boardKind = rec.spec.kind ?? "module";
      const voltageLabel = rec.spec.voltage ? ` · ${rec.spec.voltage}` : "";
      items.push({
        key: `db:${rec.id}`,
        label: boardName,
        sublabel: `${rec.manufacturer}${voltageLabel}`,
        kind: boardKind,
        searchText: `${rec.id} ${boardName} ${rec.manufacturer} ${rec.model} ${rec.revision} ${rec.sku ?? ""} ${rec.spec.subtitle ?? ""} ${boardKind}`.toLowerCase(),
        spec: {
          template: rec.id,
          name: boardName,
          kind: boardKind,
        },
      });
    }

    for (const tpl of getAllComponentTemplates()) {
      if (tpl.spec.template && seenTemplates.has(tpl.spec.template)) continue;
      const cat = resolvePartCategory(tpl.category, tpl.spec.kind);
      const catLabel = getPartCategoryLabel(cat);
      items.push({
        key: `cmp:${tpl.templateId}`,
        label: tpl.label,
        sublabel: catLabel,
        kind: tpl.spec.kind ?? "custom",
        searchText: `${tpl.templateId} ${tpl.label} ${cat} ${catLabel} ${tpl.spec.kind ?? ""} ${tpl.spec.value ?? ""}`.toLowerCase(),
        spec: { ...tpl.spec, catalogId: tpl.templateId },
      });
    }

    return items;
  }, [userLibrary]);

  const displayedItems = useMemo<QuickAddItem[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const quickComponents = allItems.filter(
        (i) => i.key.startsWith("cmp:") && DEFAULT_QUICK_COMPONENT_IDS.has(i.key.slice(4)),
      );
      const quickBoards = allItems.filter(
        (i) => i.key.startsWith("db:") && DEFAULT_QUICK_BOARD_IDS.has(i.key.slice(3)),
      );
      const quickLib = allItems.filter((i) => i.isLibrary).slice(0, 2);
      return [...quickLib, ...quickComponents, ...quickBoards];
    }

    const tokens = q.split(/\s+/).filter(Boolean);
    const matches = allItems.filter((item) =>
      tokens.every((t) => item.searchText.includes(t)),
    );
    // Prioritize prefix matches on label
    matches.sort((a, b) => {
      const aStarts = a.label.toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = b.label.toLowerCase().startsWith(q) ? 0 : 1;
      return aStarts - bStarts;
    });
    return matches.slice(0, 10);
  }, [allItems, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const selectItem = (item: QuickAddItem) => {
    onClose();
    onQuickAddPartAt(item.spec, worldPos);
  };

  const handleKeyDown = (e: KeyboardEvent) => {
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
          : "Quick Drop"}
      </div>

      <div class="jb-quickadd-list" role="listbox">
        {displayedItems.length === 0 ? (
          <div class="jb-quickadd-empty">
            No parts match "{query.trim()}". Press Enter to open full catalog.
          </div>
        ) : (
          displayedItems.map((item, idx) => (
            <button
              key={item.key}
              type="button"
              role="option"
              aria-selected={idx === activeIndex}
              class={`jb-quickadd-row ${idx === activeIndex ? "jb-quickadd-row-active" : ""}`}
              onMouseEnter={() => setActiveIndex(idx)}
              onClick={() => selectItem(item)}
            >
              <span class="jb-quickadd-row-main">
                {item.isLibrary ? (
                  <IconBookmark size={13} />
                ) : (
                  <PartKindIcon kind={item.kind} size={13} />
                )}
                <span class="jb-quickadd-row-title">{item.label}</span>
              </span>
              <span class="jb-quickadd-row-sub">{item.sublabel}</span>
            </button>
          ))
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
            title="Fit Circuit to View (F)"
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
