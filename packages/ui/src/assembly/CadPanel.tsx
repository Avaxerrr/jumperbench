import { useState } from "preact/hooks";
import type { CadItem } from "./cad.js";
import type { useCadAssembly, useCadMeshes } from "./useCadAssembly.js";
import type { Layout } from "./layout.js";
import { PrintReview, ProjectBackup } from "./PrintReview.js";
import { IconDownload } from "../components/Icons.js";

export type CadTab = "Model" | "Checks" | "Print" | "Files";
interface Props {
  tab: CadTab;
  setTab: (tab: CadTab) => void;
  server: ReturnType<typeof useCadAssembly>;
  preview: ReturnType<typeof useCadMeshes>;
  items: CadItem[];
  layout: Layout;
  useLayout: (layout: Layout) => void;
  hidden: ReadonlySet<string>;
  onHide: (ids: string[], hide: boolean) => void;
  selected: string | null;
  onSelect: (id: string) => void;
  failed: boolean;
  illustrated: boolean;
}

export function CadPanel({ tab, setTab, server, preview, items, layout, useLayout, hidden, onHide, selected, onSelect, failed, illustrated }: Props) {
  const { snapshot, run, busy, error } = server;
  const [search, setSearch] = useState("");
  const [confirm, setConfirm] = useState<number>();
  if (!snapshot) return <>
    <h3>Shared assembly</h3>
    {error ? <><p role="alert">{error}</p><button class="jb-wide-action" onClick={server.refresh}>Retry</button></> :
      <p role="status">Loading the CAD assembly…</p>}
  </>;
  const { revision, design, stale } = snapshot;
  const loadingMeshes = !failed && !!snapshot.preview && !stale && !preview.meshes && !preview.error;
  const report = stale ? undefined : snapshot.preview?.report;
  const issues = report?.issues ?? [];
  const warnings = issues.filter(i => i.severity !== "info");
  const pose = snapshot.components?.find(info => info.id === selected);
  const counts = (severity: string) => {
    const n = warnings.filter(i => i.severity === severity).length;
    return n + " " + severity + (n === 1 ? "" : "s");
  };
  const selectedItem = items.find(i => i.id === selected);
  const stats = report?.bodies?.find(b => b.id === selectedItem?.id);
  const probes = report?.probes ?? [];
  const passed = probes.filter(p => p.clear).length;
  const board = design.layout.board;
  const references = items.filter(i => i.reference);
  const printable = items.filter(i => !i.reference);
  const filtered = references.filter(item => (item.name + " " + item.id).toLowerCase().includes(search.trim().toLowerCase()));
  const layer = (title: string, ids: string[]) => {
    const all = ids.every(id => !hidden.has(id));
    const mixed = !all && ids.some(id => !hidden.has(id));
    return ids.length > 0 && <button disabled={!preview.meshes} aria-pressed={mixed ? "mixed" : all}
      title={mixed ? "Some visible. Show all " + title.toLowerCase() : undefined}
      onClick={() => onHide(ids, all)}>{title}</button>;
  };
  const group = (title: string, list: CadItem[]) => list.length > 0 && <>
    <h3>{title}<small>{list.length}</small></h3>
    <div class="jb-cad-items">{list.map(i =>
      <div key={i.id}>
        <input type="checkbox" aria-label={"Show " + i.name} checked={!hidden.has(i.id)} disabled={!preview.meshes}
          onChange={e => onHide([i.id], !e.currentTarget.checked)} />
        <button aria-pressed={selected === i.id} title={i.id} onClick={() => onSelect(i.id)}>
          <i style={{ backgroundColor: i.color }} /><span>{i.name}</span><small>{i.accuracy ?? "Solid"}</small>
        </button>
      </div>
    )}</div>
  </>;
  return <div class="jb-cad">
    {tab === "Model" && selectedItem && <div class="jb-cad-detail">
      <h3>{selectedItem.name} <small>{selectedItem.accuracy ?? "Printable"}</small></h3>
      {stats?.bounds?.size && <p>{stats.bounds.size.map(v => Number(v.toFixed(3))).join(" × ")} mm · {stats.solids} solid{stats.solids === 1 ? "" : "s"}</p>}
      {pose && <p>Position · {[pose.x, pose.y, pose.z].map(v => Number(v.toFixed(3))).join(", ")} mm · {pose.angle}°</p>}
      {!!pose?.envelope && <p>Box approximation of the component body.</p>}
      {selectedItem.attachedTo && <p>Attached to {selectedItem.attachedTo}</p>}
      {selectedItem.source && <p>Source · {selectedItem.source}</p>}
      {!!pose?.worldAnchors?.length && <details>
        <summary>{pose.worldAnchors.length} anchors · X, Y, Z in mm</summary>
        {pose.worldAnchors.map(a => <p key={a.id}><strong>{a.id}</strong> · {[a.x, a.y, a.z].map(v => Number(v.toFixed(3))).join(", ")} · {a.accuracy ?? pose.accuracy}</p>)}
      </details>}
    </div>}
    {tab === "Model" && !selectedItem && <div class="jb-cad-overview">
      <h3>Shared assembly<small>Rev {revision}</small></h3>
      <div class="jb-cad-board">
        <b>{board.width} × {board.depth} mm</b><span>{board.pitch} mm pitch</span>
      </div>
    </div>}
    {(tab === "Model" || !preview.meshes) && <p role="status">{stale ? "The circuit has changed. Rebuild before reviewing clearances." :
      !snapshot.preview ? "Showing layout estimates. Build the CAD preview to inspect the solids." :
      failed ? "Viewing the flat layout. Solid inspection requires WebGL 2." :
      preview.error ? "Showing layout estimates." : !preview.meshes ? "Loading solids…" :
      illustrated ? "The viewer and GLB use illustrations. Geometry checks use the CAD solids." :
      "CAD solids · Select a body to inspect it."}</p>}
    {snapshot.resolutionError && <p role="alert">{snapshot.resolutionError}</p>}
    {error && <p role="alert">{error}</p>}
    {preview.error && <><p role="alert">{preview.error}</p><button onClick={preview.retry}>Retry mesh download</button></>}
    {(tab === "Model" || !snapshot.preview || stale) && <button class="jb-wide-action" disabled={!!busy}
      onClick={() => run({ action: "preview", expectedRevision: revision })}>
      {busy === "preview" ? "Building solids…" : snapshot.preview || stale ? "Rebuild preview" : "Build preview"}
    </button>}
    {tab === "Model" && report && <button class="jb-check-summary" onClick={() => setTab("Checks")}>
      <span>Checks</span>
      <span class={warnings.length ? "has-issues" : ""}>{warnings.length ? counts("error") + " · " + counts("warning") : "No issues"}</span>
      <span aria-hidden="true">›</span>
    </button>}
    {tab === "Checks" && report && <>
      <h3>Geometry checks <small>{counts("error")} · {counts("warning")}</small></h3>
      {!issues.length && <p>{report.valid ? "No issues reported for these models." : "Review the model before printing."}</p>}
      <div class="jb-fit-list">{warnings.map((issue, index) => {
        const target = issue.ids?.find(id => items.some(i => i.id === id));
        return <button key={index} disabled={!target} class={issue.severity === "error" ? "jb-cad-error" : ""}
          onClick={() => target && onSelect(target)}>{issue.message}</button>;
      })}</div>
      {issues.some(i => i.severity === "info") && <details><summary>Check limitations</summary>
        {issues.filter(i => i.severity === "info").map((i, index) => <p key={index}>{i.message}</p>)}
      </details>}
      {probes.length > 0 && <>
        <h3>Access checks<small>{passed} of {probes.length} clear</small></h3>
        <div class="jb-assembly-stats">{probes.map(p => <div key={p.id}>
          <span>{p.id}{p.reachGap != null && <small> · End gap {p.reachGap.toFixed(2)} mm</small>}</span>
          <b class={p.clear ? "jb-check-ok" : "jb-fit-issue"}>{p.clear ? "Clear" : "Blocked"}</b>
        </div>)}</div>
      </>}
      <button class="jb-wide-action" onClick={() => setTab("Print")}>Open print review →</button>
    </>}
    <div hidden={tab !== "Print"}>
      <PrintReview server={server} key={revision} />
    </div>
    {tab === "Files" && <>
      {snapshot.review?.bundle && <button class="jb-wide-action" disabled={!!busy}
        onClick={() => run({ action: "mesh", token: snapshot.review!.bundle!.token }, snapshot.review!.bundle!.file)}>
        <IconDownload size={14} /> Download review ZIP</button>}
      {snapshot.review?.status === "blocked" && <p role="alert">Resolve errors before fabrication. Files are for inspection only.</p>}
      {!!snapshot.exports?.length && !stale && <>
        <h3>Manufacturing files</h3>
        {[...new Set(snapshot.exports.map(f => f.id))].map(id => <div key={id} class="jb-assembly-files jb-cad-downloads">
          <strong>{id}</strong>
          {snapshot.exports!.filter(f => f.id === id).map(f => {
            const extension = f.file.split(".").pop();
            const name = id.replace(/[^a-zA-Z0-9_-]/g, "_") + "." + extension;
            return <button key={f.file} title={name} aria-label={name} disabled={!!busy}
              onClick={() => run({ action: "mesh", token: f.token }, name)}>{extension?.toUpperCase()}</button>;
          })}
        </div>)}
      </>}
      {!snapshot.exports?.length && <p>Run a print review to generate files for printable parts.</p>}
      <ProjectBackup server={server} loadingMeshes={loadingMeshes} key={"backup-" + revision} />
      <h3>Layout exchange</h3>
      <p>Copy board dimensions and placement between the browser layout and this shared assembly. Custom CAD bodies stay on the server.</p>
      <div class="jb-assembly-files">
        <button disabled={!!busy} onClick={() => useLayout(design.layout)}>Copy to browser</button>
        <button disabled={!!busy} onClick={() => setConfirm(revision)}>Share browser layout</button>
      </div>
      {confirm === revision && <>
        <p>Replace the shared layout with your browser layout? This clears the preview and exports.</p>
        <div class="jb-assembly-files">
          <button disabled={!!busy || loadingMeshes} onClick={() => {
            setConfirm(undefined);
            void run({ action: "saveLayout", expectedRevision: revision, layout });
          }}>Replace shared layout</button>
          <button onClick={() => setConfirm(undefined)}>Cancel</button>
        </div>
      </>}
    </>}
    {tab === "Model" && <>
      {preview.meshes && <>
        <h3>Visibility <small>GLB exports visible bodies</small></h3>
        <div class="jb-assembly-files jb-cad-layers">
          {layer("Perfboard", ["perfboard"])}
          {layer("References", references.map(i => i.id))}
          {layer("Printables", printable.map(i => i.id))}
        </div>
      </>}
      {group("Printable parts", printable)}
      {references.length > 0 && <>
        <label class="jb-mm jb-cad-search">Find component<input type="search" value={search} placeholder="Name or ID"
          onInput={e => setSearch(e.currentTarget.value)} /></label>
        {group("Reference components", filtered)}
        {!filtered.length && <p>No matching components.</p>}
      </>}
    </>}
  </div>;
}
