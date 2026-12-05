# JumperBench product direction and implementation roadmap

Updated: 5 December 2026
Status: Proposed implementation plan based on the agreed product direction. Unchecked items are incomplete; notes distinguish existing implementation from remaining work. Planned features are not promised capabilities.

## Purpose and audience

JumperBench is an AI-collaborative electronics workbench for hobbyists learning to build, operate and troubleshoot real projects. The user brings an idea, available parts and a physical board. Their chosen AI assistant helps with wiring, project behavior, firmware and diagnosis; JumperBench makes the work visible, understandable and reviewable. Users can configure supported projects through JB stock, run Python through MicroPython, keep existing firmware, or install a dedicated custom program. Testing and firmware management support building working projects; they are not the whole purpose of connecting a board.

The primary user can recognize common parts and follow instructions but may not understand datasheets, toolchains, serial protocols or debugging terminology. They should be able to start with an ESP32-S3, a button and an LED, then grow into sensors and actuators without learning a professional engineering suite first.

Experienced users may use the same tools, but advanced engineering workflows do not set the default interface or initial scope.

**Product promise:** describe what you want to build, review the AI's work, assemble the circuit, and test the real hardware together.

## Main workflow

1. **Describe:** “I have an ESP32-S3 and want a button to turn on an LED.”
2. **Plan together:** confirm the exact board and parts; AI creates the circuit and explains connections.
3. **Inspect:** the user checks the wiring, component values, project files and code changes.
4. **Assemble:** guided build steps help the user connect the physical circuit with power off.
5. **Build and upload:** compile the selected project, identify the connected board, and flash an identifiable firmware artifact.
6. **Observe:** show device connection, readings, reported pin states and useful logs on the circuit canvas.
7. **Test and debug:** run a defined test; AI reads the relevant evidence and proposes the next action or code change.
8. **Return later:** reopen the project with code, circuit and useful test records intact; reconnect to obtain fresh hardware readings.

The user can always edit the circuit themselves. AI assistance is optional for ordinary interaction and must preserve manual work.

## Current foundation and missing capabilities

| Area | Current foundation | Work still required |
| --- | --- | --- |
| Circuit workspace | Interactive parts, wiring, physical artwork, custom parts, pin information and guided build mode | More verified component variants and beginner-tested workflows |
| Circuit checks | Wiring guardrails and simplified DC simulation | Explain model coverage and distinguish simulated behavior from measurements |
| AI collaboration | MCP read/edit operations, revision checks, shared history and compact results | Link code, builds, devices and test evidence to the same project |
| Persistence | Saved Circuits manager, separate circuit files, bounded history, local draft recovery | Richer project metadata and bounded hardware session records |
| Code | Firmware pin-definition export; optional linked-folder browser and lightweight syntax-highlighted editor with explicit saving and stale-write checks | AI change diffs, richer project metadata and file creation workflows |
| Compilation and flashing | Bundled JB stock/MicroPython choices, custom file import, prebuilt ESP32-S3 flash, verified full-flash backup/restore and review UI; backup/restore physically verified on one board | General user-project compilation adapters and post-install runtime verification |
| Physical hardware feedback | Board-first connection, local serial observation, JB runtime/project controls and compact MCP tool; JB installation, identity and stopped-state polling physically verified; GPIO behavior and MicroPython adapter need circuit/runtime acceptance | Canvas mapping, calibrated sensor drivers, richer telemetry and device association |
| Guided hardware tests | No integrated implementation | Test definitions, prerequisites, evidence and clear pass/fail/inconclusive outcomes |
| Firmware emulation | No CPU emulator | Optional future runtime integration; separate from the existing DC simulation |

Source of truth for implementation status: repository code and verified behavior. This roadmap does not turn proposed features into existing functionality.

## Interface and learning principles

