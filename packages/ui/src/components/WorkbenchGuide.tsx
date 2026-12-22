import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { JumperBenchBridge } from "../bridge/types.js";
import { APP_VERSION } from "../version.js";
import { IconX } from "./Icons.js";
import { useDialogKeyboard } from "./useDialogKeyboard.js";
import "./workbenchGuide.css";

export type GuideMode = "tour" | "news";
type Offer = "welcome" | "news" | "none";
type Step = [target: string, title: string, body: string];
const edition = APP_VERSION.split(".").slice(0, 2).join(".");
const seenKey = "jumperbench.guide";
const laterKey = seenKey + ".later." + edition;

const tour: Step[] = [
  ["navigation", "Find your way around", "Scroll to zoom and right-drag to pan. Fit brings the whole circuit back into view. The question mark opens Help."],
  ["add", "Choose a part", "Click a card to configure it or double-click to place it. Press A on the canvas to search recent parts and favorites."],
  ["pins", "Connect and trace pins", "Click two terminals to draw a wire. Right-click a pin to highlight one wire, all direct connections or the entire net."],
  ["inspect", "Inspect a component", "Select a part to review its pins and edit its settings. The Parts tab lists components and jumper wires."],
  ["power", "Check the circuit", "Turn on simulated power to try switches and see modeled values. Use Meter for voltage or turn power off for continuity."],
  ["build", "Follow the wiring", "Build walks through the connections. Mark each wire as you go, then return to Workbench to edit."],
  ["layout", "Plan your layout in 3D", "Arrange parts on a perfboard and check enclosure clearance. Moving a part here leaves the wiring diagram intact."],
  ["file", "Keep your work", "Use Saved Circuits to reopen a project or export its circuit JSON. Save 3D layouts and CAD backups separately."],
];

// Review these highlights alongside the changelog for each feature release.
const news: Step[] = [
  ["add", "One card, more choices", "Pick an LED color, resistor value or motor winding before placing it. Quick Add remembers your configured parts."],
  ["inspect", "Change a preset in place", "Use Catalog preset in the inspector to switch variants. A change that would disconnect a wire is blocked."],
  ["canvas", "Reuse a group of parts", "Duplicate or paste a selection to place it in clear space. Wires between selected components stay connected."],
  ["updates", "Open without an assistant", "Run jumperbench open in a terminal. New npm installations also support jb. Click the version here for release notes and updates."],
];

function target(name: string): DOMRect | undefined {
  if (name === "pins") {
    const canvas = target("canvas");
    if (!canvas) return;
    for (const pin of document.querySelectorAll(".jb-pin-group[data-pin-ref]")) {
      const r = pin.getBoundingClientRect();
      if (r.width && r.left > canvas.left + 24 && r.right < canvas.right - 24 &&
          r.top > canvas.top + 68 && r.bottom < canvas.bottom - 68) return r;
    }
    return canvas;
  }
  const rect = document.querySelector('[data-guide="' + name + '"]')?.getBoundingClientRect();
  if (!rect?.width || !rect.height || rect.right <= 0 || rect.bottom <= 0 ||
      rect.left >= innerWidth || rect.top >= innerHeight) return;
  return rect;
}

