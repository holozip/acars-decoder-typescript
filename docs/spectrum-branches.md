# Maintaining the Spectrum decoder fork

The GitHub repository is a fork of [Airframes ACARS Decoder](https://github.com/airframesio/acars-decoder-typescript). The spectrum dashboard consumes a versioned package built from this fork's `spectrum` branch.

| Branch | Purpose |
| --- | --- |
| `master` | Mirror `upstream/master`. Fetch Airframes and fast-forward this branch. |
| `spectrum` | Integrate the upstream mirror with the receiver-facing API and formats used by the dashboard. Merge the mirror here, run checks, and tag releases used by the dashboard. |
| `codex/<change>` | One topic per branch. Start a general decoder fix from the current `upstream/master`. Start a receiver integration change from `spectrum`. |

## Prepare an upstream contribution

1. Check existing Airframes issues and pull requests. Consult the [ACARS Message Documentation](https://github.com/airframesio/acars-message-documentation), as requested in the [upstream README](https://github.com/airframesio/acars-decoder-typescript#contributions). Research notes and uncertain field meanings belong with the documentation.
2. Make a focused change against `upstream/master`. Include a small synthetic or appropriately shareable test fixture with a valid checksum when relevant. Add a regression test with an observable failure on the unpatched decoder.
3. Use the upstream format and run lint, build, and tests. Airframes CI tests Node 22, 24, and 26. In the pull request description, identify the format, explain the behavior change, and link any supporting documentation or issue.
4. Review the diff locally. When the contribution is approved for submission, open it from the topic branch in the fork to `airframesio/acars-decoder-typescript:master`. Once it lands upstream, fast-forward the mirror and merge it into `spectrum`. If a release needs the fix sooner, cherry-pick the topic commit into `spectrum` and reconcile it when upstream merges.

## Release the dashboard dependency

Build and test the exact integration commit, then create a new `spectrum-v<upstream-version>-<revision>` tag and upload its npm tarball to a release on this fork. Point the dashboard dependency and its lockfile at the versioned tarball. Verify the upgrade with the dashboard's capture replay and browser tests. Advancing the branch leaves deployed versions reproducible.
