import { matchPinProfile } from "./database/pinProfiles.js";
import { buildFirmwareGraph } from "./parts/connectivity.js";
import { getPartDefinition, isPartController } from "./parts/registry.js";
import type { NormalizedBoard, NormalizedDiagram, NormalizedPin } from "./schema.js";
import { isPowerRole } from "./schema.js";
import { getBoardDatabaseEntry } from "./boardDatabase.js";

export type FirmwareLanguage = "arduino" | "micropython" | "circuitpython";

export interface PinMapEntry {
  mcuBoardId: string;
  mcuName: string;
  constantName: string;
  /** Numeric GPIO or Arduino pin token (e.g., "8", "A0", "13") */
  pinCode: string;
  /** CircuitPython board pin expression (e.g., "board.IO8", "board.GP15", "board.D13") */
  circuitPyPin: string;
  mcuPinLabel: string;
  targetName: string;
  targetPinLabel: string;
  role: string;
  i2cAddress?: string;
}

export interface FirmwarePinMapResult {
  entries: PinMapEntry[];
  code: string;
  language: FirmwareLanguage;
}

function toUpperSnake(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, "_")
    .toUpperCase();
}

function extractGpioToken(mcuBoard: NormalizedBoard, pin: NormalizedPin): {
  arduino: string;
  micropython: string;
  circuitpy: string;
} {
  const mapping = getBoardDatabaseEntry(mcuBoard.template)?.firmware;
  const exact = mapping?.pins?.[pin.id];
  if (exact) return { arduino: exact.arduino, micropython: exact.micropython, circuitpy: exact.circuitpython };
  // Name inference only preserves custom/legacy boards without explicit metadata.
  const isPico = mapping ? mapping.family === "rp2040" : (mcuBoard.template ?? "").includes("pico") || /pico|rp2040/i.test(mcuBoard.name);
  const isArduino = mapping ? mapping.family === "arduino" : (mcuBoard.template ?? "").includes("arduino") || /arduino|uno|nano/i.test(mcuBoard.name);

  // Look for explicit GPIO/GP number across id, label, and aliases (crucial for Seeed XIAO where D4 = GPIO6)
  const tokens = [pin.id, pin.label, ...pin.aliases];
  const gpioMatch = tokens
    .map((t) => t.match(/^(?:GPIO|IO|GP)(\d+)$/i))
    .find((m) => m !== null);

  if (gpioMatch && gpioMatch[1]) {
    const num = gpioMatch[1];
    return {
      arduino: num,
      micropython: num,
      circuitpy: isPico ? `board.GP${num}` : `board.IO${num}`,
    };
  }

  // Arduino analog pins (A0..A7)
  const analogMatch = tokens
    .map((t) => t.match(/^A(\d+)$/i))
    .find((m) => m !== null);
  if (analogMatch && analogMatch[1]) {
    const tok = `A${analogMatch[1]}`;
    return {
      arduino: tok,
      micropython: tok,
      circuitpy: `board.${tok}`,
    };
  }

  // Arduino digital pins (D0..D13)
  const digitalMatch = tokens
    .map((t) => t.match(/^D(\d+)$/i))
    .find((m) => m !== null);
  if (digitalMatch && digitalMatch[1]) {
    const num = digitalMatch[1];
    return {
      arduino: isArduino ? num : `D${num}`,
      micropython: num,
      circuitpy: `board.D${num}`,
    };
  }

  // Bare numeric label (e.g. "4", "12")
  if (/^\d+$/.test(pin.label.trim())) {
    const num = pin.label.trim();
    return {
      arduino: num,
      micropython: num,
      circuitpy: isPico ? `board.GP${num}` : `board.IO${num}`,
    };
  }

  const clean = toUpperSnake(pin.id);
  return {
    arduino: clean,
    micropython: `"${pin.id}"`,
    circuitpy: `board.${clean}`,
  };
}

