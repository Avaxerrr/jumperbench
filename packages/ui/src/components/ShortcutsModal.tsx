import { useDialogKeyboard } from "./useDialogKeyboard.js";
import { useState } from "preact/hooks";
import { IconHelpCircle, IconX } from "./Icons.js";
import { SHORTCUTS } from "../state/shortcuts.js";

interface ShortcutsModalProps {
  onClose: () => void;
  onGuide?: (mode: "tour" | "news") => void;
}

interface ShortcutRow {
  keys: readonly string[];
  desc: string;
}

interface GuideItem {
  title: string;
  body: string;
}

const GUIDE_SECTIONS: Array<{ kicker: string; items: GuideItem[] }> = [
  {
    kicker: "Wiring & Parts",
    items: [
      {
        title: "Add & arrange parts",
        body: "Press A to search stock and saved custom components at your cursor, or Shift+A to browse the full catalog. Right-click a component, group, wire, or empty canvas for its context actions.",
      },
      {
        title: "Reuse components",
        body: "Star a Quick Add result to keep it above recent parts. Select parts and press Ctrl+D to duplicate or Ctrl+C and Ctrl+V to copy across circuit tabs. R and Shift+R turn the selection by 90°.",
      },
      {
        title: "Inspect a pin",
        body: "Right-click a pin for direct wires, the whole net, or one connection. Press T while pointing at a pin to trace it. Open the wire count to pick a wire and use Isolate to hide the rest.",
      },
      {
        title: "Connect & customize wires",
        body: "Click a pin hole, then a target pin hole to connect them. Select a wire and press Delete to disconnect it, or press K and drag across wires to preview a cut. Release to disconnect; Esc cancels the stroke. Component and group menus offer counted bulk disconnect actions.",
      },
      {
        title: "Built-in safety guardrails",
        body: "JumperBench flags VCC→GND shorts, 5V→3.3V mismatches, missing common ground, swapped UART/I2C lines, LEDs without resistors, and reversed polarity before you power up.",
      },
    ],
  },
  {
    kicker: "2 Focused Modes",
    items: [
      {
        title: "Workbench (Design + Live Power)",
        body: "Drag parts, wire pins, click any part to edit its resistance/voltage/color inline in the Inspector, and flip Power ON right in the top bar for live DC voltage, current flow, LED glow, 2-Probe Multimeter (M), and Trace Net (T) without leaving your workbench.",
      },
      {
        title: "Build (Physical Desk Mode)",
        body: "Follow one board and its attached parts at a time. The checklist, canvas highlight, and Space shortcut stay on the same connection, with wire counts and progress tracking as you assemble the real circuit on your desk.",
      },
    ],
  },
  {
    kicker: "Multi-Tab Sheets & Files",
    items: [
      {
        title: "Independent sheet tabs",
        body: "Use the bottom sheet bar to click + for a blank bench, double-click a tab to rename it, or right-click to Duplicate or Close. Every tab keeps its own circuit, checklist, colors, zoom/pan, and Ctrl+Z history.",
      },
      {
        title: "Import, Export & AI Sync",
        body: "Open File in the top bar to export standalone SVG or JSON specs, or import any single-diagram JSON into a new tab. When connected via MCP, AI agents update their matching tab without wiping your scratch tabs.",
      },
    ],
  },
];

const GROUPS: Array<{ title: string; items: ShortcutRow[] }> = [
  ...([
    ["Workbench", "workbench"],
    ["Build", "build"],
    ["History", "history"],
  ] as const).map(([title, scope]) => ({
    title,
    items: SHORTCUTS.filter(shortcut => (shortcut.scopes as readonly string[]).includes(scope))
      .map(shortcut => ({ keys: shortcut.keys, desc: shortcut.description })),
  })),
  {
    title: "Mouse gestures",
    items: [
      { keys: ["Right-click"], desc: "Open context actions for the object under the pointer" },
      { keys: ["Right-drag", "/", "Middle-drag"], desc: "Pan the canvas" },
      { keys: ["Scroll"], desc: "Zoom around the pointer" },
      { keys: ["Shift", "Click component"], desc: "Add or remove a component from selection" },
      { keys: ["Click pin", "Click pin"], desc: "Connect two pins" },
      { keys: ["Shift", "Click wire"], desc: "Toggle the wire's checked / wired state" },
    ],
  },
];

