# Firmware environments and physical projects

JumperBench is an AI-collaborative electronics workbench. Connecting a board should let the user build and operate a real project, inspect its behavior and ask their chosen AI for help. Firmware backup and debugging support that purpose; they are not the whole product.

## User choice

Open the compact **Connect board** toolbar button, or **File → Board…**. The default screen is for using the physical board: choose its USB port and Connect board. JB stock is detected through its identity greeting; unsupported/unrecognized firmware is shown as Unknown with a serial console. Ordinary connection does not reset the board, enter a Python REPL or start outputs. **Serial console & connection checks** contains the explicit MicroPython check, which can interrupt a running program.

**Device settings…** is a secondary screen for installing/changing firmware, backup/restore and bootloader recovery. A verified installation returns to Board controls, with a reminder to refresh/reselect the application USB port if it changed. Firmware selection is not the default task when opening a board.

| Choice | Purpose | Implemented first release |
| --- | --- | --- |
| Keep current firmware | Observe an existing program without replacing it | Explicit 2-second, bounded serial observation; no commands or reset requested |
| JB stock 0.1.0 | Configure a working electronics project without compiling or reflashing after each change | Digital/analog inputs, digital/PWM outputs, input-to-output rules, NVS persistence, explicit start/stop, optional start on power-up, I2C address scan |
| MicroPython 1.29.0 | Run Python programs interactively | Bundled official standard and Octal-SPIRAM images; identify through raw REPL and run a script in RAM |
| Custom firmware | Use a dedicated Arduino, ESP-IDF or other compatible program | Choose a merged ESP32-S3 binary from the computer, or a manifest in the project |
| Ask AI | Get help selecting an environment or building a program | Explicit prompt to the host conversation when supported, otherwise copy a prompt |
| Restore backup | Return to a saved flash image | Verified full-flash restore restricted to the original board and flash size |

These are functional choices, not interchangeable labels. Custom firmware is not assumed to implement JB commands. MicroPython is not an overlay that can execute on an arbitrary Arduino program: it must already be installed or be flashed first. Once installed, Python scripts can execute in RAM without repeatedly flashing the interpreter. Connecting to its REPL interrupts the currently running Python program.

## Installation

Users do not need PlatformIO, a compiler or an AI call to install a bundled image. The server ships the actual merged binaries with SHA-256 metadata. Review stages a checked copy and manifest into `firmware/releases/` in the linked project. Selecting a choice alone does not stage or flash it.

JB stock currently targets ESP32-S3 DevKit boards with native USB, DIO flash and at least 8 MB flash; it does not depend on PSRAM. MicroPython supports ESP32-S3 boards with at least 4 MB flash. The Octal-SPIRAM variant must be selected for an Octal-PSRAM module such as N16R8. The ROM chip probe does not identify a complete board/module variant, so the user reviews that choice.

Environment switching uses a full erase to avoid carrying an unrelated filesystem or saved project into the new environment. This is shown in review and enforced by the staged manifest. Backup first is on by default, but can be turned off. Existing backups are separate project files and are not removed by erasing the MCU. Custom packages can also declare `requiresErase: true`.

The custom file picker accepts a merged `.bin` with an ESP32-S3 bootloader at offset zero, up to 32 MB. It copies the file into `firmware/imports/` using a content-based name; it does not execute it on the computer. Application-only binaries, ELF files and UF2 files are not accepted by this flow. Source compilation is still a separate task.

## JB stock projects

After installing JB stock, return to Board controls, select its application USB port and click **Connect board**. Its response reveals the project controls without a firmware-type dropdown. No project starts as a side effect of opening the app or connecting. Connection reports the current project and running state; an already-running autonomous project may have been started previously or on power-up.

1. Add each physical GPIO once and select input, analog input, digital output or PWM output.
2. For a button, select the appropriate pull resistor. For outputs, specify an initial value.
3. Optionally add rules: when an input equals, exceeds or falls below a threshold, set an output to its Then value; otherwise use Else.
4. Review the wiring and output acknowledgement, then **Save project to board**. Saving persists the configuration and stops/releases the previous project.
5. Click **Start project** explicitly. Rules run on the MCU every 20 ms even when the app disconnects. **Stop project** releases configured pins to input mode; this is not an electrical guarantee that every connected load turns off.
6. Optionally select start on power-up and save that setting. It affects the next board boot; saving does not automatically start outputs now.

The first release allows up to 12 configured pins, 12 rules, 8 PWM channels and one rule per output. Digital values are 0/1, PWM is 0–255 at 1 kHz, and analog values are raw 12-bit readings (0–4095), not calibrated voltage or temperature. Allowed GPIOs are 4–18, 21, 38–42 and 47; analog inputs are restricted to ADC1 GPIO4–10. Native USB, console, boot/strapping and memory pins are excluded. These software restrictions do not replace checking the actual module and attached circuit.