/** Build terminal-level paths once so channels, branches, chains and cycles stay independent. */
function firmwareTargets(diagram: NormalizedDiagram) {
  const graph = buildFirmwareGraph(diagram);
  return (start: string, mcuId: string) => {
    const targets = new Map<string, { board: NormalizedBoard; pin: NormalizedPin }>();
    const { refs } = graph.walk([start], ref => {
      const pin = diagram.pinMap.get(ref)!;
      return pin.boardId !== mcuId && pin.role !== "gnd" && !isPowerRole(pin.role);
    });
    for (const ref of refs) {
      const pin = diagram.pinMap.get(ref)!;
      const board = diagram.boardMap.get(pin.boardId)!;
      if (!getPartDefinition(board)?.firmwarePassThrough) targets.set(ref, { board, pin });
    }
    return [...targets.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, target]) => target);
  };
}

/**
 * Extracts all MCU-to-peripheral signal mappings from the diagram, automatically following
 * through declared terminal-specific pass-through paths.
 */
export function extractFirmwarePinMap(diagram: NormalizedDiagram): PinMapEntry[] {
  const entries: PinMapEntry[] = [];
  const usedNames = new Set<string>();
  const seenTargets = new Set<string>();
  const targetsFor = firmwareTargets(diagram);

  const mcuBoards = diagram.boards.filter(board => isPartController(board) && getPartDefinition(board)?.firmwareExport !== false);
  for (const mcu of mcuBoards) {
    // Group I2C shared pins so SDA/SCL emit clean shared bus constants once per bus
    const seenMcuPinRole = new Set<string>();

    for (const w of diagram.wires) {
      let mcuPin: NormalizedPin | undefined;
      let otherBoard: NormalizedBoard | undefined;
      let otherPin: NormalizedPin | undefined;

      if (w.fromBoardId === mcu.id && w.toBoardId !== mcu.id) {
        mcuPin = diagram.pinMap.get(w.fromRef);
        otherBoard = diagram.boardMap.get(w.toBoardId);
        otherPin = diagram.pinMap.get(w.toRef);
      } else if (w.toBoardId === mcu.id && w.fromBoardId !== mcu.id) {
        mcuPin = diagram.pinMap.get(w.toRef);
        otherBoard = diagram.boardMap.get(w.fromBoardId);
        otherPin = diagram.pinMap.get(w.fromRef);
      }
      if (!mcuPin || !otherBoard || !otherPin) continue;
      if (isPowerRole(mcuPin.role) || mcuPin.role === "gnd" || mcuPin.unused) continue;
      if (matchPinProfile(getBoardDatabaseEntry(mcu.template)?.profile.pins, mcuPin)?.gpioOutput === false) continue;
      if (otherPin.role === "gnd" || isPowerRole(otherPin.role)) continue;

      const targets = targetsFor(otherPin.ref, mcu.id);
      if (targets.length === 0) targets.push({ board: otherBoard, pin: otherPin });
      for (const target of targets) {
        otherBoard = target.board;
        otherPin = target.pin;
        const targetKey = JSON.stringify([mcuPin.ref, otherPin.ref]);
        if (seenTargets.has(targetKey)) continue;
        seenTargets.add(targetKey);

        const pinTokens = extractGpioToken(mcu, mcuPin);
        const db = getBoardDatabaseEntry(otherBoard.template);
        const i2cAddress = db?.electrical?.defaultI2cAddress;

        // Collapse shared I2C SDA / SCL lines into clean PIN_I2C_SDA / PIN_I2C_SCL entries
        const isSda = otherPin.role === "i2c_sda" || /^sda$/i.test(otherPin.id);
        const isSplScl = otherPin.role === "i2c_scl" || /^scl$/i.test(otherPin.id);
        if (isSda || isSplScl) {
          const busKey = `${mcu.id}:${mcuPin.ref}:${isSda ? "SDA" : "SCL"}`;
          if (seenMcuPinRole.has(busKey)) continue;
          seenMcuPinRole.add(busKey);
        }

        const rawTarget =
          isSda
            ? "I2C_SDA"
            : isSplScl
              ? "I2C_SCL"
              : getPartDefinition(otherBoard)?.firmwareTarget
                ? toUpperSnake(otherBoard.name)
                : `${toUpperSnake(otherBoard.name)}_${toUpperSnake(otherPin.id)}`;

        const prefix = mcuBoards.length > 1 ? `${toUpperSnake(mcu.id)}_PIN_` : "PIN_";
        let constantName = `${prefix}${rawTarget}`;
        let suffix = 2;
        while (usedNames.has(constantName)) {
          constantName = `${prefix}${rawTarget}_${suffix++}`;
        }
        usedNames.add(constantName);

        entries.push({
          mcuBoardId: mcu.id,
          mcuName: mcu.name,
          constantName,
          pinCode: pinTokens.arduino,
          circuitPyPin: pinTokens.circuitpy,
          mcuPinLabel: mcuPin.id,
          targetName: otherBoard.name,
          targetPinLabel: otherPin.label,
          role: isSda ? "i2c_sda" : isSplScl ? "i2c_scl" : otherPin.role,
          i2cAddress,
        });
      }
    }
  }

  return entries;
}

