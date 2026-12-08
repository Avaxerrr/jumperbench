import { z } from "zod";

export const supportedPins = [...Array.from({ length: 15 }, (_, n) => n + 4), 21, 38, 39, 40, 41, 42, 47];
const pin = z.number().int().refine(n => supportedPins.includes(n), "Reserved or unsupported GPIO");
const projectPin = z.discriminatedUnion("mode", [
  z.object({ pin, mode: z.literal("input"), pull: z.enum(["none", "up", "down"]).default("none") }).strict(),
  z.object({ pin: pin.refine(n => n <= 10), mode: z.literal("analog") }).strict(),
  z.object({ pin, mode: z.literal("output"), value: z.number().int().min(0).max(1) }).strict(),
  z.object({ pin, mode: z.literal("pwm"), value: z.number().int().min(0).max(255) }).strict(),
]);
export const stockProjectSchema = z.object({ version: z.literal(1), autostart: z.boolean(),
  pins: z.array(projectPin).max(12),
  rules: z.array(z.object({ input: pin, output: pin, operator: z.enum(["eq", "gt", "lt"]), threshold: z.number().int().min(0).max(4095),
    on: z.number().int().min(0).max(255), off: z.number().int().min(0).max(255) }).strict()).max(12),
}).strict().superRefine((project, ctx) => {
  const pins = new Map(project.pins.map(p => [p.pin, p]));
  if (pins.size !== project.pins.length) ctx.addIssue({ code: "custom", message: "Each GPIO can have only one role" });
  if (project.pins.filter(p => p.mode === "pwm").length > 8) ctx.addIssue({ code: "custom", message: "ESP32-S3 supports at most 8 PWM channels" });
  const outputs = new Set<number>();
  for (const rule of project.rules) {
    const input = pins.get(rule.input), output = pins.get(rule.output);
    if (!input || !["input", "analog"].includes(input.mode) || !output || !["output", "pwm"].includes(output.mode) || outputs.has(rule.output))
      ctx.addIssue({ code: "custom", message: "Rules need configured inputs and unique outputs" });
    if (rule.threshold > (input?.mode === "analog" ? 4095 : 1) || rule.on > (output?.mode === "pwm" ? 255 : 1) || rule.off > (output?.mode === "pwm" ? 255 : 1))
      ctx.addIssue({ code: "custom", message: "Rule values exceed their pin range" });
    outputs.add(rule.output);
  }
});
export const stockCommandSchema = z.discriminatedUnion("command", [
  z.object({ command: z.enum(["hello", "status", "start", "stop"]) }).strict(),
  z.object({ command: z.literal("configure"), project: stockProjectSchema }).strict(),
  z.object({ command: z.literal("write"), pin, value: z.number().int().min(0).max(255) }).strict(),
  z.object({ command: z.literal("i2c-scan"), sda: pin, scl: pin }).strict().refine(c => c.sda !== c.scl, "I2C pins must differ"),
]);

