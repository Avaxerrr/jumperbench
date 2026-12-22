import { pin } from "../../database/types.js";
import { battery, compass, currentSense, ground, motorOut, signal, speedyManual, stackBoard, stackRails, uart } from "../flight-controller/stack.js";

// SpeedyBee F405 V4 stack manual, pages 2, 5–7 and 10 (printed numbers).
export const board = stackBoard({
  id: "speedybee/f405-v4", manufacturer: "SpeedyBee", model: "SpeedyBee F405 V4 FC",
  revision: "F405 V4 · BLS 55A stack manual V1.0", chip: "STM32F405", badge: "F405 V4",
  kind: "flight-controller", color: "#282629", source: speedyManual,
  search: ["flight controller", "speedy bee", "Betaflight", "STM32F405", "30x30", "ESC stack"],
  input: "3S–6S LiPo via stack BAT and GND",
  summary: "3S–6S · 8-contact stack · grouped front pads",
  ratings: "Published rail limits across shared pads: 5 V 3 A, 9 V 3 A, 3.3 V 0.5 A, 4V5 1 A. GPIO limits unverified.",
  notes: [
    "FC stack pads top to bottom in the manual's direct-solder view: GND, BAT, M1–M4, CUR, TEL. TEL is UART5 RX. The BLS 55A ESC has no telemetry.",
    "Front UARTs 1, 2, 3 and 6 plus I²C are included. SBUS shares UART2. UART4 serves Bluetooth. USB, card slot and duplicate accessories are omitted.",
    "Select matching hardware and verify harness orientation. Mounting grid 30.5 mm square, 4 mm holes. Enclosure bounds exclude cables and grommets.",
  ],
  mechanical: { model: "controller", width: 39.4, depth: 41.6, height: 7.8, accuracy: "manufacturer", source: speedyManual },
  pins: {
    left: [ground(), battery(), ...[1, 2, 3, 4].map(motorOut), currentSense,
      signal("TEL", "uart_rx", "UART5 telemetry input. No telemetry on BLS 55A.")],
    right: [...[1, 2, 3, 6].flatMap(uart), ...compass,
      signal("SBUS", "uart_rx", "Alternative receiver input sharing UART2"),
      signal("RS", "analog", "RSSI input")],
    top: [...[5, 6, 7, 8].map(motorOut), signal("S9", "pwm", "Additional PWM output"),
      signal("CAM", "other", "Camera video input"), signal("CC", "other", "Camera control"),
      signal("VTX", "other", "Video transmitter output")],
    bottom: [...stackRails, pin("4V5", "4V5", { role: "power_vcc", note: "Receiver and GPS output, also available via USB" }),
      signal("LED", "other", "LED control"), signal("BZ_POS", "power_5v", "Buzzer positive", "BZ+"),
      signal("BZ_NEG", "other", "Buzzer drive", "BZ−")],
  },
  bonds: [["5V", "BZ_POS"]],
});
