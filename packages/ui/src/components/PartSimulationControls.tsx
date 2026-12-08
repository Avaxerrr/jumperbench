import type { ComputedDiagram, SimulationInputState, SimulationResult } from "@jumperbench/core";
import { hasPartControl } from "@jumperbench/core";
import { IconRotateCcw } from "./Icons.js";
interface Props { computed: ComputedDiagram; simInput: SimulationInputState; simPowered: boolean; simulation: SimulationResult | null; onResetSimControls: () => void; onToggleSimSwitch: (id: string) => void; onSetSimPotPosition: (id: string, position: number) => void; }
export function PartSimulationControls({computed, simInput, simPowered, simulation, onResetSimControls, onToggleSimSwitch, onSetSimPotPosition}: Props) {
  const potBoards = computed.boards.filter(pb => hasPartControl(pb.board, "potentiometer"));
  const switchBoards = computed.boards.filter(pb => hasPartControl(pb.board, "switch"));
  const hasGlobalControls = potBoards.length > 0 || switchBoards.length > 0;
  return <>
      {hasGlobalControls && (
        <div class="jb-insp-card">
          <div class="jb-insp-card-head">
            <span class="jb-popover-section-title" style={{ marginBottom: 0 }}>
              Interactive Controls
            </span>
            <button
              type="button"
              class="jb-btn jb-btn-ghost jb-btn-sm"
              style={{ padding: "2px 6px" }}
              onClick={onResetSimControls}
              title="Reset knobs, switches, and GPIO outputs"
            >
              <IconRotateCcw size={11} />
              <span>Reset</span>
            </button>
          </div>

          {potBoards.map((pb) => {
            const pos = simInput.potPosition[pb.board.id] ?? 0.5;
            const wiperPin = pb.board.pins.find((p) =>
              /wiper|out|mid|w/i.test(`${p.id} ${p.label}`),
            );
            const wiperV =
              simPowered && wiperPin ? simulation?.pinVoltages[wiperPin.ref] : null;
            return (
              <div key={`pot-${pb.board.id}`} style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11.5px" }}>
                  <span style={{ fontWeight: 600 }}>{pb.board.name} (Knob)</span>
                  <span style={{ fontFamily: "var(--jb-mono)", color: "var(--jb-text-muted)" }}>
                    {Math.round(pos * 100)}%
                    {wiperV !== null && wiperV !== undefined ? ` · ${wiperV.toFixed(2)}V` : ""}
                  </span>
                </div>
                <input
                  aria-label={`${pb.board.name} potentiometer position`}
                  type="range"
                  min="0"
                  max="100"
                  value={Math.round(pos * 100)}
                  style={{ width: "100%", accentColor: "#10B981", cursor: "pointer" }}
                  onInput={(e) =>
                    onSetSimPotPosition(
                      pb.board.id,
                      Number((e.target as HTMLInputElement).value) / 100,
                    )
                  }
                />
              </div>
            );
          })}

          {switchBoards.map((pb) => {
            const closed = Boolean(simInput.switchClosed[pb.board.id]);
            return (
              <div
                key={`sw-${pb.board.id}`}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "6px",
                  fontSize: "11.5px",
                }}
              >
                <span style={{ fontWeight: 600 }}>{pb.board.name}</span>
                <button
                  type="button"
                  class={`jb-insp-mini-pill ${closed ? "jb-insp-mini-pill-on" : ""}`}
                  aria-pressed={closed}
                  onClick={() => onToggleSimSwitch(pb.board.id)}
                  title={
                    closed
                      ? "Switch is ON (Closed contacts — current can flow)"
                      : "Switch is OFF (Open contacts — circuit broken)"
                  }
                >
                  <span>{closed ? "ON (Closed)" : "OFF (Open)"}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

</>;
}
