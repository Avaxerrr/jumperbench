import type {
  ComputedDiagram,
  MultimeterReading,
  SimulationInputState,
  SimulationResult,
} from "@jumperbench/core";
import { isMcuUsbPowered } from "@jumperbench/core";
import { IconAlertTriangle, IconCpu, IconLocate, IconRotateCcw, IconX, IconZap } from "./Icons.js";

interface SimulateBarProps {
  computed: ComputedDiagram;
  simInput: SimulationInputState;
  simulation: SimulationResult;
  probeMode: boolean;
  probeRedPin: string | null;
  probeBlackPin: string | null;
  multimeterReading: MultimeterReading | null;
  onTogglePower: () => void;
  onToggleMcuUsb: (boardId: string) => void;
  onToggleProbeMode: () => void;
  onClearProbes: () => void;
  onSetPotPosition: (boardId: string, pos: number) => void;
  onResetControls: () => void;
}

export function SimulateBar({
  computed,
  simInput,
  simulation,
  probeMode,
  probeRedPin,
  probeBlackPin,
  multimeterReading,
  onTogglePower,
  onToggleMcuUsb,
  onToggleProbeMode,
  onClearProbes,
  onSetPotPosition,
  onResetControls,
}: SimulateBarProps) {
  const pots = computed.diagram.boards.filter((b) => b.kind === "potentiometer");
  const mcus = computed.diagram.boards.filter((b) => b.kind === "mcu");
  const hasInteractiveState =
    Object.values(simInput.switchClosed).some(Boolean) ||
    Object.keys(simInput.gpioDrive).length > 0 ||
    Object.keys(simInput.potPosition).length > 0 ||
    Object.keys(simInput.mcuUsbPower ?? {}).length > 0 ||
    Boolean(probeRedPin || probeBlackPin);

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
          title="Toggle bench power supply ON/OFF (turn OFF for Continuity mode)"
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

        <button
          type="button"
          class={`jb-btn jb-btn-xs ${probeMode ? "jb-btn-primary" : ""}`}
          onClick={onToggleProbeMode}
          title="2-Probe Digital Multimeter: click two pins to measure differential voltage (Power ON) or continuity beep (Power OFF)"
        >
          <IconLocate size={11} />
          <span>{probeMode ? "Multimeter ON" : "Multimeter"}</span>
        </button>

        {mcus.slice(0, 2).map((mcu) => {
          const usbOn = isMcuUsbPowered(computed.diagram, mcu, simInput);
          return (
            <button
              key={mcu.id}
              type="button"
              class={`jb-btn jb-btn-xs ${usbOn ? "" : "jb-btn-ghost"}`}
              style={{
                borderColor: usbOn ? "rgba(16, 185, 129, 0.55)" : undefined,
                color: usbOn ? "var(--jb-text)" : "var(--jb-text-subtle)",
              }}
              onClick={() => onToggleMcuUsb(mcu.id)}
              title={`Toggle USB cable power for ${mcu.name} (unplug to test external battery/PSU power)`}
            >
              <IconCpu size={11} />
              <span>USB {usbOn ? "ON" : "OFF"}</span>
            </button>
          );
        })}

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

        {simulation.alerts.length === 0 && !probeMode && (
          <span class="jb-sim-hint">
            Click switches/buttons or MCU GPIO pins · Hover wires &amp; pins for live V / mA
          </span>
        )}

        {hasInteractiveState && (
          <button
            type="button"
            class="jb-btn jb-btn-xs"
            onClick={onResetControls}
            title="Reset switches, potentiometers, probes, and GPIO drives"
          >
            <IconRotateCcw size={11} />
            <span>Reset</span>
          </button>
        )}
      </div>

      {probeMode && (
        <div class="jb-sim-pots-row" style={{ justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "11.5px" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
              <span class="jb-dot" style={{ backgroundColor: "#EF4444", borderColor: "#FFFFFF" }} />
              <strong style={{ fontFamily: "var(--jb-mono)" }}>
                {probeRedPin ?? "Click (+) pin"}
              </strong>
            </span>
            <span style={{ color: "var(--jb-text-subtle)" }}>−</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
              <span class="jb-dot" style={{ backgroundColor: "#18181B", borderColor: "#94A3B8" }} />
              <strong style={{ fontFamily: "var(--jb-mono)" }}>
                {probeBlackPin ?? "Click (−) pin"}
              </strong>
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span
              class="jb-sim-meter"
              style={{
                borderColor: multimeterReading?.continuity
                  ? "#10B981"
                  : multimeterReading && !multimeterReading.isolated
                    ? "#38BDF8"
                    : undefined,
                color: multimeterReading?.continuity ? "#10B981" : undefined,
              }}
            >
              {multimeterReading
                ? multimeterReading.label
                : simInput.powered
                  ? "DC V · Ready"
                  : "Continuity · Ready"}
            </span>
            {(probeRedPin || probeBlackPin) && (
              <button
                type="button"
                class="jb-btn jb-btn-ghost jb-btn-icon-sm"
                onClick={onClearProbes}
                title="Clear multimeter probes"
                aria-label="Clear multimeter probes"
              >
                <IconX size={12} />
              </button>
            )}
          </div>
        </div>
      )}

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
