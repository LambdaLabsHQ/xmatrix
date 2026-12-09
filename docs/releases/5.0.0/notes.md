## Compatibility and updating

- **iOS and Android (`5.0.0` Wave 1)** load `https://xmatrix.sh/app` online and switch immediately to the 5.0.0 Web experience once Wave 2 activates on `xmatrix.sh`.
- **Web, CLI, and Desktop (`5.0.0` Wave 2)**: refresh `xmatrix.sh`, run `xmatrix update` for the CLI and daemon, and install Desktop `5.0.0` once Wave 2 completes. Older daemons remain compatible with the live Hub.

## Known limitations

- Windows CLI binaries are not yet Authenticode-signed.
- Full retirement of legacy scheduled-task tables and migration of `--wait`, secret, and settings cards into the unified Norn request ledger continue in follow-up 5.x releases.
