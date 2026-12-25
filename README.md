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
- **Build & Release Windows Installers** (`.github/workflows/release-windows.yml`): Runs automatically on every push to `main` (auto-incrementing `v<major>.<minor>.<patch>` based on existing tags), on manual `workflow_dispatch`, or on `v*` tags, uploading `.exe` and `.msi` installers to GitHub Releases and workflow artifacts.
