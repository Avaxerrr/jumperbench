import { render } from "preact";
import { useRef } from "preact/hooks";
import { getAllComponentTemplates, groupCatalogTemplates } from "@jumperbench/core";
import { App } from "../src/App.js";
import { loadPersistedWorkspace } from "../src/state/benchTabs.js";
import { APP_VERSION, UI_BUILD } from "../src/version.js";
import { GREENHOUSE_POSITIONS, GREENHOUSE_SPEC } from "./greenhouse.js";
import { IconLogoMark, IconBookOpen, IconDownload, IconRotateCcw, IconCpu } from "../src/components/Icons.js";
import "../src/styles/tokens.css";
import "../src/styles/layout.css";
import "../src/styles/canvas.css";
import "../src/styles/modals.css";
import "./style.css";

declare const __DEMO_COMMIT__: string;
const REPOSITORY = "https://github.com/Avaxerrr/jumperbench";
const catalog = getAllComponentTemplates();
const cardCount = groupCatalogTemplates(catalog).length;
const copy = new URL(window.location.href).searchParams.get("copy");
const project = { ...GREENHOUSE_SPEC,
  ...(copy && /^[a-z0-9-]{1,64}$/i.test(copy) ? { id: `${GREENHOUSE_SPEC.id}-${copy}` } : {}) };
window.__JUMPERBENCH_SPEC__ = project;
try {
  if (!window.localStorage.getItem("jumperbench_theme_v1")) window.localStorage.setItem("jumperbench_theme_v1", "dark");
} catch { /* The playground also works when browser storage is unavailable. */ }
// Seed a curated layout only for a new example, so refresh preserves manual work.
if (!loadPersistedWorkspace()?.tabs.some(tab => tab.sourceDiagramId === project.id || tab.spec.id === project.id)) {
  window.__JUMPERBENCH_SAVED_STATE__ = { wiredKeys: [], colorOverrides: {}, boardPositions: GREENHOUSE_POSITIONS };
}

