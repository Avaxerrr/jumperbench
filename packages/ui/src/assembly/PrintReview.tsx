import { useEffect, useState } from "preact/hooks";
import { IconDownload } from "../components/Icons.js";
import type { useCadAssembly } from "./useCadAssembly.js";

type Server = ReturnType<typeof useCadAssembly>;

function LayerView({ server, token, title }: { server: Server; token: string; title: string }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [large, setLarge] = useState(false);
  useEffect(() => {
    let active = true;
    void server.image(token).then(data => { if (active) setUrl(data); })
      .catch(() => { if (active) setError("Preview unavailable. Refresh the assembly."); });
    return () => { active = false; };
  }, [token]);
  if (!url) return <p>{error || "Loading layer…"}</p>;
  return <button class={"jb-slice-image" + (large ? " enlarged" : "")}
    aria-label={large ? "Close enlarged layer" : "Enlarge layer"} onClick={() => setLarge(!large)}
    onKeyDown={e => { if (large && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setLarge(false); } }}>
    <img src={url} alt={title} />
  </button>;
}

export function PrintReview({ server }: { server: Server }) {
  const { snapshot, busy, run } = server;
  const review = snapshot?.review;
  const result = review?.manufacturing;
  const previous = result?.profile;
  const [material, setMaterial] = useState(String(previous?.preset ?? "pla"));
  const [orientation, setOrientation] = useState(String(previous?.orientation ?? "auto"));
  const [index, setIndex] = useState(0);
  const [layer, setLayer] = useState("");
  const [supports, setSupports] = useState(Boolean(previous?.supports));
  const part = result?.parts[index];
  const layerImage = part && review?.images.find(f => f.id === part.id && f.file.includes("layer-"));
  if (!snapshot) return null;
  const printable = snapshot.design.enclosure || snapshot.design.bodies.some(b => b.role === "printable");
  const probes = snapshot.preview?.report.probes ?? [];
  function reviewParts() {
    const { density, shrinkage, ...common } = previous ?? {};
    const base = previous?.preset === material ? previous : common;
    void run({ action: "workflow", expectedRevision: snapshot!.revision,
      profile: { ...base, preset: material, orientation, supports },
      minWall: review?.minWall ?? 1, clearance: review?.clearance ?? 0.4,
      layer: layer ? Number(layer) : undefined });
  }
  return <>
    {probes.length > 0 && <details class="jb-cad-access">
      <summary>Access checks · {probes.filter(p => p.clear).length} of {probes.length} clear</summary>
      {probes.map(p => <p key={p.id}>{p.id} · {p.clear ? "Clear" : "Blocked"}
        {p.reachGap != null ? " · End gap " + p.reachGap.toFixed(2) + " mm" : ""}</p>)}
    </details>}
    {printable && <section class="jb-print-review">
      <h3>Print review <small data-status={review?.status}>{review ?
        { blocked: "Blocked", review: "Needs review", checked: "Checks passed" }[review.status] : "Pending"}</small></h3>
      {review?.status === "blocked" && <p role="alert">Resolve the reported errors before fabrication. Any downloads are for inspection only.</p>}
      {result && <div class="jb-print-totals">
        <strong>{result.totals.materialGrams.toFixed(1)} g</strong>
        <strong>{Math.round(result.totals.timeMinutes)} min</strong>
        <span>Estimated total</span>
      </div>}
      {review && <details>
        <summary>Review notes · {review.reasons.length + review.changes.length + (result?.issues.length ?? 0)}</summary>
        {review.reasons.map(reason => <p key={reason}>{reason}</p>)}
        {review.changes.map((change, i) => <p key={i}>{change}</p>)}
        {result?.issues.map((issue, i) => <p key={i}>{issue.ids.join(", ")} · {issue.message}</p>)}
      </details>}
      {part && <>
        <select aria-label="Sliced part" value={index} onChange={e => setIndex(+e.currentTarget.value)}>
          {result!.parts.map((p,i) => <option key={p.id} value={i}>{p.id} · {p.layers} layers</option>)}
        </select>
        {layerImage && <LayerView key={layerImage.token} server={server} token={layerImage.token} title={part.id + " layer " + part.layer} />}
        <p>{part.engine === "prusa" ? "PrusaSlicer" : "Geometric estimate"} · {part.orientation.toUpperCase()} up
          {part.turn90 ? " · 90° turn" : ""}{part.layer ? " · Layer " + part.layer + " at " + part.layerZ.toFixed(2) + " mm" : ""}</p>
      </>}
      <details open={!review}>
        <summary>Slice settings</summary>
        <div class="jb-measures">
          <label class="jb-mm">Material<select value={material} onChange={e => setMaterial(e.currentTarget.value)}>
            {["pla","petg","abs"].map(v => <option value={v} key={v}>{v.toUpperCase()}</option>)}</select></label>
          <label class="jb-mm">Up axis<select value={orientation} onChange={e => setOrientation(e.currentTarget.value)}>
            {["auto","+z","-z","+x","-x","+y","-y"].map(v => <option value={v} key={v}>{v.toUpperCase()}</option>)}</select></label>
          <label class="jb-mm">Layer<input type="number" placeholder="Auto" min="1" max="5000" value={layer}
            onInput={e => setLayer(e.currentTarget.value)} /></label>
        </div>
        <label class="jb-assembly-check"><input type="checkbox" checked={supports} onChange={e => setSupports(e.currentTarget.checked)} />Generate supports</label>
        <p>Recheck all printable parts and replace the shared review. No printer is connected.</p>
        <button class="jb-wide-action" disabled={!!busy || snapshot.stale} onClick={reviewParts}>
          {busy === "workflow" ? "Checking solids and slicing…" : "Run print review"}</button>
      </details>
      {review?.bundle && <button class="jb-wide-action" disabled={!!busy}
        onClick={() => run({ action: "mesh", token: review.bundle!.token }, review.bundle!.file)}>
        <IconDownload size={14} /> Download review ZIP</button>}
    </section>}
  </>;
}

export function ProjectBackup({ server, loadingMeshes }: { server: Server; loadingMeshes: boolean }) {
  const { busy, run, snapshot } = server;
  const [backup, setBackup] = useState("");
  const [error, setError] = useState("");
  if (!snapshot) return null;
  return <>
    <h3>CAD backup</h3>
    <div class="jb-assembly-files">
      <button disabled={!!busy} onClick={() => run({ action: "backup" }, "JumperBench-assembly.jbcad")}>Save backup</button>
      <label>Restore<input type="file" aria-label="Restore CAD backup" accept=".jbcad" disabled={!!busy} onChange={e => {
        const file = e.currentTarget.files?.[0]; e.currentTarget.value = "";
        setBackup(""); setError("");
        if (!file) return;
        if (file.size > 32 * 1024 * 1024) { setError("Backup exceeds 32 MiB."); return; }
        const reader = new FileReader();
        reader.onload = () => setBackup(String(reader.result).split(",")[1] ?? "");
        reader.onerror = () => setError("Unable to read CAD backup.");
        reader.readAsDataURL(file);
      }} /></label>
    </div>
    {error && <p role="alert">{error}</p>}
    {backup && <>
      <p>Replace this shared design and its undo history? The preview and downloads will be cleared.</p>
      <div class="jb-assembly-files">
        <button disabled={!!busy || loadingMeshes} onClick={() => {
          void run({ action: "restore", expectedRevision: snapshot.revision, base64: backup });
          setBackup("");
        }}>Restore design</button>
        <button onClick={() => setBackup("")}>Cancel</button>
      </div>
    </>}
  </>;
}
