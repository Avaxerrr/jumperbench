import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";
import { DEVICE_RUNTIME_WORKER, stockProjectSchema, stockCommandSchema } from "../deviceRuntime.js";

const project = { version: 1, autostart: false, pins: [{ pin: 4, mode: "input", pull: "up" }, { pin: 5, mode: "output", value: 0 }],
  rules: [{ input: 4, output: 5, operator: "eq", threshold: 0, on: 1, off: 0 }] };
it("accepts a persistent button-to-output project and rejects reserved pins, conflicting rules and invalid ranges", () => {
  expect(stockProjectSchema.parse(project)).toEqual(project);
  for (const pin of [0, 3, 19, 20, 26, 35, 43, 45, 46, 48]) expect(stockProjectSchema.safeParse({ ...project, pins: [{ pin, mode: "output", value: 0 }] }).success).toBe(false);
  expect(stockProjectSchema.safeParse({ ...project, pins: [...project.pins, project.pins[0]] }).success).toBe(false);
  expect(stockProjectSchema.safeParse({ ...project, rules: [...project.rules, project.rules[0]] }).success).toBe(false);
  expect(stockProjectSchema.safeParse({ ...project, rules: [{ ...project.rules[0], on: 255 }] }).success).toBe(false);
  expect(stockProjectSchema.safeParse({ ...project, pins: [{ pin: 38, mode: "analog" }] }).success).toBe(false);
  expect(stockProjectSchema.safeParse({ version: 1, autostart: false, pins: Array.from({ length: 9 }, (_, n) => ({ pin: n + 4, mode: "pwm", value: 0 })), rules: [] }).success).toBe(false);
  expect(stockCommandSchema.safeParse({ command: "i2c-scan", sda: 4, scl: 4 }).success).toBe(false);
  expect(stockCommandSchema.safeParse({ command: "exec", code: "host code" }).success).toBe(false);
});
const python = process.env.JUMPERBENCH_PYTHON ?? (process.platform === "win32" ? "python" : "python3");
const available = spawnSync(python, ["--version"], { windowsHide: true }).status === 0;
const harness = String.raw`
import sys, types, json, os
commands=[]
class Serial:
    def __init__(self, **args): self.data=bytearray(); self.code=bytearray(); self.is_open=False; self.raw=False; self.dtr=False; self.rts=False
    def open(self):
        self.is_open=True
        if os.environ.get('JB_PYTHON_HINT'): self.data.extend(b'MicroPython v1.29.0\r\n>>> ')
    def close(self): self.is_open=False
    def flush(self): pass
    def reset_input_buffer(self): self.data=bytearray()
    @property
    def in_waiting(self): return len(self.data)
    def read(self, size):
        data=bytes(self.data[:size]); del self.data[:size]; return data
    def write(self, data):
        if data == b'\r\x03\x03\x01':
            self.raw=True; self.data.extend(b'raw REPL; CTRL-B to exit\r\n>')
        elif self.raw:
            if data == b'\x04':
                commands.append('python-on-device')
                self.data.extend(b'OKhello from MCU\n\x04\x04>')
            elif data not in [b'\x02',b'\x03\x02']: self.code.extend(data)
        else:
            message=json.loads(data); commands.append(message['command'])
            reply=dict(protocol='jb/1',id=message['id'],ok=True,firmware='other' if os.environ.get('JB_WRONG_RUNTIME') else 'jb-stock',version='0.1.0',running=False)
            if os.environ.get('JB_REJECT') and message['command']=='start': reply.update(ok=False,error='Device rejected project')
            self.data.extend((json.dumps(reply)+'\n').encode())
serial=types.ModuleType('serial'); serial.Serial=Serial; sys.modules['serial']=serial
try: exec(WORKER)
except SystemExit: pass
finally: print('COMMANDS '+json.dumps(commands))
`;
it.skipIf(!available)("handshakes before commands, stops on wrong firmware/device errors, and sends Python only to the serial device", () => {
  const run = (request: unknown, env: Record<string, string> = {}) => spawnSync(python, ["-c", `WORKER = ${JSON.stringify(DEVICE_RUNTIME_WORKER)}\n${harness}`],
    { input: JSON.stringify(request), encoding: "utf8", windowsHide: true, env: { ...process.env, ...env }, timeout: 5000 }).stdout;
  const start = { port: "COM9", runtimeKind: "jb-stock", command: { command: "start" } };
    expect(run(start)).toContain('COMMANDS ["hello", "start"]');
  const wrong = run(start, { JB_WRONG_RUNTIME: "1" });
  expect(wrong).toContain("Unsupported JB stock version"); expect(wrong).toContain('COMMANDS ["hello"]');
  expect(run(start, { JB_REJECT: "1" })).toContain("Device rejected project");
  const pythonResult = run({ port: "COM9", runtimeKind: "micropython", command: { code: "print('hello from MCU')" } });
  expect(pythonResult).toContain("hello from MCU"); expect(pythonResult).toContain('COMMANDS ["python-on-device"]');
  const discovered = run({ port: "COM9", runtimeKind: "auto" });
  expect(discovered).toContain('"firmware": "jb-stock"'); expect(discovered).toContain('COMMANDS ["hello"]');
  const unknown = run({ port: "COM9", runtimeKind: "auto" }, { JB_WRONG_RUNTIME: "1", JB_PYTHON_HINT: "1" });
  expect(unknown).toContain('"firmware": "unknown"'); expect(unknown).toContain('"pythonHint": true');
  expect(unknown).toContain('COMMANDS ["hello"]'); // Never interrupt or execute Python during ordinary connection.
});
