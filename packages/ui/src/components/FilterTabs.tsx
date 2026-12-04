import { ProjectMenu, type ProjectMenuProps } from "./ProjectMenu.js";
import { useRef, useState } from "preact/hooks";
import type { ComputedDiagram } from "@jumperbench/core";
import {
  IconChevronRight,
  IconLayers,
  IconPlus,
  IconRedo,
  IconUndo,
  IconX,
  IconZap,
} from "./Icons.js";

interface FilterTabsProps extends ProjectMenuProps {
  computed: ComputedDiagram;
  activeTab: string;
  hoveredTab: string | null;
  selectedWireId: string | null;
  canUndo: boolean;
  canRedo: boolean;
  onSelectTab: (tab: string) => void;
  onHoverTab: (tab: string | null) => void;
  onClearSelection: () => void;
  onOpenAddPart: () => void;
  onUndo: () => void;
  onRedo: () => void;
}

/**
 * Floating Layer 2 over the canvas:
 * - Top-Left: Collapsible Focus pill that expands on hover AND live-previews each sub-circuit
 *   simply by hovering over its vertical menu item (click to lock, move away to return to active selection).
 * - Top-Right: Compact floating Undo / Redo + Add Part action pill.
 */
export function FilterTabs({
  onOpenCode, codeOpen, savedCircuitCount, onOpenSavedCircuits,
  computed,
  activeTab,
  hoveredTab,
  selectedWireId,
  canUndo,
  canRedo,
  onSelectTab,
  onHoverTab,
  onClearSelection,
  onOpenAddPart,
  onUndo,
  onRedo,
}: FilterTabsProps) {
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  const countForTab = (tab: string): number => {
    if (tab === "All") return computed.wires.length;
    if (tab === "Power First") return computed.wires.filter((w) => w.wire.isPower).length;
    return computed.wires.filter((w) =>
      w.wire.groups.some((g) => g.toLowerCase() === tab.toLowerCase()),
    ).length;
  };

  const isPowerActive = activeTab === "Power First";

  return (
    <>
      {/* Top-Left Floating Focus Cluster (separate non-shifting Reset chip beside hover pill) */}
      <div class="jb-float-filter-cluster" onClick={(e) => e.stopPropagation()}>
        <div
          class={`jb-float-filter-pill ${expanded ? "jb-float-filter-pill-open" : ""}`}
          onMouseEnter={() => setExpanded(true)}
          onMouseLeave={() => {
            setExpanded(false);
            onHoverTab(null);
          }}
          onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) { setExpanded(false); onHoverTab(null); } }}
          onKeyDown={(event) => { if (event.key === "Escape") { setExpanded(false); onHoverTab(null); event.stopPropagation(); trigger.current?.focus(); } }}
          role="region"
          aria-label="Sub-circuit focus filter"
        >
          <div>
            <button
              ref={trigger}
              type="button"
              class={`jb-tab ${activeTab !== "All" ? "jb-tab-active" : ""} ${isPowerActive ? "jb-tab-power" : ""}`}
              style={{ padding: "3px 8px", fontSize: "11.5px" }}
              aria-expanded={expanded}
              onClick={() => setExpanded(true)}
              title="Hover to peek sub-circuits (Power First, LED, Button...) · Click to lock"
            >
              {isPowerActive ? <IconZap size={12} /> : <IconLayers size={12} />}
              <span>
                {activeTab === "All" ? "Focus: All" : `Focus: ${activeTab}`}
              </span>
              {activeTab !== "All" && (
                <span class="jb-tab-count">{countForTab(activeTab)}</span>
              )}
              <IconChevronRight size={12} style={{ opacity: 0.65, transform: "rotate(90deg)" }} />
            </button>
          </div>
          {expanded && <div class="jb-focus-dropdown">
            <div class="jb-float-filter-scroll">
              {computed.diagram.tabs.map((tab) => {
                const isActive = activeTab === tab;
                const isPreview = hoveredTab === tab && !isActive;
                const isPower = tab === "Power First";
                return (
                  <button
                    key={tab}
                    type="button"
                    class={`jb-tab ${isActive ? "jb-tab-active" : ""} ${isPreview ? "jb-tab-preview" : ""} ${isPower && !isActive ? "jb-tab-power" : ""}`}
                    style={{ padding: "3px 8px", fontSize: "11.5px", flexShrink: 0 }}
                    onMouseEnter={() => onHoverTab(tab)}
                    onMouseLeave={() => onHoverTab(null)}
                    onClick={() => { onSelectTab(tab); onHoverTab(null); setExpanded(false); trigger.current?.focus(); }}
                    title={
                      tab === "All"
                        ? "Show entire circuit"
                        : `Hover to preview "${tab}" · Click to lock filter`
                    }
                  >
                    {isPower && <IconZap size={11} />}
                    <span>{tab}</span>
                    <span class="jb-tab-count">{countForTab(tab)}</span>
                  </button>
                );
              })}
            </div>
          </div>}
        </div>

        {/* Non-shifting Reset chip sits cleanly outside the hover-expanding pill */}
        {activeTab !== "All" && (
          <button
            type="button"
            class="jb-float-chip-btn"
            onClick={() => {
              onHoverTab(null);
              onSelectTab("All");
            }}
            title="Reset focus back to All"
            aria-label="Reset focus back to All"
          >
            <IconX size={12} />
            <span>Reset</span>
          </button>
        )}

        {selectedWireId && (
          <button
            type="button"
            class="jb-float-chip-btn"
            onClick={onClearSelection}
            title="Clear wire isolation"
          >
            <IconX size={12} />
            <span>Clear wire</span>
          </button>
        )}
      </div>

      {/* Top-Right Floating Creation & History Pill */}
      <div class="jb-float-actions-pill" onClick={(e) => e.stopPropagation()}>
        <div
          class="jb-btn-group"
          style={{ border: "none", background: "transparent", padding: 0 }}
          role="group"
          aria-label="History"
        >
          <button
            type="button"
            class="jb-btn jb-btn-ghost jb-btn-icon-sm"
            disabled={!canUndo}
            onClick={onUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
          >
            <IconUndo size={13} />
          </button>
          <button
            type="button"
            class="jb-btn jb-btn-ghost jb-btn-icon-sm"
            disabled={!canRedo}
            onClick={onRedo}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
          >
            <IconRedo size={13} />
          </button>
        </div>

        <div class="jb-divider-v" style={{ height: "16px" }} />

        <ProjectMenu onOpenCode={onOpenCode} codeOpen={codeOpen} savedCircuitCount={savedCircuitCount} onOpenSavedCircuits={onOpenSavedCircuits} />

        <button
          type="button"
          class="jb-btn jb-btn-primary jb-btn-sm"
          onClick={onOpenAddPart}
          title="Add a part, board, or custom board from My Library (or right-click empty canvas)"
        >
          <IconPlus size={13} />
          <span>Add Part</span>
        </button>
      </div>
    </>
  );
}