- Keep the circuit canvas central. Reveal Code, Device, Console and Test panels when needed, with a visible way to close them.
- Use plain verbs: Connect board, Build, Upload firmware, Run test, View code. Explain technical details close to the decision they affect.
- Show one useful next step after an error. Preserve the technical details in an expandable section for the user or AI.
- Explain why a connection or resistor is needed, rather than only showing a warning badge.
- Keep physical pin identities fixed. Custom logical layouts can be mirrored; polarized two-terminal orientation swaps preserve terminal IDs, body markings and attached wires.
- Separate ordinary values from advanced component settings. A beginner should not need to configure internal simulator parameters to light an LED.
- Changes should be inspectable and recoverable. Do not silently overwrite manual edits or existing firmware projects.
- Show an explicit distinction between software-reported state, actual measurement, simulation and user observation.

## Optional code and project view

The code panel is primarily for reviewing AI-written code. A small file tree and readable source view are sufficient initially. A full browser IDE is not required.

Requirements:

- Link one circuit project to an explicitly selected local project folder.
- Treat that folder as the code source of truth; VS Code and JumperBench should inspect the same files.
- Show source files, relevant configuration and project structure. Hide generated build folders by default without deleting them.
- Detect external file changes and refresh the view. A future editor must detect conflicts before saving.
- Show which files the AI changed and a readable before/after diff, with a brief explanation of the behavior change.
- Resolve filenames inside the linked project boundary; do not serve arbitrary filesystem paths or expose environment files and credentials by default.
- Keep code-file recovery separate from circuit undo. Do not imply that circuit Undo will revert a firmware file or reverse a flash operation.
- Keep the feature optional: circuit creation and manual wiring work without a linked folder or installed compiler.

## Real device connection and telemetry

Start with one supported ESP32-S3 board revision and USB serial. Introduce other boards only after the complete workflow is reliable.

Proposed data flow:

```text
Physical board + instrumented firmware
                 |
          Local device bridge
                 |
     Bounded live session and readings
          /                     \
Existing circuit view      MCP snapshots and test results
```

The existing local server is a candidate for the bridge, subject to a technical spike. Do not assume an embedded MCP view has direct USB or Web Serial access. The companion browser and MCP app should use the same device session and data contract.

Requirements:

- The user selects a device and associates it with a board instance on the circuit. Detecting an ESP32 chip does not prove the exact development-board layout.
- Use a versioned telemetry envelope with session identity, sequence, sample time, source, units and board/pin/component mapping.
- Start with a small optional firmware helper for declared GPIO readings, sensor values, heartbeat and diagnostic events. Do not claim arbitrary firmware exposes all of these automatically.
- Preserve ordinary serial text in a bounded console; malformed telemetry cannot crash or change the project.
- Treat device output as untrusted data, never as instructions for the AI or permission to execute commands.
- Show connected, connecting, disconnected and stale states. Mark old readings stale when the board stops reporting; do not leave them appearing live.
- Stream UI updates directly without invoking the model for every sample. Give the AI bounded snapshots, summaries and selected log windows on request.
- Keep runtime readings separate from saved circuit revisions and undo history. Use bounded memory buffers; save recordings only when requested, with visible size and deletion controls.

### Evidence labels

| Label | Meaning | Example |
| --- | --- | --- |
| Simulated | Predicted by a supported model | Estimated LED current in the virtual circuit |
| Firmware reported | Software on the board supplied the value | GPIO configured HIGH; I2C transaction failed |
| Measured | A specified measurement path sampled the quantity | ADC reading with its range and calibration context; external current sensor reading |
| User observed | The user inspected the physical result | “The LED did not light” |
| Stale / unknown | Fresh evidence is unavailable | Last sensor sample is older than the session threshold |

An output command is not proof of physical action. A servo target is not measured shaft position. A GPIO output state does not establish external wire continuity, LED operation or current. USB does not reveal the entire physical circuit.

## Build, firmware upload and recovery

Use maintained build and upload tools through adapters rather than writing compilers or upload protocols. Choose the first toolchain through a technical spike; Arduino CLI is a candidate for the initial beginner workflow, with ESP-IDF support considered separately.

Requirements:

