import { pin } from "../../database/types.js";
import { battery, blitzStack, currentSense, ground, stackBoard } from "../flight-controller/stack.js";
import { batteryPads, command, quadPhases } from "../esc/contacts.js";

const wiring = "https://iflight-public.oss-cn-hongkong.aliyuncs.com/Support/lnstructions/BLITZ-ESC/BLITZ-E55S-4IN1-Wiring-diagram.pdf";
const product = "https://iflight-rc.eu/en/products/blitz-e55s-4in1-esc";

// Use the title printed in the drawing. The PDF metadata carries a different Mini title.
export const board = stackBoard({
  id: "iflight/blitz-e55s", manufacturer: "iFlight", model: "iFlight BLITZ E55S 4-in-1 ESC",
  revision: "E55S full-size · 10-contact harness", badge: "E55S", chip: "BB21",
  kind: "esc", color: "#347235", source: wiring, sources: [product, blitzStack],
  search: ["electronic speed controller", "4in1", "BLHeli_S", "DShot", "30x30", "F7 stack"],
  input: "2S–6S LiPo, drawing labels 7–26 V", summary: "2S–6S · no BEC · verify rating",
  ratings: "Standalone listing says 55 A continuous. The F7 stack packing list says 45 A. Verify the installed revision. No current limit is assumed.",
  notes: [
    "Socket top to bottom as drawn: GND, GND, VBAT, VBAT, M1–M4, CUR, LED. Check the last contact on your specific cable and board.",
    "The E55S sheet calls the last signal LED. The F7 drawing shows TX to R6 for a telemetry harness. Leave this contact unassigned pending verification.",
    "Each U/V/W group is a separate motor's three phase pads. The letters are local wire names. Battery and ground contacts are repeated on the socket.",
    "Mounting grid 30.5 mm square with 4 mm holes. All outer dimensions are estimates. Confirm clearance for leads, capacitor and anti-spark accessories.",
  ],
  mechanical: { model: "module", width: 46, depth: 52, height: 10, accuracy: "estimated", source: wiring },
  pins: {
    left: [ground(), ground("GND_2"), battery("VBAT", "VBAT"), battery("VBAT_2", "VBAT"),
      ...[1, 2, 3, 4].map(n => command(n, "M" + n)), currentSense,
      pin("LED", "LED?", { role: "other", unused: true, note: "Revision conflict: LED on E55S drawing, TX on FC example. Verify before use." })],
    top: batteryPads,
    right: quadPhases,
  },
  bonds: [["BAT_POS", "VBAT"], ["BAT_POS", "VBAT_2"], ["BAT_NEG", "GND"], ["BAT_NEG", "GND_2"]],
});
