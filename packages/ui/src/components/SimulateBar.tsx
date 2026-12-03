import type {
  ComputedDiagram,
  SimulationInputState,
  SimulationResult,
} from "@jumperbench/core";
import { IconAlertTriangle, IconRotateCcw, IconZap } from "./Icons.js";

interface SimulateBarProps {
  computed: ComputedDiagram;
  simInput: SimulationInputState;
  simulation: SimulationResult;
  onTogglePower: () => void;
  onSetPotPosition: (boardId: string, pos: number) => void;
  onResetControls: () => void;
}

export function SimulateBar({
  computed,
  simInput,
  simulation,
  onTogglePower,
  onSetPotPosition,
  onResetControls,
}: SimulateBarProps) {
  const pots = computed.diagram.boards.filter((b) => b.kind === "potentiometer");
  const hasInteractiveState =
    Object.values(simInput.switchClosed).some(Boolean) ||
    Object.keys(simInput.gpioDrive).length > 0 ||
    Object.keys(simInput.potPosition).length > 0;

  const currentLabel =
    simulation.totalCurrentMa >= 1000
      ? `${(simulation.totalCurrentMa / 1000).toFixed(2)} A`
      : `${simulation.totalCurrentMa.toFixed(1)} mA`;

  return (
    <div class="jb-sim-bar" role="region" aria-label="DC Simulation controls">
      <div class="jb-sim-bar-row">
        <button
          type="button"
          class={`jb-sim-power-btn ${simInput.powered ? "jb-sim-power-on" : ""}`}
          onClick={onTogglePower}
          title="Toggle bench power supply ON/OFF"
        >
          <span class="jb-sim-power-dot" />
          <span>{simInput.powered ? "Power ON" : "Power OFF"}</span>
        </button>

        <div
          class={`jb-sim-meter ${simulation.shortCircuit ? "jb-sim-meter-danger" : ""}`}
          title="Total DC bench supply draw"
        >
          <IconZap size={12} />
          <span>{simInput.powered ? currentLabel : "0.0 mA"}</span>
        </div>

        {simulation.alerts.length > 0 && (
          <div
            class={`jb-sim-alert-pill ${
              simulation.alerts.some((a) => a.severity === "error")
                ? "jb-sim-alert-error"
                : "jb-sim-alert-warn"
            }`}
            title={simulation.alerts.map((a) => a.message).join("\n")}
          >
            <IconAlertTriangle size={12} />
            <span>{simulation.alerts[0]!.message}</span>
          </div>
        )}

        {simulation.alerts.length === 0 && (
          <span class="jb-sim-hint">
            Click switches/buttons or MCU GPIO pins · Hover wires & pins for live V / mA
          </span>
        )}

        {hasInteractiveState && (
          <button
            type="button"
            class="jb-btn jb-btn-xs"
            onClick={onResetControls}
            title="Reset switches, potentiometers, and GPIO drives"
          >
            <IconRotateCcw size={11} />
            <span>Reset</span>
          </button>
        )}
      </div>

      {pots.length > 0 && (
        <div class="jb-sim-pots-row">
          {pots.map((pot) => {
            const pos = simInput.potPosition[pot.id] ?? 0.5;
            const st = simulation.boardStates[pot.id];
            return (
              <label key={pot.id} class="jb-sim-pot-control">
                <span class="jb-sim-pot-label">{pot.name}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(pos * 100)}
                  onInput={(e) => {
                    const val = Number((e.target as HTMLInputElement).value) / 100;
                    onSetPotPosition(pot.id, val);
                  }}
                />
                <span class="jb-sim-pot-val">
                  {st?.detail ?? `${Math.round(pos * 100)}%`}
                </span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
