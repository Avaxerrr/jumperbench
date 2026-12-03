import { useEffect } from "preact/hooks";
import { IconHelpCircle, IconX } from "./Icons.js";

interface ShortcutsModalProps {
  onClose: () => void;
}

interface ShortcutRow {
  keys: string[];
  desc: string;
}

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
      { keys: ["Left-Drag"], desc: "Box / marquee select multiple parts (default Select tool)" },
      { keys: ["Shift", "Click Part"], desc: "Add or remove part from multi-selection" },
      { keys: ["Shift", "A"], desc: "Open Part & Board Catalog (or Right-Click empty canvas)" },
      { keys: ["X"], desc: "Flip selected part(s) Left / Right" },
      { keys: ["Delete"], desc: "Remove selected parts or selected wire" },
      { keys: ["Ctrl", "A"], desc: "Select all parts on canvas" },
    ],
  },
  {
    title: "Canvas Navigation & History",
    items: [
      { keys: ["Right-Drag"], desc: "Pan canvas (plain Right-Click opens Add Part menu)" },
      { keys: ["Space", "Drag"], desc: "Pan canvas (also Middle-Mouse Drag)" },
      { keys: ["Scroll"], desc: "Zoom in / out smoothly" },
      { keys: ["V", "/", "H"], desc: "Switch between Select (V) and Hand Pan (H) tools" },
      { keys: ["F"], desc: "Fit & center entire circuit in view" },
      { keys: ["Ctrl", "Z", "/", "Y"], desc: "Undo / Redo any edit" },
    ],
  },
];

export function ShortcutsModal({ onClose }: ShortcutsModalProps) {
  useEffect(() => {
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
        aria-label="Keyboard Shortcuts and Controls"
        style={{ maxWidth: "560px" }}
      >
        <div class="jb-modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "9px" }}>
            <div class="jb-part-icon-box" style={{ width: "30px", height: "30px" }}>
              <IconHelpCircle size={15} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: "13.5px" }}>Controls &amp; Shortcuts</div>
              <div style={{ fontSize: "11px", color: "var(--jb-text-subtle)" }}>
                Figma / KiCad selection &amp; pan · Blender wire knife · Unreal instant cut
              </div>
            </div>
          </div>
          <button
            type="button"
            class="jb-btn jb-btn-ghost jb-btn-icon-sm"
            onClick={onClose}
            aria-label="Close shortcuts"
          >
            <IconX size={15} />
          </button>
        </div>

        <div class="jb-modal-body" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {GROUPS.map((group) => (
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
