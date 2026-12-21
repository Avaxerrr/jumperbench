import { useEffect, useState } from "preact/hooks";
import {
  materialDefaults, printerFileSchema, printerSettingsSchema,
  type PrinterCommand, type PrinterFile, type PrinterLibrary, type PrinterSettings,
} from "@jumperbench/core";
import type { useCadAssembly } from "./useCadAssembly.js";

type Server = ReturnType<typeof useCadAssembly>;
type NumericKey = { [K in keyof PrinterSettings]: PrinterSettings[K] extends number ? K : never }[keyof PrinterSettings];
const dimensions = ["Width", "Depth", "Height"];

// Check the rectangular envelope only. The full review ranks orientations and checks supports.
function fitsBed(size: number[], p: PrinterSettings) {
  const [width, depth, height] = p.bed;
  return size.some((z, axis) => {
    if (z > height + 1e-6 || (p.orientation !== "auto" && p.orientation[1] !== "xyz"[axis])) return false;
    const x = size[(axis + 1) % 3]!, y = size[(axis + 2) % 3]!;
    return (x <= width + 1e-6 && y <= depth + 1e-6) || (y <= width + 1e-6 && x <= depth + 1e-6);
  });
}
const fields: [NumericKey, string][] = [
  ["nozzle", "Nozzle (mm)"], ["layerHeight", "Layer height (mm)"],
  ["infill", "Infill (%)"], ["perimeters", "Perimeters"],
  ["speed", "Speed (mm/s)"], ["overhangAngle", "Overhang (°)"],
  ["filamentDiameter", "Filament (mm)"], ["density", "Density (g/cm³)"],
  ["shrinkage", "Shrinkage (%)"], ["tolerance", "Tolerance (mm)"],
];

function uniqueName(library: PrinterLibrary, base: string) {
  let name = base;
  for (let n = 2; library.profiles.some(p => p.name.toLowerCase() === name.toLowerCase()); n++)
    name = base.slice(0, 59) + " (" + n + ")";
  return name;
}

function download(file: PrinterFile) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
  link.href = url;
  link.download = file.name.replace(/[^a-z0-9_-]+/gi, "-") + ".jbprinter.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function NumberField({ label, value, update }: { label: string; value: number; update: (n: number) => void }) {
  return <label class="jb-mm">{label}
    <input type="number" step="any" aria-label={label} value={Number.isFinite(value) ? value : ""}
      onInput={e => update(e.currentTarget.valueAsNumber)} />
  </label>;
}

const message = (e: unknown) => e instanceof Error ? e.message : "Could not update printer profiles.";

