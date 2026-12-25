# BG3 Mod Manager Productization Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task when tasks are independent enough; use superpowers:dispatching-parallel-agents only for disjoint write scopes.

**Goal:** Push the current Tauri-based BG3 Mod Manager from a stable MVP into a genuinely daily-usable desktop product for ordinary players, with stronger workflow reliability, recovery, diagnostics, and batch operations than the official manager.

**Current State Assessment:**

- The codebase already has a healthy three-layer architecture: `src/` React + Zustand UI, `src-tauri/` Rust command boundary, and `src-sidecar/` .NET BG3-specific parsing/writing.
- Baseline quality is better than a prototype: `pnpm test:frontend`, `dotnet test src-sidecar.Tests/BG3Sidecar.Tests.csproj`, `cargo test --manifest-path src-tauri/Cargo.toml`, and `pnpm build` all pass as of 2026-06-20.
- Real player workflows already exist in partial form: mod import, zip import/export, profile operations, `modsettings.lsx` backup/restore, startup diagnostics, dependency auto-add, recovery center, and Script Extender install/export helpers.
- The main gap is not raw build health but product closure: several user-critical flows still rely on scattered UI logic, incomplete validation, weak post-action reconciliation, or limited recovery guidance.
- Since this plan started, the app has also gained stronger workflow closure in three areas:
  - import postflight now unifies skipped pak, missing dependency, and health follow-up into one actionable modal
  - recovery center now distinguishes current order state, deployment trust, backup restore outcome, and cross-profile rollback safety
  - update auditing now supports compatibility-risk follow-up, and saved load orders now behave more like a true preset catalog with favorites, notes, search, and recent-use grouping

**Highest-Priority Gaps:**

1. Export/deploy/rollback state consistency: after import, export, rollback, and restore operations, the UI and persisted profile state can drift unless each path fully reloads, reconciles, and refreshes recovery metadata.
2. Conflict/dependency diagnostics depth: duplicate UUID/file detection exists, but we need stronger actionable guidance and safer blockers for real-world messy mod folders.
3. Import workflow closure: archive import, load-order application, missing dependency handling, skipped pak surfacing, and optional profile write-back need to feel like one reliable workflow instead of loosely chained steps.
4. Recovery confidence: users need clearer recent deployment identity, backup visibility, and trustworthy restore semantics.
5. Release-grade polish: preserve startup speed and passing tests while extending critical-path coverage around workflow regressions.

---

### Task 1: Harden Deploy/Import/Rollback Workflow Consistency

**Goal:** Ensure every critical workflow updates current state, profile state, snapshots, and recovery metadata consistently.

**Files:**

- Modify: `src/components/layout/Toolbar.tsx`
- Read/possibly modify: `src/App.tsx`
- Read/possibly modify: `src/lib/deploymentSession.ts`
- Test: `tests/deploymentSession.test.ts`
- Add targeted tests if logic is extracted into a testable helper under `src/lib/`

**Implementation approach:**

- Audit these flows together: export to game, rollback last deployment, restore backup, restore last deployed order, import from zip, import from save, import from file.
- Extract any repeated post-action reconciliation into helper functions if doing so reduces drift risk.
- Guarantee the following invariants where applicable:
  - current profile order is re-read or re-applied from authoritative data after write/restore
  - recovery metadata (`lastDeploymentSession`, backup lists, snapshots) is refreshed immediately
  - user alerts clearly distinguish success, partial success, and recovery-required states
  - order snapshot capture happens before destructive state transitions, not after

**Validation:**

- Run `pnpm test:frontend`
- Run any new targeted tests added for extracted helpers
- Run `pnpm build`

**Risks:**

- `Toolbar.tsx` is high-churn and large; refactor minimally to avoid accidental regressions.
- State writes across multiple Zustand stores can create ordering bugs if helper extraction is careless.

### Task 2: Deepen Conflict/Dependency/Export Preflight Safety

**Goal:** Make export and health checks block truly dangerous states and give more actionable guidance.

**Files:**

- Modify: `src/lib/modHealth.ts`
- Modify: `src/stores/exportPreflight.ts`
- Modify: `tests/modHealth.test.ts`
- Modify: `tests/exportPreflight.test.ts`

**Implementation approach:**

- Strengthen preflight/health classification for issues that can corrupt player expectations, such as duplicate UUIDs, duplicate file names, invalid exportable metadata, or dependency-order hazards.
- Prefer small pure-function improvements backed by tests.
- Keep UI-facing output shapes stable unless the improvement clearly requires extending them.

**Validation:**

- Run `pnpm test:frontend`

**Risks:**

- Tightening blockers can surface previously ignored user data conditions; wording should stay understandable.

### Task 3: Improve Recovery Labeling And Session Trustworthiness

**Goal:** Ensure rollback/recovery UI refers to the right profile and meaningful deployment summary details.

**Files:**

- Modify: `src/lib/deploymentSession.ts`
- Modify: `tests/deploymentSession.test.ts`

**Implementation approach:**

- Make profile/session summaries resilient to different path shapes and trimming issues.
- Consider stale/invalid session detection if it can be done locally without broad UI changes.

**Validation:**

- Run `pnpm exec jiti tests/deploymentSession.test.ts`
- Run `pnpm test:frontend`

**Risks:**

- Overfitting to one path shape could make summaries worse for edge cases.

### Task 4: Continue Productization After Workflow Closure

**Goal:** Move from stable workflow closure into stronger differentiation over the official manager.

**Candidate follow-ups after Tasks 1-3:**

- Better batch operations and saved presets around current load orders
- Richer compatibility and dependency repair recommendations
- Faster startup and cache-aware scanning improvements
- More visible diagnostics around skipped paks, Script Extender needs, and profile repair write-back
- Release verification and packaging confidence including `pnpm verify:release`

**Progress on follow-ups:**

- Saved load orders now support favorite pinning, note metadata, recent-use ordering, search, and richer preset browsing in `OrderSelector`.
- Compatibility risks now route directly into the Updates view with dedicated quick filters for `compatibility-risk` and `missing-version`.
- Import postflight now supports direct first-pass repair actions for missing dependencies and dependency-order issues without forcing an immediate modal hop.
- Startup and refresh flows now overlap more work in parallel instead of serializing startup health checks ahead of mod scanning.
- Remaining high-value gaps are still: stronger automated repair suggestions, better skipped pak / write-back diagnostics, and deeper startup/cache performance work.

**Validation:**

- Re-run full chain after each completed slice:
  - `pnpm test:frontend`
  - `dotnet test src-sidecar.Tests/BG3Sidecar.Tests.csproj`
  - `cargo test --manifest-path src-tauri/Cargo.toml`
  - `pnpm build`