function Walkthrough({ mode, saved, close }: { mode: GuideMode; saved: boolean; close: () => void }) {
  const [steps] = useState(() => (mode === "tour" ? tour : news).filter(([id]) => target(id)));
  const [index, setIndex] = useState(0);
  const dialog = useDialogKeyboard(close, ".jb-guide-next");
  const ring = useRef<HTMLDivElement>(null);
  const [id, title, body] = steps[index] ?? ["", "Workbench guide", "Return to the workbench to explore the available controls."];
  const last = index >= steps.length - 1;
  const next = () => last ? close() : setIndex(index + 1);

  useLayoutEffect(() => {
    const card = dialog.current!, highlight = ring.current!;
    function place() {
      const rect = target(id);
      highlight.hidden = !rect;
      const w = card.offsetWidth, h = card.offsetHeight;
      const x = rect ? rect.left + (rect.width - w) / 2 : (innerWidth - w) / 2;
      let y = (innerHeight - h) / 2;
      if (rect) {
        Object.assign(highlight.style, { left: rect.left - 3 + "px", top: rect.top - 3 + "px",
          width: rect.width + 6 + "px", height: rect.height + 6 + "px" });
        if (rect.bottom + h + 24 < innerHeight) y = rect.bottom + 14;
        else if (rect.top > h + 24) y = rect.top - h - 14;
      }
      card.style.left = Math.max(10, Math.min(innerWidth - w - 10, x)) + "px";
      card.style.top = Math.max(10, y) + "px";
    }
    place();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    observer?.observe(card);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [id]);

  return <div class="jb-guide-layer" onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div class="jb-guide-ring" ref={ring} />
    <div class="jb-guide-card" role="dialog" aria-modal="true" aria-label={mode === "tour" ? "Workbench tour" : "What's new"}
      ref={dialog} tabIndex={-1} onKeyDown={e => {
        if (e.key === "ArrowRight") { e.preventDefault(); next(); }
        if (e.key === "ArrowLeft" && index) { e.preventDefault(); setIndex(index - 1); }
      }}>
      <div aria-live="polite" aria-atomic="true">
        <div class="jb-guide-label">{mode === "tour" ? "Quick tour" : "What's new · v" + APP_VERSION} · {index + 1} / {steps.length || 1}</div>
        <strong>{title}</strong>
        <p>{id === "file" && !saved ? "Use File to export a copy of your circuit. Save the 3D layout separately from the Board panel." : body}</p>
      </div>
      <div class="jb-guide-actions">
        <button class="jb-btn jb-btn-sm jb-btn-ghost" onClick={close}>Skip</button>
        <button class="jb-btn jb-btn-sm jb-btn-ghost" disabled={!index} onClick={() => setIndex(index - 1)}>Back</button>
        <button class="jb-btn jb-btn-sm jb-btn-primary jb-guide-next" onClick={next}>{last ? "Done" : "Next"}</button>
      </div>
    </div>
  </div>;
}

interface Props {
  bridge: JumperBenchBridge;
  mode?: GuideMode;
  setMode: (mode?: GuideMode) => void;
  paused: boolean;
}

export function WorkbenchGuide({ bridge, mode, setMode, paused }: Props) {
  const [offer, setOffer] = useState<Offer>("none");
  const [invite, setInvite] = useState(true);
  const card = useRef<HTMLDivElement>(null);
  const remote = bridge.viewerGuide;
  useEffect(() => {
    let active = true;
    async function load() {
      try { if (sessionStorage.getItem(laterKey)) return; } catch { /* optional storage */ }
      if (remote) return remote();
      let previous: string | null = null;
      try { previous = localStorage.getItem(seenKey); } catch { /* memory only */ }
      return previous === edition ? "none" : previous ? "news" : "welcome";
    }
    void load().then(value => { if (active && value) setOffer(value); }).catch(() => {
      // A disconnected or older host still has the manual Help controls.
    });
    return () => { active = false; };
  }, [remote]);

  useEffect(() => {
    if (!invite) return;
    const outside = (event: Event) => {
      if (!card.current?.contains(event.target as Node)) setInvite(false);
    };
    window.addEventListener("pointerdown", outside, true);
    return () => window.removeEventListener("pointerdown", outside, true);
  }, [invite]);

  const hide = (later = false) => {
    setInvite(false);
    if (later) {
      try { sessionStorage.setItem(laterKey, "1"); } catch { /* memory only */ }
    } else if (remote) {
      void remote(true).catch(() => { /* Host offline. No circuit changes to retry. */ });
    } else {
      try { localStorage.setItem(seenKey, edition); } catch { /* memory only */ }
    }
  };
  useEffect(() => { if (mode) hide(); }, [mode]);

  const show = invite && !mode && !paused && offer !== "none";
  useLayoutEffect(() => {
    if (!show) return;
    const place = () => {
      const el = card.current!, help = target("help");
      // On small demo screens the header can leave less room than the
      // invitation itself. Use the space above the app instead of covering it.
      const canvas = target("canvas");
      const top = el.closest(".jb-shell")?.getBoundingClientRect().top ?? 0;
      const bottom = canvas && canvas.height < 320 && top > el.offsetHeight + 24
        ? innerHeight - top + 8
        : help ? Math.max(12, innerHeight - help.top + 13) : 80;
      el.style.bottom = Math.max(10, Math.min(bottom, innerHeight - el.offsetHeight - 10)) + "px";
      el.style.left = Math.max(10, Math.min(innerWidth - el.offsetWidth - 10, (help?.right ?? 10) - el.offsetWidth + 10)) + "px";
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place);
    };
  }, [show]);
  if (mode) return <Walkthrough mode={mode} saved={!!bridge.listSavedCircuits} close={() => {
    setMode();
    document.querySelector<HTMLElement>('[data-guide="help"]')?.focus({ preventScroll: true });
  }} />;
  if (!show) return null;
  const welcome = offer === "welcome";
  return <div ref={card} class="jb-guide-card jb-guide-invite" role="region" aria-label="Workbench introduction">
    <button class="jb-btn jb-btn-ghost jb-btn-icon-sm jb-guide-dismiss" aria-label="Dismiss invitation" onClick={() => hide()}><IconX size={14} /></button>
    <strong>{welcome ? "New to JumperBench?" : "What's new in v" + APP_VERSION}</strong>
    <p>{welcome ? "Explore the workbench in about a minute." : "Catch up on the latest workbench changes."}</p>
    <div class="jb-guide-actions">
      <button class="jb-btn jb-btn-sm jb-btn-primary" onClick={() => setMode(welcome ? "tour" : "news")}>{welcome ? "Start tour" : "What's new"}</button>
      {welcome && <button class="jb-btn jb-btn-sm jb-btn-ghost" onClick={() => setMode("news")}>What's new</button>}
      <button class="jb-btn jb-btn-sm jb-btn-ghost" onClick={() => hide(true)}>Maybe later</button>
    </div>
  </div>;
}
