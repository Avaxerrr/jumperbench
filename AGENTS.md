# Release and versioning policy

These instructions apply to the whole repository.

## Commits and releases

- A development commit is not a release. Do not bump the version for every edit,
  bug fix, test change, or commit.
- Bump the version once per release batch, based on all changes since the last
  release. Include the fixes alongside any features in that batch.
- The next planned release for the accumulated component and Build workflow
  improvements is `0.2.0`. This policy does not itself perform that release.
- Keep a changelog for releases, describing features, fixes, and compatibility
  changes. Never replace an already published version with different contents.

## Choosing a release version

Follow [Semantic Versioning](https://semver.org/), with this policy during initial
development:

- Backward-compatible fixes only: bump the patch, such as `0.2.0` to `0.2.1`.
- New features: bump the minor and reset the patch, such as `0.2.1` to `0.3.0`.
- Breaking changes while on `0.x`: bump the minor and clearly document the break
  and any migration steps. Do not imply a stable public API before it is ready.
- Use `1.0.0` when intentionally committing to a stable public API. After that,
  incompatible public API changes require a major bump.

## Version sources and release preparation

- Use one coordinated release version for the root workspace, core, UI, and
  server packages. Update internal dependency ranges and the lockfile together.
- Derive displayed versions and MCP server/app handshake versions from package
  metadata or generated constants. Avoid hardcoded application version strings.
- Keep circuit schema versions, storage format versions, and firmware versions
  separate from the application release version; do not replace them blindly.
- Before the next release, consolidate the existing hardcoded application version
  labels and add the changelog and a single release-preparation command that
  synchronizes package versions, dependency ranges, and the lockfile. That
  command is not implemented merely by adding this policy.
- Validate version consistency, type checks, tests appropriate to the changes,
  and the production build before a release. A documentation-only policy update
  does not require repeating unchanged application tests.

## Build identification

- Keep the automatic viewer content hash as the UI build identifier. Identical
  viewer inputs may produce the same identifier; do not maintain a manual build
  counter or change the release version just to distinguish development builds.
- Display the release version alongside the UI build identifier where useful,
  for example `JumperBench v0.2.0 · UI build <hash>`.
- The viewer hash identifies the viewer inputs, not the complete server build,
  and is not an ordered version number. If full application traceability is
  needed, record the Git commit and whether the working tree was modified.
- A sequential CI build number is optional. It must not replace the release
  version or the existing viewer content hash.
