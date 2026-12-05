# Device firmware and project backups

Open **Connect board → Device settings…**, or **File → Board… → Device settings…**. Board controls are the default screen; installation is a secondary task. The local server performs device operations; neither the model nor an AI subscription is needed for the buttons, progress or logs. The source editor and Export Pin Map action remain separate.

## Supported first release

- ESP32-S3, with detected flash capacity up to 32 MB.
- Ordinary unprotected boards. Secure boot, secure download mode and flash encryption are rejected; no security overrides or eFuse writes are exposed.
- A project folder explicitly linked through `workspacePath`.
- Python 3.10 or newer on the local machine. **Set up flashing tools** installs esptool 5.7.0 into a private environment under `~/.jumperbench-tools/esptool-5.7.0`. The one-time installation requires internet access. Building firmware is not part of this feature and no C++ compiler is needed to install prebuilt binaries.
- Local browser and MCP app transports. Older running servers must restart to expose the new app-only `device_firmware` tool. Offline exported HTML does not access hardware.

The installer bundles JB stock 0.1.0 and official MicroPython 1.29.0 standard/Octal-SPIRAM images, offers a custom `.bin` file picker, and keeps backup restoration separate. See [firmware environments and configurable projects](firmware-environments-and-projects.md) for the operating controls, supported pins and validation limits. Generic user-project compilation and mapping hardware readings onto the canvas remain separate work.

## Back up the current board

1. Connect a USB data cable and select its serial port.
2. In Device settings, click **Identify for firmware operations**. This normally resets the device and reads its identity; it does not flash it. The detected chip, MAC address and flash size are shown. If bootloader entry fails, hold BOOT, tap RESET/EN, then release BOOT. Click Refresh and select the new download-mode port; its COM number may differ. Enable **Already in download mode** in Connection recovery before identifying again. This skips another reset and leaves the board in download mode after identification or a standalone backup so the next operation can connect. Tap RESET/EN to return to the application when finished. Port drivers or cable replacement may be needed on some boards.
3. Click **Back up current firmware…**, review the board and project destination, confirm the checkbox and click **Create backup**.

A successful backup creates a unique timestamped directory:

```text
your-project/
  firmware/
    backups/
      <timestamp>-<operation-id>/
        flash.bin
        manifest.json
    runs/
      <operation-id>.json
```

The worker reads the complete detected flash, checks its length and compares its MD5 with the device's flash checksum before saving it. The manifest records the SHA-256, byte count, original board MAC, chip, timestamp and image offset. The operation record stores the result, backup path and bounded log. New flash attempts also record the exact artifact: package name, declared version when supplied, project-relative package and binary paths, package fingerprint, segment offsets, byte counts and SHA-256 values. This metadata is saved before the worker starts and retained even when the attempt fails; only successful write verification means that attempt completed. Completion is reported only after saving the operation record and releasing the port/storage locks.

The backup includes firmware and flash-resident settings, files and data; it may therefore contain credentials. Keep it private and consider excluding `firmware/backups/` from version control. eFuses and external storage are not included. A backup is not a promise that every factory configuration can be restored. A failed read or failed metadata write does not produce a successful backup result. An incomplete directory may remain for inspection.

## Saved backup storage and removal

In **Device settings…**, the collapsed **Saved backups & history** section shows the backup count and total size. Expand it to see each board, MAC, date, size and metadata state. Listing uses file sizes and small manifests; it does not load or rehash full flash images. Ready means the manifest and binary sizes are consistent, not that the inventory scan performed a new device/hash verification. Restore still validates the binary checksum before writing.

**Remove backup…** opens a separate review identifying the exact restore point. The permanent deletion button stays disabled until the acknowledgement is checked. Cancel removes no files. Removal frees the managed binary and manifest; there is no trash or automatic deletion. It does not alter the connected board or delete operation records. The last backup is not automatically protected, so review the restore point carefully.

The server binds a removal review to its project, diagram and file metadata for five minutes, then rechecks it under the same project storage lock used by backup/flash operations. Changed files, expired reviews and concurrent firmware operations are rejected. Repeating a completed deletion token returns its original result rather than deleting a replacement folder. Removal unlinks only the validated `flash.bin` and `manifest.json`, then removes the empty directory; it never recursively deletes an arbitrary path. Folders with unexpected files, nested directories or links require manual management. Inaccessible/nested/linked content is marked as excluded from known size totals.

## AI-readable history

The model-visible **`device_history`** MCP tool is read-only and uses the explicitly linked project. It never opens a serial port or returns backup binary contents. Restart an already-running MCP server to expose the added tool.

- `action: "list"` returns five recent operation summaries by default, without logs. `limit` is 1–20; use `nextOffset` for pagination. Records are ordered by their last file update. Invalid record files are skipped and counted. Above 10,000 record files, archive older records manually before browsing.
- `action: "get"` requires a `jobId` and returns the recorded artifact/segment identity. Logs remain excluded unless `includeLogs: true`; the default tail is 2,000 characters, adjustable through `tailCharacters` up to the stored 12,000-character cap. The response indicates truncation.
- `action: "backups"` returns paginated backup metadata and project storage totals, not full images. Removal is available only through the app flow, not this read-only tool.