// Uses the existing private pyserial runtime. Never invokes a shell or executes
// MicroPython code on the computer; that source is sent only to the selected MCU.
export const DEVICE_RUNTIME_WORKER = String.raw`
import sys, json, time, uuid
request = json.load(sys.stdin)
def event(value):
    print("JB_EVENT " + json.dumps(dict(kind="runtime", runtime=value)), flush=True)
import serial
port = serial.Serial(port=None, baudrate=115200, timeout=0.1, write_timeout=1)
port.dtr = False; port.rts = False; port.port = request["port"]
try:
    port.open()
    kind = request["runtimeKind"]
    if kind == "auto":
        # Observe before a non-driving JB identity greeting. Never send Ctrl-C or
        # enter a Python REPL automatically: an existing project may be running.
        data = bytearray()
        deadline = time.monotonic() + 0.5
        while time.monotonic() < deadline and len(data) < 8192:
            data.extend(port.read(min(port.in_waiting or 1, 8192-len(data))))
        identity = uuid.uuid4().hex
        port.write((json.dumps(dict(protocol="jb/1", id=identity, command="hello"))+"\n").encode()); port.flush()
        deadline = time.monotonic()+1.5
        line = bytearray()
        found = None
        while time.monotonic() < deadline and len(data) < 16384:
            byte = port.read(1); data.extend(byte)
            if byte == b"\n":
                try:
                    reply = json.loads(line)
                    if isinstance(reply, dict) and reply.get("protocol") == "jb/1" and reply.get("id") == identity and reply.get("ok") and reply.get("firmware") == "jb-stock" and reply.get("version") == "0.1.0":
                        found = reply; break
                except (ValueError, UnicodeError): pass
                line = bytearray()
            elif byte: line.extend(byte)
        if found: event(dict(found, observedAt=time.time()))
        else:
            text = data.decode("utf-8", "replace")
            python_hint = "MicroPython v" in text or "raw REPL; CTRL-B" in text or ">>> " in text
            event(dict(firmware="unknown", output=text[:8192], pythonHint=python_hint, observedAt=time.time()))
    if kind == "serial":
        end = time.monotonic() + 2
        data = bytearray()
        while time.monotonic() < end and len(data) < 8192:
            data.extend(port.read(min(port.in_waiting or 1, 8192-len(data))))
        event(dict(firmware="unknown", output=data.decode("utf-8", "replace"), observedAt=time.time()))
    elif kind == "jb-stock":
        def exchange(command):
            identity = uuid.uuid4().hex
            message = dict(command, protocol="jb/1", id=identity)
            port.write((json.dumps(message)+"\n").encode()); port.flush()
            deadline = time.monotonic() + 4
            line = bytearray(); total = 0
            while time.monotonic() < deadline and total < 32768:
                byte = port.read(1)
                total += len(byte)
                if byte == b"\n":
                    try:
                        reply = json.loads(line)
                        if not isinstance(reply, dict):
                            line = bytearray(); continue
                        if reply.get("protocol") == "jb/1" and reply.get("id") == identity:
                            if not reply.get("ok"): raise RuntimeError(reply.get("error", "Device rejected command"))
                            return reply
                    except (ValueError, UnicodeError): pass
                    line = bytearray()
                elif byte and len(line) < 16384: line.extend(byte)
            raise RuntimeError("No JB stock response. Choose the installed firmware type and check the port. Nothing was flashed.")
        port.reset_input_buffer()
        hello = exchange(dict(command="hello"))
        if hello.get("firmware") != "jb-stock" or hello.get("version") != "0.1.0":
            raise RuntimeError("Unsupported JB stock version. No project command was sent.")
        command = request.get("command", dict(command="hello"))
        reply = hello if command["command"] == "hello" else exchange(command)
        event(dict(reply, firmware="jb-stock", version=hello["version"], observedAt=time.time()))
    elif kind == "micropython":
        def until(suffix, deadline, limit=24576):
            data = bytearray()
            while time.monotonic() < deadline and len(data) < limit:
                data.extend(port.read(1))
                if data.endswith(suffix): return bytes(data)
            raise RuntimeError("MicroPython did not respond or the script exceeded 8 seconds / output limit. Check firmware and port.")
        # Explicit MicroPython action: interrupt current Python code, enter raw REPL.
        port.write(b"\r\x03\x03\x01"); port.flush()
        until(b"raw REPL; CTRL-B to exit\r\n>", time.monotonic()+3)
        code = request.get("command", {}).get("code")
        if code is None:
            code = "import sys,os,json\nprint(json.dumps({'firmware':'micropython','version':sys.version,'platform':sys.platform,'machine':os.uname().machine}))"
        for offset in range(0, len(code.encode()), 128):
            port.write(code.encode()[offset:offset+128]); time.sleep(0.005)
        port.write(b"\x04"); port.flush()
        deadline = time.monotonic()+8
        until(b"OK", deadline, 1024)
        output = until(b"\x04", deadline)[:-1].decode("utf-8", "replace")
        errors = until(b"\x04", deadline)[:-1].decode("utf-8", "replace")
        until(b">", deadline, 1024)
        port.write(b"\x02"); port.flush()
        if errors: raise RuntimeError(errors[:4096])
        if request.get("command", {}).get("code") is None:
            result = json.loads(output.strip())
            if result.get("firmware") != "micropython": raise RuntimeError("Not a MicroPython runtime")
            event(dict(result, observedAt=time.time()))
        else: event(dict(firmware="micropython", output=output, observedAt=time.time()))
except Exception as error:
    print("JB_EVENT " + json.dumps(dict(kind="error", message=str(error))), flush=True)
    if request.get("runtimeKind") == "micropython" and port.is_open:
        try: port.write(b"\x03\x02")
        except Exception: pass
    sys.exit(1)
finally:
    port.close()
`;

/** Physical runtime implementation, independent of the drawable part catalog. */
export const esp32s3RuntimeAdapter = { id: "esp32s3", worker: DEVICE_RUNTIME_WORKER, supportedPins, commandSchema: stockCommandSchema, projectSchema: stockProjectSchema } as const;
