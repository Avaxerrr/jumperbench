import { describe, expect, it } from "vitest";
import {
  COMPONENT_TEMPLATES,
  DUPONT_PRESETS,
  SEMANTIC_PRESETS,
  addBoardToSpec,
  addWireToSpec,
  boardToLibrarySpec,
  computeDiagram,
  decodeResistorBands,
  evaluateProposedWire,
  findWiresCrossedByPolyline,
  flipBoardPinsInSpec,
  formatOhms,
  formatValueFromProps,
  getAllComponentTemplates,
  getBoardProfile,
  getBoardDatabaseEntry,
  getBoardSilhouetteOptions,
  getComponentGuide,
  getComponentKindOptions,
  inferLedForwardVoltage,
  isFramelessComponentKind,
  listBoardDatabaseEntries,
  lookupPinProfile,
  normalizeWiringSpec,
  parseOhmsString,
  parseResistorColorBands,
  registerBoardSilhouette,
  registerComponent,
  registerSafetyRule,
  removeBoardsFromSpec,
  removeWireFromSpec,
  removeWiresFromSpec,
  renderDiagramSvg,
  renderMarkdownSummary,
  renderSvgMaterialDefs,
  reorderPinInSpec,
  resolveBoardSilhouette,
  resolveComponentProps,
  resolveLedColorPalette,
  resolveWireColor,
  runSafetyChecks,
  traceElectricalNet,
  updateBenchMeta,
  updateBoardInSpec,
  updatePinInSpec,
} from "../index.js";
import type { WiringSpecInput } from "../index.js";

const BASE_SPEC: WiringSpecInput = {
  title: "ESP32 + Sensor Test",
  boards: [
    {
      id: "esp32",
      name: "ESP32",
      kind: "mcu",
      voltage: "3.3V",
      pins: {
        right: [
          { id: "3V3", label: "3V3", role: "power_3v3" },
          { id: "GND", label: "GND", role: "gnd" },
          "GPIO21",
          "GPIO22",
        ],
      },
    },
    {
      id: "imu",
      name: "GY-521",
      kind: "sensor",
      voltage: "3.3V-5V",
      pins: {
        left: [
          { id: "VCC", label: "VCC", role: "power_vcc" },
          { id: "GND", label: "GND", role: "gnd" },
          { id: "SDA", label: "SDA", role: "i2c_sda" },
          { id: "SCL", label: "SCL", role: "i2c_scl" },
          { id: "AD0", label: "AD0", unused: true, note: "Leave floating" },
        ],
      },
    },
  ],
  wires: [
    { from: "esp32.3V3", to: "imu.VCC", groups: ["Power", "GY-521"] },
    { from: "esp32.GND", to: "imu.GND", groups: ["Power", "GY-521"] },
    { from: "esp32.GPIO21", to: "imu.SDA", groups: ["GY-521"] },
    { from: "esp32.GPIO22", to: "imu.SCL", groups: ["GY-521"] },
  ],
};

