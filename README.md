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

- **Build, Test & Release (Windows)** (`.github/workflows/release-windows.yml`): Single unified workflow using Bun, .NET 8, and Rust. Runs unit tests, typecheck/frontend build, sidecar build/smoke test, and Rust tests on pull requests and pushes; automatically increments `v<major>.<minor>.<patch>` and publishes `.exe` and `.msi` installers to GitHub Releases and workflow artifacts on pushes to `main`, `v*` tags, or manual `workflow_dispatch`.
