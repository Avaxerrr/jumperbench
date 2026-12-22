import type { PrinterCommand } from "@jumperbench/core";
import { useEffect, useRef, useState } from "preact/hooks";
import { decodeFile, readStl, type CadItem, type CadMesh, type CadRequest, type CadSnapshot, type CadTransport } from "./cad.js";
import type { Model, Part } from "./layout.js";

function message(e: unknown) {
  return e instanceof Error ? e.message : "Failed to contact the CAD server.";
}

export function useCadAssembly(api: CadTransport | undefined, diagramId: string, onReady: () => void) {
  const [snapshot, setSnapshot] = useState<CadSnapshot>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [reload, setReload] = useState(0);
  const [syncError, setSyncError] = useState("");
  const updating = useRef(false);
  const ready = useRef(onReady);
  ready.current = onReady;

  useEffect(() => {
    if (!api) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      try {
        if (updating.current || document.hidden) return;
        if (snapshot) {
          const status = await api(diagramId, { action: "poll" });
          if (!cancelled && !updating.current) setSyncError("");
          if (cancelled || updating.current || (snapshot.revision === status.revision &&
            snapshot.diagramRevision === status.diagramRevision && snapshot.stale === status.stale &&
            !!snapshot.preview === status.hasPreview)) return;
        }
        const next = await api(diagramId, { action: "inspect" });
        if (cancelled || updating.current) return;
        setSnapshot(next);
        setSyncError("");
        setError("");
        if (next.preview && !snapshot?.preview) ready.current();
      } catch (e) {
        if (!cancelled && !updating.current) setSyncError(message(e));
      } finally {
        if (!cancelled) timer = setTimeout(check, 3000);
      }
    };
    void check();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [api, diagramId, snapshot, reload]);

  async function run(request: Exclude<CadRequest, { action: "poll" | "inspect" | "profiles" }>, filename?: string) {
    if (!api || updating.current) return;
    updating.current = true;
    setBusy(request.action);
    setError("");
    try {
      if (request.action === "mesh" || request.action === "backup") {
        const bytes = decodeFile((await api(diagramId, request)).base64);
        const link = document.createElement("a");
        const url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
        link.href = url;
        link.download = filename || "JumperBench-export";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      } else {
        const next = await api(diagramId, request);
        setSnapshot(next);
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy("");
      updating.current = false;
      setReload(value => value + 1);
    }
  }
  async function profiles(printer: PrinterCommand) {
    if (!api) throw Error("CAD server unavailable");
    return api(diagramId, { action: "profiles", printer });
  }
  async function image(token: string) {
    if (!api) throw Error("CAD server unavailable");
    const value = await api(diagramId, { action: "mesh", token });
    return "data:image/png;base64," + value.base64;
  }
  return { snapshot, busy, error: syncError || error, run, image, profiles,
    refresh: () => { setSnapshot(undefined); setError(""); setSyncError(""); setReload(v => v + 1); } };
}

const bodyColors: Record<Model, string> = {
  controller: "#465970", display: "#335fa8", module: "#3c978b", header: "#a0783e",
  resistor: "#dfb780", diode: "#656477", fuse: "#9fbabf", led: "#db6954", transistor: "#474c5b",
  capacitor: "#275a7c", ceramic: "#db8045", button: "#9ca7b7", box: "#7693a9",
  brushless: "#444858", "barrel-jack": "#252833", to220: "#434857", rotary: "#828898", trimmer: "#326bc0",
};

export function describeBodies(snapshot: CadSnapshot, parts: Part[]): CadItem[] {
  const { design, preview, components } = snapshot;
  const resolved = new Map(components?.map(info => [info.id, info]));
  const custom = new Map(design.bodies.map(body => [body.id, body]));
  const automatic = new Map(parts.map(p => [p.id, p]));
  const ids = preview?.meshes.map(m => m.id) ?? [...new Set([
    ...(design.enclosure ? ["case-base", "case-lid"] : []), ...(components ? resolved.keys() : [...custom.keys(),
      ...parts.filter(p => !p.excluded).map(p => p.id)]),
  ])];
  return ids.map(id => {
    const body = custom.get(id);
    const part = automatic.get(id);
    const lid = id === "case-lid", base = id === "case-base";
    const reference = body ? body.role === "reference" : !(lid || base);
    const accuracy = resolved.get(id) ?? body ?? design.layout.edits[id] ?? part;
    return {
      id, name: body?.label ?? (base ? "Case base" : lid ? "Lid" : part?.name ?? id),
      color: body?.color ?? (base ? "#77a9cc" : lid ? "#90c3e6" : !reference ? "#e9a859"
        : !body && part ? bodyColors[part.model] : "#428a78"),
      reference, attachedTo: body?.attachedTo, envelope: !!resolved.get(id)?.envelope,
      accuracy: reference ? accuracy?.accuracy ?? "estimated" : undefined, source: accuracy?.source,
    };
  });
}

export function useCadMeshes(api: CadTransport | undefined, diagramId: string, snapshot: CadSnapshot | undefined, items: CadItem[]) {
  const [meshes, setMeshes] = useState<{ snapshot: CadSnapshot; list: CadMesh[] }>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    setError("");
    const files = snapshot?.preview?.meshes;
    if (!api || !snapshot || !files || snapshot.stale) { setMeshes(undefined); return; }
    const list: CadMesh[] = [];
    let cancelled = false, index = 0;
    // Bound concurrent mesh transfers on embedded MCP hosts.
    const worker = async () => {
      while (!cancelled && index < files.length) {
        const i = index++;
        const data = await api(diagramId, { action: "mesh", token: files[i]!.token });
        if (!cancelled) list[i] = { ...items[i]!, geometry: readStl(decodeFile(data.base64)) };
      }
    };
    Promise.all([worker(), worker(), worker()]).then(() => {
      if (!cancelled) setMeshes({ snapshot, list });
    }).catch(e => {
      if (!cancelled) setError(message(e));
      cancelled = true;
    });
    return () => { cancelled = true; list.forEach(m => m.geometry.dispose()); };
  }, [api, diagramId, snapshot, items, retry]);
  return { meshes: meshes?.snapshot === snapshot ? meshes?.list : undefined, error, retry: () => setRetry(v => v + 1) };
}
