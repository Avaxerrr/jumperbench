import { useDialogKeyboard } from "./useDialogKeyboard.js";
import { useState } from "preact/hooks";
import { CanvasGroupSchema, type CanvasGroup, type NormalizedBoard } from "@jumperbench/core";
import { IconX } from "./Icons.js";
import { handleLocalFormKeyDown, submitLocalForm } from "./localForm.js";

interface Props { initial: CanvasGroup; boards: NormalizedBoard[]; groups: CanvasGroup[]; onSave: (group: CanvasGroup) => void; onRemove: (id: string) => void; onClose: () => void }
export function CanvasGroupModal({ initial, boards, groups, onSave, onRemove, onClose }: Props) {
  const dialog = useDialogKeyboard(onClose, '[aria-label="Group name"]');
  const [name, setName] = useState(initial.name);
  const [color, setColor] = useState(initial.color ?? "#3B82F6");
  const [members, setMembers] = useState(() => new Set(initial.boardIds));
  const [error, setError] = useState("");
  return <div class="jb-popover-backdrop" onClick={onClose}>
    <div class="jb-modal" role="dialog" ref={dialog} tabIndex={-1} aria-modal="true" aria-label="Canvas group"
      onClick={event => event.stopPropagation()} onKeyDown={event => {
        // Escape and Tab reach the dialog's shared handler; editing keys stay local.
        if (event.key !== "Escape" && event.key !== "Tab") event.stopPropagation();
        handleLocalFormKeyDown(event);
      }}><form style={{ display: "contents" }} onSubmit={event => {
        event.preventDefault();
        const parsed = CanvasGroupSchema.safeParse({ id: initial.id, name, color, boardIds: [...members] });
        if (!parsed.success) { setError("Enter a group name and select at least one component."); return; }
        onSave(parsed.data); onClose();
      }}>
      <div class="jb-modal-header"><strong>Canvas group</strong><button type="button" class="jb-btn jb-btn-ghost" aria-label="Close group editor" onClick={onClose}><IconX size={16} /></button></div>
      <div class="jb-modal-body" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <label class="jb-field">Name<input class="jb-input" aria-label="Group name" required maxLength={80} value={name} onInput={event => setName(event.currentTarget.value)} autoFocus /></label>
        <label class="jb-field">Color<input type="color" aria-label="Group color" value={color} onInput={event => setColor(event.currentTarget.value)} /></label>
        <strong>Components ({members.size})</strong>
        <div class="jb-group-member-list">{boards.map(board => {
          const previous = groups.find(group => group.id !== initial.id && group.boardIds.includes(board.id));
          return <label key={board.id}><input type="checkbox" aria-label={`Include ${board.name}`} checked={members.has(board.id)} onChange={() => setMembers(current => {
            const next = new Set(current); if (next.has(board.id)) next.delete(board.id); else next.add(board.id); return next;
          })} /><span>{board.name}{previous && <small> · moves from {previous.name}</small>}</span></label>;
        })}</div>
        {error && <p role="alert">{error}</p>}
      </div>
      <div class="jb-modal-footer">
        {groups.some(group => group.id === initial.id) && <button type="button" class="jb-btn" onClick={() => { onRemove(initial.id); onClose(); }}>Ungroup components</button>}
        <button type="button" class="jb-btn" onClick={onClose}>Cancel</button><button type="button" data-local-submit class="jb-btn jb-btn-primary" disabled={!members.size || !name.trim()} onClick={event => submitLocalForm(event.currentTarget.form)}>Save group</button></div>
    </form></div>
  </div>;
}
