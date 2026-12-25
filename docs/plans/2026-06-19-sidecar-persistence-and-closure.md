# BG3 Mod Manager Stability Closure Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make the BG3 Mod Manager more production-ready by introducing a persistent sidecar process, consolidating settings persistence, tightening profile export/write-back flow, improving conflict warnings, and cleaning the build/documentation story.

**Architecture:** Preserve the existing React/Zustand + Tauri + .NET sidecar boundaries. Replace per-call sidecar spawning with a single managed Rust-side sidecar session that serializes requests and auto-recovers on failure. Consolidate app settings onto one persisted store with explicit migration from legacy browser storage. Reuse existing profile/modsettings flow rather than inventing a parallel pipeline.

**Tech Stack:** React, TypeScript, Zustand, Vite, Tauri 2, Rust, Tokio, .NET 8, LSLib, pnpm

---

### Task 1: Persistent Sidecar Session

**Files:**

- Modify: `src-tauri/src/services/sidecar.rs`
- Test: `src-tauri/src/services/sidecar.rs`

**Step 1: Write failing tests**

Cover:

- response parsing still works across stdout chunks
- sidecar request queue can recover from a terminated child
- stderr tail is preserved on command failure

**Step 2: Run targeted tests to verify failure**

Run:

```bash
cargo test --manifest-path src-tauri/Cargo.toml services::sidecar
```

**Step 3: Implement persistent session**

Implement:

- app-local singleton session state
- lazy spawn on first request
- request serialization with a mutex
- stdin write + stdout line response handling
- child restart on IO/process failure

**Step 4: Re-run targeted and full Rust tests**

Run:

```bash
cargo test --manifest-path src-tauri/Cargo.toml
```

### Task 2: Settings Persistence Consolidation

**Files:**

- Modify: `src/stores/settingsStore.ts`
- Test: `tests/settingsMigration.test.ts`
- Optionally create: `tests/settingsPersistence.test.ts`

**Step 1: Write failing test**

Cover:

- Tauri runtime prefers plugin-store
- legacy `localStorage` data is migrated once then cleared
- store failures do not silently create dual active sources

**Step 2: Run frontend settings tests and verify failure**

Run:

```bash
pnpm test:frontend
```

**Step 3: Implement single-source persistence**

Implement:

- explicit storage adapter
- one-way migration from `localStorage`
- warning metadata when Tauri store is unavailable
- no dual-write steady state

**Step 4: Re-run frontend tests**

Run:

```bash
pnpm test:frontend
```

### Task 3: Import/Export Closure And Conflict Warnings

**Files:**

- Modify: `src/components/layout/Toolbar.tsx`
- Modify: `src/stores/exportPreflight.ts`
- Modify: `src/lib/modHealth.ts`
- Modify: `src/components/common/ModHealthModal.tsx`
- Test: `tests/exportPreflight.test.ts`
- Optionally create: `tests/modHealth.test.ts`

**Step 1: Write failing tests**

Cover:

- import/apply flows can offer write-back to current profile
- export preflight flags duplicate UUIDs and duplicate enabled mods
- health summary reports duplicate UUID conflicts distinctly

**Step 2: Run targeted frontend tests to verify failure**

Run:

```bash
pnpm test:frontend
```

**Step 3: Implement closure improvements**

Implement:

- explicit “apply then write back current profile” path after imports
- stronger duplicate UUID / duplicate file / missing dependency warnings
- backup management UX copy and refresh polish

**Step 4: Re-run frontend tests**

Run:

```bash
pnpm test:frontend
```

### Task 4: Build Chain And Docs Cleanup

**Files:**

- Modify: `README.md`
- Modify: `BuildRelease.py`
- Modify: `package.json`

**Step 1: Pin dependency versions**

Replace unstable `latest` ranges with concrete versions already validated by the current lockfile.

**Step 2: Align docs and scripts**

Document:

- setup expectations
- build/test/package commands
- release artifact locations

Update `BuildRelease.py` so it either matches the Tauri build flow or clearly delegates to it.

**Step 3: Verify docs-aligned commands**

Run:

```bash
pnpm test
pnpm sidecar:build
pnpm tauri:build
```

### Task 5: Final Verification

**Files:**

- Read/verify only

**Step 1: Run full checks**

Run:

```bash
pnpm test
pnpm sidecar:build
pnpm tauri:build
```

**Step 2: Validate UI baseline**

Verify:

- main screen renders
- settings modal renders
- empty state and log surfaces render

**Step 3: Summarize remaining risks**

Document:

- real BG3 install/runtime-only risks
- limits of current conflict detection
- remaining long-tail sidecar lifecycle concerns
