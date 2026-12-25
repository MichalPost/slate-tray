# BG3 Mod Manager MVP Closure Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make the current Tauri-based BG3 Mod Manager locally runnable and complete a reliable MVP loop for path setup, mod scanning, profile loading, mod ordering, safe `modsettings.lsx` export, and reload verification.

**Architecture:** Keep the existing stack and boundaries intact: React/Zustand for UI state, Rust Tauri commands for filesystem safety and packaging, and the .NET sidecar for BG3-specific formats. Prioritize repairing inconsistent flow and missing validation instead of rewriting subsystems.

**Tech Stack:** React, TypeScript, Zustand, Vite, Tauri 2, Rust, .NET 8, LSLib, pnpm, cargo, dotnet test

---

### Task 1: Audit And Baseline

**Files:**

- Read: `README.md`
- Read: `package.json`
- Read: `src/App.tsx`
- Read: `src/components/layout/Toolbar.tsx`
- Read: `src/stores/modStore.ts`
- Read: `src-tauri/src/commands/*.rs`
- Read: `src-sidecar/Commands/*.cs`

**Step 1: Verify current test and build entry points**

Run:

```bash
pnpm test:frontend
dotnet test src-sidecar.Tests/BG3Sidecar.Tests.csproj
cargo test --manifest-path src-tauri/Cargo.toml -- --list
pnpm build
pnpm sidecar:build
```

**Step 2: Record working and failing paths**

Capture:

- frontend build status
- sidecar smoke status
- Rust test status
- known MVP inconsistencies

### Task 2: Stabilize Sidecar Validation And Scan Errors

**Files:**

- Modify: `src-sidecar/Commands/ValidatePakCommand.cs`
- Modify: `src-sidecar/Commands/LoadModsCommand.cs`
- Test: `src-sidecar.Tests/SidecarCommandDispatcherTests.cs`

**Step 1: Write or extend failing tests**

Cover:

- missing `pak_path` returns stable error
- invalid path returns friendly error
- skipped mod reason text is not garbled

**Step 2: Run test to verify it fails**

Run:

```bash
dotnet test src-sidecar.Tests/BG3Sidecar.Tests.csproj --filter SidecarCommandDispatcherTests
```

**Step 3: Implement minimal fix**

Use explicit argument validation and normalize error messages.

**Step 4: Re-run sidecar tests and smoke**

Run:

```bash
dotnet test src-sidecar.Tests/BG3Sidecar.Tests.csproj
pnpm sidecar:smoke
```

### Task 3: Unify Profile Read And Apply Flow

**Files:**

- Modify: `src/App.tsx`
- Modify: `src/components/layout/Toolbar.tsx`
- Modify: `src/lib/modSettingsOrder.ts`
- Optionally create: `src/lib/profileModSettings.ts`
- Test: `tests/*.test.ts`

**Step 1: Add failing test for shared reconcile/apply logic**

Cover:

- profile order applies reconciled UUIDs
- repaired entries are surfaced for writeback

**Step 2: Run targeted frontend tests**

Run:

```bash
pnpm test:frontend
```

**Step 3: Extract shared helper**

Shared helper should:

- choose preferred profile
- parse modsettings
- reconcile entries against scanned mods
- return load order plus repair payload

**Step 4: Use helper from startup, profile switch, and refresh**

Ensure the three entry points behave consistently.

### Task 4: Close The Export Loop

**Files:**

- Modify: `src/components/layout/Toolbar.tsx`
- Modify: `src/stores/modStore.ts`
- Modify: `src/stores/exportPreflight.ts`
- Test: `tests/exportPreflight.test.ts`

**Step 1: Add failing test for export validation or roundtrip helper**

Cover:

- export target and backup path
- invalid entries block export
- post-export reload uses current profile path

**Step 2: Implement export completion reload**

After write:

- reload current `modsettings.lsx`
- reapply reconciled order
- refresh backup list if profile is selected
- keep clear error alerts on validation or reload failure

**Step 3: Re-run frontend tests**

Run:

```bash
pnpm test:frontend
```

### Task 5: Full Verification

**Files:**

- Read/verify only

**Step 1: Run full relevant checks**

Run:

```bash
pnpm test:frontend
dotnet test src-sidecar.Tests/BG3Sidecar.Tests.csproj
cargo test --manifest-path src-tauri/Cargo.toml
pnpm sidecar:smoke
pnpm build
pnpm sidecar:build
```

**Step 2: If supported, verify Tauri packaging**

Run:

```bash
pnpm tauri:build
```

**Step 3: Summarize remaining risks**

Document:

- any BG3-runtime-only risks
- limits of current conflict detection
- known `modsettings.lsx` format caveats
