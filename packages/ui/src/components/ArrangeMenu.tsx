import { useEffect, useRef, useState } from "preact/hooks";
import type { Arrangement } from "@jumperbench/core";
import { IconGrid } from "./Icons.js";

const OPTIONS: Array<{ mode: Arrangement; label: string }> = [
  { mode: "grid", label: "Grid / box" },
  { mode: "row", label: "Horizontal row" },
  { mode: "column", label: "Vertical column" },
  { mode: "auto", label: "Connected auto-layout" },
];

export function ArrangeMenu({ disabled, onArrange }: { disabled: boolean; onArrange: (mode: Arrangement) => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: MouseEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", dismiss);
    return () => window.removeEventListener("mousedown", dismiss);
  }, [open]);

  return (
    <div
      class="jb-menu-wrap jb-arrange-menu"
      ref={wrap}
      onMouseEnter={() => { if (!disabled) setOpen(true); }}
      onMouseLeave={() => setOpen(false)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false); }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        class={`jb-btn jb-btn-icon-sm ${open ? "jb-btn-active-soft" : "jb-btn-ghost"}`}
        aria-label="Arrange parts"
        title="Arrange parts"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown") return;
          event.preventDefault();
          setOpen(true);
          window.requestAnimationFrame(() => wrap.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus());
        }}
      >
        <IconGrid size={14} />
      </button>
      {open && !disabled && (
        <div class="jb-menu-popover" role="menu" aria-label="Arrange layout" onKeyDown={(event) => {
          const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
          const index = items.indexOf(document.activeElement as HTMLButtonElement);
          const next = event.key === "ArrowDown" ? (index + 1) % items.length
            : event.key === "ArrowUp" ? (index - 1 + items.length) % items.length
              : event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : -1;
          if (next >= 0) { event.preventDefault(); items[next]?.focus(); }
        }}>
          {OPTIONS.map(({ mode, label }) => (
            <button key={mode} type="button" class="jb-menu-item" role="menuitem" onClick={() => {
              setOpen(false);
              trigger.current?.focus();
              onArrange(mode);
            }}>{label}</button>
          ))}
        </div>
      )}
    </div>
  );
}
