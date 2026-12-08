import { useLayoutEffect, useState } from "preact/hooks";
import { IconHelpCircle, IconX } from "./Icons.js";

interface ShortcutsModalProps {
  onClose: () => void;
}

interface ShortcutRow {
  keys: string[];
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
        body: "Right-click anywhere on the canvas to search and drop MCUs, sensors, displays, resistors, LEDs, and saved library parts right at your cursor — or press Shift+A to browse the full catalog.",
      },
      {
        title: "Connect & customize wires",
        body: "Click any pin hole, then click a target pin hole to wire them. Right-click any wire to pick a Dupont ribbon color, add a desk note, mark it wired, or snip it.",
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
  {
    title: "Fast Wire Cutting & Wiring",
    items: [
      { keys: ["Ctrl", "Right-Drag"], desc: "Wire knife — swipe across wires to slice them (Blender)" },
      { keys: ["Alt", "Click"], desc: "Instant snip — disconnect a single wire (Unreal)" },
      { keys: ["Click Pin", "Click Pin"], desc: "Draw new wire with live short-circuit guardrails" },
      { keys: ["Shift", "Click Wire"], desc: "Toggle wire built / checked ✓" },
      { keys: ["Right-Click Wire"], desc: "Change Dupont color, edit note, or break wire" },
    ],
  },
  {
    title: "Selection & Part Editing",
    items: [
      { keys: ["Left-Drag"], desc: "Pan empty canvas (default Hand tool); drag a part to move it" },
      { keys: ["Shift", "Click Part"], desc: "Add or remove part from multi-selection" },
      { keys: ["Shift", "A"], desc: "Open Part & Board Catalog (or Right-Click empty canvas)" },
      { keys: ["X"], desc: "Swap polarized terminal orientation or mirror a custom pin layout" },
      { keys: ["Delete"], desc: "Remove selected parts or selected wire" },
      { keys: ["Ctrl", "A"], desc: "Select all parts on canvas" },
    ],
  },
  {
    title: "Canvas Navigation & Bench Tools",
    items: [
      { keys: ["P"], desc: "Toggle live bench Power ON / OFF (DC simulation)" },
      { keys: ["M"], desc: "Toggle 2-Probe Multimeter (DC Voltage / Continuity Beep)" },
      { keys: ["T"], desc: "Toggle Trace Net tool (highlight multi-hop electrical path)" },
      { keys: ["Right-Drag"], desc: "Pan canvas (plain Right-Click opens Add Part menu)" },
      { keys: ["Space", "Drag"], desc: "Pan canvas (also Middle-Mouse Drag)" },
      { keys: ["Scroll"], desc: "Zoom in / out smoothly" },
      { keys: ["V", "/", "H"], desc: "Switch between Select (V) and Hand Pan (H) tools" },
      { keys: ["F"], desc: "Fit & center entire circuit in view" },
      { keys: ["Ctrl", "Z", "/", "Y"], desc: "Undo / Redo any edit (per sheet tab)" },
    ],
  },
];

export function ShortcutsModal({ onClose }: ShortcutsModalProps) {
  const [tab, setTab] = useState<"guide" | "shortcuts">("guide");

  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      class="jb-popover-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        class="jb-modal jb-modal-lg"
        role="dialog"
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
            Press <kbd class="jb-keycap">?</kbd> anytime to toggle this guide
          </span>
          <button type="button" class="jb-btn jb-btn-primary" onClick={onClose}>
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