describe("@jumperbench/core schema & presets", () => {
  it("normalizes shorthand pins, infers roles/colors, and builds filter tabs", () => {
    const normalized = normalizeWiringSpec(BASE_SPEC);
    expect(normalized.boards).toHaveLength(2);
    expect(normalized.wires).toHaveLength(4);
    expect(normalized.tabs).toContain("All");
    expect(normalized.tabs).toContain("Power First");
    expect(normalized.tabs).toContain("GY-521");

    const sdaWire = normalized.wires.find((w) => w.toPinId === "SDA");
    expect(sdaWire?.inferredPresetId).toBe("sda");

    const pwrWire = normalized.wires.find((w) => w.fromPinId === "3V3");
    expect(pwrWire?.isPower).toBe(true);
    expect(pwrWire?.inferredPresetId).toBe("3v3");
  });

  it("supports empty blank benches with 0 boards for fresh sheet tabs", () => {
    const normalized = normalizeWiringSpec({ title: "Blank Bench", boards: [], wires: [] });
    expect(normalized.boards).toHaveLength(0);
    expect(normalized.wires).toHaveLength(0);
    expect(normalized.tabs).toEqual(["All"]);

    const computed = computeDiagram(normalized);
    expect(computed.boards).toHaveLength(0);
    expect(computed.width).toBeGreaterThan(0);
    expect(computed.height).toBeGreaterThan(0);
    expect(computed.issues).toHaveLength(0);

    const svg = renderDiagramSvg(computed, { theme: "dark" });
    expect(svg).toContain("<svg");
    expect(svg).toContain("Blank Bench");
  });

  it("provides self-contained component guides, typed electrical props, and 4-band resistor decoding", () => {
    const resGuide = getComponentGuide("resistor");
    expect(resGuide).not.toBeNull();
    expect(resGuide!.designator).toBe("R");
    expect(getComponentGuide("potentiometer")?.properties.some((p) => p.key === "taper")).toBe(true);
    expect(getComponentGuide("mosfet")?.properties.some((p) => p.key === "vgsThresholdV")).toBe(true);

    expect(parseOhmsString("4.7kΩ")).toBe(4700);
    expect(formatOhms(4700)).toBe("4.7kΩ");
    expect(inferLedForwardVoltage("Blue")).toBe(3.2);
    expect(inferLedForwardVoltage("Red")).toBe(2.0);

    const bands = decodeResistorBands(220, 5);
    expect(bands.map((b) => b.colorName)).toEqual(["Red", "Red", "Brown", "Gold"]);

    const normalized = normalizeWiringSpec({
      title: "Typed Props Test",
      boards: [{ id: "r1", kind: "resistor", value: "10kΩ", props: { resistanceOhms: 10000, tolerancePct: "1" } }],
      wires: [],
    });
    const r1 = normalized.boardMap.get("r1")!;
    const resolved = resolveComponentProps(r1);
    expect(resolved.resistanceOhms).toBe(10000);
    expect(resolved.tolerancePct).toBe("1");
    expect(formatValueFromProps("resistor", resolved)).toBe("10kΩ");
  });

  it("hydrates manufacturer-keyed revision board templates and resolves pin aliases in wires", () => {
    expect(listBoardDatabaseEntries().length).toBeGreaterThanOrEqual(7);
    const n16r8 = getBoardDatabaseEntry("espressif/esp32-s3-devkitc-1-n16r8");
    expect(n16r8?.manufacturer).toBe("Espressif Systems");

    const normalized = normalizeWiringSpec({
      title: "XIAO C3 vs S3 Revision Test",
      boards: [
        { id: "c3", template: "seeed/xiao-esp32c3" },
        { id: "s3", template: "seeed/xiao-esp32s3" },
        { id: "devkit", template: "espressif/esp32-s3-devkitc-1-n16r8" },
      ],
      wires: [
        // Wire using GPIO2 alias on XIAO-C3 (resolves to D0) -> GPIO1 alias on XIAO-S3 (resolves to D0)
        { from: "c3.GPIO2", to: "s3.GPIO1" },
      ],
    });

    const c3Board = normalized.boardMap.get("c3")!;
    const s3Board = normalized.boardMap.get("s3")!;
    const devkitBoard = normalized.boardMap.get("devkit")!;

    // 14 header pads + 1 dedicated USB port (and 44 header pins + 1 USB port on DevKitC-1)
    expect(c3Board.pins).toHaveLength(15);
    expect(s3Board.pins).toHaveLength(15);
    expect(devkitBoard.pins).toHaveLength(46); // 44 header contacts + UART and native USB sockets

    expect(getBoardProfile(c3Board)?.id).toBe("seeed/xiao-esp32c3");
    expect(getBoardProfile(s3Board)?.id).toBe("seeed/xiao-esp32s3");
    expect(lookupPinProfile(c3Board, c3Board.pins[0]!)?.tags.some((t) => t.label === "GPIO2")).toBe(true);
    expect(lookupPinProfile(s3Board, s3Board.pins[0]!)?.tags.some((t) => t.label === "GPIO1")).toBe(true);

    // Alias wire resolved cleanly to canonical D0 <-> D0
    expect(normalized.wires[0]?.fromPinId).toBe("D0");
    expect(normalized.wires[0]?.toPinId).toBe("D0");
  });

  it("runs real typed electrical checks: LED current, capacitor voltage, MOSFET Vgs(th), PSRAM & servo rules", () => {
    // 1. LED over-current (5V -> 10Ω -> Red LED Vf=2V -> 300mA > 20mA) vs safe 220Ω
    const unsafeLed = normalizeWiringSpec({
      title: "LED Overcurrent",
      boards: [
        { id: "psu", kind: "psu", voltage: "5V", props: { outputVoltageV: 5 } },
        { id: "r1", kind: "resistor", value: "10Ω", props: { resistanceOhms: 10 } },
        { id: "led1", kind: "led", value: "Red", props: { forwardVoltageV: 2.0, maxCurrentMa: 20 } },
      ],
      wires: [
        { from: "psu.V5", to: "r1.A" },
        { from: "r1.B", to: "led1.A" },
        { from: "led1.K", to: "psu.GND" },
      ],
    });
    const ledIssues = runSafetyChecks(unsafeLed);
    expect(ledIssues.some((i) => i.ruleId === "led-current-check" && i.severity === "error")).toBe(true);

    const safeLed = normalizeWiringSpec({
      title: "LED Safe Current",
      boards: [
        { id: "psu", kind: "psu", voltage: "5V", props: { outputVoltageV: 5 } },
        { id: "r1", kind: "resistor", value: "220Ω", props: { resistanceOhms: 220 } },
        { id: "led1", kind: "led", value: "Red", props: { forwardVoltageV: 2.0, maxCurrentMa: 20 } },
      ],
      wires: [
        { from: "psu.V5", to: "r1.A" },
        { from: "r1.B", to: "led1.A" },
        { from: "led1.K", to: "psu.GND" },
      ],
    });
    expect(runSafetyChecks(safeLed).some((i) => i.ruleId === "led-current-check")).toBe(false);

    // 2. Capacitor over-voltage (9V PSU with default pins across 6.3V cap -> dynamically labeled +9V & flagged!)
    const capFail = normalizeWiringSpec({
      title: "Cap Overvoltage",
      boards: [
        { id: "psu9", kind: "psu", voltage: "9V", props: { outputVoltageV: 9 } },
        { id: "c1", kind: "capacitor", value: "100µF", props: { capacitanceUf: 100, ratedVoltageV: 6.3 } },
      ],
      wires: [
        { from: "psu9.V5", to: "c1.POS" },
        { from: "psu9.GND", to: "c1.NEG" },
      ],
    });
    expect(capFail.pinMap.get("psu9.V5")?.label).toBe("+9V");
    expect(runSafetyChecks(capFail).some((i) => i.ruleId === "capacitor-overvoltage" && i.severity === "error")).toBe(true);

    // 2b. updateBoardInSpec shallow-merges props & auto-syncs compact value string
    const patchedSpec = updateBoardInSpec(
      {
        title: "Patch Props",
        boards: [
          { id: "r1", kind: "resistor", value: "10Ω", props: { resistanceOhms: 10, tolerancePct: "5" } },
        ],
        wires: [],
      },
      "r1",
      { props: { resistanceOhms: 4700 } },
    );
    expect(patchedSpec.boards[0]?.value).toBe("4.7kΩ");
    expect(patchedSpec.boards[0]?.props?.tolerancePct).toBe("5");

    // 3. MOSFET Vgs(th)=4.0V driven by 3.3V XIAO ESP32-C3
    const mosfetWarn = normalizeWiringSpec({
      title: "MOSFET Gate Threshold",
      boards: [
        { id: "mcu", template: "seeed/xiao-esp32c3" },
        { id: "q1", kind: "mosfet", value: "IRF540N", props: { vgsThresholdV: 4.0 } },
      ],
      wires: [
        { from: "mcu.D1", to: "q1.G" },
        { from: "mcu.GND", to: "q1.S" },
      ],
    });
    expect(runSafetyChecks(mosfetWarn).some((i) => i.ruleId === "mosfet-gate-threshold" && i.severity === "warning")).toBe(true);

    // 4. ESP32-S3 N16R8 PSRAM pin conflict (GPIO35), strapping info (GPIO0), and servo on 3.3V pin
    const boardCheck = normalizeWiringSpec({
      title: "N16R8 Constraints",
      boards: [
        { id: "s3", template: "espressif/esp32-s3-devkitc-1-n16r8" },
        {
          id: "srv",
          kind: "servo",
          value: "SG90",
          props: { stallCurrentMa: 650 },
          pins: {
            left: [
              { id: "SIG", label: "SIG", role: "pwm" },
              { id: "VCC", label: "VCC", role: "power_vcc" },
              { id: "GND", label: "GND", role: "gnd" },
            ],
          },
        },
      ],
      wires: [
        { from: "s3.GPIO35", to: "srv.SIG" },
        { from: "s3.3V3", to: "srv.VCC" },
        { from: "s3.GND", to: "srv.GND" },
        { from: "s3.GPIO0", to: "srv.SIG" },
      ],
    });
    const boardIssues = runSafetyChecks(boardCheck);
    expect(boardIssues.some((i) => i.id.startsWith("psram-") && i.severity === "error")).toBe(true);
    expect(boardIssues.some((i) => i.id.startsWith("servo-3v3-") && i.severity === "warning")).toBe(true);
    expect(boardIssues.some((i) => i.id.startsWith("strapping-") && i.severity === "info")).toBe(true);
  });

  it("hydrates all 15 manufacturer board & module templates with iconic silhouettes and 5V/3.3V checks", () => {
    const allDb = listBoardDatabaseEntries();
    expect(allDb.length).toBeGreaterThanOrEqual(15);

    const spec = normalizeWiringSpec({
      title: "Module Wave Verification",
      boards: [
        { id: "c3mini", template: "espressif/esp32-c3-supermini" },
        { id: "imu", template: "invensense/mpu6050-gy521" },
        { id: "oled", template: "solomon/ssd1306-oled-096" },
        { id: "tft", template: "sitronix/st7789-tft-13" },
        { id: "bme", template: "bosch/bme280-breakout" },
        { id: "sonar", template: "hc/hc-sr04" },
        { id: "motor", template: "st/l298n-motor-driver" },
        { id: "relay", template: "songle/relay-1ch-5v" },
      ],
      wires: [
        { from: "c3mini.GPIO8", to: "oled.SDA" },
        { from: "c3mini.GPIO9", to: "oled.SCL" },
        // Direct 5V HC-SR04 ECHO -> 3.3V ESP32-C3 SuperMini GPIO4 triggers overvoltage-mismatch!
        { from: "sonar.ECHO", to: "c3mini.GPIO4" },
        { from: "sonar.GND", to: "c3mini.GND" },
        { from: "oled.GND", to: "c3mini.GND" },
      ],
    });

    expect(resolveBoardSilhouette(spec.boardMap.get("c3mini")!)).toBe("esp32-c3-supermini");
    expect(resolveBoardSilhouette(spec.boardMap.get("sonar")!)).toBe("ultrasonic-hcsr04");
    expect(resolveBoardSilhouette(spec.boardMap.get("motor")!)).toBe("motor-l298n");
    expect(resolveBoardSilhouette(spec.boardMap.get("relay")!)).toBe("relay-module");

    const computed = computeDiagram(spec);
    expect(computed.issues.some((i) => i.ruleId === "overvoltage-mismatch")).toBe(true);
    const svg = renderDiagramSvg(computed, { theme: "dark" });
    expect(svg).toContain("SONGLE");
    expect(svg).toContain("L298N");
  });

  it("throws descriptive errors on unknown pin references", () => {
    expect(() =>
      normalizeWiringSpec({
        ...BASE_SPEC,
        wires: [{ from: "esp32.NON_EXISTENT", to: "imu.VCC" }],
      }),
    ).toThrow(/unknown pin "NON_EXISTENT"/i);
  });

  it("provides all 10 Dupont ribbon colors and semantic presets with light/dark swatches", () => {
    expect(DUPONT_PRESETS).toHaveLength(10);
    expect(SEMANTIC_PRESETS.length).toBeGreaterThanOrEqual(10);

    const v33 = resolveWireColor("3v3", [], "light");
    const v5 = resolveWireColor("5v", [], "light");
    expect(v33.stroke).not.toBe(v5.stroke);

    const custom = resolveWireColor("#12ab34", [], "dark");
    expect(custom.isCustom).toBe(true);
    expect(custom.stroke).toBe("#12ab34");
  });
});

