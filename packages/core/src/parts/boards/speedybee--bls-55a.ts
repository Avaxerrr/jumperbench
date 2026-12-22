import { pin } from "../../database/types.js";
import { battery, currentSense, ground, speedyManual, stackBoard } from "../flight-controller/stack.js";
import { batteryPads, command, quadPhases } from "../esc/contacts.js";

// SpeedyBee F405 V4 stack manual, pages 2, 5, 11–12 and 15 (printed numbers).
export const board = stackBoard({
  id: "speedybee/bls-55a", manufacturer: "SpeedyBee", model: "SpeedyBee BLS 55A 4-in-1 ESC",
  revision: "BLS 55A 30×30 · F405 V4 stack manual V1.0", badge: "BLS 55A", chip: "BB21",
  kind: "esc", color: "#282629", source: speedyManual,
  search: ["electronic speed controller", "speedy bee", "4in1", "BLHeli_S", "DShot", "30x30", "F405 V4 stack"],
  input: "3S–6S LiPo via BAT+ / BAT−", summary: "3S–6S · DShot300/600 · no telemetry",
  ratings: "55 A continuous per channel, 70 A burst for 10 s. Ratings do not establish actual draw or a combined system limit.",
  notes: [
    "ESC solder pads top to bottom in the manual's direct-solder view: N/A, CURRENT, S4–S1, VBAT, GND. N/A is unused. No ESC telemetry.",
    "Battery pads feed unregulated VBAT and the shared return. Each U/V/W group represents one motor's three phase pads. Phase lettering is local.",
    "Mounts on a 30.5 mm square grid with 4 mm holes. The body envelope excludes the external capacitor, leads and grommets. See manual for installation.",
  ],
  mechanical: { model: "module", width: 44, depth: 45.6, height: 8, accuracy: "manufacturer", source: speedyManual },
  pins: {
    left: [pin("NC", "N/A", { role: "other", unused: true, note: "ESC telemetry unsupported" }),
      { ...currentSense, label: "CURRENT" }, ...[4, 3, 2, 1].map(n => command(n)), battery("VBAT", "VBAT"), ground()],
    top: batteryPads,
    right: quadPhases,
  },
  bonds: [["BAT_POS", "VBAT"], ["BAT_NEG", "GND"]],
});
