import { useEffect, useRef, useState } from "preact/hooks";
import type { BenchTabRecord } from "../state/benchTabs.js";
import { IconLayers, IconPencil, IconPlus, IconX } from "./Icons.js";

interface SheetTabBarProps {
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
  const inputRef = useRef<HTMLInputElement | null>(null);
  const canClose = tabs.length > 1;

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

      <div class="jb-sheetbar-tabs" role="tablist" aria-label="Open wiring benches">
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
                      title={`Close "${tab.spec.title}"`}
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
            <span>Close Tab</span>
          </button>
        </div>
      )}
    </footer>
  );
}