export function PrinterPanel({ server, printable }: { server: Server; printable: boolean }) {
  const { snapshot, busy, profiles, run } = server;
  const review = snapshot?.review;
  const last = review?.settings ?? review?.manufacturing?.profile;
  const [library, setLibrary] = useState<PrinterLibrary>();
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [draft, setDraft] = useState<PrinterSettings>();
  const [layer, setLayer] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);

  function choose(list: PrinterLibrary, key: string) {
    const p = list.profiles.find(entry => entry.id === key);
    setId(key);
    setName(p && !p.builtin ? p.name : "");
    setDraft(p?.settings ?? last);
    setDeleting(false);
    setError("");
    setNotice("");
  }
  function initialize(list: PrinterLibrary) {
    const saved = list.profiles.find(p => p.id === review?.printer?.id);
    setLibrary(list);
    // Legacy reviews may have inline values. Never silently swap those for a new default.
    choose(list, last ? saved && equal(saved.settings, last) ? saved.id : "" : list.defaultId);
  }
  useEffect(() => {
    let active = true;
    void profiles({ op: "list" }).then(list => { if (active) initialize(list); })
      .catch(e => { if (active) setError(message(e)); });
    return () => { active = false; };
  }, []);

  async function request(command: PrinterCommand, feedback = "") {
    setPending(true);
    setError("");
    setNotice("");
    try {
      const next = await profiles(command);
      if (next.file) { download(next.file); return; }
      if (next.selectedId) {
        setLibrary(next);
        choose(next, next.selectedId);
        setEditing(command.op === "duplicate" || command.op === "import");
      } else initialize(next);
      setNotice(feedback);
    } catch (e) { setError(message(e)); }
    finally { setPending(false); }
  }

  async function importFile(file: File) {
    if (!library) return;
    setPending(true);
    try {
      if (file.size > 16384) throw Error("Choose a printer profile up to 16 KiB.");
      const parsed = printerFileSchema.safeParse(JSON.parse(await file.text()));
      if (!parsed.success) throw Error("Invalid JumperBench printer profile. Check the format and settings.");
      const name = uniqueName(library, parsed.data.name);
      await request({ op: "import", file: parsed.data, expectedVersion: library.version, name }, "Imported " + name + ".");
    } catch (e) { setError(message(e)); }
    finally { setPending(false); }
  }

  const refresh = <button disabled={pending} onClick={() => request({ op: "list" })}>Reload profiles</button>;
  if (!library || !draft || !snapshot) return error ?
    <div class="jb-assembly-files"><p role="alert">{error}</p>{refresh}</div> : <p>Loading printer profiles…</p>;
  const current = library.profiles.find(p => p.id === id);
  const custom = current && !current.builtin;
  const expectedVersion = library.version;
  const modified = !equal(draft, current?.settings ?? last);
  const validation = printerSettingsSchema.safeParse(draft);
  const problem = validation.success ? undefined : validation.error.issues[0]!;
  const layerOk = !layer || (Number.isInteger(+layer) && +layer >= 1 && +layer <= 5000);
  const change = (updates: Partial<PrinterSettings>) => {
    setDraft({ ...draft, ...updates });
    setNotice("");
  };
  const save = (replace: boolean) => request({ op: "save", expectedVersion, name: name.trim(),
    id: replace ? id : undefined, settings: draft }, replace ? "Profile updated." : "Profile saved.");
  const disabled = !!busy || pending;
  const needsRun = last && !equal(draft, last);
  const bounds = snapshot.preview?.report.bodies?.filter(b => b.role === "printable" && b.bounds) ?? [];
  const oversized = bounds.filter(b => !fitsBed(b.bounds!.size, draft));
  const largestLoss = Math.max(0, ...bounds.flatMap(b => b.bounds!.size)) * draft.shrinkage / 100;
  return <fieldset class="jb-printer" disabled={disabled}>
    <label class="jb-mm">Printer profile
      <select aria-label="Printer profile" value={id} onChange={e => choose(library, e.currentTarget.value)}>
        {last && <option value="">Last review settings</option>}
        {library.profiles.map(p => <option key={p.id} value={p.id}>{p.name}{p.id === library.defaultId ? " · Default" : ""}</option>)}
      </select>
    </label>
    <p>{draft.bed.map(n => Number.isFinite(n) ? n : "–").join(" × ")} mm · {draft.preset.toUpperCase()} · {Number.isFinite(draft.nozzle) ? draft.nozzle : "–"} mm nozzle</p>
    <div class="jb-assembly-files">
      <button aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? "Close settings" : "Edit settings"}</button>
      <button disabled={!!problem} onClick={() => {
        const copy = uniqueName(library, (current?.name ?? "Last review").slice(0, 59) + " copy");
        void request(current && !modified ? { op: "duplicate", id, expectedVersion, name: copy }
          : { op: "save", name: copy, settings: draft, expectedVersion }, "Copy saved. You can rename it below.");
      }}>Duplicate</button>
      <button disabled={!!problem} onClick={() => {
        if (current && !modified) void request({ op: "export", id });
        else download({ format: "jumperbench-printer-1", name: name.trim() || current?.name || "Review settings", settings: draft });
      }}>Export</button>
      <label>Import<input type="file" accept=".json" aria-label="Import printer profile" onChange={e => {
        const file = e.currentTarget.files?.[0];
        e.currentTarget.value = "";
        if (file) void importFile(file);
      }} /></label>
    </div>
    {editing && <div class="jb-printer-edit">
      <p>{current?.builtin ? "Built-in preset. Save a new profile to keep changes." :
        "Profiles are shared across circuits on this server."} Settings affect estimates only.</p>
      <label class="jb-mm">Profile name<input maxLength={64} placeholder="My printer" value={name}
        onInput={e => { setName(e.currentTarget.value); setNotice(""); }} /></label>
      <div class="jb-measures">
        {dimensions.map((label, i) => <NumberField key={label} label={label + " (mm)"} value={draft.bed[i]!}
          update={n => { const bed = [...draft.bed] as PrinterSettings["bed"]; bed[i] = n; change({ bed }); }} />)}
      </div>
      <div class="jb-measures jb-printer-grid">
        <label class="jb-mm">Material<select aria-label="Material" value={draft.preset} onChange={e => {
          const preset = e.currentTarget.value as PrinterSettings["preset"];
          change({ preset, ...materialDefaults[preset] });
        }}>{Object.keys(materialDefaults).map(m => <option key={m} value={m}>{m.toUpperCase()}</option>)}</select></label>
        <label class="jb-mm">Slicer<select aria-label="Slicer" value={draft.engine}
          onChange={e => change({ engine: e.currentTarget.value as PrinterSettings["engine"] })}>
          <option value="auto">Automatic</option><option value="builtin">Geometric</option><option value="prusa">PrusaSlicer</option>
        </select></label>
        {fields.map(([key, label]) => <NumberField key={key} label={label} value={draft[key]} update={n => change({ [key]: n })} />)}
      </div>
      <p>Changing material resets density and shrinkage. Tolerance sets the warning threshold for estimated size loss.</p>
      <div class="jb-measures jb-printer-grid">
        <label class="jb-mm">Up axis<select aria-label="Up axis" value={draft.orientation}
          onChange={e => change({ orientation: e.currentTarget.value as PrinterSettings["orientation"] })}>
          {["auto","+z","-z","+x","-x","+y","-y"].map(v => <option value={v} key={v}>{v.toUpperCase()}</option>)}
        </select></label>
        <label class="jb-assembly-check"><input type="checkbox" checked={draft.supports}
          onChange={e => change({ supports: e.currentTarget.checked })} />Generate supports</label>
      </div>
      <div class="jb-assembly-files">
        {custom && <button disabled={!!problem || !name.trim()} onClick={() => save(true)}>Update profile</button>}
        <button disabled={!!problem || !name.trim() || name.trim() === current?.name} onClick={() => save(false)}>Save as new</button>
        {current && current.id !== library.defaultId && <button disabled={modified}
          onClick={() => request({ op: "default", id, expectedVersion }, "Default for new reviews updated.")}>Set default</button>}
        {custom && <button onClick={() => setDeleting(true)}>Delete</button>}
        {modified && <button onClick={() => choose(library, id)}>Reset settings</button>}
        {refresh}
      </div>
      {deleting && <><p>Delete {current?.name} from this server? Earlier reviews retain their settings.</p>
        <div class="jb-assembly-files">
          <button onClick={() => request({ op: "delete", id, expectedVersion }, "Profile deleted.")}>Confirm delete</button>
          <button onClick={() => setDeleting(false)}>Cancel</button>
        </div></>}
    </div>}
    {error && <div class="jb-assembly-files"><p role="alert">{error}</p>{!editing && refresh}</div>}
    {notice && <p role="status">{notice}</p>}
    {problem && <p role="alert">{problem.path.join(" ")} · {problem.message}</p>}
    {!problem && oversized.length > 0 && <p role="alert">Outside build volume · {oversized.map(p => p.id).join(", ")}</p>}
    {!problem && bounds.length > 0 && <p class={largestLoss > draft.tolerance ? "jb-loss-warning" : ""}>
      Estimated size loss up to {largestLoss.toFixed(3)} mm{largestLoss > draft.tolerance ? " · Above tolerance" : ""}</p>}
    {printable && <>
      {needsRun && <p role="status">Settings changed. Run a review to update the saved estimates and layer images.</p>}
      <div class="jb-printer-run">
        <label class="jb-mm">Layer<input aria-label="Layer" type="number" placeholder="Auto" min="1" max="5000"
          value={layer} onInput={e => setLayer(e.currentTarget.value)} /></label>
        <button class="jb-wide-action" disabled={disabled || !!problem || !layerOk || snapshot.stale}
          onClick={() => void run({ action: "workflow", expectedRevision: snapshot.revision,
            ...(current && !modified ? { profileId: id, profileVersion: expectedVersion } : { profile: draft }),
            minWall: review?.minWall ?? 1, clearance: review?.clearance ?? 0.4,
            layer: layer ? Number(layer) : undefined })}>
          {busy === "workflow" ? "Checking and slicing…" : "Run print review"}</button>
      </div>
      {!layerOk && <p role="alert">Choose a whole layer number from 1 to 5000.</p>}
      <p>Replaces the shared review. CAD dimensions stay unchanged.</p>
    </>}
  </fieldset>;
}

function equal(a: PrinterSettings, b?: PrinterSettings) {
  return !!b && (Object.keys(a) as (keyof PrinterSettings)[]).every(key =>
    key === "bed" ? a.bed.every((v, i) => v === b.bed[i]) : a[key] === b[key]);
}
