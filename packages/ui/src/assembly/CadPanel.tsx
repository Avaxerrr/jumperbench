import { useState } from "preact/hooks";
import type { CadItem } from "./cad.js";
import type { useCadAssembly, useCadMeshes } from "./useCadAssembly.js";
import type { Layout } from "./layout.js";
import { PrintReview, ProjectBackup } from "./PrintReview.js";
import { IconDownload } from "../components/Icons.js";

interface Props {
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

export function CadPanel({ server, preview, items, layout, useLayout, hidden, onHide, selected, onSelect, failed, illustrated }: Props) {
  const { snapshot, run, busy, error } = server;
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
  const references = items.filter(i => i.reference);
  const printable = items.filter(i => !i.reference);
  const layer = (title: string, ids: string[]) => {
    const all = ids.every(id => !hidden.has(id));
    return ids.length > 0 && <button disabled={!preview.meshes} aria-pressed={all} onClick={() => onHide(ids, all)}>{title}</button>;
  };
  const group = (title: string, list: CadItem[]) => list.length > 0 && <>
    <h3>{title}<small>{list.length}</small></h3>
    <div class="jb-cad-items">{list.map(i =>
      <div key={i.id}>
        <input type="checkbox" aria-label={"Show " + i.name} checked={!hidden.has(i.id)} disabled={!preview.meshes}
          onChange={e => onHide([i.id], !e.currentTarget.checked)} />
        <button aria-pressed={selected === i.id} title={i.id} onClick={() => onSelect(i.id)}>
          <span>{i.name}</span><small>{i.accuracy ?? "Solid"}</small>
        </button>
      </div>
    )}</div>
  </>;
  return <div class="jb-cad">
    <h3>Shared assembly <small>Revision {revision}</small></h3>
    <p role="status">{stale ? "The circuit has changed. Rebuild before reviewing clearances." :
      !snapshot.preview ? "Showing layout estimates. Build the CAD preview to inspect the solids." :
      failed ? "Viewing the flat layout. Solid inspection requires WebGL 2." :
      preview.error ? "Showing layout estimates." : !preview.meshes ? "Loading solids…" :
      illustrated ? "The viewer and GLB use illustrations. Geometry checks use the CAD solids." :
      "Viewing the shared CAD solids. Board, Parts and Enclosure open your separate browser layout."}</p>
    {snapshot.resolutionError && <p role="alert">{snapshot.resolutionError}</p>}
    {error && <p role="alert">{error}</p>}
    {preview.error && <><p role="alert">{preview.error}</p><button onClick={preview.retry}>Retry mesh download</button></>}
    <button class="jb-wide-action" disabled={!!busy}
      onClick={() => run({ action: "preview", expectedRevision: revision })}>
      {busy === "preview" ? "Building solids…" : snapshot.preview || stale ? "Rebuild preview" : "Build preview"}
    </button>
    <PrintReview server={server} key={revision} />
    {report && <>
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
    </>}
    {!!snapshot.exports?.length && !stale && <>
      <h3>Manufacturing files</h3>
      <div class="jb-assembly-files">{snapshot.exports.map(f =>
        <button key={f.id + f.file} disabled={!!busy} onClick={() => run({ action: "mesh", token: f.token }, f.id.replace(/[^a-zA-Z0-9_-]/g, "_") + "." + f.file.split(".").pop())}>
          <IconDownload size={14} />{f.id}.{f.file.split(".").pop()}
        </button>)}</div>
    </>}
    {preview.meshes && <>
      <h3>Visibility <small>GLB includes visible models</small></h3>
      <div class="jb-assembly-files">
        {layer("Perfboard", ["perfboard"])}
        {layer("References", references.map(i => i.id))}
        {layer("Printables", printable.map(i => i.id))}
      </div>
    </>}
    {selectedItem && <div class="jb-cad-detail">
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
    {group("Printable parts", printable)}
    {group("Reference components", references)}
    <ProjectBackup server={server} loadingMeshes={loadingMeshes} key={"backup-" + revision} />
    <h3>Layout exchange</h3>
    <p>Copying a layout transfers the board dimensions and component settings. Shared CAD bodies stay on the server.</p>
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
  </div>;
}