I2C scanning is explicit and requires a stopped project and distinct supported SDA/SCL pins. It reports addresses only; it does not identify sensors or run their drivers. Live polling is opt-in, occurs locally every 1.5 seconds while the panel is visible, and stops on an error. Observations display their last response time. No AI requests are made by polling.

### Example: physical button controls an LED

With appropriate physical wiring, a resistor-limited LED on GPIO5 and a button between GPIO4 and GND can use:

```json
{
  "version": 1,
  "autostart": false,
  "pins": [
    { "pin": 4, "mode": "input", "pull": "up" },
    { "pin": 5, "mode": "output", "value": 0 }
  ],
  "rules": [
    { "input": 4, "output": 5, "operator": "eq", "threshold": 0, "on": 1, "off": 0 }
  ]
}
```

This is a configuration interpreted by JB stock, not generated C++ or a simulation. It must be explicitly saved and started. More complex projects can switch to MicroPython or custom firmware instead of expanding the stock rule language without bounds.

## AI and transport

The path is physical MCU ↔ USB serial ↔ local server ↔ app / MCP tools. The ESP32 does not need to run MCP. The model-visible `device_runtime` tool supports the same runtime commands as the UI. Flashing remains in the app-only, reviewed installer. Restart an already-running MCP process to load the new tool.

`device_history` separately exposes read-only project operation summaries, requested diagnostic log tails and backup inventory. Summaries exclude logs by default; the model fetches details only when needed. New flash attempts retain package/version and segment hashes; old records are not backfilled with guesses. **Device settings → Saved backups & history** shows accumulated sizes and an explicit permanent-removal review. This adds traceability and storage control without streaming every runtime observation into the conversation. See [history and backup management](firmware-flashing-and-backups.md#ai-readable-history) for limits and confirmation behavior.

JB commands use newline-delimited JSON with `protocol: "jb/1"`, an echoed request `id`, and a command. The server handshakes before sending any project command and checks firmware/version. The supported commands are `hello`, `status`, `configure`, `start`, `stop`, `write` and `i2c-scan`. Configure has the project above; write has a configured output pin and value. Rule-owned outputs cannot be manually overridden. The UI and agents share per-port locks with flashing operations.

MicroPython code is transmitted to the selected MCU, never executed by the host Python process. Interactive requests are bounded to 8 seconds and bounded output; timeout attempts to interrupt the script. Scripts can deliberately control hardware or write files, so the UI requires an explicit execution acknowledgement. Long-running deployment is not provided by this short-script control yet. Plain serial mode passively receives up to 8 KB for two seconds.

## Development and validation

JB source is `firmware/jb-stock/src/main.cpp`, built with pinned PlatformIO Espressif32 6.12.0, Arduino ESP32 2.0.17 and ArduinoJson 7.4.2. The source and build configuration are distributed alongside the bundled image. Developers can create a private Python environment at `~/.jumperbench-tools/firmware-build`, install PlatformIO 6.1.18 there, set up the existing esptool environment, and run `npm run firmware:build`. `JUMPERBENCH_BUILD_PYTHON`, `JUMPERBENCH_ESPTOOL_PYTHON` and `PLATFORMIO_CORE_DIR` can override development paths. Installing the packaged firmware does not invoke this build process.

Automated validation covers compilation/image generation, release hashes and headers, package staging, erase policy, imports, review gating, simulated serial protocol handling, project validation and UI controls. Physical ESP32-S3 acceptance verified passive serial observation without reflashing, full backup/restore, manual download-mode recovery, JB stock installation, identity detection and read-only status polling. The status run used an unconfigured, stopped project; no GPIO outputs were started. See [flashing validation](firmware-flashing-and-backups.md#validation).

JB stock GPIO/PWM/analog/rule behavior with an attached circuit and the MicroPython REPL adapter still require physical acceptance runs. No claim of those hardware tests is made from compiler or simulated-device results. The canvas still shows its existing simulation; these hardware observations are confined to the device panel and tool responses and must not be presented as live canvas voltages.

Next extensions: explicit mapping from physical board to canvas board; timestamped hardware overlays; calibrated sensor drivers and declared component capabilities; saved project files/diffs in the linked workspace; servo support with appropriate PWM timing; post-install runtime identity checks. Broader firmware catalogs and more boards follow verified support, not chip-name matching alone.

Official references: [MicroPython ESP32-S3 downloads](https://micropython.org/download/ESP32_GENERIC_S3/), [MicroPython remote execution](https://docs.micropython.org/en/latest/reference/mpremote.html), [PlatformIO Espressif32](https://docs.platformio.org/en/latest/platforms/espressif32.html).
