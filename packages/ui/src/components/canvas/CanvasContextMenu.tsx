import type { ComponentType } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { IconChevronRight } from "../Icons.js";
import { shortcutLabel, type ShortcutId } from "../../state/shortcuts.js";

export interface CanvasMenuAction {
  id: string;
  label: string;
  icon?: ComponentType<{ size?: number }>;
  shortcut?: ShortcutId;
  count?: number;
  separatorBefore?: boolean;
  children?: CanvasMenuAction[];
  disabled?: boolean;
  danger?: boolean;
  run?: () => void;
  preview?: () => void;
}

/** Context actions share keyboard navigation and never leak keys to the canvas. */
export function CanvasContextMenu({ x, y, label, actions, onClose, onClearPreview }: {
  x: number; y: number; label: string; actions: CanvasMenuAction[];
  onClose: () => void; onClearPreview: () => void;
}) {
  const menu = useRef<HTMLDivElement>(null);
  const submenu = useRef<HTMLDivElement>(null);
  const [openSubmenu, setOpenSubmenu] = useState<string | null>(null);
  const focusSubmenu = useRef(false);
  const branch = actions.find(action => action.id === openSubmenu);
  const openBranch = (action: CanvasMenuAction, focus: boolean) => {
    if (action.disabled || !action.children) return;
    onClearPreview(); focusSubmenu.current = focus; setOpenSubmenu(action.id);
    if (focus && action.id === openSubmenu) submenu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  };
  const closeBranch = () => {
    setOpenSubmenu(null); onClearPreview();
    menu.current?.querySelector<HTMLButtonElement>(`[data-menu-action="${openSubmenu}"]`)?.focus();
  };
  useLayoutEffect(() => {
    const element = menu.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    element.style.left = `${Math.max(8, Math.min(x, window.innerWidth - rect.width - 8))}px`;
    element.style.top = `${Math.max(8, Math.min(y, window.innerHeight - rect.height - 8))}px`;
    element.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  }, [x, y]);
  useLayoutEffect(() => {
    const element = submenu.current;
    const trigger = menu.current?.querySelector<HTMLButtonElement>(`[data-menu-action="${openSubmenu}"]`);
    if (!element || !trigger) return;
    const parent = menu.current!.getBoundingClientRect(), anchor = trigger.getBoundingClientRect(), rect = element.getBoundingClientRect();
    const left = parent.right + rect.width + 4 <= window.innerWidth - 8 ? parent.right + 4 : parent.left - rect.width - 4;
    element.style.left = `${Math.max(8, Math.min(left, window.innerWidth - rect.width - 8))}px`;
    element.style.top = `${Math.max(8, Math.min(anchor.top - 4, window.innerHeight - rect.height - 8))}px`;
    if (focusSubmenu.current) {
      element.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus(); focusSubmenu.current = false;
    }
  }, [openSubmenu, x, y]);
  const rows = (items: CanvasMenuAction[], nested = false) => items.map(action => {
    const Icon = action.icon;
    return <div key={action.id} role="none" class="jb-canvas-menu-row">
      {action.separatorBefore && <div class="jb-canvas-menu-separator" role="separator" />}
      <button type="button" role="menuitem" data-menu-action={action.id} title={action.label} disabled={action.disabled}
        aria-haspopup={action.children ? "menu" : undefined}
        aria-expanded={action.children ? openSubmenu === action.id : undefined}
        aria-controls={action.children && openSubmenu === action.id ? "jb-canvas-arrange-submenu" : undefined}
        class={`jb-menu-item jb-canvas-menu-item${action.danger ? " jb-canvas-context-danger" : ""}`}
        onMouseEnter={event => {
          event.currentTarget.focus(); onClearPreview(); action.preview?.();
          if (!nested) { if (action.children) openBranch(action, false); else setOpenSubmenu(null); }
        }}
        onFocus={() => {
          onClearPreview(); action.preview?.();
          if (!nested && openSubmenu !== action.id) setOpenSubmenu(null);
        }} onBlur={onClearPreview}
        onClick={() => {
          if (action.children) { openBranch(action, true); return; }
          onClose(); action.run?.();
        }}>
        <span class="jb-canvas-menu-icon" aria-hidden="true">{Icon && <Icon size={15} />}</span>
        <span class="jb-canvas-menu-label">{action.label}</span>
        <span class="jb-canvas-menu-trailing">
          {action.count !== undefined && <span class="jb-canvas-menu-count" aria-label={`${action.count} wires`}>{action.count}</span>}
          {action.shortcut && <kbd class="jb-canvas-menu-shortcut" aria-hidden="true">{shortcutLabel(action.shortcut)}</kbd>}
          {action.children && <IconChevronRight size={13} />}
        </span>
      </button>
    </div>;
  });
  return <div ref={menu} class="jb-canvas-context-menu" role="menu" aria-label={label}
    style={{ left: x, top: y }} onPointerDown={event => event.stopPropagation()}
    onMouseDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}
    onMouseLeave={onClearPreview} onKeyDown={event => {
      event.stopPropagation();
      const currentMenu = event.target instanceof Element ? event.target.closest('[role="menu"]') : menu.current;
      const nested = currentMenu === submenu.current;
      if ((event.key === "ArrowLeft" || event.key === "Escape") && nested) { event.preventDefault(); closeBranch(); return; }
      if (event.key === "Escape" || event.key === "Tab") {
        if (event.key === "Escape") event.preventDefault();
        onClose(); return;
      }
      const activeId = document.activeElement?.getAttribute("data-menu-action");
      const activeAction = (nested ? branch?.children : actions)?.find(action => action.id === activeId);
      if (event.key === "ArrowRight" && activeAction?.children) { event.preventDefault(); openBranch(activeAction, true); return; }
      const items = Array.from(currentMenu?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])
        .filter(item => item.closest('[role="menu"]') === currentMenu);
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === "ArrowDown" ? (index + 1) % items.length
        : event.key === "ArrowUp" ? (index - 1 + items.length) % items.length
          : event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : -1;
      if (next >= 0) { event.preventDefault(); items[next]?.focus(); }
    }}>
    {rows(actions)}
    {branch?.children && <div ref={submenu} id="jb-canvas-arrange-submenu" class="jb-canvas-context-menu jb-canvas-submenu" role="menu" aria-label={branch.label}>
      {rows(branch.children, true)}
    </div>}
  </div>;
}
