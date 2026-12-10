import { useLayoutEffect, useState } from "preact/hooks";
import { BehaviorProgramSchema, isPartGpioPin, validateBehaviorProgram, type BehaviorProgramInput, type NormalizedBoard } from "@jumperbench/core";

export function BehaviorProgramEditor({ board, onApply }: { board: NormalizedBoard; onApply: (program: BehaviorProgramInput | null) => void }) {
  const value = JSON.stringify(board.behaviorProgram);
  const [text, setText] = useState(value ? JSON.stringify(board.behaviorProgram, null, 2) : "");
  const [saved, setSaved] = useState(false);
  useLayoutEffect(() => { setText(value ? JSON.stringify(board.behaviorProgram, null, 2) : ""); setSaved(false); }, [board.id, value]);
  let program: BehaviorProgramInput | null = null, error = "";
  if (text.trim()) {
    try {
      const parsed = BehaviorProgramSchema.parse(JSON.parse(text));
      error = validateBehaviorProgram({ ...board, behaviorProgram: parsed }).join("; ");
      program = parsed;
    } catch (failure) { error = failure instanceof Error ? failure.message : "Enter a valid behavior program."; }
  }
  return <details class="jb-power-profile-editor"><summary>Behavior program</summary><div class="jb-power-profile-content">
    <p class="jb-field-hint">Run GPIO logic, sensor reads, operating modes and power commands in Power scenarios &amp; validation. Execution follows simulated time. Programs are saved with the circuit; compiled firmware binaries are not emulated.</p>
    <label class="jb-field"><span class="jb-label">Behavior program (JSON)</span><textarea class="jb-input jb-power-model-json" aria-label="Behavior program (JSON)" rows={8} spellcheck={false} value={text} onInput={event => { setText(event.currentTarget.value); setSaved(false); }} /></label>
    <p class="jb-field-hint">Use canonical pin IDs. Instructions are numbered from zero. Insert a wait in loops. Leave blank and apply to remove the program.</p>
    {error && <p class="jb-power-profile-error" role="alert">{error}</p>}
    <div class="jb-power-profile-actions"><button type="button" class="jb-btn jb-btn-sm" onClick={() => { const pin=board.pins.find(pin=>!pin.unused&&isPartGpioPin(board,pin)); setText(JSON.stringify({ version: 1, label: pin ? "GPIO blink" : "Timed loop", instructions: pin ? [{op:"write",pinId:pin.id,value:"high"},{op:"wait",seconds:1},{op:"write",pinId:pin.id,value:"low"},{op:"wait",seconds:1},{op:"jump",target:0}] : [{ op: "wait", seconds: 1 }, { op: "jump", target: 0 }] }, null, 2)); setSaved(false); }}>Insert program starter</button>
      <button type="button" class="jb-btn jb-btn-primary jb-btn-sm" disabled={Boolean(error)} onClick={() => { onApply(program); setSaved(true); }}>Apply behavior program</button></div>
    {saved && <span role="status">Behavior program saved.</span>}
  </div></details>;
}
