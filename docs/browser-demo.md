# Browser demo

The [JumperBench playground](https://avaxerrr.github.io/jumperbench/) opens a greenhouse control station built entirely from the stock component catalog: ESP32, BME280, SSD1306 OLED, an SG90 ventilation servo, a setpoint potentiometer, acknowledge button, status LEDs and a transistor-switched buzzer.

The five named circuit sections show power distribution, a shared I2C bus, analog/digital inputs, ventilation and alarm outputs. The servo signal uses a transistor level shifter; it inverts the signal, so physical firmware must generate inverted servo PWM. The project guide explains the connections and things to try with the existing DC tools, multimeter, net tracing and guided Build mode.

The numbers labeled **In this greenhouse circuit** describe the original example:
22 parts, 46 wire connections and five sections. The separate **Full stock catalog**
counts show how many cards and stock presets are available. A single LED card
can contain several colors. Open **Add Part** to browse that catalog. Editing the circuit does not
change the website's original-example counts.

The website follows the workbench's light/dark mode and color palette. Website and app headers and both browser favicons use the same canonical `assets/logo.svg`; the single-file builds embed it without external image requests.

Edits stay in the visitor's browser when storage is available. **Open fresh copy** opens an untouched example in a new tab without clearing existing work. **Download circuit** exports the original example; the workbench's File menu exports the visitor's edited circuit.

The demo models wiring and simplified DC behavior. It does not execute ESP32 firmware, produce sensor readings, render live OLED content or simulate servo movement. AI collaboration, linked project folders and physical-board operations require the local app/MCP setup.

## Try the 3D layout

In a demo built from this checkout, open **3D** to arrange parts, measure
distances and check enclosure clearance. See the [perfboard guide](perfboard-3d.md)
for camera controls and GLB export to Blender. The layout is saved in this
browser. [Shared CAD and printable solids](agent-cad.md) require the local server.

## Run and build

```bash
npm ci
npm run build:core
npm run dev:demo
```

For a production website build, run `npm run build:demo`. Its output is `packages/ui/demo-dist/index.html`, separate from `packages/ui/dist/index.html`, which the server packages as its viewer. Website code and fixtures live under `packages/ui/demo/` and are excluded from the MCP viewer. Opening the ordinary viewer without a host or injected circuit starts an empty bench.

After building both the ordinary application and the demo, `npm run check:demo` checks the output and package separation. The UI fingerprint remains automatic; the website also links the deployed Git commit when built in GitHub Actions.

## Automatic GitHub Pages deployment

One-time repository setup: in **Settings → Pages → Build and deployment**, select **GitHub Actions** as the source. See [GitHub's custom workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

The existing CI workflow builds and checks both outputs for pull requests and pushes to `main`. It deploys the demo only after all checks succeed, on a push to `main` or a manual workflow run on `main`. Pull requests do not publish. Failed checks leave the previous deployment intact. Updates reach visitors on their next load/refresh without forcing a reload of their open work.

Demo deployments do not publish npm packages, tag releases, bump application versions or restart local MCP servers.
