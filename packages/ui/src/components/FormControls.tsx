import { useEffect, useRef, useState } from "preact/hooks";
import { IconCheck, IconChevronDown } from "./Icons.js";
import { stepNumberValue } from "./numberInput.js";

export interface SelectOption {
  value: string;
  label: string;
  group?: string;
}

interface ThemedSelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
}

interface MenuCoords {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
}

/**
 * Custom theme-matched dropdown menu (replaces native Windows white OS <select> popups).
 * Uses fixed viewport coordinates so it never clips inside scrollable modals.
 */
export function ThemedSelect({
  value,
  options,
  onChange,
  ariaLabel,
}: ThemedSelectProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const selectedOpt = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        wrapRef.current &&
        !wrapRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onResize = () => setOpen(false);
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  const toggleOpen = () => {
    if (!open && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < 236 && rect.top > spaceBelow;
      setCoords({
        left: rect.left,
        width: rect.width,
        ...(openUp
          ? { bottom: window.innerHeight - rect.top + 4 }
          : { top: rect.bottom + 4 }),
      });
    }
    setOpen((v) => !v);
  };

  // Preserve original group ordering cleanly
  const groups: Array<{ group: string | null; items: SelectOption[] }> = [];
  for (const opt of options) {
    const gName = opt.group ?? null;
    const existing = groups.find((g) => g.group === gName);
    if (existing) existing.items.push(opt);
    else groups.push({ group: gName, items: [opt] });
  }

  return (
    <div class="jb-select-wrap" ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        class={`jb-select-trigger ${open ? "jb-select-trigger-open" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={toggleOpen}
      >
        <span class="jb-select-value">{selectedOpt?.label ?? value}</span>
        <IconChevronDown
          size={13}
          style={{
            color: "var(--jb-text-subtle)",
            transform: open ? "rotate(180deg)" : undefined,
            transition: "transform 0.12s ease",
          }}
        />
      </button>

      {open && coords && (
        <div
          ref={menuRef}
          class="jb-select-menu"
          role="listbox"
          style={{
            position: "fixed",
            left: `${coords.left}px`,
            width: `${coords.width}px`,
            top: coords.top !== undefined ? `${coords.top}px` : "auto",
            bottom: coords.bottom !== undefined ? `${coords.bottom}px` : "auto",
            right: "auto",
          }}
        >
          {groups.map((grp) => (
            <div key={grp.group ?? "__ungrouped"}>
              {grp.group && <div class="jb-select-group-label">{grp.group}</div>}
              {grp.items.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    class={`jb-select-option ${isSelected ? "jb-select-option-active" : ""}`}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                  >
                    <span class="jb-select-check">
                      {isSelected && <IconCheck size={12} />}
                    </span>
                    <span class="jb-select-option-label">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface ThemedNumberInputProps {
  value: string;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
}

/**
 * Theme-matched numeric input with crisp styled −/+ stepper buttons
 * (hides inconsistent native OS light spin arrows).
 */
export function ThemedNumberInput({
  value,
  min,
  max,
  step = 10,
  unit = "px",
  onChange,
  ariaLabel,
}: ThemedNumberInputProps) {
  const adjust = (delta: number) => {
    onChange(stepNumberValue(value, delta, min, max));
  };

  return (
    <div class="jb-num-wrap">
      <button
        type="button"
        class="jb-num-step-btn"
        onClick={() => adjust(-step)}
        aria-label={ariaLabel ? `Decrease ${ariaLabel}` : "Decrease"}
      >
        −
      </button>
      <input
        type="number"
        class="jb-num-input"
        min={min}
        max={max}
        step="any"
        value={value}
        aria-label={ariaLabel}
        onInput={(e) => onChange((e.target as HTMLInputElement).value)}
        onKeyDown={(event) => {
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            adjust(event.key === "ArrowUp" ? step : -step);
          }
        }}
      />
      {unit && <span class="jb-num-unit">{unit}</span>}
      <button
        type="button"
        class="jb-num-step-btn"
        onClick={() => adjust(step)}
        aria-label={ariaLabel ? `Increase ${ariaLabel}` : "Increase"}
      >
        +
      </button>
    </div>
  );
}