- Report missing tools or board packages with actionable setup instructions. Never trigger large installations as a hidden side effect of opening a circuit.
- Record target board, relevant build options, source revision/hash, build result and artifact hash.
- Show build errors separately from device connection and upload errors.
- Before upload, identify the selected device and artifact and obtain an explicit upload action. Successful compilation must not automatically flash hardware.
- Show upload progress and the completed result; reconnect and verify a device handshake where supported.
- Coordinate device ownership: serial monitoring and upload cannot compete for the same port. Pause and restore monitoring deliberately.
- Associate telemetry with the flashed artifact when the firmware can identify itself; otherwise display firmware identity as unknown.
- Preserve failed build/upload records sufficiently for diagnosis without retaining unlimited artifacts and logs.
- Separate circuit undo, source recovery and hardware upload. Firmware rollback is available only if a known compatible earlier artifact exists; do not present flash as ordinarily undoable.

## Guided hardware tests

Initial tests should answer small, specific questions, with prerequisites and limits visible before execution.

| Test candidate | Evidence and prerequisite | What it does not establish |
| --- | --- | --- |
| Connection and heartbeat | Supported firmware responds on the selected device | Board has no defects |
| LED / button exercise | Declared firmware state plus user observation of the LED/button | Every GPIO and external connection is correct |
| I2C address scan | Responses on the declared SDA/SCL pins | Exact sensor identity or correct sensor readings |
| GPIO loopback | User installs the specified jumper; a driven output is read on an input | All pins work or the board is electrically healthy |
| ADC check | Known suitable input and measurement configuration | Instrument-grade voltage accuracy |
| Supply-current check, later | Supported external measurement hardware | USB telemetry alone measures circuit current |

Every run records the project, diagram revision, device, firmware identity when known, prerequisites, timestamps, observations and result. Results are **Passed**, **Failed**, **Inconclusive** or **Not run**, with the scope of the conclusion stated.

Begin with observation-only tests. Output-driving tests need an explicit start action, declared pins and intended effects. Avoid automatic motor/relay movement, powering circuits, or driving reserved/connected pins merely because an AI asks for a generic board check. Changes to the circuit or flashed firmware mark older test results as historical.

## Component maintenance

