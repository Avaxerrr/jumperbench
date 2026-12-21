# Install and update JumperBench

The installed launcher selects a local server version each time your MCP host
starts it. The current session stays on its original version. You can refresh
the viewer from that server separately.

## Choose an installation

Use Node.js 22 LTS and npm 10 or later for the packaged workflow. When a
release is available, download its `jumperbench-X.Y.Z.tgz` from
[GitHub Releases](https://github.com/Avaxerrr/jumperbench/releases).
In the download directory, substitute the release number and run

```sh
npm install --global --ignore-scripts ./jumperbench-X.Y.Z.tgz
jumperbench doctor
```

The package includes the core library, viewer, CAD worker scripts, firmware
assets and Node dependencies. Install the [optional Python environment](agent-cad.md#local-setup)
separately for solids. Keep your Python and slicer paths. The requirements
file is in the package's `cad` directory.

For a local package, run `npm ci`, `npm run build` and
`npm run test:distribution` from a clean checkout. The test runs a
temporary offline install and simulated upgrade. It leaves the tarball
and release ZIP in `.local-artifacts/release`.

## Connect an MCP host

Keep your existing absolute data directory, including any `--data-dir`
argument or `JUMPERBENCH_DATA_DIR` setting. Back it up before switching.
Without an explicit path, the development server defaults to
`jumperbench-data` under the OS temporary directory. For persistent storage,
copy your data to a permanent location with the server stopped.

```json
{
  "mcpServers": {
    "jumperbench": {
      "command": "jumperbench",
      "args": ["mcp", "--data-dir", "/absolute/path/to/your/jumperbench-data"]
    }
  }
}
```

If the command is unavailable in your host, configure `node` and pass the
absolute path to the installed `jumperbench/dist/launcher.js` as the first
argument before `mcp`. Run `npm root -g` to locate global packages. Keep your
existing `--live`, workspace and optional environment settings. Start the new
server and reopen the app. Earlier source installations need this initial
manual switch to receive managed updates.

## Check and install

Click the **JumperBench version** button beside the GitHub link at the bottom
of the right sidebar. A blue dot marks an available release or a pending
restart. In **Software updates**, choose **Check for updates**
to check GitHub for the latest stable release.
The UI build menu at the top handles local viewer refresh and reconnection.
Managed installs check automatically when a viewer is open and the last successful check is
at least a day old. Turn off **Check for updates daily** to check manually.
Automatic checks back off after network errors. The request uses the server's
internet connection and sends no circuits, files, models or prompts to GitHub.
Standalone HTML has no server update controls.

For a managed installation, read the notes and choose **Install update** and **Confirm install**, or
choose **Remind tomorrow** or **Skip this version**. A manual check can
show a skipped version again. After confirmation, JumperBench downloads
and verifies the release automatically. Once it's ready, save your work, restart the MCP process in
your host and reopen the viewer. **Refresh this view** only loads the
viewer from the running server.

| Command | Effect |
| --- | --- |
| `jumperbench update --check` | Show release information without installing. |
| `jumperbench update` | Review and confirm installation for the next start. |
| `jumperbench rollback` | Confirm the previous installation, including while offline. |
| `jumperbench doctor` | Check versions, viewer metadata, required assets and selection. Report optional tool configuration. |

For intentionally unattended CLI operation, use `--yes` with update or
rollback. Updates leave firmware and your circuit directory alone. Rollback
switches the application version only. It cannot undo edits or restore a
data backup.

## Recovery and release packaging

The launcher stores versions under `~/.jumperbench/updates/<launcher-version>`.
Use the same `JUMPERBENCH_UPDATE_DIR` in each process if you choose a different
root. The updater checks the release tag and GitHub asset SHA-256 digest
against the reviewed version, verifies the downloaded ZIP, extracts it into
a fresh directory and runs a startup check before changing the selection.
The checksum comes from GitHub release metadata. This workflow relies on the
repository's release access controls. A changed asset requires a new review.
After an interrupted install, confirm no installer is running before removing
an empty `busy` directory. Use CLI rollback if the staged server can't start.
Older versions remain on disk. Installing a new global base package starts a
separate version selection.

For a separately authorized publication, use a matching stable `vX.Y.Z` tag
and attach both tested artifacts to the same GitHub release with release
notes. Managed updates require the `jumperbench-X.Y.Z.zip` asset and its
GitHub digest. Packaging does not tag, publish or restart a server. Git
checkouts use the [source workflow](../README.md#run-locally) and default
to manual checks.