describe("@jumperbench/core safety guardrails", () => {
  it("passes cleanly on valid 3.3V circuit with common ground", () => {
    const normalized = normalizeWiringSpec(BASE_SPEC);
    const issues = runSafetyChecks(normalized);
    expect(issues).toHaveLength(0);
  });

  it("flags direct VCC-to-GND short and 5V-to-3.3V rail conflicts as errors", () => {
    const badSpec: WiringSpecInput = {
      title: "Bad Power",
      boards: [
        {
          id: "uno",
          name: "Arduino Uno",
          kind: "mcu",
          voltage: "5V",
          pins: { right: ["5V", "GND"] },
        },
        {
          id: "oled",
          name: "3.3V OLED",
          kind: "display",
          voltage: "3.3V",
          pins: { left: ["3V3", "GND"] },
        },
      ],
      wires: [
        { from: "uno.5V", to: "oled.GND" },
        { from: "uno.5V", to: "oled.3V3" },
      ],
    };

    const issues = runSafetyChecks(normalizeWiringSpec(badSpec));
    const ruleIds = issues.map((i) => i.ruleId);
    expect(ruleIds).toContain("direct-power-short");
    expect(ruleIds).toContain("overvoltage-mismatch");
    expect(issues.every((i) => i.severity === "error")).toBe(true);
  });

  it("warns on missing common ground, UART TX->TX, I2C SDA->SCL, and unused pins", () => {
    const warnSpec: WiringSpecInput = {
      title: "Signal Warnings",
      boards: [
        {
          id: "a",
          name: "Board A",
          voltage: "3.3V",
          pins: { right: ["GND", "TX", "SDA", { id: "NC", unused: true }] },
        },
        {
          id: "b",
          name: "Board B",
          voltage: "3.3V",
          pins: { left: ["GND", "TX", "SCL", "IO1"] },
        },
      ],
      wires: [
        { from: "a.TX", to: "b.TX" },
        { from: "a.SDA", to: "b.SCL" },
        { from: "a.NC", to: "b.IO1" },
      ],
    };

    const issues = runSafetyChecks(normalizeWiringSpec(warnSpec));
    const rules = new Set(issues.map((i) => i.ruleId));
    expect(rules.has("missing-common-ground")).toBe(true);
    expect(rules.has("uart-crossover")).toBe(true);
    expect(rules.has("i2c-swap")).toBe(true);
    expect(rules.has("wired-unused-pin")).toBe(true);
  });
});