/**
 * Generates ready-to-paste firmware pin definitions matching the exact wiring diagram.
 */
export function generateFirmwarePinMap(
  diagram: NormalizedDiagram,
  language: FirmwareLanguage = "arduino",
): FirmwarePinMapResult {
  const entries = extractFirmwarePinMap(diagram);
  const i2cDevices = diagram.boards
    .map((b) => {
      const addr = getBoardDatabaseEntry(b.template)?.electrical?.defaultI2cAddress;
      return addr ? { name: b.name, addr } : null;
    })
    .filter((x): x is { name: string; addr: string } => x !== null);

  const lines: string[] = [];

  if (language === "arduino") {
    lines.push(`// Auto-generated by JumperBench — "${diagram.title}"`);
    if (entries.length === 0) {
      lines.push("// No MCU signal wires found yet. Connect an MCU GPIO pin to a part to generate #defines.");
    } else {
      const padWidth = Math.max(...entries.map((e) => e.constantName.length)) + 2;
      for (const e of entries) {
        const padded = e.constantName.padEnd(padWidth, " ");
        lines.push(`#define ${padded}${e.pinCode}  // ${e.mcuName}.${e.mcuPinLabel} -> ${e.targetName}.${e.targetPinLabel}`);
      }
      const sda = entries.find((e) => e.role === "i2c_sda");
      const scl = entries.find((e) => e.role === "i2c_scl");
      if (sda && scl) {
        lines.push("");
        lines.push("// I2C Bus Initialization");
        if (i2cDevices.length > 0) {
          lines.push(`// Detected I2C devices: ${i2cDevices.map((d) => `${d.name} (${d.addr})`).join(", ")}`);
        }
        lines.push(`// Wire.begin(${sda.constantName}, ${scl.constantName});`);
      }
    }
  } else if (language === "micropython") {
    lines.push(`# Auto-generated by JumperBench — "${diagram.title}"`);
    lines.push("from machine import Pin, I2C");
    lines.push("");
    if (entries.length === 0) {
      lines.push("# No MCU signal wires found yet.");
    } else {
      for (const e of entries) {
        lines.push(`${e.constantName} = ${e.pinCode}  # ${e.mcuName}.${e.mcuPinLabel} -> ${e.targetName}.${e.targetPinLabel}`);
      }
      const sda = entries.find((e) => e.role === "i2c_sda");
      const scl = entries.find((e) => e.role === "i2c_scl");
      if (sda && scl) {
        lines.push("");
        if (i2cDevices.length > 0) {
          lines.push(`# Detected I2C devices: ${i2cDevices.map((d) => `${d.name} (${d.addr})`).join(", ")}`);
        }
        lines.push(`i2c = I2C(0, sda=Pin(${sda.constantName}), scl=Pin(${scl.constantName}), freq=400_000)`);
      }
    }
  } else {
    lines.push(`# Auto-generated by JumperBench — "${diagram.title}"`);
    lines.push("# Verify pin names against the CircuitPython build installed on your exact board.");
    lines.push("import board");
    lines.push("");
    if (entries.length === 0) {
      lines.push("# No MCU signal wires found yet.");
    } else {
      for (const e of entries) {
        lines.push(`${e.constantName} = ${e.circuitPyPin}  # ${e.mcuName}.${e.mcuPinLabel} -> ${e.targetName}.${e.targetPinLabel}`);
      }
      const sda = entries.find((e) => e.role === "i2c_sda");
      const scl = entries.find((e) => e.role === "i2c_scl");
      if (sda && scl) {
        lines.push("");
        lines.push("import busio");
        lines.push(`i2c = busio.I2C(${scl.constantName}, ${sda.constantName})`);
      }
    }
  }

  return {
    entries,
    code: lines.join("\n"),
    language,
  };
}
