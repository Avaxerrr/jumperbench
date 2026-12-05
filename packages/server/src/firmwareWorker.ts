// Fixed worker code; project packages are data, never executable commands.
export const FIRMWARE_WORKER = String.raw`
import sys, json, os, hashlib, traceback
request = json.load(sys.stdin)
connected = False
writes_started = False
def event(kind, **values):
    sys.__stdout__.write("JB_EVENT " + json.dumps(dict(kind=kind, **values)) + "\n")
    sys.__stdout__.flush()
try:
    import esptool
    from serial.tools import list_ports
    if esptool.__version__ != "5.7.0":
        raise RuntimeError("Install the supported flashing tools first.")
    if request["action"] == "ports":
        event("ports", ports=[dict(path=p.device, description=p.description, serial=p.serial_number) for p in list_ports.comports()])
        sys.exit(0)
    from esptool.cmds import connect_esp, attach_flash, run_stub, detect_flash_size, reset_chip, write_flash, verify_flash
    sys.stdout = sys.stderr
    event("phase", phase="Connecting to the selected board")
    before = "no-reset" if request.get("bootMode") == "manual" else "default-reset"
    with connect_esp(port=request["port"], chip="esp32s3", before=before, initial_baud=115200, connect_attempts=3) as original:
        connected = True
        esp = original
        if esp.secure_download_mode or esp.get_secure_boot_enabled() or esp.get_flash_encryption_enabled():
            raise RuntimeError("Protected boards are not supported. Secure boot or flash encryption is enabled; nothing was erased or written.")
        mac = ":".join("%02x" % v for v in esp.read_mac())
        if request.get("expectedMac") and mac != request["expectedMac"]:
            raise RuntimeError("The connected board changed. Identify and review it again.")
        esp = run_stub(esp)
        attach_flash(esp)
        esp.change_baud(request.get("baud", 460800))
        size_name = detect_flash_size(esp)
        # parse_flash_size_arg returns image-header bits, not a byte count.
        size = esptool.flash_size_bytes(size_name) if size_name else 0
        if size < 1024 * 1024 or size > 32 * 1024 * 1024:
            raise RuntimeError("Could not determine a supported flash size (up to 32 MB).")
        device = dict(chip="esp32s3", mac=mac, flashBytes=size, description=esp.get_chip_description())
        event("device", device=device)
        if request["action"] != "probe":
            if size != request["flashBytes"]:
                raise RuntimeError("Flash size changed. Identify and review the board again.")
            # Validate every image before a backup, erase or write.
            images = []
            for part in request.get("segments", []):
                with open(part["filename"], "rb") as f:
                    data = f.read()
                if hashlib.sha256(data).hexdigest() != part["sha256"] or len(data) != part["size"]:
                    raise RuntimeError("Firmware files changed after review. Review the package again.")
                if part["offset"] + len(data) > size:
                    raise RuntimeError("Firmware does not fit this board's flash.")
                images.append((part["offset"], data))
            if request.get("backupDirectory"):
                event("phase", phase="Reading the complete flash for backup")
                last = [-1]
                def progress(done, total, offset):
                    percent = int(done * 100 / total)
                    if percent != last[0]:
                        last[0] = percent
                        event("progress", percent=percent)
                data = esp.read_flash(0, size, progress)
                if len(data) != size or esp.flash_md5sum(0, size).lower() != hashlib.md5(data).hexdigest():
                    raise RuntimeError("Backup verification failed. Flashing was not started.")
                filename = os.path.join(request["backupDirectory"], "flash.bin")
                with open(filename, "xb") as f:
                    f.write(data); f.flush(); os.fsync(f.fileno())
                checksum = hashlib.sha256(data).hexdigest()
                metadata = dict(format="jumperbench-firmware-v1", name="Full flash backup", chip="esp32s3", board=device["description"],
                    flashBytes=size, sourceMac=mac, createdAt=request["createdAt"],
                    note="Full flash contents, including application and stored data. eFuses are not included. Restore to the same board.",
                    segments=[dict(file="flash.bin", offset=0, size=size, sha256=checksum)])
                with open(os.path.join(request["backupDirectory"], "manifest.json"), "x", encoding="utf-8") as f:
                    json.dump(metadata, f, indent=2); f.flush(); os.fsync(f.fileno())
                event("backup", path=request["backupRelative"], sha256=checksum, size=size)
            if request["action"] == "flash":
                if not images:
                    raise RuntimeError("No firmware images were supplied.")
                if request.get("eraseAll"):
                    from esptool.cmds import erase_flash
                    event("phase", phase="Erasing all flash contents")
                    writes_started = True
                    erase_flash(esp)
                event("phase", phase="Writing firmware")
                writes_started = True
                write_flash(esp, images, flash_size="keep", flash_mode="keep", flash_freq="keep")
                event("phase", phase="Verifying the written firmware")
                verify_flash(esp, images, flash_size="keep", flash_mode="keep", flash_freq="keep")
        if request.get("bootMode") == "manual" and request["action"] != "flash":
            event("phase", phase="Board left in download mode for the next operation")
        else:
            event("phase", phase="Restarting the board")
            reset_chip(esp, "hard-reset")
    event("complete")
except Exception as error:
    message = str(error)
    if not connected:
        message = ("Could not enter the ESP32-S3 bootloader on " + request.get("port", "the selected port") +
            ". Nothing was erased or written. Hold BOOT, press and release RESET/EN, then release BOOT. "
            "Refresh ports, select the bootloader port (its COM number may change), enable Already in download mode in Connection recovery, and identify again. "
            "Close other serial monitors. Original error: " + message)
    event("error", message=message, writesStarted=writes_started)
    traceback.print_exc(file=sys.stderr)
    sys.exit(1)
`;
