# Open JumperBench without an AI assistant

After [installing v0.5.0 or later](software-updates.md#choose-an-installation) with npm, run

```sh
jumperbench open
```

The short command `jb` opens the same workbench. It accepts the same
options, including `jb --no-browser` and `jb --data-dir <folder>`.
You can also use explicit commands such as `jb open`, `jb shortcut` and
`jb --help`. If you updated from v0.4.0 inside the app, use
`jumperbench open` until you install the newer package with npm.

Your default browser opens the local workbench. The first launch in an empty
folder creates **Bench 1**. Add a part to start wiring. On later launches,
JumperBench loads the last opened circuit. Use **Saved circuits** to open
another. No AI account or circuit file is required.

Keep the server terminal open while working. Launching again reuses a matching
local server for the same directory, build and tool settings. It opens another
browser tab. Closing a tab leaves the server available. To stop it, wait for
edits to sync and press **Ctrl+C** in its original terminal. After staging a
[software update](software-updates.md#check-and-install), stop the old server
and run the same launch command again.

If the browser doesn't open, visit the local URL printed in the terminal.
Use `jumperbench open --no-browser` to print the URL without starting a
browser. By default the server listens on the loopback interface and tries a
consistent port for each data folder. Use `--port 4173` to choose a specific
port or `--port 0` to request a fresh port. Browser-local settings like
favorites and theme belong to the browser profile and address, including
the port. Keep separate addresses for separate projects.

## Share circuits with an MCP host

Use the same absolute data folder in your MCP configuration and manual launch.
For example, if your MCP arguments include `--data-dir` pointing to
`.jumperbench-data` under your home folder, run

```sh
jumperbench open --data-dir "$HOME/.jumperbench-data"
```

The CLI checks the following locations in order.

1. The directory passed to `--data-dir`.
2. The `JUMPERBENCH_DATA_DIR` environment variable.
3. The older `jumperbench-data` folder in the OS temporary directory if
   it already contains `state.json`.
4. The persistent `.jumperbench-data` folder in your home directory.

Check the directory printed at startup if a circuit appears to be missing.
The launcher does not read your AI host's private configuration. If you use
a temporary folder, back it up and move a copy to persistent storage while
the servers are stopped. Point both launch methods at the copy.

The browser and MCP server can run independently against the same stored
circuits, library and CAD assemblies. Wait for edits to sync before editing
the same circuit from another window. Review any conflicts in the viewer.

For optional [solid modeling](agent-cad.md#local-setup), use
`--cad-python <path>` or `JUMPERBENCH_CAD_PYTHON`. The CLI also looks for
Python environments in `~/.jumperbench/cadenv` and the older
`~/.jumperbench/cadenv-040` before using system Python. Use
`--slicer <path>` or `JUMPERBENCH_SLICER` for a [native slicer](cad-manufacturing.md).

## Windows desktop shortcut

Run this command once in PowerShell to create **JumperBench.lnk** on your
desktop. Include the same data folder and optional tool paths you use with
`open`.

```powershell
jumperbench shortcut --data-dir "$HOME/.jumperbench-data"
```

Double-click the shortcut to start the server and open the browser. It points
to the launcher, so a managed update can take effect on the next start.
To choose another destination, append `--output "$HOME/JumperBench.lnk"`.
The command preserves existing shortcuts. To change the target, remove the
old shortcut yourself or choose another filename.

## From a source checkout

After the [local build](../README.md#run-locally), use
`node packages/server/dist/jb.js` or `node packages/server/dist/launcher.js open`.
You can also replace `open` with
`shortcut` on Windows. A shortcut created this way depends on the checkout
remaining at its original path.
