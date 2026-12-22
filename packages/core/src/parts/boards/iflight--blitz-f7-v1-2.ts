import { battery, compass, currentSense, ground, motorOut, signal, stackBoard, stackRails, uart } from "../flight-controller/stack.js";

const wiring = "https://iflight-public.oss-cn-hongkong.aliyuncs.com/Support/lnstructions/BLITZ-FC/BLITZ-F7-V1.2-FC-Wiring-Diagram-EN-20251010.pdf";
const product = "https://shop.iflight.com/BLITZ-F7-Flight-Controller-Pro1692";

// BF15459 drawing, rear stack socket left to right. Repeated accessory pads are grouped.
export const board = stackBoard({
  id: "iflight/blitz-f7-v1-2", manufacturer: "iFlight", model: "iFlight BLITZ F7 V1.2 FC",
  revision: "V1.2 · BF15459 wiring diagram 2025-10-10", badge: "F7 V1.2", chip: "STM32F722",
  kind: "flight-controller", color: "#347235", source: wiring, sources: [product],
  search: ["flight controller", "Betaflight", "BF15459", "STM32F722", "30x30", "E55S stack"],
  input: "BAT stack contacts. Confirm the exact FC operating range independently of the ESC.",
  summary: "F722 · 10-contact stack · grouped peripheral pads",
  ratings: "5 V BEC 2.5 A, 9 V BEC 2 A. Individual signal current limits unverified.",
  notes: [
    "Rear stack socket left to right in the drawing: R6, CUR, M4–M1, BAT, BAT, GND, GND. Check the last signal against the ESC revision before wiring telemetry.",
    "R6 is UART6 RX. The E55S sheet labels its corresponding end LED. No automatic connection is assumed.",
    "M5–M8 are front pads in this drawing, separate from the four stack outputs. Peripheral duplicates and USB are omitted.",
    "Board size 36.5 × 35 mm. Mounting grid 30.5 mm square with 4 mm holes. Height is estimated.",
  ],
  mechanical: { model: "controller", width: 36.5, depth: 35, height: 8, accuracy: "estimated", source: product },
  pins: {
    left: [signal("R6", "uart_rx", "UART6 receive. Verify the ESC harness before using telemetry."),
      currentSense, ...[4, 3, 2, 1].map(motorOut), battery(), battery("BAT_2"), ground(), ground("GND_2")],
    right: [...[1, 2, 3, 4, 5].flatMap(uart), ...compass],
    top: [...[5, 6, 7, 8].map(motorOut), signal("VI", "other", "Video input"), signal("VO", "other", "Video output")],
    bottom: [...stackRails, signal("LED", "other", "LED control"), signal("BZ_NEG", "other", "Buzzer drive", "BZ−")],
  },
  bonds: [["BAT", "BAT_2"], ["GND", "GND_2"]],
});
