import { useEffect, useRef, useState } from "preact/hooks";
import { MarkdownPreview } from "./MarkdownPreview.js";
import type { JumperBenchBridge, WorkspaceReply } from "../bridge/types.js";

interface Document { path: string; text: string; disk: string; version: string; changed: boolean }
export function ProjectFilesPanel({ bridge, diagramId, onClose }: { bridge: JumperBenchBridge; diagramId: string; onClose(): void }) {
  const [view, setView] = useState<"preview" | "source">("preview");
  const [tree, setTree] = useState<WorkspaceReply | null>(null);
  const [doc, setDoc] = useState<Document | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [discard, setDiscard] = useState(false);
  const editor = useRef<HTMLDivElement>(null);
  const current = useRef(doc); current.current = doc;
  const drafts = useRef(new Map<string, Document>());
  const saveAction = useRef<() => void>(() => {});
  const generation = useRef(0);
  const openRequest = useRef(0);
  const saving = useRef(false);
  const api = bridge.workspaceFiles;
  const draftKey = (path: string) => `${diagramId}:${tree?.root ?? ""}:${path}`;
  const remember = (next: Document) => {
    drafts.current.set(draftKey(next.path), next);
    try {
      const key = `jumperbench-code-draft:${draftKey(next.path)}`;
      if (next.text === next.disk) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(next));
    } catch { setError("Could not retain this draft in browser storage. Save or copy your edits before closing the view."); }
  };
  const browse = async (path = "") => {
    if (!api) return;
    const gen = generation.current;
    try { const next = await api({ diagramId, action: "tree", path: path || undefined }); if (generation.current === gen) setTree(next); }
    catch (cause) { if (generation.current === gen) setError(String(cause)); }
  };
  useEffect(() => {
    generation.current++; setTree(null); setDoc(null); setError(""); setDiscard(false); setBusy(false);
    void browse();
    return () => { generation.current++; };
  }, [diagramId]);
  const open = async (path: string) => {
    if (!api) return;
    const gen = generation.current, request = ++openRequest.current;
    try {
      const file = await api({ diagramId, action: "read", path });
      if (generation.current !== gen || request !== openRequest.current || !file.linked || file.content === undefined || !file.version) return;
      let draft = drafts.current.get(draftKey(path));
      try { draft ??= JSON.parse(localStorage.getItem(`jumperbench-code-draft:${draftKey(path)}`) ?? "null"); } catch { /* Ignore invalid browser drafts. */ }
      const next = draft && typeof draft.text === "string" && draft.text !== draft.disk ? { ...draft, changed: draft.version !== file.version }
        : { path, text: file.content, disk: file.content, version: file.version, changed: false };
      setDoc(next); setReload((n) => n + 1); setError(""); setDiscard(false);
    } catch (cause) { if (generation.current === gen) setError(String(cause)); }
  };
  const save = async () => {
    const active = current.current;
    if (!api || !active || saving.current) return;
    saving.current = true;
    const gen = generation.current; setBusy(true); setError("");
    try {
      const result = await api({ diagramId, action: "save", path: active.path, content: active.text, expectedVersion: active.version });
      if (!result.version || !result.linked) throw new Error("Save was not confirmed");
      const latest = drafts.current.get(draftKey(active.path)) ?? active;
      const next = { ...latest, disk: active.text, version: result.version, changed: false };
      if (gen === generation.current) {
        remember(next);
        if (current.current?.path === active.path) setDoc(next);
      }
    } catch (cause) { if (gen === generation.current) setError(String(cause)); }
    finally { saving.current = false; if (gen === generation.current) setBusy(false); }
  };
  saveAction.current = () => void save();
  const preview = !!doc && /\.md$/i.test(doc.path) && view === "preview";
  useEffect(() => {
    if (!doc || !editor.current) return;
    let stopped = false; let instance: { destroy(): void } | undefined;
    const activePath = doc.path;
    void import("./sourceEditor.js").then(({ mountSourceEditor }) => {
      if (stopped || !editor.current) return;
      instance = mountSourceEditor(editor.current, activePath, current.current!.text, (text) => {
        const active = current.current;
        if (!active || active.path !== activePath) return;
        const next = { ...active, text }; remember(next); current.current = next; setDoc(next);
      }, () => saveAction.current());
    }).catch((cause) => setError(String(cause)));
    return () => { stopped = true; instance?.destroy(); };
  }, [doc?.path, reload, diagramId, preview]);
  useEffect(() => {
    if (!api || !doc) return;
    let stopped = false, checking = false;
    const check = async () => {
      if (document.hidden || checking) return;
      const active = current.current;
      if (!active) return;
      checking = true;
      try {
        const file = await api({ diagramId, action: "read", path: active.path });
        const latest = current.current;
        if (stopped || saving.current || !latest || latest.path !== active.path || latest.version !== active.version || !file.version || file.content === undefined || file.version === latest.version) return;
        if (latest.text !== latest.disk) setDoc({ ...latest, changed: true });
        else { setDoc({ path: latest.path, text: file.content, disk: file.content, version: file.version, changed: false }); setReload((n) => n + 1); }
      } catch (cause) { if (!stopped) setError(String(cause)); }
      finally { checking = false; }
    };
    const timer = setInterval(() => void check(), 4000);
    return () => { stopped = true; clearInterval(timer); };
  }, [doc?.path, diagramId]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if ([...drafts.current.values()].some((item) => item.text !== item.disk)) { event.preventDefault(); event.returnValue = ""; }
    };
    const protectRefresh = (event: Event) => {
      if ([...drafts.current.values()].some((item) => item.text !== item.disk)) event.preventDefault();
    };
    window.addEventListener("jumperbench-before-refresh", protectRefresh);
    window.addEventListener("beforeunload", warn);
    return () => { window.removeEventListener("beforeunload", warn); window.removeEventListener("jumperbench-before-refresh", protectRefresh); };
  }, []);
  const dirty = doc && doc.text !== doc.disk;
  return <section class="jb-project-files" aria-label="Project code and files" onKeyDown={(event) => event.stopPropagation()} onKeyUp={(event) => event.stopPropagation()}>
    <header><div><strong>Code & files</strong><small class="jb-code-subtitle">Your linked project workspace</small></div><button class="jb-btn jb-btn-ghost" onClick={onClose} aria-label="Close code panel">×</button></header>
    {!api ? <p>Open this circuit through the local server or MCP app to link project files.</p> : <>
      <div class="jb-code-location" title={tree?.root}>{tree?.root ?? "No workspace linked"}</div>
      {tree?.linked === false && <p>Ask your AI to reopen this circuit with the conversation’s absolute workspace folder in <code>workspacePath</code>. Files stay in that folder.</p>}
      <div class="jb-code-workspace"><nav aria-label="Project files">
        <button class="jb-btn jb-btn-ghost" disabled={busy} onClick={() => void browse(tree?.path ?? "")}>Refresh files</button>
        {tree?.path && <button class="jb-code-entry" disabled={busy} onClick={() => void browse(tree.path!.split("/").slice(0, -1).join("/"))}>← Parent folder</button>}
        {tree?.entries?.map((entry) => <button key={entry.path} class={`jb-code-entry ${doc?.path === entry.path ? "jb-code-selected" : ""}`} disabled={busy}
          onClick={() => entry.directory ? void browse(entry.path) : void open(entry.path)} title={entry.path}>{entry.directory ? "▸ " : ""}{entry.name}</button>)}
        {tree?.truncated && <p>Showing the first 400 entries.</p>}
      </nav><div class="jb-code-document">
        {doc ? <><div class="jb-code-toolbar"><span title={doc.path}>{doc.path}{dirty ? " · Unsaved" : " · Saved"}</span>
          <button class="jb-btn jb-btn-ghost" disabled={busy || !dirty || doc.changed} onClick={() => void save()}>{busy ? "Saving…" : "Save"}</button>
          <button class="jb-btn jb-btn-ghost" disabled={busy} onClick={() => dirty ? setDiscard(true) : void open(doc.path)}>Reload</button></div>
          <div class="jb-code-viewbar"><span title={doc.path}>{doc.path}</span>{/\.md$/i.test(doc.path) && <div class="jb-code-view-toggle" role="group" aria-label="Markdown display"><button aria-pressed={preview} onClick={() => setView("preview")}>Preview</button><button aria-pressed={!preview} onClick={() => setView("source")}>Source</button></div>}</div>
          {doc.changed && <p role="status">Changed on disk. Your draft is retained; copy edits you need, then reload the disk version.</p>}
          {discard && <div class="jb-code-toolbar" role="group" aria-label="Discard source edits"><span>Discard this draft and load the disk version?</span><button class="jb-btn" onClick={() => {
            const clean = { ...doc, text: doc.disk }; remember(clean); void open(doc.path);
          }}>Discard & reload</button><button class="jb-btn jb-btn-ghost" onClick={() => setDiscard(false)}>Cancel</button></div>}
          {preview ? <MarkdownPreview text={doc.text} /> : <div class="jb-code-editor" ref={editor} />}
        </> : <p>Select a source file to inspect or edit. Local drafts are retained when switching files. Save writes to the linked project folder.</p>}
      </div></div>
    </>}
    {error && <p role="alert" class="jb-code-error">{error}</p>}
    <footer>Edits stay local until you Save · Ctrl/Cmd+S in Source · Markdown supports Preview and Source</footer>
  </section>;
}