Old runs without artifact metadata remain unmodified and show identity as not recorded. Custom binaries without a declared version show version as not provided. A persisted running record without a live job in the serving process is reported as completion unknown; it is not proof that flashing succeeded or failed. The tool does not retain continuous runtime telemetry or console history.

## Install prebuilt firmware

1. Choose JB stock or the appropriate MicroPython variant; their binaries are bundled. For custom firmware, use **Choose firmware file…** to import a **merged ESP32-S3 `.bin` with its bootloader at offset zero**, or put a supported package in the project's `firmware/` directory. Standalone application images, ELF files and arbitrary offsets are not accepted by this flow.
2. Identify the board, Refresh the list and choose the firmware. The user must confirm it was built for the intended board variant; chip compatibility alone does not verify its PSRAM, pin configuration or peripherals.
3. Keep **Back up current firmware before flashing** enabled, or deliberately deselect it. **Erase all flash data** is a separate, off-by-default option. Normal writes still replace the sectors covered by the firmware images.
4. Click **Review installation…**. Check the port, board identity, capacity, package, backup destination and erase choice. Confirm and click **Flash firmware**.

If selected, the complete verified backup is saved before any erase/write. A backup failure stops the installation. Firmware files are hashed again after review and inside the worker. The board's MAC and flash capacity are checked again on the actual connection. Flash writes are followed by explicit verification, then a reset. Success means the bytes were verified; it does not prove the application boots or functions correctly.

## Restore a backup

Choose **Restore a saved backup**, select its manifest entry, review the operation and click **Restore firmware**. Backup manifests restrict restoration to the original MAC and flash size. Backing up the currently installed firmware first remains enabled by default. Raw `.bin` files under `firmware/backups/` cannot bypass the restore-manifest identity check.

## Package format

A JSON manifest and its binaries live together inside the project firmware directory. All paths must remain inside the project, without symlinks/junctions or `..` components. Segment offsets must be 4 KB aligned, must not overlap erase sectors and must fit the declared flash size. A simple install includes a boot image at zero. Each segment declares its exact byte count and SHA-256. The manifest uses:

```json
{
  "format": "jumperbench-firmware-v1",
  "name": "My firmware",
  "version": "1.0.0",
  "chip": "esp32s3",
  "board": "Exact intended board variant",
  "flashBytes": 16777216,
  "segments": [
    {
      "file": "merged.bin",
      "offset": 0,
      "size": 1048576,
      "sha256": "REPLACE_WITH_THE_ACTUAL_64_CHARACTER_SHA256"
    }
  ]
}
```

The example size and checksum must be replaced with the actual binary values. Choosing a merged `.bin` directly avoids manually creating this manifest; JumperBench computes its size and checksum during review. No package scripts, shell commands, force flags, arbitrary Python or eFuse operations are executed.

## Recovery and concurrency

- Opening the panel only checks setup, lists ports and lists project packages. It does not auto-connect, reset, back up, erase or flash a device.
- Starting an operation requires an expiring review token. Repeating the same start request returns its original job while that token is retained; reconnect does not auto-start a new flash.
- A per-port lock coordinates operations across local viewer and MCP processes. Other serial applications may still hold the port; close their serial monitors before connecting.
- Closing the panel does not cancel a local operation. Its ID is retained so reopening can resume progress polling. Keep the cable connected.
- After a server restart, unfinished persisted operations are shown as completion unknown, not silently retried. Inspect the board and logs before starting a new installation.
- Operation logs are capped at 12,000 characters each. Backup binaries are retained until the user removes them; there is no automatic deletion policy.
- Initial ROM sync uses 115200 baud. Connection recovery also offers 115200 for subsequent transfers instead of 460800. A conservative transfer speed can help errors during a transfer; it does not replace entering download mode. The reset choice and transfer speed are bound into review and reused by the worker.

## Validation

Automated tests cover package validation, path confinement, device identity, port locks, review gating, idempotent starts, durable results, backup failures, worker ordering and UI consent. Worker integration tests use a simulated device and confirm that a failed backup hash prevents erase/write. They also reject an invalid flash byte count before reading or writing.

Physical acceptance on two ESP32-S3 revision v0.2 boards with 16 MB flash verified full backup and restoration of the original image, saved-file size/SHA-256 checks, device digest verification, manual download-mode recovery, and JB stock installation. JB identity detection and read-only status polling passed after reset. Manual BOOT/RESET recovery was verified when automatic sync failed before any erase/write.

These results do not establish support for every board variant, attached GPIO circuits, MicroPython execution or every MCP host. See [runtime acceptance limits](firmware-environments-and-projects.md#development-and-validation).

References: [Espressif esptool scripting API](https://docs.espressif.com/projects/esptool/en/latest/esp32s3/esptool/scripting.html), [flash read/write and verification](https://docs.espressif.com/projects/esptool/en/latest/esp32s3/esptool/basic-commands.html), [esptool installation](https://docs.espressif.com/projects/esptool/en/latest/esp32s3/installation.html).