describe("@jumperbench/core layout, orthogonal router, SVG & Markdown", () => {
  it("routes orthogonal wires cleanly between exact pin coordinates without cutting through boards", () => {
    const normalized = normalizeWiringSpec(BASE_SPEC);
    const computed = computeDiagram(normalized);

    expect(computed.wires).toHaveLength(4);
    for (const rw of computed.wires) {
      const fromPos = computed.pinPositions.get(rw.wire.fromRef)!;
      const toPos = computed.pinPositions.get(rw.wire.toRef)!;
      expect(rw.points[0]).toEqual({ x: fromPos.x, y: fromPos.y });
      expect(rw.points[rw.points.length - 1]).toEqual({ x: toPos.x, y: toPos.y });

      // Verify every consecutive segment is strictly orthogonal (horizontal or vertical)
      for (let i = 0; i < rw.points.length - 1; i++) {
        const a = rw.points[i]!;
        const b = rw.points[i + 1]!;
        expect(a.x === b.x || a.y === b.y).toBe(true);
      }

      // Verify interior routing segments never slice across any board interior
      for (let i = 1; i < rw.points.length - 2; i++) {
        const a = rw.points[i]!;
        const b = rw.points[i + 1]!;
        const minX = Math.min(a.x, b.x);
        const maxX = Math.max(a.x, b.x);
        const minY = Math.min(a.y, b.y);
        const maxY = Math.max(a.y, b.y);
        for (const pb of computed.boards) {
          const r = pb.rect;
          const overlaps =
            maxX > r.x + 1 &&
            minX < r.x + r.width - 1 &&
            maxY > r.y + 1 &&
            minY < r.y + r.height - 1;
          expect(overlaps).toBe(false);
        }
      }
    }

    const svg = renderDiagramSvg(computed, { theme: "dark" });
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("ESP32 + Sensor Test");

    const md = renderMarkdownSummary(computed);
    expect(md).toContain("Power First");
    expect(md).toContain("esp32.GPIO21");
  });

  it("fans multiple wires directly out of a shared terminal pin contact without mid-air junction dots", () => {
    const fanoutSpec: WiringSpecInput = {
      title: "Shared GND Fan-out",
      boards: [
        { id: "mcu", name: "MCU", kind: "mcu", pins: { right: ["GND"] } },
        { id: "s1", name: "Sensor 1", pins: { left: ["GND"] } },
        { id: "s2", name: "Sensor 2", pins: { left: ["GND"] } },
      ],
      wires: [
        { from: "mcu.GND", to: "s1.GND" },
        { from: "mcu.GND", to: "s2.GND" },
      ],
    };

    const computed = computeDiagram(normalizeWiringSpec(fanoutSpec));
    expect(computed.junctions).toHaveLength(0);
    const mcuGnd = computed.pinPositions.get("mcu.GND")!;
    // Both wires start directly at the terminal contact circle and fan into distinct Y lanes
    expect(computed.wires[0]?.points[0]).toEqual({ x: mcuGnd.x, y: mcuGnd.y });
    expect(computed.wires[1]?.points[0]).toEqual({ x: mcuGnd.x, y: mcuGnd.y });
    expect(computed.wires[0]?.points[1]?.y).not.toBe(computed.wires[1]?.points[1]?.y);
  });

  it("auto-populates default pins for compact AI component specs, flips pins, and traces electrical nets", () => {
    // Minimal-token AI spec: pins omitted on resistor and led!
    const compactSpec: WiringSpecInput = {
      title: "Compact LED Circuit",
      boards: [
        { id: "uno", name: "Arduino Uno", kind: "mcu", voltage: "5V", pins: { right: ["D9", "GND"] } },
        { id: "r1", kind: "resistor", value: "220Ω" },
        { id: "led1", kind: "led", value: "Red" },
      ],
      wires: [
        { from: "uno.D9", to: "r1.A" },
        { from: "r1.B", to: "led1.A" },
        { from: "led1.K", to: "uno.GND" },
      ],
    };

    const normalized = normalizeWiringSpec(compactSpec);
    expect(normalized.boardMap.get("r1")?.pins).toHaveLength(2);
    expect(normalized.boardMap.get("led1")?.pins).toHaveLength(2);

    // Trace direct continuity (throughPassives: false) vs full series loop (throughPassives: true)
    const directTrace = traceElectricalNet(normalized, "uno.D9", { throughPassives: false });
    expect(directTrace.wireIds.size).toBe(1);

    const seriesTrace = traceElectricalNet(normalized, "uno.D9", { throughPassives: true });
    expect(seriesTrace.wireIds.size).toBe(3);
    expect(seriesTrace.pinRefs.has("uno.GND")).toBe(true);

    // Flip board pins left <-> right cleanly
    const flipped = normalizeWiringSpec(flipBoardPinsInSpec(compactSpec, "uno"));
    expect(flipped.boardMap.get("uno")?.pinsBySide.left).toHaveLength(2);
    expect(flipped.boardMap.get("uno")?.pinsBySide.right).toHaveLength(0);
  });

  it("supports discrete components, resistor 4-band color decoding, and LED/polarity safety checks", () => {
    // 220 ohm -> Red, Red, Brown, Gold
    expect(parseResistorColorBands("220Ω")).toEqual([
      "#DC2626",
      "#DC2626",
      "#7C2D12",
      "#D97706",
    ]);
    // 10k ohm -> Brown, Black, Orange, Gold
    expect(parseResistorColorBands("10k")).toEqual([
      "#7C2D12",
      "#18181B",
      "#EA580C",
      "#D97706",
    ]);
    expect(COMPONENT_TEMPLATES.length).toBeGreaterThanOrEqual(15);

    // Unsafe LED directly on 5V with reversed polarity -> triggers both missing resistor AND reverse polarity!
    const ledHazardSpec: WiringSpecInput = {
      title: "LED Hazard Check",
      boards: [
        { id: "psu", name: "5V PSU", kind: "psu", voltage: "5V", pins: { right: ["5V", "GND"] } },
        {
          id: "led",
          name: "Red LED",
          kind: "led",
          value: "Red",
          polarized: true,
          pins: { left: [{ id: "A", label: "+ (A)" }, { id: "K", label: "- (K)" }] },
        },
      ],
      wires: [
        { from: "psu.5V", to: "led.K" },
        { from: "psu.GND", to: "led.A" },
      ],
    };

    const issues = runSafetyChecks(normalizeWiringSpec(ledHazardSpec));
    const rules = new Set(issues.map((i) => i.ruleId));
    expect(rules.has("led-missing-resistor")).toBe(true);
    expect(rules.has("reverse-polarity")).toBe(true);
  });

  it("supports pure manual bench edits (add part, edit pin category, connect/break wire, drag override)", () => {
    let edited = updateBenchMeta(BASE_SPEC, { title: "My Custom Bench" });
    expect(edited.title).toBe("My Custom Bench");

    // Add a resistor part manually
    const addedRes = addBoardToSpec(edited, {
      name: "Pull-up Resistor",
      kind: "resistor",
      value: "10kΩ",
      pins: { left: ["A"], right: ["B"] },
    });
    edited = addedRes.spec;
    expect(edited.boards.some((b) => b.id === addedRes.boardId)).toBe(true);

    // Relabel ESP32 3V3 pin to 5V with power_5v category -> verify connected wire keeps working & safety checks update
    edited = updatePinInSpec(edited, "esp32", "3V3", {
      label: "5V",
      role: "power_5v",
      voltage: "5V",
    });

    // Manually add and then break a wire
    const wired = addWireToSpec(edited, { from: "esp32.GPIO21", to: `${addedRes.boardId}.A` });
    expect(wired.added).toBe(true);
    edited = removeWireFromSpec(wired.spec, wired.wireId!);
    expect(edited.wires).toHaveLength(BASE_SPEC.wires!.length);

    // Verify dragged board position override moves board and still routes cleanly
    const computed = computeDiagram(normalizeWiringSpec(edited), {
      boardPositionOverrides: { esp32: { x: 120, y: 180 } },
    });
    const espBoard = computed.boards.find((b) => b.board.id === "esp32")!;
    expect(espBoard.rect.x).toBe(120);
    expect(espBoard.rect.y).toBe(180);

    const svg = renderDiagramSvg(computed, { theme: "light" });
    expect(svg).toContain("jb-component-glyph");
  });

  it("auto-detects distinct physical board silhouettes and places cylindrical battery pins on opposite ends", () => {
    const spec: WiringSpecInput = {
      title: "Silhouette Detection",
      boards: [
        { id: "s3", name: "ESP32-S3-WROOM-1", kind: "mcu", pins: { left: ["3V3"] } },
        { id: "xiao", name: "Seeed XIAO ESP32-C3", kind: "mcu", pins: { left: ["D0"] } },
        { id: "uno", name: "Arduino Uno R3", kind: "mcu", pins: { left: ["5V"] } },
        { id: "pico", name: "Raspberry Pi Pico", kind: "mcu", pins: { left: ["GP0"] } },
        { id: "cell", name: "18650 Cell", kind: "battery", value: "3.7V" },
      ],
      wires: [],
    };

    const norm = normalizeWiringSpec(spec);
    expect(resolveBoardSilhouette(norm.boardMap.get("s3")!)).toBe("esp32-s3");
    expect(resolveBoardSilhouette(norm.boardMap.get("xiao")!)).toBe("seeed-xiao");
    expect(resolveBoardSilhouette(norm.boardMap.get("uno")!)).toBe("arduino-uno");
    expect(resolveBoardSilhouette(norm.boardMap.get("pico")!)).toBe("rpi-pico");

    // Cylindrical battery default pins sit on opposite left (-) and right (+) ends
    const cell = norm.boardMap.get("cell")!;
    expect(cell.pinsBySide.left.map((p) => p.id)).toEqual(["NEG"]);
    expect(cell.pinsBySide.right.map((p) => p.id)).toEqual(["POS"]);

    // Official physical proportions are decoupled from pin count:
    // ESP32-S3 stays tall (>300px) even with 1 pin, while Seeed XIAO stays compact/boxy!
    const computed = computeDiagram(norm);
    const s3Rect = computed.boards.find((b) => b.board.id === "s3")!.rect;
    const xiaoRect = computed.boards.find((b) => b.board.id === "xiao")!.rect;
    const unoRect = computed.boards.find((b) => b.board.id === "uno")!.rect;
    expect(s3Rect.height).toBeGreaterThanOrEqual(332);
    expect(s3Rect.height).toBeGreaterThan(s3Rect.width);
    expect(xiaoRect.height).toBeLessThan(s3Rect.height);
    expect(unoRect.width).toBeGreaterThan(xiaoRect.width);

    // Explicit sizeMode: "auto" and "custom" override official proportions cleanly
    const customSpec: WiringSpecInput = {
      title: "Sizing Modes",
      boards: [
        { id: "s3_auto", name: "ESP32-S3-WROOM-1", kind: "mcu", sizeMode: "auto", pins: { left: ["3V3"] } },
        { id: "s3_custom", name: "ESP32-S3-WROOM-1", kind: "mcu", sizeMode: "custom", width: 280, height: 190, pins: { left: ["3V3"] } },
      ],
      wires: [],
    };
    const customComputed = computeDiagram(normalizeWiringSpec(customSpec));
    expect(customComputed.boards.find((b) => b.board.id === "s3_auto")!.rect.height).toBeLessThan(200);
    expect(customComputed.boards.find((b) => b.board.id === "s3_custom")!.rect.width).toBe(280);
    expect(customComputed.boards.find((b) => b.board.id === "s3_custom")!.rect.height).toBe(190);
  });

  it("supports runtime extensibility via open board silhouette, component, and safety rule registries", () => {
    // 1. Register a custom physical board silhouette
    registerBoardSilhouette({
      id: "teensy-test",
      label: "Teensy 4.1 (Custom Test)",
      priority: 95,
      match: (_board, searchText) => /teensy-test-mcu/i.test(searchText),
      style: () => ({
        darkSurface: true,
        headerText: "#ECFDF5",
        badgeBg: "#047857",
        badgeText: "#FFFFFF",
        pinLabelColor: "#ECFDF5",
      }),
      render: (pb) =>
        `<rect data-custom-sil="teensy-test" x="${pb.rect.x}" y="${pb.rect.y}" width="${pb.rect.width}" height="${pb.rect.height}" fill="#065F46" />`,
    });

    // 2. Register a custom frameless electronic component with default pins & template
    registerComponent({
      kind: "inductor-test",
      label: "Inductor (Custom Test)",
      frameless: true,
      defaultPins: { left: ["L1"], right: ["L2"] },
      renderGlyph: (pb) =>
        `<g data-custom-comp="inductor-test"><circle cx="${pb.rect.x + pb.rect.width / 2}" cy="${pb.rect.y + pb.rect.height / 2}" r="10" fill="none" stroke="#B45309" /></g>`,
      templates: [
        {
          templateId: "inductor-test-100uh",
          category: "passive",
          label: "Inductor 100µH",
          shortDesc: "Custom registered coil",
          defaultValue: "100µH",
          spec: { name: "Coil", kind: "inductor-test", value: "100µH" },
        },
      ],
    });

    // 3. Register a custom safety rule (scoped tightly to the test marker kind)
    registerSafetyRule({
      id: "custom-inductor-note",
      evaluate(diagram) {
        const coil = diagram.boards.find((b) => b.kind === "inductor-test");
        if (!coil) return [];
        return [
          {
            id: `coil-info-${coil.id}`,
            ruleId: "custom-inductor-note",
            severity: "info",
            title: "Inductor Flyback Check",
            message: "Consider adding a flyback diode when switching inductive loads.",
            wireIds: [],
            boardIds: [coil.id],
          },
        ];
      },
    });

    expect(getBoardSilhouetteOptions().some((o) => o.value === "teensy-test")).toBe(true);
    expect(getComponentKindOptions().some((o) => o.value === "inductor-test")).toBe(true);
    expect(getAllComponentTemplates().some((t) => t.templateId === "inductor-test-100uh")).toBe(true);
    expect(isFramelessComponentKind("inductor-test")).toBe(true);

    // End-to-end: normalize, compute, safety-check, and render SVG with custom entries
    const customSpec: WiringSpecInput = {
      title: "Extensibility Test Circuit",
      boards: [
        { id: "mcu", name: "Teensy-Test-MCU", kind: "mcu", pins: { right: ["D1", "GND"] } },
        { id: "coil1", kind: "inductor-test", value: "100µH" },
      ],
      wires: [
        { from: "mcu.D1", to: "coil1.L1" },
        { from: "coil1.L2", to: "mcu.GND" },
      ],
    };

    const norm = normalizeWiringSpec(customSpec);
    expect(resolveBoardSilhouette(norm.boardMap.get("mcu")!)).toBe("teensy-test");
    expect(norm.boardMap.get("coil1")?.pins.map((p) => p.id)).toEqual(["L1", "L2"]);

    const computed = computeDiagram(norm);
    expect(computed.issues.some((i) => i.ruleId === "custom-inductor-note")).toBe(true);

    const svg = renderDiagramSvg(computed, { theme: "light" });
    expect(svg).toContain('data-custom-sil="teensy-test"');
    expect(svg).toContain('data-custom-comp="inductor-test"');

    // Verify boardToLibrarySpec preserves pins, silhouette, and metadata for My Library reuse
    const libSpec = boardToLibrarySpec(norm.boardMap.get("mcu")!);
    expect(libSpec.name).toBe("Teensy-Test-MCU");
    expect(libSpec.pins?.right).toHaveLength(2);
  });

  it("provides official board datasheet pinout profiles, capability tags, and strapping warnings", () => {
    const spec: WiringSpecInput = {
      title: "Board Profile Lookup",
      boards: [
        {
          id: "s3",
          name: "ESP32-S3 DevKitC",
          kind: "mcu",
          voltage: "3.3V",
          pins: { left: ["5V", "3V3", "GND", "GPIO0", "GPIO9"] },
        },
        {
          id: "uno",
          name: "Arduino Uno R3",
          kind: "mcu",
          voltage: "5V",
          pins: { right: ["D13", "A4", "5V", "GND"] },
        },
      ],
      wires: [],
    };
    const norm = normalizeWiringSpec(spec);
    const s3 = norm.boardMap.get("s3")!;
    const uno = norm.boardMap.get("uno")!;

    const s3Profile = getBoardProfile(s3);
    expect(s3Profile?.id).toBe("esp32-s3");
    expect(s3Profile?.strappingPins.some((p) => p.pin === "IO0")).toBe(true);

    const io0Info = lookupPinProfile(s3, norm.pinMap.get("s3.GPIO0")!);
    expect(io0Info?.strapping).toBe(true);
    expect(io0Info?.tags.some((t) => t.category === "io" && t.label === "IO0")).toBe(true);

    const io9Info = lookupPinProfile(s3, norm.pinMap.get("s3.GPIO9")!);
    expect(io9Info?.tags.some((t) => t.category === "i2c" && t.label === "SCL")).toBe(true);
    expect(io9Info?.tags.some((t) => t.category === "touch")).toBe(true);

    const unoA4 = lookupPinProfile(uno, norm.pinMap.get("uno.A4")!);
    expect(unoA4?.tags.some((t) => t.category === "i2c" && t.label === "SDA")).toBe(true);

    // Verify shared SVG material shaders are injected into static SVG export
    const defs = renderSvgMaterialDefs("dark");
    expect(defs).toContain("jb-metal-v");
    expect(defs).toContain("jb-gold-pad");
    expect(defs).toContain("jb-resistor-ceramic");
    const svg = renderDiagramSvg(computeDiagram(norm), { theme: "dark" });
    expect(svg).toContain('id="jb-metal-v"');
    expect(svg).toContain('url(#jb-gold-pad)');
  });

  it("evaluates proposed wires live with 2-tier guardrails (hard-block dead shorts, warn on recoverable mismatches)", () => {
    const spec: WiringSpecInput = {
      title: "Live Wire Guardrail Test",
      boards: [
        {
          id: "uno",
          name: "Arduino Uno",
          kind: "mcu",
          voltage: "5V",
          pins: { right: ["5V", "3V3", "GND", "TX", "SDA", "D8"] },
        },
        {
          id: "esp",
          name: "ESP32-S3",
          kind: "mcu",
          voltage: "3.3V",
          pins: { left: ["3V3", "GND", "TX", "SCL", "GPIO4"] },
        },
        {
          id: "led",
          name: "Red LED",
          kind: "led",
          value: "Red",
          polarized: true,
        },
      ],
      wires: [{ from: "uno.GND", to: "esp.GND" }],
    };
    const norm = normalizeWiringSpec(spec);

    // Hard blocks: dead 5V -> GND short, 5V -> 3.3V rail conflict, duplicate wire, self pin
    expect(evaluateProposedWire(norm, "uno.5V", "uno.GND").status).toBe("block");
    expect(evaluateProposedWire(norm, "uno.5V", "esp.3V3").status).toBe("block");
    expect(evaluateProposedWire(norm, "uno.GND", "esp.GND").status).toBe("block");
    expect(evaluateProposedWire(norm, "uno.D8", "uno.D8").status).toBe("block");

    // Live warnings: 5V <-> 3.3V logic signal, UART TX -> TX, I2C SDA -> SCL, reversed LED polarity
    expect(evaluateProposedWire(norm, "uno.D8", "esp.GPIO4").status).toBe("warn");
    expect(evaluateProposedWire(norm, "uno.TX", "esp.TX").status).toBe("warn");
    expect(evaluateProposedWire(norm, "uno.SDA", "esp.SCL").status).toBe("warn");
    expect(evaluateProposedWire(norm, "uno.5V", "led.K").status).toBe("warn");

    // Clean valid connections
    expect(evaluateProposedWire(norm, "uno.5V", "led.A").status).toBe("ok");
    expect(evaluateProposedWire(norm, "uno.3V3", "esp.3V3").status).toBe("ok");
  });

  it("supports all LED colors (named & hex), upright LED default pins, draggable pin reordering, and batch board removal", () => {
    // 1. Named & arbitrary custom hex LED colors
    expect(resolveLedColorPalette("Blue").main).toBe("#2563EB");
    expect(resolveLedColorPalette("Warm White").main).toBe("#FEF3C7");
    expect(resolveLedColorPalette("Cyan").main).toBe("#06B6D4");
    expect(resolveLedColorPalette("#00E5FF").main).toBe("#00E5FF");
    expect(resolveLedColorPalette("#ff22aa").main).toBe("#FF22AA");

    // 2. Default upright LED pins live on bottom edge
    const ledSpec: WiringSpecInput = {
      title: "Upright LED + Pin Reorder",
      boards: [
        { id: "led1", name: "Blue LED", kind: "led", value: "#00E5FF", polarized: true },
        { id: "btn1", name: "Button", kind: "button", pins: { left: ["A", "B"] } },
        { id: "r1", name: "Resistor", kind: "resistor", value: "220Ω" },
      ],
      wires: [{ from: "btn1.A", to: "led1.A" }],
    };
    const norm = normalizeWiringSpec(ledSpec);
    expect(norm.boardMap.get("led1")!.pinsBySide.bottom.map((p) => p.id)).toEqual(["A", "K"]);

    // 3. Reorder within same side (B before A) and move across edges (B -> right)
    const swapped = reorderPinInSpec(ledSpec, "btn1", "B", "left", 0);
    expect(normalizeWiringSpec(swapped).boardMap.get("btn1")!.pinsBySide.left.map((p) => p.id)).toEqual([
      "B",
      "A",
    ]);
    const movedEdge = reorderPinInSpec(swapped, "btn1", "B", "right");
    const movedBoard = normalizeWiringSpec(movedEdge).boardMap.get("btn1")!;
    expect(movedBoard.pinsBySide.left.map((p) => p.id)).toEqual(["A"]);
    expect(movedBoard.pinsBySide.right.map((p) => p.id)).toEqual(["B"]);

    // 4. Multi-board batch delete removes boards and attached wires cleanly
    const pruned = removeBoardsFromSpec(movedEdge, ["btn1", "r1"]);
    expect(pruned.boards.map((b) => b.id)).toEqual(["led1"]);
    expect(pruned.wires).toHaveLength(0);

    // 5. Blender-style knife swipe polyline intersection + atomic multi-wire removal
    const syntheticWires = [
      { wire: { id: "w1" }, points: [{ x: 100, y: 100 }, { x: 300, y: 100 }] },
      { wire: { id: "w2" }, points: [{ x: 100, y: 150 }, { x: 300, y: 150 }] },
      { wire: { id: "w3" }, points: [{ x: 100, y: 400 }, { x: 300, y: 400 }] },
    ];
    const hits = findWiresCrossedByPolyline(syntheticWires, [
      { x: 200, y: 80 },
      { x: 200, y: 180 },
    ]);
    expect(hits).toEqual(["w1", "w2"]);

    const slicedSpec = removeWiresFromSpec(BASE_SPEC, ["w1", "w2"]);
    expect(slicedSpec.wires).toHaveLength(BASE_SPEC.wires!.length - 2);
  });
});
