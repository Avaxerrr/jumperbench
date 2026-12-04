import { useRef, useState } from "preact/hooks";

export interface ProjectMenuProps {
  onOpenCode(): void;
  codeOpen: boolean;
  savedCircuitCount?: number;
  onOpenSavedCircuits?: () => void;
}

export function ProjectMenu({ onOpenCode, codeOpen, savedCircuitCount, onOpenSavedCircuits }: ProjectMenuProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return <div class="jb-project-menu" onMouseEnter={() => setOpen(true)}
    onMouseLeave={() => setOpen(false)}
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false); }}
    onKeyDown={(event) => {
      if (event.key === "Escape") { event.stopPropagation(); setOpen(false); trigger.current?.focus(); }
      if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); requestAnimationFrame(() => trigger.current?.parentElement?.querySelector<HTMLButtonElement>(".jb-project-menu-items button")?.focus()); }
    }}>
    <button ref={trigger} type="button" class="jb-btn jb-btn-ghost jb-btn-sm" aria-expanded={open}
      aria-label="Project menu" title="Project menu — hover to expand"
      aria-controls="jb-project-menu-items" onClick={() => setOpen(true)}><span aria-hidden="true">☰</span></button>
    {open && <div id="jb-project-menu-items" class="jb-project-menu-items" aria-label="Project actions">
      <button type="button" onClick={() => { onOpenCode(); setOpen(false); }} aria-pressed={codeOpen}>
        <span class="jb-project-menu-icon">&lt;/&gt;</span><span>Code & files<small>Inspect and edit project source</small></span>
      </button>
      {onOpenSavedCircuits && <button type="button" onClick={() => { onOpenSavedCircuits(); setOpen(false); }}>
        <span class="jb-project-menu-icon">▤</span><span>Saved Circuits<small>Saved on this computer{savedCircuitCount !== undefined ? ` · ${savedCircuitCount}` : ""}</small></span>
      </button>}
    </div>}
  </div>;
}