Definitions, artwork, properties and electrical behavior are spread across shared files. Before substantially expanding the catalog, incrementally group component families behind the existing registries, with optional simulation and hardware capabilities. This refactor is planned, not implemented. See [current organization and proposed extension workflow](custom-boards-and-parts.md#current-source-organization).

## Implementation order and completion gates

### Phase 0 — Stabilize the beginner workflow

- [ ] Separate simulated and real-device terminology in the interface.
- [ ] Mark catalog support independently for artwork, verified pinout, simulation and hardware telemetry.
- [x] Identify the loaded UI build, check for updates, and provide a guarded refresh/reconnect path in the existing view. MCP document-refresh behavior still needs validation per host.
- [ ] Verify save/reopen, manual edits, shared undo and reconnect without duplicated canvases or lost work.
- [ ] Provide a small guided LED/button example with plain-language explanations.

**Done when:** a new user can open, modify, save and reopen the example and distinguish its simulated behavior from real hardware feedback.

### Phase 1 — Project files and code review

- [x] Link an explicit conversation workspace folder to a circuit and add an optional source-file browser/editor.
- [x] Read original project files; refresh untouched open files and retain local drafts on external-change conflicts.
- [x] Provide syntax highlighting, line numbers, search, source undo and explicit saving.
- [ ] Show AI change diffs without duplicating the source tree.
- [ ] Extend the folder association with build/device project metadata.

**Done when:** files edited in VS Code appear correctly in JumperBench, and the user can identify what the AI changed without editing code themselves.

### Phase 2 — Connect one real ESP32-S3

The first runtime implementation and its remaining limits are documented in [firmware environments and physical projects](firmware-environments-and-projects.md). The default workflow is Connect board → available controls; firmware, backup and recovery are secondary Device settings. JB stock supports configurable projects and standalone saved rules; MicroPython and custom firmware remain distinct choices. JB stock installation, identity and read-only stopped-state polling passed on physical hardware. Source compilation and protocol tests do not substitute for GPIO/circuit acceptance or testing the MicroPython runtime.

- [ ] Complete explicit canvas/device association. Local serial access and bounded passive console reads are implemented.
- [ ] Complete heartbeat/stale-reading presentation and hardware acceptance. JB stock identity/status, project validation and opt-in panel polling are implemented.
- [ ] Display one button state and one supported sensor reading on the circuit.
- [ ] Handle unplug/replug, malformed messages, stale readings and multiple open views.
- [x] Give the AI compact JB runtime snapshots and read-only, bounded firmware history/log access through MCP.

**Done when:** real inputs update the existing canvas without model calls, disconnects are obvious, and simulated values cannot be mistaken for hardware observations.

### Phase 3 — Build and upload

Prebuilt firmware installation and project-folder backup/restore are implemented independently of general project compilation. See [firmware and backup documentation](firmware-flashing-and-backups.md). Physical ESP32-S3 full backup/restoration and JB stock installation passed verification, including recovery from an application USB interface using manual download mode. JB stock GPIO/circuit behavior and MicroPython runtime acceptance remain outstanding. JB stock's own pinned development build is provided, while compiling arbitrary user projects remains separate.

- [ ] Integrate one toolchain, target selection, build output and artifact identity.
- [ ] Complete general project upload and post-upload reconnect. Reviewed prebuilt installation and shared device-port locking are implemented.
- [ ] Complete source/build provenance; artifact names, declared versions, exact segment hashes and device identity are now retained for new flash attempts.

**Done when:** a beginner can review AI-written Blink firmware, compile and upload it to the intended board, then identify the running firmware or see that its identity could not be verified.

### Phase 4 — Guided tests and collaborative debugging

- [ ] Add scoped heartbeat, LED/button, I2C and GPIO-loopback tests.
- [ ] Let the AI correlate the circuit, code, build result and bounded hardware evidence.
- [ ] Record historical results and mark them outdated after relevant changes.
- [ ] Validate the workflow with hobbyists who have not helped develop the app.

**Done when:** a user can investigate a deliberately introduced missing-ground or incorrect-pin fault with understandable steps and evidence, including an inconclusive outcome when information is insufficient.

### Later — Expand from demonstrated needs

- [ ] Add components needed by tested hobby projects, including board/module variants.
- [ ] Consider session replay and additional instruments; lightweight source editing already exists.
- [ ] Evaluate firmware emulation through an existing engine as a separate optional runtime.
- [ ] Reuse the runtime evidence contract where appropriate, while clearly labeling emulated and physical sessions.

Do not make full CPU emulation, a large component catalog, PCB design, professional instruments, a full browser IDE or replacement of VS Code prerequisites for the initial product.

## Acceptance scenario for the first complete release

A beginner links an ESP32-S3 project, asks their AI to create a button-and-LED circuit and firmware, reviews the files and wiring, assembles it, explicitly uploads the build, and observes the button state in JumperBench. If the LED does not light, the AI reads the current circuit, source and device evidence, explains what is known and suggests one appropriate next check. The user can close the app and return without losing the project. Reopening does not falsely show yesterday's readings as live.

## Evaluation and scope control

Measure task completion, time to first real reading, successful recovery after unplugging, incorrect-device selections, lost/conflicting edits, stale-reading confusion, and whether beginners understand test results. Measure agent calls and returned payload sizes on repeatable tasks before making token-efficiency claims.

Before adding a feature, ask:

1. Which beginner task does it make easier?
2. What evidence or clearer next step does it provide?
3. Can it reuse the circuit, project and device model?
4. Can it remain optional without making the default screen harder?
5. How will we verify it on real hardware and with a new user?

Open decisions for technical spikes: exact initial ESP32-S3 revision, first sensor, first toolchain, firmware-helper integration, device identity across reconnects, and capability differences between MCP hosts. No hardware model or toolchain is selected by this document alone.
