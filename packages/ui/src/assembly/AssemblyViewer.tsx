import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import type { ComputedDiagram } from "@jumperbench/core";
import { IconBox, IconDownload, IconMaximize, IconRedo, IconRotateCw, IconUndo, IconX } from "../components/Icons.js";
import { useDialogKeyboard } from "../components/useDialogKeyboard.js";
import { defaultLayout, gridOffset, inspectFit, limits, models, placeParts, restoreLayout, round, updateBoard,
  type BoardSettings, type Layout, type Model, type Placement } from "./layout.js";
import { createViewer, type View } from "./viewer.js";
import { describeBodies, useCadAssembly, useCadMeshes } from "./useCadAssembly.js";
import { CadPanel } from "./CadPanel.js";
import type { CadTransport } from "./cad.js";
import "./assembly.css";

interface Props { cad?: CadTransport; diagramId: string; computed: ComputedDiagram; initialPart?: string; onClose: () => void }
type Page = "Board" | "Parts" | "Enclosure" | "CAD";
type Numeric = "width" | "height" | "depth" | "x" | "y" | "lift";
type History = { past: Layout[]; current: Layout; future: Layout[] };

function Field({ label, value, min, max, step = 0.1, change }: {
  label: string; value: number; min: number; max: number; step?: number; change: (value: number) => void;
}) {
  return <label class="jb-mm">{label}
    <input type="number" inputMode="decimal" min={min} max={max} step={step} value={value}
      onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
      onChange={e => {
        const n = e.currentTarget.valueAsNumber;
        if (!Number.isFinite(n)) { e.currentTarget.value = String(value); return; }
        const v = round(Math.max(min, Math.min(max, step === 1 ? Math.round(n) : n)));
        e.currentTarget.value = String(v);
        if (v !== value) change(v);
      }} />
  </label>;
}

