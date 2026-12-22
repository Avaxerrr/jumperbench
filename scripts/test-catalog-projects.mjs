/** Finite catalog project acceptance against production in-memory MCP handlers.
 * Build in an isolated checkout first. No firmware, CPU, protocol or hardware tests.
 * node scripts/test-catalog-projects.mjs [--output report.json]
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import * as core from "../packages/core/dist/index.js";
import { createJumperBenchMcpServer } from "../packages/server/dist/mcpServer.js";

const args = process.argv.slice(2);
assert.ok(args.length === 0 || args.length === 2 && args[0] === "--output", "Usage: test-catalog-projects.mjs [--output report.json]");
const tempRoot = path.resolve(os.tmpdir());
const dataDir = await fs.mkdtemp(path.join(tempRoot, "jumperbench-catalog-projects-"));
let client, server;
const references = new Map(), cases = [], saved = [];
const stats = { projects: 0, referenceQueries: 0, boards: 0, wires: 0, exportsHtml: 0, exportsSvg: 0, edits: 0, reloads: 0, retainedDiagnostics: 0 };
const readable = result => result.content.filter(item => item.type === "text").map(item => item.text).join("\n");
async function connect() {
  ({ server } = createJumperBenchMcpServer({ dataDir: path.join(dataDir, "saved") }));
  client = new Client({ name: "catalog-project-acceptance", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(b), client.connect(a)]);
}
async function call(name, argumentsForTool = {}) {
  assert.ok(["get_jumperbench_reference", "render_wiring_diagram", "read_wiring_diagram", "edit_wiring_diagram"].includes(name));
  const result = await client.callTool({ name, arguments: argumentsForTool });
  assert.ok(!result.isError, `${name}: ${readable(result)}`);
  return result;
}
async function discover(id) {
  if (references.has(id)) return references.get(id);
  const result = await call("get_jumperbench_reference", { topic: "components", query: id });
  stats.referenceQueries++;
  const data = result.structuredContent;
  const template = data.boardTemplates.find(item => item.template === id);
  const component = data.components.find(item => item.templateId === id)
    ?? (template && data.components.length === 1 ? data.components[0] : undefined);
  assert.ok(component && component.capabilities?.wiring, `Missing planned catalog entry/capability: ${id}`);
  const pinIds = component.pinIds;
  assert.ok(Array.isArray(pinIds) && pinIds.length, `No AI-discoverable pinIds: ${id}`);
  assert.equal(new Set(pinIds).size, pinIds.length, `Duplicate canonical terminals: ${id}`);
  const entry = { id, template, component, pinIds };
  references.set(id, entry);
  return entry;
}
function project(slug, title, limitations) {
  const spec = { id: `catalog-project-${slug}`, title, boards: [], wires: [] }, entries = new Map();
  return {
    spec, limitations, references: entries, dcChecks: new Map(),
    async add(alias, catalogId, extra = {}, expectedModel) {
      const entry = await discover(catalogId); entries.set(alias, entry);
      spec.boards.push({ id: alias, ...(entry.template ? { template: catalogId } : { kind: entry.component.kind, catalogId }), ...extra });
      if (expectedModel) this.dcChecks.set(alias, expectedModel);
      return alias;
    },
    pin(alias, ...choices) {
      const ids = entries.get(alias)?.pinIds;
      const terminal = choices.find(choice => ids?.includes(choice));
      assert.ok(terminal, `${slug}/${alias}: no discovered terminal among ${choices.join(", ")}; got ${ids}`);
      return `${alias}.${terminal}`;
    },
    voltageAcross(sim, alias, positive, negative) {
      const [hi, lo] = [positive, negative].map(id => sim.pinVoltages[this.pin(alias, id)]);
      assert.ok(Number.isFinite(hi) && Number.isFinite(lo), alias + ": floating " + positive + " or " + negative);
      return hi - lo;
    },
    wire(a, b, c, d) { spec.wires.push({ from: this.pin(a, b), to: this.pin(c, d) }); },
    pair(a, b, pairs) { for (const [from, to] of pairs) this.wire(a, from, b, to); },
  };
}
const PICO = "raspberrypi/pico-w", PICO2 = "raspberrypi/pico-2-w";
const SHT = "adafruit/sht40-4885", PMS = "plantower/pms5003-v2-3";
// Use a 20 mΩ bench supply fixture for the motor rail and Pi load.
async function bench(p, dcVoltageV = 5) {
  await p.add("supply", "bench-psu", { props: { barrelEnabled: false, dcVoltageV, internalResistanceOhms: 0.02 } });
}
async function usb(p, controller = "cpu") { p.wire("supply", "USB", controller, "USB"); }
async function i2c(p, controller, peripheral, sda, scl, supplyPin = "3V3", peripheralVcc = "VIN") {
  p.pair(controller, peripheral, [[supplyPin, peripheralVcc], ["GND", "GND"], [sda, "SDA"], [scl, "SCL"]]);
}
async function* fixtures() {
  let p = project("climate", "Climate station: light, humidity, OLED and ventilation", ["I2C addresses 0x44/0x10/0x3C are distinct.", "The retained 3.3V-to-5V servo signal warning requires verification of the actual servo input threshold; no push-pull-compatible level translator is assumed.", "Sensor readings, display pixels and servo PWM/motion require real firmware; only wiring and declared DC models are tested."]);
  await p.add("cpu", "seeed/xiao-esp32c6"); await bench(p);
  await p.add("climate", SHT, {}, "profile-dc"); await p.add("light", "adafruit/veml7700-4162-qt", {}, "profile-dc");
  await p.add("oled", "solomon/ssd1306-oled-096", {}, "profile-dc"); await p.add("vent", "servo-sg90", {}, "unsupported");
  await usb(p); p.wire("supply", "GND", "cpu", "GND");
  for (const alias of ["climate", "light"]) await i2c(p, "cpu", alias, "D4", "D5");
  await i2c(p, "cpu", "oled", "D4", "D5", "3V3", "VCC");
  p.pair("supply", "vent", [["V5", "VCC"], ["GND", "GND"]]); p.wire("cpu", "D0", "vent", "SIG"); yield p;

  p = project("air-monitor", "CO2 and particulate air monitor", ["SCD41 0x62 I2C and PMS5003 3.3V UART; particulate sensor alone receives 5V.", "Check TVS stand-off at the operating point. This does not validate transient protection.", "No ppm, particulate concentration or timed UART/I2C exchanges are generated."]);
  await p.add("cpu", PICO2); await bench(p); await p.add("co2", "adafruit/scd41-5190", {}, "profile-dc"); await p.add("dust", PMS, {}, "profile-dc");
  await usb(p); p.wire("supply", "GND", "cpu", "GND"); await i2c(p, "cpu", "co2", "GP4", "GP5");
  p.pair("supply", "dust", [["V5", "VCC"], ["GND", "GND"]]);
  p.pair("cpu", "dust", [["GP0", "RXD"], ["GP1", "TXD"], ["3V3", "SET"], ["3V3", "RESET"]]);
  await p.add("tvs", "vishay/smbj5v0a-e3-52-smb", {}, "model"); p.pair("supply", "tvs", [["V5", "K"], ["GND", "A"]]);
  p.check = sim => {
    assert.equal(sim.boardStates.tvs.detail, "STAND-OFF");
    assert.equal(sim.boardStates.tvs.currentMa, 0);
  };
  yield p;

  p = project("gnss-logger", "GNSS and microSD logger wiring", ["MAX-M10S and raw microSD breakout are powered at 3.3V; UART and SPI use distinct pins.", "External GNSS antenna and inserted microSD card are assembly requirements outside these terminal models. No satellite fix, NMEA stream or file write is simulated."]);
  await p.add("cpu", PICO); await p.add("usb", "supply-usb-5v"); await p.add("gnss", "sparkfun/max-m10s-gps-18037-v1-0", {}, "profile-dc"); await p.add("sd", "sparkfun/microsd-transflash-00544-v1-4", {}, "profile-dc");
  p.wire("usb", "USB", "cpu", "USB");
  p.pair("cpu", "gnss", [["3V3", "3V3"], ["GND", "GND_J5_1"], ["GP0", "RXD"], ["GP1", "TXD"]]);
  p.pair("cpu", "sd", [["3V3", "VCC"], ["GND", "GND"], ["GP19", "DI"], ["GP16", "DO"], ["GP18", "SCK"], ["GP17", "CS"]]); yield p;

  p = project("scale", "HX711 and four-wire bridge scale wiring", ["HX711 VCC=5V and VDD=3.3V are separate. Generic bridge wire names are logical terminals, not universal load-cell colors.", "The bridge has a passive resistance model; HX711 excitation generation, ADC conversion and weight calibration are unimplemented."]);
  await p.add("cpu", PICO2); await bench(p); await p.add("adc", "sparkfun/hx711-sen-13879-v1-1", {}, "profile-dc"); await p.add("cell", "load-cell-bridge-350"); await usb(p);
  p.pair("supply", "adc", [["V5", "VCC"], ["GND", "GND"]]); p.wire("supply", "GND", "cpu", "GND");
  p.pair("cpu", "adc", [["3V3", "VDD"], ["GP2", "SCK"], ["GP3", "DAT"]]);
  p.pair("adc", "cell", [["E_PLUS", "E_PLUS"], ["E_MINUS", "E_MINUS"], ["A_PLUS", "S_PLUS"], ["A_MINUS", "S_MINUS"]]); yield p;

  p = project("battery-sensor", "LiPo charger, boost converter and sensor wiring", ["Charger #259 has a shared BAT/load rail, not automatic power-path management; load current can affect charge termination.", "The synthetic SOC cell starts full. Check constant-voltage operation and the 5.2 V boost output at one DC operating point. This does not establish charging safety or runtime."]);
  await p.add("cpu", PICO); await bench(p); await p.add("cell", "battery-soc-configured");
  await p.add("charger", "adafruit/usb-lipo-charger-259-v1-2", {}, "profile-dc"); await p.add("boost", "adafruit/powerboost-1000-basic-2030", {}, "profile-dc"); await p.add("climate", SHT, {}, "profile-dc");
  p.pair("supply", "charger", [["V5", "VIN_5V"], ["GND", "GND_DC"]]);
  p.pair("cell", "charger", [["POS", "BAT_JST"], ["NEG", "GND_BATT_JST"]]);
  p.pair("charger", "boost", [["BAT_LOAD_JST", "BAT_JST"], ["GND_LOAD_JST", "GND_JST"]]);
  p.pair("boost", "cpu", [["VOUT", "VSYS"], ["GND", "GND"]]); await i2c(p, "cpu", "climate", "GP4", "GP5");
  p.simulationInput = { mcuUsbPower: { cpu: false } };
  p.check = sim => {
    assert.match(sim.boardStates.charger.detail, /CONSTANT-VOLTAGE/);
    const vout = p.voltageAcross(sim, "boost", "VOUT", "GND");
    assert.ok(Math.abs(vout - 5.2) < .03, "Unexpected PowerBoost output: " + vout);
    assert.ok(sim.boardStates.boost.currentMa > 0 && sim.boardStates.boost.powerLossMw > 0);
  };
  yield p;

  p = project("rover", "Two-motor rover with TB6612 carrier", ["A 6V AA fixture powers VM separately from 3.3V control and explicit USB MCU supply. The series fuse is a manual intact/open continuity fixture, without automatic fault protection.", "Check both H-bridges in static forward drive with 20 Ω winding loads. This does not predict shaft speed or vehicle motion."]);
  await p.add("cpu", PICO2); await p.add("usb", "supply-usb-5v"); await p.add("cell", "battery-aa-4x");
  await p.add("driver", "adafruit/tb6612-breakout-2448", {}, "model"); await p.add("left", "motor-dc", { props: { windingOhms: 20 } }); await p.add("right", "motor-dc", { props: { windingOhms: 20 } });
  await p.add("fuse", "fuse-link"); p.wire("usb", "USB", "cpu", "USB"); p.wire("cell", "POS", "fuse", "A"); p.wire("fuse", "B", "driver", "VM"); p.wire("cell", "NEG", "driver", "GND"); p.wire("cpu", "GND", "driver", "GND");
  p.pair("cpu", "driver", [["3V3", "VCC"], ["3V3", "STBY"], ["GP6", "PWMA"], ["GP2", "AIN1"], ["GP3", "AIN2"], ["GP7", "PWMB"], ["GP4", "BIN1"], ["GP5", "BIN2"]]);
  p.pair("driver", "left", [["A1", "A"], ["A2", "B"]]); p.pair("driver", "right", [["B1", "A"], ["B2", "B"]]);
  p.simulationInput = { gpioDrive: { "cpu.GP2": "high", "cpu.GP6": "high", "cpu.GP4": "high", "cpu.GP7": "high" } };
  p.check = sim => {
    assert.match(sim.boardStates.driver.detail, /A FWD · B FWD/);
    for (const motor of ["left", "right"]) {
      const volts = p.voltageAcross(sim, motor, "A", "B");
      assert.ok(volts > 5 && volts < 6, motor + " winding voltage: " + volts);
      assert.ok(Math.abs(sim.boardStates[motor].currentMa - 1000 * volts / 20) < 1);
    }
  };
  yield p;

  p = project("stepper-limit", "Bipolar stepper with limit switch", ["A4988 VMOT=12V, VDD=3.3V, full-step hold with 50 Ω coils, reset and sleep released, 470uF/25V bulk capacitor is a declared fixture.", "Set the real carrier current limit and verify coil pairs before use. No chopping, step pulses, shaft position or homing firmware is simulated."]);
  await p.add("cpu", PICO); await bench(p, 12); await p.add("driver", "pololu/a4988-carrier-1182", {}, "model");
  await p.add("motor", "stepper-bipolar-4", { props: { coilOhms: 50 } }); await p.add("limit", "switch-limit-spdt"); await p.add("pullup", "resistor-10k"); await p.add("bulk", "capacitor-470uf", { props: { ratedVoltageV: 25 } }); await usb(p);
  p.pair("supply", "driver", [["V5", "VMOT"], ["GND", "GND_M"]]); p.wire("supply", "GND", "cpu", "GND");
  p.pair("cpu", "driver", [["3V3", "VDD"], ["GND", "GND"], ["3V3", "RST"], ["3V3", "SLP"], ["GND", "EN"], ["GND", "MS1"], ["GND", "MS2"], ["GND", "MS3"], ["GP2", "STEP"], ["GP3", "DIR"]]);
  p.pair("driver", "motor", [["1A", "A_PLUS"], ["1B", "A_MINUS"], ["2A", "B_PLUS"], ["2B", "B_MINUS"]]);
  p.pair("cpu", "limit", [["GP4", "COM"], ["GND", "NC"]]); p.wire("cpu", "3V3", "pullup", "A"); p.wire("pullup", "B", "limit", "COM");
  p.pair("supply", "bulk", [["V5", "POS"], ["GND", "NEG"]]); p.simulationInput = { gpioDrive: { "cpu.GP2": "low", "cpu.GP3": "high" } };
  p.check = sim => {
    assert.match(sim.boardStates.driver.detail, /HOLD/);
    for (const coil of ["A", "B"]) {
      const volts = p.voltageAcross(sim, "motor", coil + "_PLUS", coil + "_MINUS");
      assert.ok(volts > 11 && volts < 12, coil + " holding voltage: " + volts);
    }
  };
  yield p;

  p = project("linux-adc", "Linux Pi 5 header with ADC and 5V UART peripheral", ["The Pi 5 models board power and a header rail. GPIO drive, Linux operation and MCU firmware export remain unavailable.", "External 3.3V fixture powers ADS1115/potentiometer, external 5V fixture powers the peripheral and header. Header power bypasses USB input protection; verify real power design separately.", "ADS1115 address 0x48; only the potentiometer divider voltage is simulated, not ADC conversion or particulate readings."]);
  await p.add("cpu", "raspberrypi/5", {}, "profile-dc"); await bench(p, 3.3); await p.add("adc", "adafruit/ads1115-1085-qt", {}, "profile-dc"); await p.add("dust", PMS, {}, "profile-dc"); await p.add("pot", "potentiometer-10k");
  // The second bench supply feeds 5 V directly to the Pi header.
  await p.add("five", "bench-psu", { props: { barrelEnabled: false, usbEnabled: false, dcVoltageV: 5, internalResistanceOhms: 0.02 } });
  p.pair("five", "cpu", [["V5", "P1_2"], ["GND", "P1_6"]]); p.wire("supply", "GND", "five", "GND");
  p.pair("supply", "adc", [["V5", "VIN"], ["GND", "GND"]]); p.pair("cpu", "adc", [["P1_3", "SDA"], ["P1_5", "SCL"]]);
  p.pair("five", "dust", [["V5", "VCC"], ["GND", "GND"]]); p.pair("cpu", "dust", [["P1_8", "RXD"], ["P1_10", "TXD"]]);
  p.pair("supply", "dust", [["V5", "SET"], ["V5", "RESET"]]); p.pair("supply", "pot", [["V5", "VCC"], ["GND", "GND"]]); p.wire("pot", "OUT", "adc", "AIN0");
  p.simulationInput = { gpioDrive: { "cpu.P1_11": "high" } }; p.analogCheck = ["pot", "OUT", 1.65]; yield p;

  p = project("icm42688", "Pico and bare ICM-42688-P I2C wiring", ["Exact LGA-14 uses external 3.3V ties for VDD, VDDIO and CS, AD0 LOW for assumed 0x68, mandatory pin7 grounding and unused FSYNC grounding. Reserved 2/3/10/11 remain open.", "Two 10k pull-ups go to VDDIO. Generic capacitors declare 0.1uF + 2.2uF at VDD and 10nF at VDDIO; real assembly requires the datasheet X7R tolerances and placement.", "No motion samples, interrupt pulses, firmware or I2C transactions are simulated; INT1 is only a wired reference output."]);
  await p.add("cpu", PICO); await p.add("usb", "supply-usb-5v"); await p.add("imu", "tdk/icm-42688-p-lga14", {}, "profile-dc");
  p.wire("usb", "USB", "cpu", "USB");
  p.pair("cpu", "imu", [["3V3", "VDD"], ["3V3", "VDDIO"], ["3V3", "AP_CS"], ["GND", "GND"], ["GND", "RESV_7"], ["GND", "AP_SDO"], ["GND", "INT2"], ["GP4", "AP_SDA"], ["GP5", "AP_SCL"], ["GP6", "INT1"]]);
  for (const [alias, terminal] of [["sdaPullup", "AP_SDA"], ["sclPullup", "AP_SCL"]]) {
    await p.add(alias, "resistor-10k"); p.wire("cpu", "3V3", alias, "A"); p.wire(alias, "B", "imu", terminal);
  }
  for (const [alias, uf, rail] of [["vdd100n", 0.1, "VDD"], ["vdd2u2", 2.2, "VDD"], ["io10n", 0.01, "VDDIO"]]) {
    await p.add(alias, "capacitor-100uf", { props: { capacitanceUf: uf, ratedVoltageV: 10 } });
    p.wire("imu", rail, alias, "POS"); p.wire("cpu", "GND", alias, "NEG");
  }
  yield p;
}

function simulate(p, spec) {
  const diagram = core.normalizeWiringSpec(spec);
  for (const [alias, entry] of p.references) assert.deepEqual(diagram.boardMap.get(alias).pins.map(pin => pin.id), entry.pinIds, `${alias}: MCP-created preset differs from discovery`);
  const sim = core.simulateDiagram(diagram, { powered: true, switchClosed: {}, potPosition: {}, gpioDrive: {}, requireExplicitPowerSource: true, ...p.simulationInput });
  assert.ok(Number.isFinite(sim.totalCurrentMa));
  for (const [ref, voltage] of Object.entries(sim.pinVoltages)) assert.ok(voltage === null || Number.isFinite(voltage), `Nonfinite voltage ${ref}`);
  for (const [id, state] of Object.entries(sim.boardStates)) {
    for (const key of ["currentMa", "voltageV", "brightness"]) assert.ok(state[key] === undefined || Number.isFinite(state[key]), `Nonfinite ${id}.${key}`);
  }
  // Power readouts do not imply sensor measurements, protocols or motion.
  assert.equal(sim.converged, true, spec.id + ": DC operating point did not converge");
  assert.deepEqual(sim.alerts.filter(alert => alert.severity === "error"), [], spec.id + ": DC errors");
  for (const [alias, expected] of p.dcChecks) {
    const board = diagram.boardMap.get(alias);
    const state = sim.boardStates[alias];
    const capabilities = p.references.get(alias).component.capabilities;
    assert.equal(capabilities.simulation, expected, alias + ": unexpected MCP simulation capability");
    assert.equal(core.getPartCapabilities(board).simulation, expected, alias + ": saved model differs from discovery");
    if (expected === "unsupported") {
      assert.equal(core.getPartSimulation(board)?.readout, undefined);
      assert.equal(state.active, false);
    } else {
      assert.equal(typeof core.getPartSimulation(board)?.readout, "function");
      if (expected === "profile-dc") {
        assert.equal(board.powerProfile.kind, capabilities.powerProfile.kind);
        if (capabilities.powerProfile.selectedMode === "uncharacterized") {
          assert.equal(state.currentMa ?? 0, 0, alias + ": invented load current");
          assert.ok(sim.alerts.some(alert => alert.boardId === alias && alert.code === "profile-unknown"), alias + ": missing model limitation");
        } else {
          assert.equal(state.status, "powered", alias + ": " + state.detail);
        }
      }
    }
    assert.doesNotMatch(state.detail ?? "", /\b(ppm|latitude|longitude|kilograms|rpm|NMEA|steps|lux)\b|µg\/m³|%RH|°C/i, alias + " invented a device measurement");
  }
  p.check?.(sim);
  if (p.analogCheck) {
    const [alias, terminal, expected] = p.analogCheck;
    assert.ok(Math.abs(sim.pinVoltages[p.pin(alias, terminal)] - expected) < .03, "Passive ADC-input divider voltage incorrect");
    assert.notEqual(sim.pinVoltages["cpu.P1_11"], 3.3, "Pi GPIO was driven");
    assert.equal(core.extractFirmwarePinMap(diagram).length, 0, "Linux header exported MCU firmware constants");
  }
  return { converged: sim.converged, totalCurrentMa: sim.totalCurrentMa, alerts: sim.alerts, boardStates: sim.boardStates,
    scope: "Finite DC network and explicit controls only; includes charger, converter and motor drive operating points. No CPU, firmware, protocol, RF, sensor conversion or motor motion." };
}
async function exportDiagram(p, spec, theme, expectedRevision) {
  const outputHtmlPath = path.join(dataDir, `${spec.id}-${theme}.html`), outputSvgPath = path.join(dataDir, `${spec.id}-${theme}.svg`);
  const result = await call("render_wiring_diagram", { spec, theme, outputHtmlPath, outputSvgPath, ...(expectedRevision === undefined ? {} : { expectedRevision }) });
  const html = await fs.readFile(outputHtmlPath, "utf8"), svg = await fs.readFile(outputSvgPath, "utf8");
  assert.ok(html.includes("jumperbench-build")); assert.ok(svg.includes("<svg")); assert.doesNotMatch(svg, /NaN|Infinity/);
  for (const alias of p.references.keys()) assert.ok(svg.includes(`data-board-id="${alias}"`), `SVG omitted ${alias}`);
  stats.exportsHtml++; stats.exportsSvg++; return result.structuredContent;
}
try {
  await connect();
  for await (const p of fixtures()) {
    const checked = await call("render_wiring_diagram", { spec: p.spec, dryRun: true });
    const validation = checked.structuredContent;
    assert.equal(validation.summary.boardCount, p.spec.boards.length);
    assert.equal(validation.summary.wireCount, p.spec.wires.length);
    assert.equal(validation.summary.errorCount, 0, `${p.spec.id} safety errors: ${JSON.stringify(validation.issues)}`);
    assert.ok(!validation.issues.some(issue => issue.ruleId === "i2c-address-conflict"), `${p.spec.id} has an undeclared I2C address collision`);
    for (const issue of validation.issues) assert.ok(readable(checked).includes(issue.message), `Diagnostic text lost: ${issue.ruleId}`);
    stats.retainedDiagnostics += validation.issues.length;
    const opened = await exportDiagram(p, p.spec, "dark");
    const focusedId = p.spec.boards.at(-1).id;
    await call("edit_wiring_diagram", { diagramId: p.spec.id, expectedRevision: opened.revision, title: `${p.spec.title} — reviewed`, updateBoards: [{ id: focusedId, name: "Acceptance edit preserved" }] }); stats.edits++;
    const edited = (await call("read_wiring_diagram", { diagramId: p.spec.id })).structuredContent;
    assert.equal(edited.spec.boards.find(board => board.id === focusedId).name, "Acceptance edit preserved");
    assert.deepEqual(edited.spec.wires.map(({ from, to }) => ({ from, to })), p.spec.wires);
    const exported = await exportDiagram(p, edited.spec, "light", edited.revision);
    const final = (await call("read_wiring_diagram", { diagramId: p.spec.id })).structuredContent;
    assert.equal(final.revision, exported.revision); saved.push(final);
    const simulation = simulate(p, final.spec);
    cases.push({ id: p.spec.id, boards: p.spec.boards.length, wires: p.spec.wires.length, revision: final.revision,
      diagnostics: validation.issues, limitations: p.limitations, simulation });
    stats.projects++; stats.boards += p.spec.boards.length; stats.wires += p.spec.wires.length;
  }
  await client.close(); await server.close(); await connect();
  for (const previous of saved) {
    const reopened = (await call("read_wiring_diagram", { diagramId: previous.diagramId ?? previous.spec.id })).structuredContent;
    assert.equal(reopened.revision, previous.revision); assert.deepEqual(reopened.spec, previous.spec); stats.reloads++;
  }
  const report = { status: "passed", scope: "Nine finite application wiring projects using production MCP discovery/render/read/edit and isolated persistence; all endpoints derive from returned canonical pinIds.",
    stats, catalog: [...references.values()].map(({ id, pinIds, component }) => ({ id, pinIds, capabilities: component.capabilities })), cases };
  if (args.length) { const out = path.resolve(args[1]); await fs.mkdir(path.dirname(out), { recursive: true }); await fs.writeFile(out, JSON.stringify(report, null, 2) + "\n"); }
  console.log(JSON.stringify(report, null, 2));
} finally {
  await Promise.allSettled([client?.close(), server?.close()]);
  assert.equal(path.dirname(path.resolve(dataDir)), tempRoot); assert.ok(path.basename(dataDir).startsWith("jumperbench-catalog-projects-"));
  await fs.rm(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