export function ShortcutsModal({ onClose, onGuide }: ShortcutsModalProps) {
  const [tab, setTab] = useState<"guide" | "shortcuts">("guide");

  const dialog = useDialogKeyboard(onClose, '[aria-label="Close help"]');

  return (
    <div
      class="jb-popover-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        class="jb-modal jb-modal-lg"
        role="dialog" ref={dialog} tabIndex={-1} aria-modal="true"
        aria-label="JumperBench Help and Shortcuts"
        style={{ maxWidth: "580px" }}
      >
        <div class="jb-modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "9px" }}>
            <div class="jb-part-icon-box" style={{ width: "30px", height: "30px" }}>
              <IconHelpCircle size={15} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: "13.5px" }}>Help &amp; Shortcuts</div>
              <div style={{ fontSize: "11px", color: "var(--jb-text-subtle)" }}>
                Quick workbench guide &amp; keyboard controls
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <div class="jb-lens-group" role="tablist" aria-label="Help sections">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "guide"}
                class={`jb-lens-btn ${tab === "guide" ? "jb-lens-btn-active" : ""}`}
                onClick={() => setTab("guide")}
              >
                Quick Guide
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "shortcuts"}
                class={`jb-lens-btn ${tab === "shortcuts" ? "jb-lens-btn-active" : ""}`}
                onClick={() => setTab("shortcuts")}
              >
                Shortcuts
              </button>
            </div>
            <button
              type="button"
              class="jb-btn jb-btn-ghost jb-btn-icon-sm"
              onClick={onClose}
              aria-label="Close help"
            >
              <IconX size={15} />
            </button>
          </div>
        </div>

        <div class="jb-modal-body" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {onGuide && <div class="jb-guide-actions">
            <button type="button" class="jb-btn jb-btn-primary" onClick={() => onGuide("tour")}>Take a tour</button>
            <button type="button" class="jb-btn" onClick={() => onGuide("news")}>What's new</button>
          </div>}
          {tab === "guide"
            ? GUIDE_SECTIONS.map((section) => (
                <div key={section.kicker}>
                  <div class="jb-section-kicker">{section.kicker}</div>
                  <div class="jb-shortcut-list">
                    {section.items.map((item) => (
                      <div
                        key={item.title}
                        class="jb-shortcut-row"
                        style={{ flexDirection: "column", alignItems: "flex-start", gap: "3px" }}
                      >
                        <strong style={{ fontSize: "12px", color: "var(--jb-text)" }}>
                          {item.title}
                        </strong>
                        <span
                          style={{
                            fontSize: "11.5px",
                            lineHeight: 1.45,
                            color: "var(--jb-text-muted)",
                          }}
                        >
                          {item.body}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            : GROUPS.map((group) => (
                <div key={group.title}>
                  <div class="jb-section-kicker">{group.title}</div>
                  <div class="jb-shortcut-list">
                    {group.items.map((item) => (
                      <div key={item.desc} class="jb-shortcut-row">
                        <span class="jb-shortcut-desc">{item.desc}</span>
                        <span class="jb-shortcut-keys">
                          {item.keys.map((k, idx) =>
                            k === "/" ? (
                              <span key={idx} class="jb-shortcut-sep">/</span>
                            ) : (
                              <kbd key={`${k}-${idx}`} class="jb-keycap">
                                {k}
                              </kbd>
                            ),
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
        </div>

        <div class="jb-modal-footer">
          <span style={{ fontSize: "11px", color: "var(--jb-text-subtle)" }}>
            Press <kbd class="jb-keycap">?</kbd> on the canvas to open this guide. On macOS, use Command in place of Ctrl.
          </span>
          <button type="button" class="jb-btn jb-btn-primary" onClick={onClose}>
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