function download(blob: Blob, filename: string) {
  const a = document.createElement("a"), url = URL.createObjectURL(blob);
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function AssemblyViewer({ computed, initialPart, onClose, cad, diagramId }: Props) {
  const dialog = useDialogKeyboard(onClose, ".jb-assembly-close");
  const canvas = useRef<HTMLCanvasElement>(null), labels = useRef<HTMLDivElement>(null);
  const viewer = useRef<ReturnType<typeof createViewer> | null>(null);
  const { diagram } = computed;
  const defaults = useMemo(() => defaultLayout(diagram.title, diagram.description), [diagram.title, diagram.description]);
  const storage = "jumperbench.assembly.v1." + diagram.id;
  const [history, setHistory] = useState<History>(() => {
    let current = defaults;
    try {
      const saved = localStorage.getItem(storage);
      if (saved) current = restoreLayout(defaults, saved);
    } catch { /* New or restricted browser storage */ }
    return { current, past: [], future: [] };
  });
  const [stored, setStored] = useState(true);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [exporting, setExporting] = useState(false);
  const [selected, setSelected] = useState<string | null>(initialPart ?? null);
  const [page, setPage] = useState<Page>(initialPart ? "Parts" : "Board");
  const [enclosure, setEnclosure] = useState(false);
  const [showLabels, setLabels] = useState(false);
  const [showWires, setWires] = useState(false);
  const [move, setMove] = useState(false);
  const [measure, setMeasure] = useState(false);
  const [distance, setDistance] = useState("");
  const [snap, setSnap] = useState(true);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set(["case-lid"]));
  const [illustrated, setIllustrated] = useState(false);
  const [cadSelected, setCadSelected] = useState<string | null>(null);
  const opened = useRef(false);
  const server = useCadAssembly(cad, diagramId, () => {
    if (!opened.current) setPage("CAD");
  });
  const cadPage = page === "CAD";
  const layout = history.current, b = layout.board;
  const parts = useMemo(() => placeParts(computed, layout), [computed, layout]);
  const shared = cadPage ? server.snapshot : undefined;
  const sharedParts = useMemo(() => shared ? placeParts(computed, shared.design.layout) : parts, [computed, shared, parts]);
  const items = useMemo(() => shared ? describeBodies(shared, sharedParts) : [], [shared, sharedParts]);
  const preview = useCadMeshes(cad, diagramId, failed ? undefined : shared, items);
  const solids = useMemo(() => preview.meshes ? { meshes: preview.meshes, hidden, selected: cadSelected, illustrated } : undefined,
    [preview.meshes, hidden, cadSelected, illustrated]);
  const shownBoard = shared?.design.layout.board ?? b;
  const part = parts.find(p => p.id === selected);
  const active = sharedParts.filter(p => !p.excluded);
  const labelled = solids ? solids.meshes.filter(p => !hidden.has(p.id)) : active;
  const shownSelection = cadPage ? cadSelected : selected;
  const fit = useMemo(() => inspectFit(b, parts), [b, parts]);
  const issues = new Set(fit.issues.flatMap(i => i.ids));
  const serialized = JSON.stringify({ version: 1, ...layout });
  useEffect(() => {
    try { localStorage.setItem(storage, serialized); setStored(true); } catch { setStored(false); }
  }, [storage, serialized]);

  const commit = (next: Layout) => {
    setHistory(h => ({ current: next, past: [...h.past.slice(-49), h.current], future: [] }));
    setMessage("");
  };
  function undo() {
    setHistory(h => h.past.length ? { past: h.past.slice(0, -1), current: h.past.at(-1)!,
      future: [h.current, ...h.future] } : h);
  }
  function redo() {
    setHistory(h => h.future.length ? { past: [...h.past, h.current], current: h.future[0]!, future: h.future.slice(1) } : h);
  }
  const select = (id: string | null) => {
    setSelected(id);
    if (id) setPage("Parts");
  };
  const edit = (id: string, patch: Partial<Placement>) => {
    const next = { ...layout.edits[id], ...patch };
    if (patch.width || patch.height || patch.depth || patch.model) {
      next.accuracy = "estimated";
      delete next.source;
    }
    commit({ ...layout, edits: { ...layout.edits, [id]: next } });
  };
  const rotate = () => { if (part && page === "Parts") edit(part.id, { angle: (part.angle + 90) % 360 }); };
  const field = (key: keyof BoardSettings, label: string) => <Field label={label} value={b[key]}
    min={limits[key][0]} max={limits[key][1]} step={key === "rows" || key === "columns" ? 1 : key === "pitch" ? 0.01 : 0.1}
    change={v => commit({ ...layout, board: updateBoard(b, key, v) })} />;
  const dimension = (key: Numeric, label: string) => part && <Field label={label} value={part[key]}
    min={key === "x" || key === "y" ? -500 : key === "lift" ? 0 : 0.1} max={500}
    change={v => edit(part.id, { [key]: v })} />;

  useLayoutEffect(() => {
    try {
      viewer.current = createViewer(canvas.current!, labels.current!, () => setFailed(true));
    } catch { setFailed(true); }
    return () => { viewer.current?.dispose(); viewer.current = null; };
  }, []);
  useLayoutEffect(() => {
    if (failed) return;
    viewer.current?.update({ board: shownBoard, parts: sharedParts, cad: solids, wires: diagram.wires, selected: shownSelection,
      enclosure: enclosure && !cadPage, showWires: showWires && !cadPage, move: move && !cadPage,
      snap, select: cadPage ? setCadSelected : select, measure, onDistance: setDistance,
      moveTo: (id, x, y) => { select(id); edit(id, { x, y }); } });
  }, [shownBoard, sharedParts, diagram.wires, shownSelection, solids, cadPage, enclosure, showWires, move, snap, showLabels, measure, failed]);

  const exportGlb = async () => {
    if (!viewer.current) return;
    setExporting(true); setMessage("");
    try { download(await viewer.current.glb(), "JumperBench-assembly.glb"); }
    catch { setMessage("Could not export the 3D model. Save the layout to keep your measurements."); }
    finally { setExporting(false); }
  };
  const toggle = (ids: string[], hide: boolean) => setHidden(current => {
    const next = new Set(current);
    for (const id of ids) hide ? next.add(id) : next.delete(id);
    return next;
  });
  const stat = (label: string, value: number) => <div><span>{label}</span>
    <b class={value < 0 ? "jb-fit-issue" : ""}>{round(value)} mm</b></div>;

  useEffect(() => {
    // Clicking the canvas or disabling an undo button can return focus to the document.
    const onKey = (e: KeyboardEvent) => {
      if (cadPage || e.defaultPrevented || e.isComposing || e.altKey || !(e.target instanceof Element)) return;
      if (e.target !== document.body && !dialog.current?.contains(e.target)) return;
      if (e.target.closest("input,select,textarea,[contenteditable]")) return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (key === "z" || key === "y")) {
        e.preventDefault();
        if (e.shiftKey || key === "y") redo();
        else undo();
      } else if (key === "r" && !e.ctrlKey && !e.metaKey && !e.repeat) rotate();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return <div class="jb-assembly" ref={dialog} role="dialog" aria-modal="true" aria-label="3D perfboard" tabIndex={-1}
    onPointerDownCapture={() => { opened.current = true; }} onKeyDownCapture={() => { opened.current = true; }}>
    <header class="jb-assembly-head">
      <IconBox size={19} /><strong>3D perfboard</strong>
      <span class="jb-assembly-name">{diagram.title}</span>
      <button disabled={cadPage || !history.past.length} aria-label="Undo layout change" title="Undo layout change" onClick={undo}><IconUndo size={15} /></button>
      <button disabled={cadPage || !history.future.length} aria-label="Redo layout change" title="Redo layout change" onClick={redo}><IconRedo size={15} /></button>
      <button onClick={exportGlb} disabled={failed || exporting || (cadPage && !solids)} title={solids?.illustrated ? "Download visible models including illustrations" : "Download visible models for Blender"}>
        <IconDownload size={14} />{exporting ? "Exporting…" : "Export GLB"}</button>
      <button class="jb-assembly-close" onClick={onClose} aria-label="Close 3D perfboard" title="Return to circuit (Esc)"><IconX size={18} /></button>
    </header>
    <div class="jb-assembly-stage">
      <canvas ref={canvas} aria-label="Interactive 3D assembly" style={{ cursor: measure ? "crosshair" : !cadPage && move ? "move" : "grab" }} />
      <div ref={labels} class="jb-assembly-labels">
        {!failed && labelled.filter(p => showLabels || p.id === shownSelection).map(p =>
          <span key={p.id} data-label={p.id} class={p.id === shownSelection ? "chosen" : ""}>{p.name}</span>)}
      </div>
      {failed ? <div class="jb-assembly-flat">
        <p>WebGL 2 is unavailable. Showing the top layout.</p>
        <svg viewBox={[-shownBoard.width * 0.6, -shownBoard.depth * 0.6, shownBoard.width * 1.2, shownBoard.depth * 1.2].join(" ")}>
          <rect x={-shownBoard.width / 2} y={-shownBoard.depth / 2} width={shownBoard.width} height={shownBoard.depth} fill="#176452" />
          {active.map(p => <rect key={p.id} transform={`translate(${p.x} ${-p.y}) rotate(${p.angle})`}
            x={-p.width / 2} y={-p.depth / 2} width={p.width} height={p.depth} stroke="#eee" strokeWidth={0.18}
            fill={p.id === shownSelection ? "#e4a44b" : "#34445c"} onClick={() => cadPage ? setCadSelected(p.id) : select(p.id)}><title>{p.name}</title></rect>)}
        </svg>
      </div> : <>
        <div class="jb-assembly-toolbar">
          {(["Angle", "Top", "Front", "Side", "Bottom"] as View[]).map(v =>
            <button key={v} onClick={() => viewer.current?.fit(v)}>{v}</button>)}
          <button aria-label="Fit assembly" title="Fit assembly" onClick={() => viewer.current?.fit()}><IconMaximize size={14} /></button>
        </div>
        <div class="jb-assembly-tools">
          {!cadPage && <button aria-pressed={move} onClick={() => { if (!move) viewer.current?.fit("Top"); setMeasure(false); setMove(!move); }}>Move parts</button>}
          {!cadPage && move && <button aria-pressed={snap} onClick={() => setSnap(!snap)}>Pitch snap</button>}
          <button aria-pressed={measure} onClick={() => { setMove(false); setMeasure(!measure); }}>Measure</button>
          <button aria-pressed={showLabels} onClick={() => setLabels(!showLabels)}>Labels</button>
          {!cadPage && <button aria-pressed={showWires} onClick={() => setWires(!showWires)}>Links</button>}
          {!cadPage && <button aria-pressed={enclosure} onClick={() => { setEnclosure(!enclosure); if (!enclosure) setPage("Enclosure"); }}>Case</button>}
          {solids?.meshes.some(m => m.envelope) && <button aria-pressed={illustrated}
            title="Show detailed component illustrations in place of estimated shapes" onClick={() => setIllustrated(v => !v)}>Illustrations</button>}
          {solids?.meshes.some(m => m.id === "case-lid") && <button aria-pressed={!hidden.has("case-lid")}
            onClick={() => toggle(["case-lid"], !hidden.has("case-lid"))}>Lid</button>}
        </div>
        {measure && <div class="jb-assembly-distance">{distance || "Pick two points on the board or parts"}</div>}
        <div class="jb-assembly-guide">{measure ? "Click a surface to measure · Drag to orbit" : !cadPage && showWires ? "Links show logical connections between part centers" :
          !cadPage && move ? "Drag a part to move it · R rotates the selection" : "Drag to orbit · Scroll to zoom · Right-drag to pan"}</div>
      </>}
      {message && <div class="jb-assembly-message" role="status">{message}</div>}
    </div>
    <aside class="jb-assembly-panel">
      <nav>{(["Board", "Parts", "CAD", "Enclosure"] as Page[]).filter(v => v !== "CAD" || cad).map(v => <button key={v} aria-pressed={page === v}
        onClick={() => { setPage(v); if (v === "Enclosure") setEnclosure(true); }}>
        {v}{v === "Parts" ? " " + parts.length : ""}</button>)}</nav>
      <section class="jb-assembly-pane" key={page}>
        {cadPage && <CadPanel server={server} preview={preview} items={items} layout={layout}
          useLayout={next => { commit(next); setPage("Board"); }} hidden={hidden} onHide={toggle}
          selected={cadSelected} illustrated={illustrated} onSelect={id => { setCadSelected(id); toggle([id], false); }} failed={failed} />}
        {page === "Board" && <>
          <h3>Perfboard <small>mm</small></h3>
          <div class="jb-measures">{field("width", "Width")}{field("depth", "Depth")}{field("thickness", "Thickness")}</div>
          <h3>Hole pattern</h3>
          <div class="jb-measures">{field("columns", "Columns")}{field("rows", "Rows")}{field("pitch", "Pitch (mm)")}</div>
          <p>{b.columns * b.rows} holes · First hole center {gridOffset(b.width, b.pitch, b.columns)} mm from left, {gridOffset(b.depth, b.pitch, b.rows)} mm from front.</p>
          <h3>Placement</h3>
          <p>{parts.filter(p => p.hint).length} of {parts.length} parts have hole references in their subtitles. The rest start in rows. Select a body to adjust it.</p>
          <button class="jb-wide-action" onClick={() => { setPage("Enclosure"); setEnclosure(true); }}>Check enclosure fit →</button>
          <h3>Layout file</h3>
          <div class="jb-assembly-files">
            <button onClick={() => download(new Blob([serialized], { type: "application/json" }), "JumperBench-layout.json")}>Save layout</button>
            <label>Load layout<input type="file" accept=".json" aria-label="Load layout" onChange={async e => {
              const file = e.currentTarget.files?.[0]; e.currentTarget.value = "";
              if (!file) return;
              try {
                if (file.size > 2000000) throw Error();
                commit(restoreLayout(defaults, await file.text()));
              } catch { setMessage("Unable to read this layout file."); }
            }} /></label>
            <button onClick={() => { commit(defaults); setSelected(null); }}>Reset</button>
          </div>
          <p>Layout files match parts by component ID. GLB exports the board and visible parts at scale.</p>
        </>}
        {page === "Parts" && <>
          <h3>Components <small>{active.length} on board</small></h3>
          <div class="jb-assembly-parts">{parts.map(p =>
            <button key={p.id} title={p.id} aria-pressed={selected === p.id} onClick={() => select(p.id)}>
              <span>{p.name}</span><small>{p.excluded ? "Off board" : models[p.model]}</small>
            </button>)}
          </div>
          {part ? <div key={part.id}>
            <h3>{part.name}<button onClick={rotate} title="Rotate 90° clockwise (R)"><IconRotateCw size={14} />{part.angle}°</button></h3>
            <label class="jb-assembly-check"><input type="checkbox" checked={!part.excluded}
              onChange={() => edit(part.id, { excluded: !part.excluded })} />Include on board</label>
            <select value={part.model} aria-label="Body model" onChange={e => edit(part.id, { model: e.currentTarget.value as Model })}>
              {Object.entries(models).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
            <h3>Body size <small>mm</small></h3>
            <div class="jb-measures">{dimension("width", "Width")}{dimension("depth", "Depth")}{dimension("height", "Height")}</div>
            <h3>Position <small>mm</small></h3>
            <div class="jb-measures">{dimension("x", "Center X")}{dimension("y", "Center Y")}{dimension("lift", "Lift")}</div>
            <p>From board center, +X right and +Y toward the back. Lift is the gap under the body.</p>
            {part.hint && <p>Original hole notes · {part.hint}</p>}
            {issues.has(part.id) && <button class="jb-wide-action" onClick={() => { setPage("Enclosure"); setEnclosure(true); }}>Review fit warnings →</button>}
          </div> : <p>Select a part to edit its dimensions and placement.</p>}
        </>}
        {page === "Enclosure" && <>
          <h3>Inside dimensions <small>mm</small></h3>
          <div class="jb-measures">{field("caseWidth", "Width")}{field("caseDepth", "Depth")}{field("caseHeight", "Height")}</div>
          <div class="jb-assembly-offset">{field("standoff", "Under board (mm)")}
            <label class="jb-assembly-check"><input type="checkbox" checked={enclosure} onChange={() => setEnclosure(!enclosure)} />Show case</label></div>
          <h3>Clearance <small>Centered board</small></h3>
          <div class="jb-assembly-stats">{stat("Tightest side", fit.side)}{stat("Front or back", fit.end)}{stat("Above assembly", fit.lid)}</div>
          <p>Minimum centered interior for the current bodies and standoff is {fit.width} × {fit.depth} × {fit.height} mm before tolerances.</p>
          <h3>Fit warnings <small>{fit.issues.length}</small></h3>
          {!fit.issues.length && <p>No body overlaps or boundary crossings found.</p>}
          <div class="jb-fit-list">{fit.issues.map((i, n) => <button key={n} disabled={!i.ids.length}
            onClick={() => select(i.ids[0]!)}>{i.text}</button>)}</div>
          <p>Checks use rectangular body bounds. Allow extra space for leads, solder, wiring, connectors, supports and print tolerances.</p>
        </>}
      </section>
      <footer><strong>{cadPage ? "Check reference dimensions" : "Estimated dimensions"}</strong>
        <p>Verify sizes and mounting positions against your hardware before printing.</p>
        <small>{cadPage ? "Shared CAD · Browser layout is separate" : stored ? "Layout saved in this browser" : "Storage unavailable · Save a layout file"}</small>
      </footer>
    </aside>
  </div>;
}