function downloadProject() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(GREENHOUSE_SPEC, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url; link.download = "jumperbench-greenhouse.json"; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function openFreshCopy() {
  const url = new URL(window.location.href);
  url.searchParams.set("copy", crypto.randomUUID());
  // Normal navigation lets the workbench flush its current tabs before reloading.
  window.location.assign(url.href);
}

function Demo() {
  const guide = useRef<HTMLDialogElement>(null);
  return <div class="demo-page">
    <header class="demo-header">
      <a class="demo-brand" href={REPOSITORY} aria-label="JumperBench on GitHub"><IconLogoMark size={34} /><span>JumperBench</span></a>
      <span class="demo-badge">Browser playground</span>
      <nav aria-label="Demo actions">
        <button onClick={() => guide.current?.showModal()}><IconBookOpen size={15} />Project guide</button>
        <button onClick={downloadProject}><IconDownload size={15} />Download circuit</button>
        <button onClick={openFreshCopy} title="Opens the original project in a new circuit tab and keeps your existing tabs"><IconRotateCcw size={15} />Open fresh copy</button>
        <a class="demo-install" href={`${REPOSITORY}#run-locally`}>Get the MCP app <span aria-hidden="true">↗</span></a>
      </nav>
    </header>
    <section class="demo-intro" aria-labelledby="demo-title">
      <div class="demo-project"><p class="demo-eyebrow"><span>Featured project</span><span class="demo-platform"><IconCpu size={12} />ESP32</span></p>
        <h1 id="demo-title">Greenhouse control station</h1>
        <p>A complete climate controller, ready to explore. Inspect the wiring, test the electrical behavior, and make it your own.</p>
      </div>
      <div class="demo-project-summary">
        <p class="demo-stats-label">In this greenhouse circuit</p>
        <dl class="demo-stats" aria-label="Greenhouse example circuit counts"><div><dt>Parts in circuit</dt><dd>{GREENHOUSE_SPEC.boards.length}</dd></div><div><dt>Wire connections</dt><dd>{GREENHOUSE_SPEC.wires?.length}</dd></div><div><dt>Circuit sections</dt><dd>{GREENHOUSE_SPEC.canvasGroups?.length}</dd></div></dl>
        <p class="demo-catalog-note">Full stock catalog · <strong>{cardCount} cards, {catalog.length} presets</strong>. Browse in <strong>Add Part</strong>.</p>
      </div>
    </section>
    <div class="demo-hints" aria-label="Things to try"><span class="demo-hints-label">Try it out</span><span><b>1</b> Turn Power ON</span><span><b>2</b> Light the ready LED with D26</span><span><b>3</b> Measure the threshold knob</span><span><b>4</b> Follow the Build guide</span></div>
    <main class="demo-workbench" aria-label="Interactive greenhouse workbench"><App initialSidebarOpen={!window.matchMedia("(max-width: 760px)").matches} /></main>
    <footer class="demo-footer"><span>Edits stay in this browser. Sensor data and automatic control require firmware.</span><span>v{APP_VERSION} · UI {UI_BUILD.slice(0, 7)}{__DEMO_COMMIT__ && <> · <a href={`${REPOSITORY}/commit/${__DEMO_COMMIT__}`}>{__DEMO_COMMIT__.slice(0, 7)}</a></>}</span></footer>
    <dialog ref={guide} class="demo-guide" aria-labelledby="guide-title">
      <form method="dialog"><button class="demo-close" aria-label="Close project guide">✕</button></form>
      <p class="demo-eyebrow">THE PROJECT</p><h2 id="guide-title">A little climate control.</h2>
      <p>This is the wiring design for a greenhouse monitor and vent controller. Every part comes from JumperBench’s existing catalog. Change the design, inspect the parts, or export it for your own project.</p>
      <div class="demo-guide-grid">
        <section><h3>Sense & display</h3><p>The BME280 measures temperature, humidity and pressure. It shares GPIO21 / SDA and GPIO22 / SCL with the OLED. Their addresses are 0x76 and 0x3C.</p></section>
        <section><h3>Set & acknowledge</h3><p>A 10k knob feeds ADC1 / GPIO34. Firmware could map it to an 18–35°C target. A button on GPIO32 acknowledges the alarm; its external pull-up defines the resting state.</p></section>
        <section><h3>Vent & alert</h3><p>GPIO25 commands the servo through an NPN level shifter. This stage inverts the signal, so firmware must generate inverted servo PWM. GPIO26/27 drive ready/alert LEDs; GPIO33 drives the protected buzzer stage.</p></section>
        <section><h3>Power it properly</h3><p>The bench supply’s USB output powers the ESP32. Its separate 5V / 2A output powers the servo and buzzer, with a shared ground and a 470µF servo-rail buffer.</p></section>
      </div>
      <h3>Try the electrical tools</h3>
      <ol><li>Turn <strong>Power ON</strong>. Select the ESP32 and set <strong>D26 (GPIO26) HIGH</strong> in its GPIO controls; the ready LED lights. Open <strong>Inspector</strong> from the toolbar if its panel is closed.</li>
        <li>Set <strong>D27 (GPIO27)</strong> and <strong>D33 (GPIO33) HIGH</strong> to inspect the visual alert and buzzer driver.</li>
        <li>Select the threshold knob and change its position. Probe <strong>threshold.OUT</strong> against ground with the multimeter to see its voltage change.</li>
        <li>Hover the focus filter to isolate a circuit section. Try <strong>Trace Net</strong>, the parts list, and <strong>Build</strong> for the guided wiring sequence.</li></ol>
      <p class="demo-guide-note">The browser models wiring and simplified DC behavior. It does not run ESP32 firmware, generate sensor readings, draw live OLED data or simulate servo motion. Physical construction still needs firmware and verification against your actual parts.</p>
      <p>Your circuit edits and extra tabs are saved locally when browser storage is available. <strong>Open fresh copy</strong> adds a clean version while keeping your existing tabs. <strong>Download circuit</strong> gives you the original example; use the workbench’s File menu to export your edits.</p>
      <a class="demo-guide-link" href={`${REPOSITORY}#run-locally`}>Use the full local app and connect an AI assistant ↗</a>
    </dialog>
  </div>;
}

const root = document.getElementById("app");
if (root) render(<Demo />, root);
