import { EditorState } from "@codemirror/state";
import { EditorView, lineNumbers, highlightActiveLine, keymap, drawSelection } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { syntaxHighlighting, HighlightStyle, bracketMatching } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { cpp } from "@codemirror/lang-cpp";
import { python } from "@codemirror/lang-python";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { searchKeymap, highlightSelectionMatches } from "@codemirror/search";

export function mountSourceEditor(parent: HTMLElement, filename: string, content: string, onChange: (text: string) => void, onSave: () => void) {
  const ext = filename.split(".").at(-1)?.toLowerCase();
  const language = ["ino", "c", "cpp", "h", "hpp", "cc"].includes(ext ?? "") ? cpp()
    : ext === "py" ? python() : ext === "json" ? json()
      : ["js", "jsx", "ts", "tsx"].includes(ext ?? "") ? javascript({ typescript: ext === "ts" || ext === "tsx", jsx: ext === "jsx" || ext === "tsx" }) : [];
  const view = new EditorView({ parent, state: EditorState.create({ doc: content, extensions: [
    lineNumbers(), drawSelection(), highlightActiveLine(), history(), bracketMatching(), highlightSelectionMatches(),
    syntaxHighlighting(HighlightStyle.define([
      { tag: tags.keyword, color: "var(--jb-code-keyword)" },
      { tag: [tags.typeName, tags.className], color: "var(--jb-code-type)" },
      { tag: [tags.string, tags.regexp], color: "var(--jb-code-string)" },
      { tag: [tags.number, tags.bool, tags.null], color: "var(--jb-code-number)" },
      { tag: tags.comment, color: "var(--jb-code-comment)", fontStyle: "italic" },
      { tag: [tags.function(tags.variableName), tags.definition(tags.variableName)], color: "var(--jb-code-function)" },
      { tag: tags.meta, color: "var(--jb-code-keyword)" },
    ])), language,
    keymap.of([{ key: "Mod-s", run: () => { onSave(); return true; } }, ...defaultKeymap, ...historyKeymap, ...searchKeymap, indentWithTab]),
    EditorView.contentAttributes.of({ "aria-label": `Source code: ${filename}`, spellcheck: "false" }),
    EditorView.updateListener.of((update) => { if (update.docChanged) onChange(update.state.doc.toString()); }),
    EditorView.theme({ "&": { height: "100%", color: "var(--jb-text)", backgroundColor: "var(--jb-bg)" },
      ".cm-scroller": { overflow: "auto", fontFamily: "var(--jb-mono)", fontSize: "12px" },
      ".cm-gutters": { backgroundColor: "var(--jb-surface)", color: "var(--jb-text-muted)", borderRight: "1px solid var(--jb-border)" },
      ".cm-content": { caretColor: "var(--jb-text)" },
      ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "#88888814" },
      "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": { backgroundColor: "#4488cc55" },
    }),
  ] }) });
  return { destroy: () => view.destroy() };
}
