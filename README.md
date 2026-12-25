# slate-tray

Personal Windows desktop utility (Tauri 2 + React + .NET 8 sidecar).

## Local Development

```bash
bun install
bun test ./src
bun run build
bun run sidecar:build
bun run sidecar:smoke
bun run tauri:dev
bun run tauri:build
```

## CI & Windows Builds

- **CI Verification** (`.github/workflows/ci.yml`): Runs on `push` / `pull_request` to `main` and manual `workflow_dispatch` using Bun, .NET 8, and Rust.
- **Build & Release Windows Installers** (`.github/workflows/release-windows.yml`): Trigger manually via **Actions → Run workflow** to produce the `slate-tray-windows-x64` artifact (`.exe` and `.msi`), or push a `v*` tag to publish a GitHub Release.
