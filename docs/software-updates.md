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

Starting with v0.5.0, the npm package also registers `jb` to
[open the workbench](standalone.md). An in-app update changes the runtime
and keeps the original launch commands. If you upgraded from v0.4.0 this
way, use `jumperbench open` or install the newer package above to add `jb`.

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
Starting with v0.5.0, the CLI defaults to `~/.jumperbench-data` for new
installations. It respects an existing `jumperbench-data/state.json` in the
OS temporary directory for compatibility. For persistent storage, copy that
directory to a permanent location with all servers stopped. Pass the same
absolute path to [standalone mode](standalone.md) and your MCP host.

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

Expand **Release notes** to read the summary or choose **View on GitHub** for
the full release and downloads. Before a release is known, **GitHub releases**
opens the list. Viewing a release does not install it.

For a managed installation, choose **Install update** and **Confirm install**, or
choose **Remind tomorrow** or **Skip this version**. A manual check can
show a skipped version again. After confirmation, JumperBench downloads
and verifies the release automatically. Once it's ready, save your work, restart the MCP process in
your host and reopen the viewer. **Refresh this view** only loads the
viewer from the running server.

In Codex Desktop, fully quit and reopen Codex, then open JumperBench. For
standalone mode, stop the original terminal with Ctrl+C and run
`jumperbench open` or use your shortcut again. Confirm the running version
on the sidebar. Other open sessions keep their own version until restarted.

| Command | Effect |
| --- | --- |
| `jumperbench update --check` | Show release information without installing. |
| `jumperbench update` | Review and confirm installation for the next start. |
| `jumperbench rollback` | Confirm the previous installation, including while offline. |
| `jumperbench doctor` | Check versions, viewer metadata, required assets and selection. Build a small test solid with the configured CAD worker and report the optional slicer path. |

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

## GitHub release workflow

### Test an upgrade locally

From a clean checkout, run the following commands.

```sh
npm ci
npm run build
npm run test:distribution
npm run test:upgrade
node scripts/release-github.mjs prepare
```

The distribution test installs the current package offline. It uses a
synthetic older version label to exercise the current ZIP. The second test
builds the next patch in a temporary copy of tracked sources. For example,
v0.5.0 installs the v0.5.1 test ZIP, starts it through the original launcher,
then rolls back to v0.5.0. The test simulates GitHub's release metadata and
downloads. It checks consent, rejects corrupt bytes, verifies the active version
on restart and compares the saved circuit, custom library and CAD files
byte for byte before and after the upgrade and rollback. It removes the
temporary build and leaves the real version, tags and update feed untouched.

### Verify, draft or publish from main

Write the user-facing notes in the first version entry of `CHANGELOG.md`.
Include upgrade instructions, compatibility changes and important limitations.
Keep the heading marked `Unreleased` while preparing a draft. Merge the reviewed
changes into `main`. In **Actions → Release → Run workflow**, choose `main`,
enter the version without a leading `v` and select one mode.

- **verify** (default) runs the checks and saves a candidate artifact for
  review. It leaves GitHub Releases unchanged.
- **draft** runs the same checks, creates an unpublished release at the tested
  commit and verifies its notes and three attachments. Documentation links
  point to that commit so they work before the tag exists. Review the draft
  on GitHub. It stays outside the stable update feed.
- **publish** creates and immediately publishes a new stable release after
  verification. It requires a dated changelog entry and refuses existing
  drafts, releases and tags. Use it only for an authorized direct release
  when there is no draft for that version.

The workflow runs CAD checks on Linux, macOS and Windows. The candidate
artifact contains `notes.md`, `SHA256SUMS`, the installer tarball and the
update ZIP. Run `sha256sum -c SHA256SUMS` in the extracted directory or compare
PowerShell's `Get-FileHash -Algorithm SHA256` output with the manifest.
Both write modes check the sizes and SHA-256 digests reported by GitHub.
Pushing a branch or tag does not start the release workflow.

### Publish a reviewed draft

Wait for explicit publication approval. Confirm the draft run passed, the
target is still the reviewed commit on `main`, the notes match the intended
release and all three attachments match the verified candidate. If a run
failed or the contents changed, investigate before publishing. The workflow
never replaces a draft automatically.

Publish the approved draft from its GitHub release page. Record the actual
publication date in the changelog on `main` in a follow-up change. Check the
published release and exercise **Check for updates** from a packaged
installation. Earlier source installations require the one-time switch to
the launcher described above. GitHub Pages deploys through CI. Publishing to
the npm registry is a separate operation outside this workflow.
