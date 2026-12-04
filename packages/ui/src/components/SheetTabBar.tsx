import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import type { BenchTabRecord } from "../state/benchTabs.js";
import {
  IconChevronLeft,
  IconChevronRight,
  IconLayers,
  IconPencil,
  IconPlus,
  IconX,
} from "./Icons.js";

interface SheetTabBarProps {
  savedCircuitCount?: number;
  onOpenSavedCircuits?: () => void;
  tabs: readonly BenchTabRecord[];
  activeTabId: string;
  onSelectTab: (tabId: string) => void;
  onCreateBlankTab: () => void;
  onRenameTab: (tabId: string, title: string) => void;
  onDuplicateTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
}

interface TabContextMenu {
  tabId: string;
  x: number;
  y: number;
}

export function SheetTabBar({
  savedCircuitCount,
  onOpenSavedCircuits,
  tabs,
  activeTabId,
  onSelectTab,
  onCreateBlankTab,
  onRenameTab,
  onDuplicateTab,
  onCloseTab,
}: SheetTabBarProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [menu, setMenu] = useState<TabContextMenu | null>(null);
  const [scrollState, setScrollState] = useState({
    overflow: false,
    canLeft: false,
    canRight: false,
  });
  const inputRef = useRef<HTMLInputElement | null>(null);
  const tabsRef = useRef<HTMLDivElement | null>(null);
  const canClose = tabs.length > 1;

  const updateScrollState = useCallback(() => {
    const el = tabsRef.current;
    if (!el) return;
    const overflow = el.scrollWidth > el.clientWidth + 2;
    const canLeft = el.scrollLeft > 2;
    const canRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setScrollState((prev) =>
      prev.overflow === overflow && prev.canLeft === canLeft && prev.canRight === canRight
        ? prev
        : { overflow, canLeft, canRight },
    );
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = tabsRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => updateScrollState());
    ro.observe(el);
    window.addEventListener("resize", updateScrollState);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateScrollState);
    };
  }, [tabs.length, updateScrollState]);

  // Auto-scroll active tab into view when switching or adding tabs
  useEffect(() => {
    const el = tabsRef.current;
    if (!el) return;
    const activeEl = el.querySelector<HTMLElement>('[aria-selected="true"]');
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
    }
    const t = window.setTimeout(updateScrollState, 160);
    return () => window.clearTimeout(t);
  }, [activeTabId, tabs.length, updateScrollState]);

  const scrollTabsBy = (delta: number) => {
    const el = tabsRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: "smooth" });
  };

  const handleTabsWheel = (e: WheelEvent) => {
    const el = tabsRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      el.scrollLeft += e.deltaY;
      updateScrollState();
    }
  };

  useEffect(() => {
    if (renamingId) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [renamingId]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  const startRename = (tab: BenchTabRecord) => {
    setMenu(null);
    setRenamingId(tab.id);
    setDraftTitle(tab.spec.title);
  };

  const commitRename = () => {
    if (!renamingId) return;
    const trimmed = draftTitle.trim();
    if (trimmed) {
      onRenameTab(renamingId, trimmed);
    }
    setRenamingId(null);
  };

  const cancelRename = () => {
    setRenamingId(null);
  };

  const menuTab = menu ? tabs.find((t) => t.id === menu.tabId) ?? null : null;

  return (
    <footer class="jb-sheetbar" aria-label="Bench sheets">
      <button
        type="button"
        class="jb-sheetbar-add"
        onClick={onCreateBlankTab}
        title="New blank board tab"
        aria-label="New blank board tab"
      >
        <IconPlus size={13} />
      </button>

      {onOpenSavedCircuits && <button type="button" class="jb-sheetbar-saved" onClick={onOpenSavedCircuits}
        title="Browse circuits saved on this computer. Closing a tab keeps its saved circuit.">
        <IconLayers size={13} />
        <span>Saved Circuits{savedCircuitCount !== undefined ? ` · ${savedCircuitCount}` : ""}</span>
      </button>}

      <div
        ref={tabsRef}
        class="jb-sheetbar-tabs"
        role="tablist"
        aria-label="Open wiring benches"
        onScroll={updateScrollState}
        onWheel={handleTabsWheel}
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const isRenaming = renamingId === tab.id;
          const boardCount = tab.spec.boards.length;

          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              class={`jb-sheet-tab ${isActive ? "jb-sheet-tab-active" : ""}`}
              title={`${tab.spec.title} (${boardCount} ${boardCount === 1 ? "part" : "parts"}) — double-click to rename, right-click for menu`}
              onClick={() => {
                if (!isRenaming) onSelectTab(tab.id);
              }}
              onDblClick={(e) => {
                e.stopPropagation();
                startRename(tab);
              }}
              onMouseDown={(e) => {
                if (e.button === 1 && canClose) {
                  e.preventDefault();
                  onCloseTab(tab.id);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const clampedX = Math.min(window.innerWidth - 176, Math.max(8, e.clientX));
                setMenu({ tabId: tab.id, x: clampedX, y: 36 });
              }}
              onKeyDown={(e) => {
                if (isRenaming) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectTab(tab.id);
                } else if (e.key === "F2") {
                  e.preventDefault();
                  startRename(tab);
                }
              }}
            >
              {isRenaming ? (
                <input
                  ref={inputRef}
                  type="text"
                  class="jb-sheet-tab-input"
                  value={draftTitle}
                  onInput={(e) => setDraftTitle((e.target as HTMLInputElement).value)}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === "Enter") {
                      e.preventDefault();
                      commitRename();
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      cancelRename();
                    }
                  }}
                />
              ) : (
                <>
                  <span class="jb-sheet-tab-label">{tab.spec.title}</span>
                  {canClose && (
                    <button
                      type="button"
                      class="jb-sheet-tab-close"
                      title={`Close tab "${tab.spec.title}" — saved circuit is kept`}
                      aria-label={`Close ${tab.spec.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onCloseTab(tab.id);
                      }}
                    >
                      <IconX size={11} />
                    </button>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>

      {scrollState.overflow && (
        <div class="jb-sheetbar-nav" aria-label="Scroll sheet tabs">
          <button
            type="button"
            class="jb-sheetbar-nav-btn"
            disabled={!scrollState.canLeft}
            onClick={() => scrollTabsBy(-180)}
            title="Scroll tabs left"
            aria-label="Scroll tabs left"
          >
            <IconChevronLeft size={13} />
          </button>
          <button
            type="button"
            class="jb-sheetbar-nav-btn"
            disabled={!scrollState.canRight}
            onClick={() => scrollTabsBy(180)}
            title="Scroll tabs right"
            aria-label="Scroll tabs right"
          >
            <IconChevronRight size={13} />
          </button>
        </div>
      )}

      {menu && menuTab && (
        <div
          class="jb-sheet-menu"
          role="menu"
          style={{ left: `${menu.x}px`, bottom: `${menu.y}px` }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            class="jb-menu-item"
            role="menuitem"
            onClick={() => startRename(menuTab)}
          >
            <IconPencil size={13} />
            <span>Rename</span>
          </button>
          <button
            type="button"
            class="jb-menu-item"
            role="menuitem"
            onClick={() => {
              const id = menuTab.id;
              setMenu(null);
              onDuplicateTab(id);
            }}
          >
            <IconLayers size={13} />
            <span>Duplicate</span>
          </button>
          <div class="jb-menu-sep" />
          <button
            type="button"
            class="jb-menu-item"
            role="menuitem"
            disabled={!canClose}
            style={!canClose ? { opacity: 0.4, cursor: "not-allowed" } : undefined}
            onClick={() => {
              if (!canClose) return;
              const id = menuTab.id;
              setMenu(null);
              onCloseTab(id);
            }}
          >
            <IconX size={13} />
            <span>Close Tab — keep saved circuit</span>
          </button>
        </div>
      )}
    </footer>
  );
}
